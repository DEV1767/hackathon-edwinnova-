import User from '../models/user.model.js';
import Order from '../models/order.model.js';
import redisClient from '../config/redis.js';

/**
 * GET /api/buyers                   [Admin]
 * All registered buyers with order stats
 */
export const getAllBuyers = async (req, res, next) => {
  try {
    const { search, type, status } = req.query;
    const cacheKey = `buyers:list:${JSON.stringify({ search, type, status })}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', count: JSON.parse(cached).length, data: JSON.parse(cached) });
    }

    const filter = { role: 'Buyer' };

    if (type) filter.businessType = type;
    if (status === 'active') filter.isActive = true;
    if (status === 'inactive') filter.isActive = false;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { businessName: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
      ];
    }

    const buyers = await User.find(filter).sort({ createdAt: -1 });

    // Attach order stats
    const buyersWithStats = await Promise.all(
      buyers.map(async (b) => {
        const orders = await Order.find({ buyer: b._id });
        const totalSpent = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
        return {
          ...b.toObject(),
          totalOrders: orders.length,
          totalSpent,
        };
      })
    );

    // Cache for 10 minutes
    await redisClient.setEx(cacheKey, 600, JSON.stringify(buyersWithStats));

    res.json({ success: true, source: 'db', count: buyers.length, data: buyersWithStats });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/buyers/:id                [Admin]
 */
export const getBuyerById = async (req, res, next) => {
  try {
    const cacheKey = `buyer:${req.params.id}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const buyer = await User.findOne({ _id: req.params.id, role: 'Buyer' });
    if (!buyer) {
      res.status(404);
      throw new Error('Buyer not found');
    }

    const orders = await Order.find({ buyer: buyer._id })
      .populate('fish', 'name')
      .sort({ createdAt: -1 });

    const data = { ...buyer.toObject(), orders };

    // Cache for 10 minutes
    await redisClient.setEx(cacheKey, 600, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyers                  [Admin]
 * Manually add a buyer
 */
export const createBuyer = async (req, res, next) => {
  try {
    const { name, email, phone, businessName, businessType, location } = req.body;

    const exists = await User.findOne({ email });
    if (exists) {
      res.status(400);
      throw new Error('Email already registered');
    }

    const tempPassword = Math.random().toString(36).slice(-8); 
    const buyer = await User.create({
      name,
      email,
      password: tempPassword,
      phone,
      businessName,
      businessType,
      location,
      role: 'Buyer',
    });

    // Invalidate buyer list cache
    await redisClient.del('buyers:list:*');

    res.status(201).json({
      success: true,
      message: 'Buyer created. Temporary password generated.',
      data: buyer,
      tempPassword, // remove in production
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /api/buyers/:id                [Admin]
 * Edit buyer profile
 */
export const updateBuyer = async (req, res, next) => {
  try {
    const buyer = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Buyer' },
      req.body,
      { new: true, runValidators: true }
    );
    if (!buyer) {
      res.status(404);
      throw new Error('Buyer not found');
    }
    res.json({ success: true, data: buyer });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/buyers/:id/toggle-status  [Admin]
 * Activate / Deactivate buyer account
 */
export const toggleBuyerStatus = async (req, res, next) => {
  try {
    const buyer = await User.findOne({ _id: req.params.id, role: 'Buyer' });
    if (!buyer) {
      res.status(404);
      throw new Error('Buyer not found');
    }
    buyer.isActive = !buyer.isActive;
    await buyer.save({ validateBeforeSave: false });
    res.json({ success: true, isActive: buyer.isActive });
  } catch (err) {
    next(err);
  }
};