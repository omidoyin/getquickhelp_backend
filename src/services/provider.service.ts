import { Prisma, PrismaClient } from '@prisma/client';
import { uploadToS3 } from '../utils/s3';

const prisma = new PrismaClient();

export const providerService = {
  // Create or update provider profile
  async upsertProviderProfile(
    userId: string,
    data: Prisma.ProviderProfileCreateInput
  ) {
    return prisma.providerProfile.upsert({
      where: { userId },
      update: data,
      create: {
        ...data,
        user: { connect: { id: userId } },
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        services: true,
      },
    });
  },

  // Get provider profile by user ID
  async getProviderProfile(userId: string) {
    return prisma.providerProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            avatar: true,
            trustScore: true,
          },
        },
        services: true,
        reviews: {
          include: {
            reviewer: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });
  },

  // Upload verification documents
  async uploadVerificationDocument(
    providerId: string,
    files: Express.Multer.File[]
  ) {
    const uploadPromises = files.map(async (file) => {
      const key = `providers/${providerId}/verification/${Date.now()}-${file.originalname}`;
      const result = await uploadToS3(file.buffer, key, file.mimetype);
      return result.Location;
    });

    const documentUrls = await Promise.all(uploadPromises);

    const provider = await prisma.providerProfile.findUnique({
      where: { id: providerId },
    });

    const updatedDocuments = [
      ...(provider?.verificationDocuments || []),
      ...documentUrls,
    ];

    return prisma.providerProfile.update({
      where: { id: providerId },
      data: {
        verificationDocuments: updatedDocuments,
      },
    });
  },

  // Search providers
  async searchProviders(params: {
    query?: string;
    category?: string;
    minRating?: number;
    maxDistance?: number;
    userLat?: number;
    userLng?: number;
    page?: number;
    limit?: number;
  }) {
    const {
      query,
      category,
      minRating = 0,
      maxDistance = 50, // in kilometers
      userLat,
      userLng,
      page = 1,
      limit = 10,
    } = params;

    const skip = (page - 1) * limit;

    // Build the where clause
    const where: any = {
      isAvailable: true,
      rating: { gte: minRating },
    };

    if (query) {
      where.OR = [
        { user: { firstName: { contains: query, mode: 'insensitive' } } },
        { user: { lastName: { contains: query, mode: 'insensitive' } } },
        { bio: { contains: query, mode: 'insensitive' } },
        { profession: { contains: query, mode: 'insensitive' } },
        { skills: { has: query } },
      ];
    }

    if (category) {
      where.profession = category;
    }

    // If location is provided, we'll filter in memory after fetching
    // For production, consider using PostGIS for more efficient geospatial queries

    const providers = await prisma.providerProfile.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
            trustScore: true,
          },
        },
        services: true,
      },
      skip,
      take: limit,
      orderBy: {
        rating: 'desc',
      },
    });

    // Filter by distance if location is provided
    if (userLat && userLng) {
      const R = 6371; // Earth's radius in km
      const toRad = (x: number) => (x * Math.PI) / 180;

      return providers.filter((provider) => {
        if (!provider.locationLat || !provider.locationLng) return false;

        const dLat = toRad(provider.locationLat - userLat);
        const dLon = toRad(provider.locationLng - userLng);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(userLat)) *
            Math.cos(toRad(provider.locationLat)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distance = R * c; // Distance in km

        return distance <= maxDistance;
      });
    }

    return providers;
  },
};
