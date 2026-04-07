import express from 'express';
import {
  getAllBuyers,
  getBuyerById,
  createBuyer,
  updateBuyer,
  toggleBuyerStatus,
} from '../controller/buyer.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

/**
 * All buyer-management routes are Admin-only
 */

// GET  /api/buyers
router.get('/', protect, adminOnly, getAllBuyers);

// GET  /api/buyers/:id
router.get('/:id', protect, adminOnly, getBuyerById);

// POST /api/buyers
router.post('/', protect, adminOnly, createBuyer);

// PUT  /api/buyers/:id
router.put('/:id', protect, adminOnly, updateBuyer);

// PATCH /api/buyers/:id/toggle-status
router.patch('/:id/toggle-status', protect, adminOnly, toggleBuyerStatus);

export default router;