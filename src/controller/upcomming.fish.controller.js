import Order from '../models/order.model.js';
import Fish from '../models/fish.model.js';
import Payment from '../models/payment.model.js';
import Notification from '../models/notification.model.js';
import UpcomingFish from '../models/upcommingfish.model.js';

/**
 * GET /api/orders                   [Admin: all | Buyer: own]
 * Query: status, fish, search, page, limit
 */
export const getOrders = async (req, res, next) => {
  try {
    const { status, fish, search, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (req.user.role !== 'Admin') filter.buyer = req.user._id;
    if (status) filter.status = status;
    if (fish)   filter.fish   = fish;
    if (search) filter.orderId = { $regex: search, $options: 'i' };

    const total  = await Order.countDocuments(filter);
    const orders = await Order.find(filter)
      .populate('buyer', 'name email phone businessName location')
      .populate('fish',  'name emoji pricePerKg category')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({ success: true, total, page: Number(page), data: orders });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/orders/:id
 */
export const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('buyer', 'name email phone businessName location')
      .populate('fish',  'name emoji pricePerKg');

    if (!order) { 
      res.status(404); 
      throw new Error('Order not found'); 
    }

    // Buyers can only see their own orders
    if (req.user.role !== 'Admin' && String(order.buyer._id) !== String(req.user._id)) {
      res.status(403); 
      throw new Error('Not authorised');
    }
    res.json({ success: true, data: order });
  } catch (err) { 
    next(err); 
  }
};

/**
 * POST /api/orders                  [Buyer]
 * Place a new order
 */
export const createOrder = async (req, res, next) => {
  try {
    const { fishId, qtyKg, notes } = req.body;

    const fish = await Fish.findById(fishId);
    if (!fish || !fish.isActive) { 
      res.status(404); 
      throw new Error('Fish not available'); 
    }
    if (!fish.inStock || fish.availableQty < qtyKg) {
      res.status(400); 
      throw new Error('Insufficient stock');
    }

    const order = await Order.create({
      buyer:      req.user._id,
      fish:       fish._id,
      fishName:   fish.name,
      pricePerKg: fish.pricePerKg,
      qtyKg,
      notes,
    });

    // Deduct stock
    fish.availableQty -= qtyKg;
    await fish.save();

    // Create a pending payment record
    await Payment.create({ order: order._id, buyer: req.user._id, amount: order.totalAmount });

    // Notify admin
    await Notification.create({
      type:     'new_order',
      message:  `New order from ${req.user.businessName || req.user.name} — ${qtyKg}kg ${fish.name}`,
      refModel: 'Order',
      refId:    order._id,
    });

    res.status(201).json({ success: true, data: order });
  } catch (err) { 
    next(err); 
  }
};

/**
 * PATCH /api/orders/:id/status      [Admin]
 * Confirm / Reject / Deliver
 */
export const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, rejectionReason } = req.body;
    const allowed = ['Confirmed', 'Delivered', 'Rejected'];
    if (!allowed.includes(status)) {
      res.status(400); 
      throw new Error('Invalid status');
    }

    const order = await Order.findById(req.params.id);
    if (!order) { 
      res.status(404); 
      throw new Error('Order not found'); 
    }

    order.status = status;
    if (status === 'Confirmed')  order.confirmedAt  = new Date();
    if (status === 'Delivered') { 
      order.deliveredAt = new Date(); 
      order.paymentStatus = 'Paid'; 
    }
    if (status === 'Rejected')  { 
      order.rejectedAt  = new Date(); 
      order.rejectionReason = rejectionReason; 
    }

    await order.save();

    // Update payment status when delivered
    if (status === 'Delivered') {
      await Payment.findOneAndUpdate({ order: order._id }, { status: 'Paid', paidAt: new Date() });
    }

    // Notify admin log
    await Notification.create({
      type:    status === 'Delivered' ? 'order_delivered' : 'order_rejected',
      message: `Order ${order.orderId} marked as ${status}`,
      refModel:'Order', 
      refId: order._id,
    });

    res.json({ success: true, data: order });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/orders/summary           [Admin]
 * Dashboard stat: total orders, pending count
 */
export const getOrdersSummary = async (req, res, next) => {
  try {
    const [total, pending, confirmed, delivered, rejected] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ status: 'Pending' }),
      Order.countDocuments({ status: 'Confirmed' }),
      Order.countDocuments({ status: 'Delivered' }),
      Order.countDocuments({ status: 'Rejected' }),
    ]);
    res.json({ success: true, data: { total, pending, confirmed, delivered, rejected } });
  } catch (err) { 
    next(err); 
  }
};

export const getUpcomingFish = async (req, res) => {
  try {
    const items = await UpcomingFish.find().sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch upcoming fish',
      error: error.message,
    });
  }
};

export const createUpcomingFish = async (req, res) => {
  try {
    const item = await UpcomingFish.create(req.body);

    return res.status(201).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to create upcoming fish',
      error: error.message,
    });
  }
};

export const updateUpcomingFish = async (req, res) => {
  try {
    const item = await UpcomingFish.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Upcoming fish not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to update upcoming fish',
      error: error.message,
    });
  }
};

export const moveToAvailable = async (req, res) => {
  try {
    const item = await UpcomingFish.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Upcoming fish not found',
      });
    }

    const fish = await Fish.create({
      name: item.name,
      emoji: item.emoji,
      category: req.body.category || 'Freshwater',
      pricePerKg: item.pricePerKg,
      availableQty: item.expectedQty,
      description: req.body.description || item.source || '',
      imageUrl: req.body.imageUrl,
      inStock: true,
      isActive: true,
    });

    item.status = 'arrived';
    item.movedToFishId = fish._id;
    await item.save();

    return res.status(200).json({
      success: true,
      message: 'Upcoming fish moved to available inventory',
      data: { upcomingFish: item, fish },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to move upcoming fish',
      error: error.message,
    });
  }
};

export const deleteUpcomingFish = async (req, res) => {
  try {
    const item = await UpcomingFish.findByIdAndDelete(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Upcoming fish not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Upcoming fish deleted successfully',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to delete upcoming fish',
      error: error.message,
    });
  }
};