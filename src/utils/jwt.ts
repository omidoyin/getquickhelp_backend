import jwt from 'jsonwebtoken';
import { User } from '@prisma/client';

type TokenPayload = {
  userId: string;
  email: string;
  role: string;
};

export const generateToken = (user: User): string => {
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  return jwt.sign(payload, process.env.JWT_SECRET || 'your-secret-key', {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d', // Default to 1 day
  });
};

export const generateRefreshToken = (user: User): string => {
  const payload = {
    userId: user.id,
  };

  return jwt.sign(payload, process.env.REFRESH_TOKEN_SECRET || 'your-refresh-secret-key', {
    expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d', // Default to 7 days
  });
};

export const verifyToken = (token: string): TokenPayload => {
  return jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key') as TokenPayload;
};

export const verifyRefreshToken = (token: string): { userId: string } => {
  return jwt.verify(token, process.env.REFRESH_TOKEN_SECRET || 'your-refresh-secret-key') as {
    userId: string;
  };
};

export const generateEmailVerificationToken = (userId: string): string => {
  return jwt.sign(
    { userId },
    process.env.EMAIL_VERIFICATION_SECRET || 'your-email-verification-secret',
    { expiresIn: '24h' }
  );
};

export const verifyEmailToken = (token: string): { userId: string } => {
  return jwt.verify(
    token,
    process.env.EMAIL_VERIFICATION_SECRET || 'your-email-verification-secret'
  ) as { userId: string };
};

export const generatePasswordResetToken = (userId: string): string => {
  return jwt.sign(
    { userId },
    process.env.PASSWORD_RESET_SECRET || 'your-password-reset-secret',
    { expiresIn: '1h' }
  );
};

export const verifyPasswordResetToken = (token: string): { userId: string } => {
  return jwt.verify(
    token,
    process.env.PASSWORD_RESET_SECRET || 'your-password-reset-secret'
  ) as { userId: string };
};
