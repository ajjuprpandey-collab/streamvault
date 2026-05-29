import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { RegisterSchema, LoginSchema, OtpSchema } from '@streamvault/utils';
import { emailQueue } from '../jobs/queues';
import { otpService } from '../services/otp';
import { authRateLimiter } from '../middleware/rateLimiter';
import { ValidationError, AuthError, ConflictError, NotFoundError } from '../middleware/errorHandler';
import { logger } from '../lib/logger';

const router = Router();
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

// Helpers to issue tokens
function generateAccessToken(userId: string, email: string, role: string): string {
  const privateKeyHex = process.env.JWT_PRIVATE_KEY;
  const fallbackSecret = process.env.REFRESH_TOKEN_SECRET || 'jwt-fallback-secret';
  const signingKey = privateKeyHex && privateKeyHex.includes('KEY') ? privateKeyHex : fallbackSecret;
  const algorithm = privateKeyHex && privateKeyHex.includes('KEY') ? 'RS256' : 'HS256';

  return jwt.sign(
    { userId, email, role },
    signingKey,
    { expiresIn: ACCESS_TOKEN_EXPIRY, algorithm: algorithm as any }
  );
}

async function createRefreshToken(userId: string): Promise<string> {
  const token = jwt.sign(
    { userId, salt: Math.random() },
    process.env.REFRESH_TOKEN_SECRET || 'jwt-refresh-fallback-secret',
    { expiresIn: `${REFRESH_TOKEN_EXPIRY_DAYS}d` }
  );
  
  // Hashed representation stored in DB
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

  await prisma.refreshToken.create({
    data: {
      userId,
      token: hashedToken,
      expiresAt,
    },
  });

  return token;
}

import crypto from 'crypto';

// POST /api/auth/register
router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const parseResult = RegisterSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ValidationError('Validation failed', parseResult.error.format());
    }

    const { email, password, name } = parseResult.data;

    // Check conflict
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictError('Email already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);
    const otpCode = otpService.generateOtp();
    const otpExpiresAt = new Date();
    otpExpiresAt.setMinutes(otpExpiresAt.getMinutes() + 15); // 15 mins expiry

    // Save user
    const newUser = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: name || null,
        role: 'USER',
        otpCode,
        otpExpiresAt,
      },
    });

    // Enqueue Verification Mail
    await emailQueue.add({
      type: 'OTP',
      email: newUser.email,
      code: otpCode,
    });

    return res.status(201).json({
      success: true,
      message: 'Account registered. Verification OTP sent via email.',
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', authRateLimiter, async (req, res, next) => {
  try {
    const parseResult = OtpSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ValidationError('Validation failed', parseResult.error.format());
    }

    const { email, code } = parseResult.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (user.isVerified) {
      return res.status(200).json({ success: true, message: 'Account is already verified' });
    }

    if (!user.otpCode || user.otpCode !== code || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
      throw new ValidationError('Invalid or expired OTP code');
    }

    // Verify user and clear OTP
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        isVerified: true,
        otpCode: null,
        otpExpiresAt: null,
      },
    });

    // Generate tokens
    const accessToken = generateAccessToken(updatedUser.id, updatedUser.email, updatedUser.role);
    const refreshToken = await createRefreshToken(updatedUser.id);

    // Set refresh token cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: 'Account verified successfully',
      data: {
        accessToken,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          name: updatedUser.name,
          role: updatedUser.role,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login
router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parseResult = LoginSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ValidationError('Validation failed', parseResult.error.format());
    }

    const { email, password } = parseResult.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AuthError('Invalid email or password credentials');
    }

    // Check account lockout status
    if (user.lockUntil && user.lockUntil > new Date()) {
      const waitMins = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      throw new AuthError(`Account locked due to consecutive login failures. Try again in ${waitMins} minutes.`);
    }

    // Verify Password
    const passwordMatch = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!passwordMatch) {
      // Increment lock attempts
      const attempts = user.failedLoginAttempts + 1;
      const isLocking = attempts >= 5;
      
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          lockUntil: isLocking ? new Date(Date.now() + 30 * 60000) : null, // lock for 30 minutes
        },
      });

      throw new AuthError(isLocking ? 'Account locked for 30 minutes due to 5 failed attempts' : 'Invalid email or password credentials');
    }

    // Clear failed logins
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    });

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: 'Account not verified. Please complete OTP verification.',
        error: { code: 'UNVERIFIED_ACCOUNT' }
      });
    }

    // Generate tokens
    const accessToken = generateAccessToken(user.id, user.email, user.role);
    const refreshToken = await createRefreshToken(user.id);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res, next) => {
  const token = req.cookies.refreshToken;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Refresh token cookie missing' });
  }

  try {
    const decoded = jwt.verify(token, process.env.REFRESH_TOKEN_SECRET || 'jwt-refresh-fallback-secret') as {
      userId: string;
    };

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const dbToken = await prisma.refreshToken.findUnique({
      where: { token: hashedToken },
    });

    if (!dbToken || dbToken.revokedAt || dbToken.expiresAt < new Date()) {
      // Security Alert: Refresh Token reuse / theft detected, revoke user sessions
      if (dbToken) {
        await prisma.refreshToken.updateMany({
          where: { userId: dbToken.userId },
          data: { revokedAt: new Date() },
        });
      }
      throw new AuthError('Session invalid or expired');
    }

    // Delete old refresh token (Token rotation mechanism)
    await prisma.refreshToken.delete({ where: { id: dbToken.id } });

    // Find User
    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Issue rotated tokens
    const accessToken = generateAccessToken(user.id, user.email, user.role);
    const rotatedRefreshToken = await createRefreshToken(user.id);

    res.cookie('refreshToken', rotatedRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      data: { accessToken },
    });
  } catch (err: any) {
    logger.warn(`Refresh token rotation failed: ${err.message}`);
    res.clearCookie('refreshToken');
    return res.status(401).json({ success: false, message: 'Unauthorized session' });
  }
});

// POST /api/auth/logout
router.post('/logout', async (req, res, next) => {
  const token = req.cookies.refreshToken;
  if (token) {
    try {
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
      await prisma.refreshToken.updateMany({
        where: { token: hashedToken },
        data: { revokedAt: new Date() },
      });
    } catch (e) {
      logger.error(`Error revoking token on logout: ${e}`);
    }
  }

  res.clearCookie('refreshToken');
  return res.status(200).json({ success: true, message: 'Logged out successfully' });
});

export default router;
