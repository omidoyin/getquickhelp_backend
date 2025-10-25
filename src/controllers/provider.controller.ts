import { Request, Response } from 'express';
import { providerService } from '../services/provider.service';
import { uploadToS3 } from '../utils/s3';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export const providerController = {
  // Create or update provider profile
  upsertProfile: async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        bio,
        profession,
        skills,
        experience,
        hourlyRate,
        isAvailable,
        address,
        locationLat,
        locationLng,
      } = req.body;

      // Convert skills from string to array if it's a string
      const skillsArray = Array.isArray(skills) 
        ? skills 
        : typeof skills === 'string' 
          ? skills.split(',').map(skill => skill.trim())
          : [];

      const provider = await providerService.upsertProviderProfile(req.user!.id, {
        bio,
        profession,
        skills: skillsArray,
        experience: parseInt(experience, 10) || 0,
        hourlyRate: hourlyRate ? parseFloat(hourlyRate) : null,
        isAvailable: isAvailable === 'true' || isAvailable === true,
        address,
        locationLat: locationLat ? parseFloat(locationLat) : null,
        locationLng: locationLng ? parseFloat(locationLng) : null,
      });

      res.json(provider);
    } catch (error) {
      console.error('Error updating provider profile:', error);
      res.status(500).json({ message: 'Error updating provider profile' });
    }
  },

  // Get provider profile
  getProfile: async (req: Request, res: Response) => {
    try {
      const userId = req.params.userId || (req as any).user?.id;
      if (!userId) {
        return res.status(400).json({ message: 'User ID is required' });
      }

      const provider = await providerService.getProviderProfile(userId);
      if (!provider) {
        return res.status(404).json({ message: 'Provider profile not found' });
      }

      res.json(provider);
    } catch (error) {
      console.error('Error fetching provider profile:', error);
      res.status(500).json({ message: 'Error fetching provider profile' });
    }
  },

  // Upload verification documents
  uploadDocuments: async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
        return res.status(400).json({ message: 'No files uploaded' });
      }

      // Get provider profile to ensure the user is a provider
      const provider = await providerService.getProviderProfile(req.user!.id);
      if (!provider) {
        return res.status(400).json({ message: 'Provider profile not found' });
      }

      const updatedProvider = await providerService.uploadVerificationDocument(
        provider.id,
        req.files as Express.Multer.File[]
      );

      res.json(updatedProvider);
    } catch (error) {
      console.error('Error uploading verification documents:', error);
      res.status(500).json({ message: 'Error uploading verification documents' });
    }
  },

  // Search providers
  search: async (req: Request, res: Response) => {
    try {
      const {
        query,
        category,
        minRating,
        maxDistance,
        lat,
        lng,
        page = '1',
        limit = '10',
      } = req.query;

      const providers = await providerService.searchProviders({
        query: query as string,
        category: category as string,
        minRating: minRating ? parseFloat(minRating as string) : undefined,
        maxDistance: maxDistance ? parseFloat(maxDistance as string) : undefined,
        userLat: lat ? parseFloat(lat as string) : undefined,
        userLng: lng ? parseFloat(lng as string) : undefined,
        page: parseInt(page as string, 10),
        limit: parseInt(limit as string, 10),
      });

      res.json(providers);
    } catch (error) {
      console.error('Error searching providers:', error);
      res.status(500).json({ message: 'Error searching providers' });
    }
  },

  // Get provider services
  getServices: async (req: Request, res: Response) => {
    try {
      const providerId = req.params.providerId;
      if (!providerId) {
        return res.status(400).json({ message: 'Provider ID is required' });
      }

      // Get provider profile to include services
      const provider = await providerService.getProviderProfile(providerId);
      if (!provider) {
        return res.status(404).json({ message: 'Provider not found' });
      }

      res.json(provider.services || []);
    } catch (error) {
      console.error('Error fetching provider services:', error);
      res.status(500).json({ message: 'Error fetching provider services' });
    }
  },
};
