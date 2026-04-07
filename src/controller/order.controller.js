import Order from '../models/order.model.js';
import Fish from '../models/fish.model.js';
import Payment from '../models/payment.model.js';
import Notification from '../models/notification.model.js';
import redisClient from '../config/redis.js';
import mongoose from 'mongoose';

const normalizeOrderForUI = (orderDoc) => {
  const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc;
  const fishDetails = typeof order?.fish === 'object' ? order.fish : null;
  const fishType =
    order?.fish?.name ||
    order?.fishName ||
    order?.fishSpecies ||
    '-';

  const qtyKg =
    order?.qtyKg ??
    order?.quantity ??
    0;

  const buyerName =
    typeof order?.buyer === 'object'
      ? (order?.buyer?.name || order?.buyer?.businessName || '-')
      : order?.buyer;

  return {
    ...order,
    fishDetails,
    fish: fishType,
    orderId: order?.orderNumber || order?._id,
    fishName: fishType,
    fishType,
    qty: qtyKg,
    quantity: qtyKg,
    qtyKg,
    buyerName,
  };
};

/**
 * GET /api/orders                   [Admin: all | Buyer: own]
 * Query: status, fish, search, page, limit
 */
export const getOrders = async (req, res, next) => {
  try {
    const { status, fish, search, page = 1, limit = 20 } = req.query;
    const currentUserId = req.user.userId || req.user._id;
    const cacheKey = `orders:v2:${currentUserId}:${JSON.stringify({ status, fish, search, page, limit })}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      const { total, orders } = JSON.parse(cached);
      return res.json({ success: true, source: 'cache', total, page: Number(page), data: orders });
    }

    const filter = {};

    if (req.user.role !== 'Admin') filter.buyer = currentUserId;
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

    const normalizedOrders = orders.map(normalizeOrderForUI);

    // Cache for 3 minutes
    await redisClient.setEx(cacheKey, 180, JSON.stringify({ total, orders: normalizedOrders }));

    res.json({ success: true, source: 'db', total, page: Number(page), data: normalizedOrders });
  } catch (err) { 
    next(err); 
  }
};

/**
 * GET /api/orders/:id
 */
export const getOrderById = async (req, res, next) => {
  try {
    const currentUserId = req.user.userId || req.user._id;
    const cacheKey = `order:v2:${req.params.id}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const order = await Order.findById(req.params.id)
      .populate('buyer', 'name email phone businessName location')
      .populate('fish',  'name emoji pricePerKg');

    if (!order) { 
      res.status(404); 
      throw new Error('Order not found'); 
    }

    // Buyers can only see their own orders
    if (req.user.role !== 'Admin' && String(order.buyer._id) !== String(currentUserId)) {
      res.status(403); 
      throw new Error('Not authorised');
    }

    // Cache for 10 minutes
    const normalizedOrder = normalizeOrderForUI(order);
    await redisClient.setEx(cacheKey, 600, JSON.stringify(normalizedOrder));

    res.json({ success: true, source: 'db', data: normalizedOrder });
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
    const parseQtyValue = (value) => {
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value !== 'string') return NaN;

      const kgMatch = value.match(/(\d+(?:\.\d+)?)\s*kg/i);
      if (kgMatch) return Number(kgMatch[1]);

      return parseFloat(value.replace(/[^0-9.]/g, ''));
    };

    const deepFindQty = (node) => {
      if (!node) return NaN;

      if (typeof node === 'number' && Number.isFinite(node) && node > 0) {
        return node;
      }

      if (Array.isArray(node)) {
        for (const item of node) {
          const found = deepFindQty(item);
          if (Number.isFinite(found) && found > 0) return found;
        }
        return NaN;
      }

      if (typeof node === 'object') {
        const qtyKeys = [
          'qtyKg',
          'tyKg',
          'quantity',
          'qty',
          'count',
          'kg',
          'qtyInKg',
          'amountKg',
          'selectedQty',
          'orderQty',
          'quantityKg',
          'weight',
        ];

        for (const key of qtyKeys) {
          if (node[key] !== undefined) {
            const parsed = parseQtyValue(node[key]);
            if (Number.isFinite(parsed) && parsed > 0) return parsed;
          }
        }

        for (const value of Object.values(node)) {
          const found = deepFindQty(value);
          if (Number.isFinite(found) && found > 0) return found;
        }
      }

      if (typeof node === 'string') {
        const maybeJson = node.trim();
        if (
          (maybeJson.startsWith('{') && maybeJson.endsWith('}')) ||
          (maybeJson.startsWith('[') && maybeJson.endsWith(']'))
        ) {
          try {
            const parsedJson = JSON.parse(maybeJson);
            const fromJson = deepFindQty(parsedJson);
            if (Number.isFinite(fromJson) && fromJson > 0) return fromJson;
          } catch {
            // fall through to string parsing
          }
        }

        const parsed = parseQtyValue(node);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }

      return NaN;
    };

    const currentUserId = req.user.userId || req.user._id;
    const firstItem =
      req.body.item ||
      req.body.cartItem ||
      req.body.items?.[0] ||
      req.body.cart?.[0] ||
      null;

    const rawFishId =
      req.body.fishId ||
      req.body.fish?._id ||
      req.body.fish?.id ||
      req.body.fish_id ||
      req.body.itemId ||
      req.body.item_id ||
      firstItem?.fishId ||
      firstItem?.fish?._id ||
      firstItem?.fish?.id ||
      firstItem?.itemId ||
      req.body.id;

    const fishName = (
      req.body.fishName ||
      req.body.name ||
      req.body.itemName ||
      req.body.fish?.name ||
      firstItem?.fishName ||
      firstItem?.name ||
      firstItem?.fish?.name ||
      ''
    ).trim();

    const fishId = typeof rawFishId === 'string' ? rawFishId.trim() : rawFishId;
    const rawQty =
      req.body.qtyKg ??
      req.body.tyKg ??
      req.body.quantity ??
      req.body.qty ??
      req.body.count ??
      req.body.kg ??
      req.body.qtyInKg ??
      req.body.amountKg ??
      firstItem?.qtyKg ??
      firstItem?.tyKg ??
      firstItem?.quantity ??
      firstItem?.qty ??
      firstItem?.count ??
      firstItem?.kg ??
      firstItem?.qtyInKg ??
      firstItem?.amountKg;

    let qtyKg = typeof rawQty === 'number'
      ? rawQty
      : parseQtyValue(String(rawQty ?? ''));

    if (!Number.isFinite(qtyKg) || qtyKg <= 0) {
      qtyKg = deepFindQty(req.body);
    }
    const notes = req.body.notes;

    if (!fishId && !fishName) {
      return res.status(400).json({
        success: false,
        message: 'fishId or fishName is required',
      });
    }

    if (!Number.isFinite(qtyKg) || qtyKg <= 0) {
      return res.status(400).json({
        success: false,
        message: 'qtyKg must be a positive number',
      });
    }

    let fish = null;

    if (fishId && mongoose.Types.ObjectId.isValid(fishId)) {
      fish = await Fish.findById(fishId);
    }

    if (!fish && fishName) {
      fish = await Fish.findOne({
        name: { $regex: `^${fishName}$`, $options: 'i' },
      });
    }

    if (!fish || !fish.isActive) { 
      res.status(404); 
      throw new Error('Fish not available'); 
    }
    if (!fish.inStock || fish.availableQty < qtyKg) {
      res.status(400); 
      throw new Error('Insufficient stock');
    }

    const orderNumber = `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const totalAmount = Number((fish.pricePerKg * qtyKg).toFixed(2));

    const order = await Order.create({
      orderNumber,
      fisherman: currentUserId,
      buyer: currentUserId,
      listing: fish._id,
      fishSpecies: fish.name,
      quantity: qtyKg,
      pricePerKg: fish.pricePerKg,
      totalAmount,
      fish: fish._id,
      fishName: fish.name,
      qtyKg,
      notes,
      pickupLocation: {
        address: req.body.pickupAddress || 'Fish Source',
        coordinates: {
          type: 'Point',
          coordinates: [0, 0],
        },
      },
      deliveryLocation: {
        address: req.body.deliveryAddress || req.body.address || 'Hotel Delivery',
        coordinates: {
          type: 'Point',
          coordinates: [0, 0],
        },
        contactPerson: req.body.contactPerson,
        contactPhone: req.body.contactPhone,
      },
      buyerInstructions: req.body.buyerInstructions,
    });

    // Deduct stock
    fish.availableQty -= qtyKg;
    await fish.save();
// Invalidate related caches
    await redisClient.del(`orders:*`);
    await redisClient.del('analytics:dashboard:stats');
    await redisClient.del('notifications:*');

    
    // Create a pending payment record
    await Payment.create({ order: order._id, buyer: currentUserId, amount: order.totalAmount });

    // Notify admin
    await Notification.create({
      type:     'new_order',
      message:  `New order from ${req.user.businessName || req.user.name} — ${qtyKg}kg ${fish.name}`,
      refModel: 'Order',
      refId:    order._id,
    });

    res.status(201).json({ success: true, data: order });
  } catch (err) {
    if (err instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }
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

    // Invalidate caches
    await redisClient.del(`order:${req.params.id}`);
    await redisClient.del(`orders:*`);
    await redisClient.del('analytics:dashboard:stats');
    await redisClient.del('analytics:revenue:*');
    await redisClient.del('analytics:top:fish');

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
    const cacheKey = 'orders:summary';

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const [total, pending, confirmed, delivered, rejected] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ status: 'Pending' }),
      Order.countDocuments({ status: 'Confirmed' }),
      Order.countDocuments({ status: 'Delivered' }),
      Order.countDocuments({ status: 'Rejected' }),
    ]);

    const data = { total, pending, confirmed, delivered, rejected };

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(data));

    res.json({ success: true, source: 'db', data });
  } catch (err) { 
    next(err); 
  }
};