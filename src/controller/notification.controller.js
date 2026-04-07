import Notification from '../models/notification.model.js';
import redisClient from '../config/redis.js';

/**
 * GET /api/notifications            [Admin]
 * Bell-icon notification panel
 */
export const getNotifications = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const cacheKey = `notifications:${userId}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      const unreadCount = await Notification.countDocuments({ isRead: false, targetUser: userId });
      return res.json({ success: true, unreadCount, source: 'cache', data: JSON.parse(cached) });
    }

    const notifications = await Notification.find({
      $or: [{ targetUser: userId }, { targetUser: null }],
    })
    .sort({ createdAt: -1 })
    .limit(20);

    const unreadCount = await Notification.countDocuments({ isRead: false });

    // Cache for 2 minutes
    await redisClient.setEx(cacheKey, 120, JSON.stringify(notifications));

    res.json({ success: true, unreadCount, source: 'db', data: notifications });
  } catch (err) { 
    next(err); 
  }
};

/**
 * PATCH /api/notifications/mark-read  [Admin]
 */
export const markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ isRead: false }, { isRead: true });
    
    // Invalidate all notification caches
    await redisClient.del(`notifications:*`);

    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) { 
    next(err); 
  }
};