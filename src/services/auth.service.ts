import { Prisma, User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '..';
import { logger } from '../utils/logger';
import { sendEmail } from './email.service';

type SignupInput = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role?: 'USER' | 'PROVIDER';
  phone?: string;
};

type LoginInput = {
  email: string;
  password: string;
};

// Generate JWT Token
const signToken = (id: string): string => {
  return jwt.sign({ id }, process.env.JWT_SECRET!, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });
};

// Generate refresh token
const generateRefreshToken = (): string => {
  return jwt.sign({}, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  });
};

// Generate email verification token
export const generateEmailVerificationToken = (): string => {
  return uuidv4();
};

// Hash password
const hashPassword = async (password: string): Promise<string> => {
  return await bcrypt.hash(password, 12);
};

// Compare passwords
const comparePasswords = async (
  candidatePassword: string,
  userPassword: string
): Promise<boolean> => {
  return await bcrypt.compare(candidatePassword, userPassword);
};

// Sign up a new user
export const signup = async (userData: SignupInput) => {
  try {
    const { email, password, firstName, lastName, role = 'USER', phone } = userData;

    // 1) Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new Error('User with this email already exists');
    }

    // 2) Hash the password
    const hashedPassword = await hashPassword(password);
    const emailVerificationToken = generateEmailVerificationToken();
    const emailVerificationExpires = new Date(
      Date.now() + 24 * 60 * 60 * 1000
    ); // 24 hours

    // 3) Create user in database
    const newUser = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role,
        phone,
        emailVerificationToken,
        emailVerificationExpires,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isEmailVerified: true,
      },
    });

    // 4) Generate JWT token
    const token = signToken(newUser.id);
    const refreshToken = generateRefreshToken();

    // 5) Send verification email
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${emailVerificationToken}`;
    
    await sendEmail({
      to: newUser.email,
      subject: 'Verify your email address',
      html: `Please click <a href="${verificationUrl}">here</a> to verify your email address.`,
    });

    // 6) Return user data and tokens
    return {
      user: newUser,
      token,
      refreshToken,
    };
  } catch (error) {
    logger.error('Error in signup service:', error);
    throw error;
  }
};

// Login user
export const login = async (loginData: LoginInput) => {
  try {
    const { email, password } = loginData;

    // 1) Check if user exists and password is correct
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        password: true,
        firstName: true,
        lastName: true,
        role: true,
        isEmailVerified: true,
        isActive: true,
      },
    });

    if (!user || !(await comparePasswords(password, user.password))) {
      throw new Error('Incorrect email or password');
    }

    if (!user.isActive) {
      throw new Error('Your account has been deactivated. Please contact support.');
    }

    // 2) Generate tokens
    const token = signToken(user.id);
    const refreshToken = generateRefreshToken();

    // 3) Update last login time
    await prisma.user.update({
      where: { id: user.id },
      data: { lastActive: new Date() },
    });

    // 4) Remove password from output
    const { password: _, ...userWithoutPassword } = user;

    // 5) Return user data and tokens
    return {
      user: userWithoutPassword,
      token,
      refreshToken,
    };
  } catch (error) {
    logger.error('Error in login service:', error);
    throw error;
  }
};

// Verify email
export const verifyEmail = async (token: string) => {
  try {
    // 1) Find user by verification token
    const user = await prisma.user.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpires: {
          gt: new Date(),
        },
      },
    });

    if (!user) {
      throw new Error('Invalid or expired verification token');
    }

    // 2) Update user
    await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpires: null,
        trustScore: {
          increment: Number(process.env.TRUST_SCORE_EMAIL_VERIFIED) || 20,
        },
      },
    });

    // 3) Log trust score change
    await prisma.trustScoreHistory.create({
      data: {
        userId: user.id,
        score: Number(process.env.TRUST_SCORE_EMAIL_VERIFIED) || 20,
        reason: 'email_verified',
      },
    });

    return { success: true, message: 'Email verified successfully' };
  } catch (error) {
    logger.error('Error in verifyEmail service:', error);
    throw error;
  }
};

// Forgot password
export const forgotPassword = async (email: string) => {
  try {
    // 1) Get user by email
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't reveal that the user doesn't exist
      return { success: true, message: 'If an account exists, a password reset link has been sent' };
    }

    // 2) Generate reset token
    const resetToken = uuidv4();
    const resetExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // 3) Save reset token to user
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpires,
      },
    });

    // 4) Send reset email
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    
    await sendEmail({
      to: user.email,
      subject: 'Your password reset token (valid for 10 minutes)',
      html: `Forgot your password? Submit a PATCH request with your new password to: ${resetUrl}
      <br>If you didn't forget your password, please ignore this email.`,
    });

    return { success: true, message: 'Password reset email sent' };
  } catch (error) {
    logger.error('Error in forgotPassword service:', error);
    throw error;
  }
};

// Reset password
export const resetPassword = async (token: string, newPassword: string) => {
  try {
    // 1) Find user by reset token and check if it's not expired
    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpires: {
          gt: new Date(),
        },
      },
    });

    if (!user) {
      throw new Error('Invalid or expired password reset token');
    }

    // 2) Hash the new password
    const hashedPassword = await hashPassword(newPassword);

    // 3) Update user password and clear reset token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    // 4) Log the user in, send JWT
    const authToken = signToken(user.id);
    const refreshToken = generateRefreshToken();

    return {
      success: true,
      message: 'Password reset successful',
      token: authToken,
      refreshToken,
    };
  } catch (error) {
    logger.error('Error in resetPassword service:', error);
    throw error;
  }
};

// Update password
export const updatePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string
) => {
  try {
    // 1) Get user
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        password: true,
      },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // 2) Check if current password is correct
    if (!(await comparePasswords(currentPassword, user.password))) {
      throw new Error('Your current password is incorrect');
    }

    // 3) Update password
    const hashedPassword = await hashPassword(newPassword);
    
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
      },
    });

    // 4) Log user in, send new JWT
    const token = signToken(user.id);
    const refreshToken = generateRefreshToken();

    return {
      success: true,
      message: 'Password updated successfully',
      token,
      refreshToken,
    };
  } catch (error) {
    logger.error('Error in updatePassword service:', error);
    throw error;
  }
};
