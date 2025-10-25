import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '..';
import { ApiError } from './error.middleware';

declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

export const protect = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // 1) Get token from header
    let token;
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return next(
        new ApiError(
          StatusCodes.UNAUTHORIZED,
          'You are not logged in! Please log in to get access.'
        )
      );
    }

    // 2) Verify token
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

    // 3) Check if user still exists
    const currentUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isEmailVerified: true,
        isActive: true,
      },
    });

    if (!currentUser) {
      return next(
        new ApiError(
          StatusCodes.UNAUTHORIZED,
          'The user belonging to this token no longer exists.'
        )
      );
    }

    // 4) Check if user changed password after the token was issued
    if (decoded.iat < currentUser.passwordChangedAt / 1000) {
      return next(
        new ApiError(
          StatusCodes.UNAUTHORIZED,
          'User recently changed password! Please log in again.'
        )
      );
    }

    // 5) Grant access to protected route
    req.user = currentUser;
    next();
  } catch (error) {
    next(error);
  }
};

export const restrictTo = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(req.user.role)) {
      return next(
        new ApiError(
          StatusCodes.FORBIDDEN,
          'You do not have permission to perform this action'
        )
      );
    }
    next();
  };
};

export const isEmailVerified = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user.isEmailVerified) {
    return next(
      new ApiError(
        StatusCodes.FORBIDDEN,
        'Please verify your email address to continue.'
      )
    );
  }
  next();
};

export const isActive = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user.isActive) {
    return next(
      new ApiError(
        StatusCodes.FORBIDDEN,
        'Your account has been deactivated. Please contact support.'
      )
    );
  }
  next();
};
