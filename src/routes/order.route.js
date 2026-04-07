import express from 'express';
import {
  getOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  getOrdersSummary,
} from '../controller/order.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

/**
 * GET  /api/orders/summary
 * Admin-only: Dashboard stat cards (total, pending, etc.)
 */
router.get('/summary', protect, adminOnly, getOrdersSummary);

/**
 * GET  /api/orders
 * Admin: View all orders | Buyer: View only their own orders
 */
router.get('/', protect, getOrders);

/**
 * GET  /api/orders/:id
 * Authorized: Admin or the specific buyer who placed the order
 */
router.get('/:id', protect, getOrderById);

/**
 * POST /api/orders
 * Authorized: Buyer places a new order
 */
router.post('/', protect, createOrder);

/**
 * PATCH /api/orders/:id/status
 * Admin-only: Confirm, Reject, or mark as Delivered
 */
router.patch('/:id/status', protect, adminOnly, updateOrderStatus);

export default router;