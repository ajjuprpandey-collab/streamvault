import { Request, Response, NextFunction } from 'express';
import { logger } from '../lib/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: any;

  constructor(message: string, statusCode: number = 500, code: string = 'INTERNAL_ERROR', details: any = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new TargetConstructor(this));
  }
}

// TargetConstructor helper for proper prototype chains
const TargetConstructor = (error: AppError) => {
  return error.constructor.prototype;
};

export class ValidationError extends AppError {
  constructor(message: string, details: any = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

export class AuthError extends AppError {
  constructor(message: string, isForbidden: boolean = false) {
    super(message, isForbidden ? 403 : 401, isForbidden ? 'FORBIDDEN' : 'UNAUTHORIZED');
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT');
  }
}

export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction) {
  logger.error(`Error processing path ${req.path}: ${err.stack || err.message}`);

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        details: err.details,
      },
    });
  }

  // Fallback for generic errors
  const isProduction = process.env.NODE_ENV === 'production';
  return res.status(500).json({
    success: false,
    message: 'An unexpected internal error occurred on the server',
    error: {
      code: 'INTERNAL_ERROR',
      stack: isProduction ? undefined : err.stack,
    },
  });
}
