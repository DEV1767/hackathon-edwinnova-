import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const router = express.Router();

const uploadDir = path.join(process.cwd(), 'uploads', 'fish');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype && file.mimetype.startsWith('image/')) {
    return cb(null, true);
  }
  cb(new Error('Only image files are allowed'));
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter,
});

const protect = authmiddleware;
const adminOnly = authorized('Admin');

router.post('/fish-image', protect, adminOnly, upload.single('image'), (req, res) => {
  return (async () => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Image file is required' });
    }

    if (!isCloudinaryConfigured) {
      const imageUrl = `/uploads/fish/${req.file.filename}`;
      return res.status(201).json({ success: true, imageUrl, fileId: req.file.filename });
    }

    try {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'fishmandi/fish',
        resource_type: 'image',
      });

      return res.status(201).json({
        success: true,
        imageUrl: result.secure_url,
        fileId: result.public_id,
      });
    } finally {
      if (req.file.path && fs.existsSync(req.file.path)) {
        await fs.promises.unlink(req.file.path);
      }
    }
  })().catch((err) => {
    return res.status(500).json({ success: false, message: err.message || 'Image upload failed' });
  });
});

router.delete('/fish-image/:fileId', protect, adminOnly, async (req, res, next) => {
  try {
    if (isCloudinaryConfigured) {
      const result = await cloudinary.uploader.destroy(req.params.fileId, { resource_type: 'image' });
      if (result.result === 'ok' || result.result === 'not found') {
        return res.json({ success: true, message: 'File deleted successfully' });
      }
      return res.status(400).json({ success: false, message: 'Cloudinary delete failed' });
    }

    const fileId = path.basename(req.params.fileId);
    const absolutePath = path.join(uploadDir, fileId);

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    await fs.promises.unlink(absolutePath);
    return res.json({ success: true, message: 'File deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

export default router;