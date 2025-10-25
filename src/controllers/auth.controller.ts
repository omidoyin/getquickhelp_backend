import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { StatusCodes } from 'http-status-codes';
import { 
  signup as signupService, 
  login as loginService, 
  verifyEmail, 
  forgotPassword, 
  resetPassword, 
  updatePassword,
  generateEmailVerificationToken
} from '../services/auth.service';
import { sendVerificationEmail } from '../services/email.service';
import { logger } from '../utils/logger';
import { prisma } from '..';

type SignupRequest = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role?: 'USER' | 'PROVIDER';
  phone?: string;
};

type LoginRequest = {
  email: string;
  password: string;
};

type ResetPasswordRequest = {
  token: string;
  password: string;
};

type UpdatePasswordRequest = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

/**
 * @desc    Register a new user
 * @route   POST /api/auth/signup
 * @access  Public
 */
export const signup = async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { email, password, firstName, lastName, role, phone } = req.body as SignupRequest;

    const result = await signupService({
      email,
      password,
      firstName,
      lastName,
      role,
      phone,
    });

    // Don't send back the user's password
    const { password: _, ...userWithoutPassword } = result.user;

    res.status(StatusCodes.CREATED).json({
      status: 'success',
      data: {
        user: userWithoutPassword,
        token: result.token,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    logger.error('Error in signup controller:', error);
    throw error;
  }
};

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
export const login = async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { email, password } = req.body as LoginRequest;

    const result = await loginService({ email, password });

    // Don't send back the user's password
    const { password: _, ...userWithoutPassword } = result.user;

    res.status(StatusCodes.OK).json({
      status: 'success',
      data: {
        user: userWithoutPassword,
        token: result.token,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    logger.error('Error in login controller:', error);
    throw error;
  }
};

/**
 * @desc    Verify user's email
 * @route   GET /api/auth/verify-email/:token
 * @access  Public
 */
export const verifyEmailToken = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;

    if (!token) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Token is required',
      });
    }

    await verifyEmail(token);

    res.status(StatusCodes.OK).json({
      status: 'success',
      message: 'Email verified successfully',
    });
  } catch (error) {
    logger.error('Error in verifyEmailToken controller:', error);
    throw error;
  }
};

/**
 * @desc    Forgot password - send reset token to user's email
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPasswordRequest = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Email is required',
      });
    }

    await forgotPassword(email);

    res.status(StatusCodes.OK).json({
      status: 'success',
      message: 'If an account exists with this email, a password reset link has been sent',
    });
  } catch (error) {
    logger.error('Error in forgotPasswordRequest controller:', error);
    throw error;
  }
};

/**
 * @desc    Reset password with token from email
 * @route   POST /api/auth/reset-password/:token
 * @access  Public
 */
export const resetPasswordWithToken = async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { token } = req.params;
    const { password } = req.body as ResetPasswordRequest;

    if (!token) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Token is required',
      });
    }

    const result = await resetPassword(token, password);

    res.status(StatusCodes.OK).json({
      status: 'success',
      message: result.message,
      token: result.token,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    logger.error('Error in resetPasswordWithToken controller:', error);
    throw error;
  }
};

/**
 * @desc    Update current user's password
 * @route   PATCH /api/auth/update-password
 * @access  Private (requires authentication)
 */
export const updateUserPassword = async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Validation failed',
        errors: errors.array(),
      });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body as UpdatePasswordRequest;
    
    if (newPassword !== confirmPassword) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'New password and confirm password do not match',
      });
    }

    const result = await updatePassword(req.user.id, currentPassword, newPassword);

    res.status(StatusCodes.OK).json({
      status: 'success',
      message: result.message,
      token: result.token,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    logger.error('Error in updateUserPassword controller:', error);
    throw error;
  }
};

/**
 * @desc    Resend email verification
 * @route   POST /api/auth/resend-verification
 * @access  Private (requires authentication but not email verification)
 */
export const resendVerificationEmail = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        isEmailVerified: true,
        emailVerificationToken: true,
        emailVerificationExpires: true,
      },
    });

    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        status: 'error',
        message: 'User not found',
      });
    }

    if (user.isEmailVerified) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        status: 'error',
        message: 'Email is already verified',
      });
    }

    // Check if we need to generate a new token (if the old one is expired or doesn't exist)
    let token = user.emailVerificationToken;
    const now = new Date();
    const tokenExpired = user.emailVerificationExpires && user.emailVerificationExpires < now;

    if (!token || tokenExpired) {
      token = generateEmailVerificationToken();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
      
      await prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerificationToken: token,
          emailVerificationExpires: expiresAt,
        },
      });
    }

    // Send verification email
    await sendVerificationEmail(user.email, token);

    res.status(StatusCodes.OK).json({
      status: 'success',
      message: 'Verification email sent successfully',
    });
  } catch (error) {
    logger.error('Error in resendVerificationEmail controller:', error);
    throw error;
  }
};

// Export all auth controllers
export default {
  signup,
  login,
  verifyEmailToken,
  forgotPasswordRequest,
  resetPasswordWithToken,
  updateUserPassword,
  resendVerificationEmail,
};
