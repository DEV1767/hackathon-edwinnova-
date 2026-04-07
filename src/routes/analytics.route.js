import express from 'express';
import {
  getDashboardStats,
  getRevenueChart,
  getTopFish,
  getTopBuyers,
  getCategoryMix,
} from '../controller/analytics.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

// GET /api/analytics/dashboard
router.get('/dashboard', protect, adminOnly, getDashboardStats);

// GET /api/analytics/revenue?period=daily|weekly
router.get('/revenue', protect, adminOnly, getRevenueChart);

// GET /api/analytics/top-fish
router.get('/top-fish', protect, adminOnly, getTopFish);

// GET /api/analytics/top-buyers
router.get('/top-buyers', protect, adminOnly, getTopBuyers);

// GET /api/analytics/category-mix
router.get('/category-mix', protect, adminOnly, getCategoryMix);

export default router;