import nodemailer from 'nodemailer';
import { logger } from '../utils/logger';

// Create a transporter object using the default SMTP transport
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USERNAME,
    pass: process.env.SMTP_PASSWORD,
  },
});

// Verify connection configuration
transporter.verify((error) => {
  if (error) {
    logger.error('Error with email configuration:', error);
  } else {
    logger.info('Server is ready to take our messages');
  }
});

type SendEmailOptions = {
  to: string;
  subject: string;
  text?: string;
  html: string;
  from?: string;
};

/**
 * Send an email
 * @param options Email options
 * @returns Promise with the result of the email sending
 */
export const sendEmail = async (options: SendEmailOptions) => {
  try {
    const mailOptions = {
      from: options.from || `"GetQuickHelp" <${process.env.SMTP_FROM || process.env.SMTP_USERNAME}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info(`Email sent: ${info.messageId}`);
    return info;
  } catch (error) {
    logger.error('Error sending email:', error);
    throw new Error('Failed to send email');
  }
};

/**
 * Send verification email
 * @param to Email address to send to
 * @param token Verification token
 * @returns Promise with the result of the email sending
 */
export const sendVerificationEmail = async (to: string, token: string) => {
  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;
  
  const subject = 'Verify your email address';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2>Welcome to GetQuickHelp!</h2>
      <p>Thank you for signing up. Please verify your email address by clicking the button below:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${verificationUrl}" 
           style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
          Verify Email Address
        </a>
      </div>
      <p>Or copy and paste this link into your browser:</p>
      <p><a href="${verificationUrl}">${verificationUrl}</a></p>
      <p>If you didn't create an account, you can safely ignore this email.</p>
      <p>Best regards,<br>The GetQuickHelp Team</p>
    </div>
  `;

  return sendEmail({ to, subject, html });
};

/**
 * Send password reset email
 * @param to Email address to send to
 * @param token Reset token
 * @returns Promise with the result of the email sending
 */
export const sendPasswordResetEmail = async (to: string, token: string) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
  
  const subject = 'Reset your password';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2>Reset Your Password</h2>
      <p>You requested a password reset. Click the button below to set a new password:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" 
           style="background-color: #2196F3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
          Reset Password
        </a>
      </div>
      <p>Or copy and paste this link into your browser:</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>This link will expire in 10 minutes.</p>
      <p>If you didn't request a password reset, please ignore this email.</p>
      <p>Best regards,<br>The GetQuickHelp Team</p>
    </div>
  `;

  return sendEmail({ to, subject, html });
};

/**
 * Send a generic notification email
 * @param to Email address to send to
 * @param title Email subject/title
 * @param message Email content
 * @returns Promise with the result of the email sending
 */
export const sendNotificationEmail = async (to: string, title: string, message: string) => {
  const subject = title;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2>${title}</h2>
      <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border-radius: 4px;">
        ${message}
      </div>
      <p>Best regards,<br>The GetQuickHelp Team</p>
    </div>
  `;

  return sendEmail({ to, subject, html });
};

export default {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendNotificationEmail,
};
