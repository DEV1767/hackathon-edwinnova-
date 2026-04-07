import express from 'express';
import { 
  getSettings, 
  updateSettings 
} from '../controller/settings.cotroller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();

/**
 * GET /api/settings
 * Admin: Fetch current profile settings (name, email, phone)
 */
router.get('/', protect, adminOnly, getSettings);

/**
 * PUT /api/settings
 * Admin: Update personal profile details
 */
router.put('/', protect, adminOnly, updateSettings);

export default router;