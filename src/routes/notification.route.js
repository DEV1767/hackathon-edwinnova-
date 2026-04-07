import express from 'express';
import { 
  getNotifications, 
  markAllRead 
} from '../controller/notification.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

/**
 * GET  /api/notifications
 * Admin bell-icon notification panel
 */
router.get('/', protect, adminOnly, getNotifications);

/**
 * PATCH /api/notifications/mark-read
 * Mark all notifications for the user as read
 */
router.patch('/mark-read', protect, adminOnly, markAllRead);

export default router;