import User from '../models/user.model.js';
import redisClient from '../config/redis.js';

/**
 * GET /api/settings                 [Admin]
 * Get current admin profile for Settings page
 */
export const getSettings = async (req, res, next) => {
  try {
    const cacheKey = `settings:${req.user._id}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ success: true, source: 'cache', data: JSON.parse(cached) });
    }

    const user = await User.findById(req.user._id);

    // Cache for 15 minutes
    await redisClient.setEx(cacheKey, 900, JSON.stringify(user));

    res.json({ success: true, source: 'db', data: user });
  } catch (err) { 
    next(err); 
  }
};

/**
 * PUT /api/settings                 [Admin]
 * Save Changes on Settings page (name, email, phone)
 */
export const updateSettings = async (req, res, next) => {
  try {
    const { name, email, phone } = req.body;

    // Ensure email uniqueness if changed
    if (email && email !== req.user.email) {
      const taken = await User.findOne({ email });
      if (taken) { 
        res.status(400); 
        throw new Error('Email already in use'); 
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name, email, phone },
      { new: true, runValidators: true }
    );
    
    // Invalidate user settings cache
    await redisClient.del(`settings:${req.user._id}`);
    await redisClient.del(`user:${req.user._id}`);

    res.json({ success: true, data: user });
  } catch (err) { 
    next(err); 
  }
};