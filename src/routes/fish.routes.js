import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import {
  getAllFish,
  getFishById,
  createFish,
  updateFish,
  toggleStock,
  deleteFish,
} from '../controller/fish.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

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

const uploadFishImage = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'imageUrl', maxCount: 1 },
  { name: 'photo', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);



// GET  /api/fish
router.get('/', getAllFish);

// GET  /api/fish/:id
router.get('/:id', getFishById);


// POST /api/fish
router.post('/', protect, adminOnly, uploadFishImage, createFish);

// PUT  /api/fish/:id
router.put('/:id', protect, adminOnly, uploadFishImage, updateFish);

// PATCH /api/fish/:id/toggle-stock
router.patch('/:id/toggle-stock', protect, adminOnly, toggleStock);

// DELETE /api/fish/:id (soft delete)
router.delete('/:id', protect, adminOnly, deleteFish);

export default router;