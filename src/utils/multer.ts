import multer from 'multer';
import { Request } from 'express';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

// Configure storage
const storage = multer.memoryStorage();

// File filter to only allow certain file types
const fileFilter = (
  req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  // Allowed file types
  const filetypes = /jpeg|jpg|png|gif|pdf|doc|docx|mp4|mov|avi|mp3|wav/;
  
  // Check file extension
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
  
  // Check MIME type
  const mimetype = filetypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Error: Invalid file type. Only images, documents, audio and video files are allowed.'));
  }
};

// Initialize upload
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  },
});

// Generate unique filename
const generateUniqueFilename = (originalname: string): string => {
  const ext = path.extname(originalname);
  return `${uuidv4()}${ext}`;
};

export { upload, generateUniqueFilename };
