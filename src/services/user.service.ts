import { PrismaClient, User, UserRole } from '@prisma/client';
import { hash } from 'bcrypt';
import { uploadToS3 } from '../utils/s3';

const prisma = new PrismaClient();

interface UpdateUserData {
  firstName?: string;
  lastName?: string;
  phone?: string;
  avatar?: string;
  role?: UserRole;
}

export const userService = {
  // Get user by ID
  async getUserById(id: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { id },
      include: {
        providerProfile: true,
      },
    });
  },

  // Update user profile
  async updateUser(id: string, data: UpdateUserData): Promise<User> {
    return prisma.user.update({
      where: { id },
      data,
    });
  },

  // Update user password
  async updatePassword(id: string, newPassword: string): Promise<User> {
    const hashedPassword = await hash(newPassword, 10);
    return prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });
  },

  // Upload profile picture
  async uploadProfilePicture(userId: string, file: Express.Multer.File): Promise<string> {
    const key = `users/${userId}/profile/${Date.now()}-${file.originalname}`;
    const result = await uploadToS3(file.buffer, key, file.mimetype);
    
    await prisma.user.update({
      where: { id: userId },
      data: { avatar: result.Location },
    });
    
    return result.Location;
  },

  // Delete user account
  async deleteUser(id: string): Promise<User> {
    return prisma.user.delete({
      where: { id },
    });
  },

  // Get user's booking history
  async getUserBookings(userId: string) {
    return prisma.booking.findMany({
      where: {
        OR: [
          { userId },
          { providerId: userId },
        ],
      },
      include: {
        service: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
        provider: {
          select: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true,
              },
            },
          },
        },
      },
      orderBy: {
        scheduledDate: 'desc',
      },
    });
  },
};
