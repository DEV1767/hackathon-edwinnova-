import Order from '../models/order.model.js';
import Payment from '../models/payment.model.js';
import User from '../models/user.model.js';
import Fish from '../models/fish.model.js';
import redisClient from '../config/redis.js';

/**
 * GET /api/analytics/dashboard      [Admin]
 * All KPIs for the Analytics page + Dashboard stat cards
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const cacheKey = 'analytics:dashboard:stats';

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const startOfMonth = new Date(); 
    startOfMonth.setDate(1); 
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      totalRevenue,
      totalOrders,
      activeBuyers,
      pendingOrders,
    ] = await Promise.all([
      Payment.aggregate([{ $match: { status: 'Paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Order.countDocuments(),
      User.countDocuments({ role: 'Buyer', isActive: true }),
      Order.countDocuments({ status: 'Pending' }),
    ]);

    const data = {
      totalRevenue: totalRevenue[0]?.total || 0,
      totalOrders,
      activeBuyers,
      pendingOrders,
    };

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/analytics/revenue?period=daily|weekly|monthly  [Admin]
 * Chart data for Revenue Overview
 */
export const getRevenueChart = async (req, res, next) => {
  try {
    const period = req.query.period || 'daily';
    const cacheKey = `analytics:revenue:${period}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const days = period === 'weekly' ? 84 : 30;
    const from = new Date(); 
    from.setDate(from.getDate() - days);

    const groupFormat = period === 'weekly'
      ? { $dateToString: { format: '%Y-W%V', date: '$paidAt' } }
      : { $dateToString: { format: '%b %d',  date: '$paidAt' } };

    const data = await Payment.aggregate([
      { $match: { status: 'Paid', paidAt: { $gte: from } } },
      { $group: { _id: groupFormat, total: { $sum: '$amount' } } },
      { $sort: { _id: 1 } },
    ]);

    // Cache for 10 minutes
    await redisClient.setEx(cacheKey, 600, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/analytics/top-fish       [Admin]
 * Most sold fish by kg
 */
export const getTopFish = async (req, res, next) => {
  try {
    const cacheKey = 'analytics:top:fish';

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const data = await Order.aggregate([
      { $match: { status: 'Delivered' } },
      { $group: { _id: '$fishName', totalKg: { $sum: '$qtyKg' }, totalRevenue: { $sum: '$totalAmount' } } },
      { $sort: { totalKg: -1 } },
      { $limit: 5 },
    ]);

    // Cache for 15 minutes
    await redisClient.setEx(cacheKey, 900, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/analytics/top-buyers     [Admin]
 * Top buyers by total spend
 */
export const getTopBuyers = async (req, res, next) => {
  try {
    const data = await Order.aggregate([
      { $match: { status: 'Delivered' } },
      { $group: { _id: '$buyer', totalSpent: { $sum: '$totalAmount' }, totalOrders: { $sum: 1 } } },
      { $sort: { totalSpent: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'buyerInfo' } },
      { $unwind: '$buyerInfo' },
      { $project: { name: '$buyerInfo.businessName', totalSpent: 1, totalOrders: 1 } },
    ]);
    res.json({ success: true, data });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/analytics/category-mix   [Admin]
 * Fish category breakdown (Saltwater / Freshwater / Premium) for pie chart
 */
export const getCategoryMix = async (req, res, next) => {
  try {
    const data = await Order.aggregate([
      { $match: { status: 'Delivered' } },
      { $lookup: { from: 'fish', localField: 'fish', foreignField: '_id', as: 'fishInfo' } },
      { $unwind: '$fishInfo' },
      { $group: { _id: '$fishInfo.category', totalKg: { $sum: '$qtyKg' } } },
    ]);
    res.json({ success: true, data });
  } catch (err) { 
    next(err); 
  }
};