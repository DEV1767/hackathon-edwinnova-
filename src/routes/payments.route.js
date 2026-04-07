import express from 'express';
import { 
  getPayments, 
  getPaymentSummary, 
  markPaid 
} from '../controller/payment.controller.js';
import { authmiddleware, authorized } from '../middleware/auth.middleware.js';

const protect = authmiddleware;
const adminOnly = authorized('Admin');

const router = express.Router();


router.get('/summary', protect, adminOnly, getPaymentSummary);

/**
 * GET  /api/payments
 * Admin: View all payment records with filters
 */
router.get('/', protect, adminOnly, getPayments);

/**
 * PATCH /api/payments/:id/mark-paid
 * Admin: Manually mark an order as paid (Cash/UPI/Bank)
 */
router.patch('/:id/mark-paid', protect, adminOnly, markPaid);

export default router;