import { Router } from 'express';
import authController from '../controllers/auth.controller';
import { 
  validateSignup, 
  validateLogin, 
  validateForgotPassword, 
  validateResetPassword, 
  validateUpdatePassword,
  validateEmailVerification,
  handleValidationErrors
} from '../middleware/validation.middleware';
import { protect } from '../middleware/auth.middleware';

const router = Router();

// Public routes
router.post(
  '/signup',
  validateSignup,
  handleValidationErrors,
  authController.signup
);

router.post(
  '/login',
  validateLogin,
  handleValidationErrors,
  authController.login
);

router.get(
  '/verify-email/:token',
  validateEmailVerification,
  handleValidationErrors,
  authController.verifyEmailToken
);

router.post(
  '/forgot-password',
  validateForgotPassword,
  handleValidationErrors,
  authController.forgotPasswordRequest
);

router.post(
  '/reset-password/:token',
  validateResetPassword,
  handleValidationErrors,
  authController.resetPasswordWithToken
);

// Protected routes (require authentication)
router.use(protect);

router.patch(
  '/update-password',
  validateUpdatePassword,
  handleValidationErrors,
  authController.updateUserPassword
);

router.post(
  '/resend-verification',
  authController.resendVerificationEmail
);

export default router;
