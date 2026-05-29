import nodemailer from 'nodemailer';
import { logger } from '../lib/logger';

// Create a mailer transport
// Will use mailtrap, test-account, or SMTP fallback
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: parseInt(process.env.SMTP_PORT || '587'),
  auth: {
    user: process.env.SMTP_USER || null,
    pass: process.env.SMTP_PASS || null,
  },
});

export const otpService = {
  generateOtp(): string {
    // Generate a 6-digit random numeric string
    return Math.floor(100000 + Math.random() * 900000).toString();
  },

  async sendOtpEmail(email: string, code: string): Promise<void> {
    const from = process.env.EMAIL_FROM || 'StreamVault <noreply@streamvault.com>';
    const mailOptions = {
      from,
      to: email,
      subject: 'Verify your StreamVault Account',
      text: `Your account verification code is: ${code}. This code is valid for 15 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
          <h2 style="color: #6d28d9;">StreamVault Verification Code</h2>
          <p>Please use the following 6-digit verification code to complete registration:</p>
          <div style="font-size: 24px; font-weight: bold; letter-spacing: 4px; padding: 15px; background-color: #f3f4f6; text-align: center; border-radius: 8px; margin: 20px 0; color: #111827;">
            ${code}
          </div>
          <p>This code will expire in 15 minutes. If you did not request this code, please ignore this email.</p>
        </div>
      `,
    };

    try {
      if (!process.env.SMTP_USER) {
        // Log to console for easy testing during development
        logger.info(`[DEV OTP BYPASS] Email: ${email} | Code: ${code}`);
        return;
      }
      await transporter.sendMail(mailOptions);
      logger.info(`OTP successfully dispatched to: ${email}`);
    } catch (error) {
      logger.error(`Failed to send OTP email: ${error}`);
      // Fallback log so we can still test the app
      logger.warn(`[FALLBACK OTP LOG] Email: ${email} | Code: ${code}`);
    }
  }
};
