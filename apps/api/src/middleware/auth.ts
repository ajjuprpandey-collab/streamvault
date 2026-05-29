import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { logger } from '../lib/logger';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: Role;
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication token missing or invalid format',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const publicKey = process.env.JWT_PUBLIC_KEY;
    const fallbackSecret = process.env.REFRESH_TOKEN_SECRET || 'jwt-fallback-secret';
    
    // Dynamically choose verification secret/key
    const verificationKey = publicKey && publicKey.includes('KEY') ? publicKey : fallbackSecret;
    
    const decoded = jwt.verify(token, verificationKey) as {
      userId: string;
      email: string;
      role: Role;
    };

    req.user = {
      id: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };

    next();
  } catch (err: any) {
    logger.warn(`Failed token authorization attempt: ${err.message}`);
    return res.status(401).json({
      success: false,
      message: 'Unauthorized: Invalid token',
      error: { code: 'TOKEN_INVALID' }
    });
  }
}

export function requireRole(allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: User context missing',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted. Requires roles: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
}
