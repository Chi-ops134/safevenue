import multer from 'multer';
import { config } from '../lib/config.js';
import { ALLOWED_IMAGE_TYPES } from '../lib/storage.js';
import { badRequest } from '../lib/errors.js';

// Files are held in memory and then handed to the storage driver (local disk now, cloud later).
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 6 },
  fileFilter(req, file, cb) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(badRequest('Only JPG, PNG or WEBP images are allowed.'));
    }
    cb(null, true);
  },
});
