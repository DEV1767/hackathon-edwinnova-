import express from 'express';
import {
  getUpcomingFish,
  createUpcomingFish,
  updateUpcomingFish,
  moveToAvailable,
  deleteUpcomingFish,
} from '../controller/upcomming.fish.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

/**
 * All upcoming fish routes are Admin-only
 */

// GET  /api/upcoming-fish
router.get('/', protect, adminOnly, getUpcomingFish);

// POST /api/upcoming-fish
router.post('/', protect, adminOnly, createUpcomingFish);

// PUT  /api/upcoming-fish/:id
router.put('/:id', protect, adminOnly, updateUpcomingFish);

// POST /api/upcoming-fish/:id/move-to-available
// Trigger: Logic to create a Fish record and mark this as 'arrived'
router.post('/:id/move-to-available', protect, adminOnly, moveToAvailable);

// DELETE /api/upcoming-fish/:id
router.delete('/:id', protect, adminOnly, deleteUpcomingFish);

export default router;