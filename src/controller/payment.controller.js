import Payment from '../models/payment.model.js';
import Order from '../models/order.model.js';
import redisClient from '../config/redis.js';

const normalizePaymentForUI = (paymentDoc) => {
  const payment = paymentDoc?.toObject ? paymentDoc.toObject() : paymentDoc;
  const order = payment?.order;
  const fishType = order?.fishName || order?.fishSpecies || '-';
  const qtyKg = order?.qtyKg ?? order?.quantity ?? 0;

  return {
    ...payment,
    fish: fishType,
    orderId: order?.orderNumber || order?._id || payment?.order,
    fishName: fishType,
    fishType,
    qty: qtyKg,
    quantity: qtyKg,
    qtyKg,
    buyerName: payment?.buyer?.name || payment?.buyer?.businessName || '-',
  };
};

/**
 * GET /api/payments                 [Admin]
 * Query: status (Paid | Pending), period (week | month)
 */
export const getPayments = async (req, res, next) => {
  try {
    const { status, period } = req.query;
    const cacheKey = `payments:v2:${JSON.stringify({ status, period })}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', count: JSON.parse(cached).length, data: JSON.parse(cached) });
    }

    const filter = {};

    if (status) filter.status = status;
    if (period === 'week') {
      const d = new Date(); 
      d.setDate(d.getDate() - 7);
      filter.createdAt = { $gte: d };
    }
    if (period === 'month') {
      const d = new Date(); 
      d.setDate(1);
      filter.createdAt = { $gte: d };
    }

    const payments = await Payment.find(filter)
      .populate({ path: 'order', select: 'orderNumber fishName fishSpecies qtyKg quantity totalAmount status createdAt' })
      .populate({ path: 'buyer', select: 'name businessName email phone' })
      .sort({ createdAt: -1 });

    const normalizedPayments = payments.map(normalizePaymentForUI);

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(normalizedPayments));

    res.json({ success: true, source: 'db', count: normalizedPayments.length, data: normalizedPayments });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/payments/summary         [Admin]
 * Collected / Pending / Total billed totals
 */
export const getPaymentSummary = async (req, res, next) => {
  try {
    const cacheKey = 'payments:summary';

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const [paid, pending] = await Promise.all([
      Payment.aggregate([{ $match: { status: 'Paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.aggregate([{ $match: { status: 'Pending' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    ]);
    
    const collected = paid[0]?.total || 0;
    const due = pending[0]?.total || 0;
    
    const data = { 
      collected, 
      pending: due, 
      totalBilled: collected + due 
    };

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) { 
    next(err); 
  }
};

/**
 * PATCH /api/payments/:id/mark-paid  [Admin]
 * "Mark Paid" button on Payments page
 */
export const markPaid = async (req, res, next) => {
  try {
    const { method, transactionId } = req.body ?? {};
    const payment = await Payment.findById(req.params.id);
    
    if (!payment) { 
      res.status(404); 
      throw new Error('Payment record not found'); 
    }
    if (payment.status === 'Paid') { 
      res.status(400); 
      throw new Error('Already marked as paid'); 
    }

    // Invalidate payment caches
    await redisClient.del('payments:*');
    await redisClient.del('payments:summary');
    await redisClient.del('analytics:dashboard:stats');

    payment.status = 'Paid';
    payment.method = method || 'Cash';
    payment.transactionId = transactionId;
    payment.paidAt = new Date();
    await payment.save();

    // Keep order paymentStatus in sync
    await Order.findByIdAndUpdate(payment.order, { paymentStatus: 'Paid' });

    res.json({ success: true, data: payment });
  } catch (err) { 
    next(err); 
  }
};