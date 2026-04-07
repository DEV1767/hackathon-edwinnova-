import DeliveryBoy from "../models/deliveryboy.model.js";
import redisClient from "../config/redis.js";
import Order from "../models/order.model.js";
import { deliveryBoyValidationSchema } from "../validators/joi.validate.js";


//register delivery 
export const registerDeliveryBoy = async (req, res) => {
    try {
        const { error, value } = deliveryBoyValidationSchema.validate(req.body);
        if (error) {
            return res.status(400).json({
                success: false,
                message: error.details[0].message
            });
        }

        const { name, phone, email, vehicleType, vehicleNumber, licenseNumber, bankAccount } = value;

        const existingUser = await DeliveryBoy.findOne({ phone });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Delivery boy already registered with this phone number"
            });
        }

        const deliveryBoy = new DeliveryBoy({
            name,
            phone,
            email,
            vehicleType,
            vehicleNumber,
            licenseNumber,
            bankAccount,
            documentsSubmitted: false,
            isVerified: false
        });

        await deliveryBoy.save();

        return res.status(201).json({
            success: true,
            message: "Registration successful. Please wait for admin verification.",
            data: {
                id: deliveryBoy._id,
                name: deliveryBoy.name,
                phone: deliveryBoy.phone
            }
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Registration failed",
            error: err.message
        });
    }
};

//login delivery boy
export const loginDeliveryBoy = async (req, res) => {
    try {
        const { phone } = req.body;

        const deliveryBoy = await DeliveryBoy.findOne({ phone });
        if (!deliveryBoy) {
            return res.status(404).json({
                success: false,
                message: "Delivery boy not found"
            });
        }

        if (!deliveryBoy.isVerified) {
            return res.status(403).json({
                success: false,
                message: "Account not verified by admin yet"
            });
        }

        await redisClient.setEx(
            `session:${deliveryBoy._id}`,
            86400,
            JSON.stringify({ phone, loginAt: Date.now() })
        );

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: deliveryBoy
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Login failed",
            error: err.message
        });
    }
};


//onlien and offline system
export const toggleOnlineStatus = async (req, res) => {
    try {
        const { deliveryBoyId } = req.params;
        const { isOnline, latitude, longitude } = req.body;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);
        if (!deliveryBoy) {
            return res.status(404).json({
                success: false,
                message: "Delivery boy not found"
            });
        }

        if (!isOnline && deliveryBoy.currentOrder) {
            return res.status(400).json({
                success: false,
                message: "Cannot go offline while having an active order"
            });
        }

        deliveryBoy.isOnline = isOnline;
        if (isOnline) {
            deliveryBoy.currentLocation.coordinates = [longitude, latitude];
        }
        await deliveryBoy.save();

        if (isOnline) {
            await redisClient.setEx(
                `delivery:online:${deliveryBoyId}`,
                300,
                JSON.stringify({
                    id: deliveryBoy._id,
                    name: deliveryBoy.name,
                    vehicleType: deliveryBoy.vehicleType,
                    rating: deliveryBoy.avgRating,
                    currentLocation: deliveryBoy.currentLocation
                })
            );

            await redisClient.geoAdd('delivery:locations', {
                longitude,
                latitude,
                member: deliveryBoyId
            });

            await redisClient.publish('delivery:status', JSON.stringify({
                deliveryBoyId,
                status: 'online'
            }));
        } else {
            await redisClient.del(`delivery:online:${deliveryBoyId}`);
            await redisClient.zRem('delivery:locations', deliveryBoyId);

            await redisClient.publish('delivery:status', JSON.stringify({
                deliveryBoyId,
                status: 'offline'
            }));
        }

        return res.status(200).json({
            success: true,
            message: `Status updated to ${isOnline ? 'online' : 'offline'}`,
            data: { isOnline: deliveryBoy.isOnline }
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to update status",
            error: err.message
        });
    }
};

//location update
export const updateLocation = async (req, res) => {
    try {
        const { deliveryBoyId } = req.params;
        const { latitude, longitude } = req.body;

        const rateLimitKey = `delivery:ratelimit:${deliveryBoyId}`;
        const exists = await redisClient.exists(rateLimitKey);

        if (exists) {
            return res.status(429).json({
                success: false,
                message: "Please wait 30 seconds before next update"
            });
        }

        await redisClient.setEx(rateLimitKey, 30, "1");

        await redisClient.geoAdd('delivery:locations', {
            longitude,
            latitude,
            member: deliveryBoyId
        });

        await redisClient.setEx(
            `delivery:location:${deliveryBoyId}`,
            300,
            JSON.stringify({ latitude, longitude, timestamp: Date.now() })
        );

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);
        if (deliveryBoy.currentOrder) {
            await redisClient.setEx(
                `order:tracking:${deliveryBoy.currentOrder}`,
                600,
                JSON.stringify({ deliveryBoyId, latitude, longitude, timestamp: Date.now() })
            );

            await redisClient.publish(
                `order:location:${deliveryBoy.currentOrder}`,
                JSON.stringify({ latitude, longitude })
            );
        }

        const updateCounter = await redisClient.incr(`delivery:update_counter:${deliveryBoyId}`);
        if (updateCounter % 10 === 0) {
            await DeliveryBoy.findByIdAndUpdate(deliveryBoyId, {
                'currentLocation.coordinates': [longitude, latitude]
            });
        }

        return res.status(200).json({
            success: true,
            message: "Location updated"
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to update location",
            error: err.message
        });
    }
};

//nerby delivery boys
export const getNearbyDeliveryBoys = async (req, res) => {
    try {
        const { latitude, longitude, radius = 20 } = req.query;

        const nearby = await redisClient.geoRadius(
            'delivery:locations',
            { longitude: parseFloat(longitude), latitude: parseFloat(latitude) },
            radius,
            'km',
            { WITHDIST: true, SORT: 'ASC' }
        );

        const availableBoys = [];
        for (const item of nearby) {
            const deliveryBoyId = item.member;
            const distance = item.distance;

            const onlineData = await redisClient.get(`delivery:online:${deliveryBoyId}`);
            if (onlineData) {
                const data = JSON.parse(onlineData);
                const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);

                if (deliveryBoy && deliveryBoy.isAvailable && !deliveryBoy.currentOrder && deliveryBoy.avgRating >= 3.5) {
                    availableBoys.push({
                        ...data,
                        distance: parseFloat(distance).toFixed(2)
                    });
                }
            }
        }

        return res.status(200).json({
            success: true,
            count: availableBoys.length,
            data: availableBoys
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch nearby delivery boys",
            error: err.message
        });
    }
};


//accept order
export const acceptOrder = async (req, res) => {
    try {
        const { deliveryBoyId, orderId } = req.body;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);
        if (!deliveryBoy) {
            return res.status(404).json({
                success: false,
                message: "Delivery boy not found"
            });
        }

        if (deliveryBoy.currentOrder) {
            return res.status(400).json({
                success: false,
                message: "Already have an active order"
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        deliveryBoy.currentOrder = orderId;
        deliveryBoy.isAvailable = false;
        await deliveryBoy.save();

        order.status = "delivery_assigned";
        await order.save();

        await redisClient.setEx(`order:assigned:${orderId}`, 3600, JSON.stringify({
            deliveryBoyId,
            timestamp: Date.now()
        }));

        await redisClient.setEx(`delivery:active_order:${deliveryBoyId}`, 3600, orderId);

        await redisClient.del(`delivery:online:${deliveryBoyId}`);

        await redisClient.setEx(`order:details:${orderId}`, 7200, JSON.stringify(order));

        return res.status(200).json({
            success: true,
            message: "Order accepted successfully",
            data: order
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to accept order",
            error: err.message
        });
    }
};

//reject order
export const rejectOrder = async (req, res) => {
    try {
        const { deliveryBoyId, orderId } = req.body;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);
        if (!deliveryBoy) {
            return res.status(404).json({
                success: false,
                message: "Delivery boy not found"
            });
        }

        deliveryBoy.currentOrder = null;
        deliveryBoy.isAvailable = true;
        await deliveryBoy.save();

        await redisClient.del(`delivery:active_order:${deliveryBoyId}`);

        await redisClient.setEx(
            `delivery:online:${deliveryBoyId}`,
            300,
            JSON.stringify({
                id: deliveryBoy._id,
                name: deliveryBoy.name,
                vehicleType: deliveryBoy.vehicleType,
                rating: deliveryBoy.avgRating
            })
        );

        return res.status(200).json({
            success: true,
            message: "Order rejected. Admin will reassign."
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to reject order",
            error: err.message
        });
    }
};

//update order status
export const updateOrderStatus = async (req, res) => {
    try {
        const { orderId } = req.params;
        const { status } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        order.status = status;
        order.timeline.push({
            status,
            timestamp: Date.now(),
            updatedBy: order.deliveryBoy,
            notes: `Status changed to ${status}`
        });
        await order.save();

        await redisClient.setEx(`order:status:${orderId}`, 7200, status);

        await redisClient.publish(`order:updates:${orderId}`, JSON.stringify({
            status,
            timestamp: Date.now()
        }));

        return res.status(200).json({
            success: true,
            message: `Order status updated to ${status}`,
            data: { status: order.status }
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to update status",
            error: err.message
        });
    }
};

//verifypickup otp
export const verifyPickupOTP = async (req, res) => {
    try {
        const { orderId, otp } = req.body;

        const cachedOTP = await redisClient.get(`otp:pickup:${orderId}`);
        if (!cachedOTP) {
            return res.status(400).json({
                success: false,
                message: "OTP expired or invalid"
            });
        }

        if (cachedOTP !== otp) {
            return res.status(400).json({
                success: false,
                message: "Incorrect OTP"
            });
        }

        await redisClient.del(`otp:pickup:${orderId}`);

        const order = await Order.findById(orderId);
        order.pickupOTP.verified = true;
        order.pickupOTP.verifiedAt = Date.now();
        order.status = "picked_up";
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Pickup verified successfully"
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "OTP verification failed",
            error: err.message
        });
    }
};

//delivery otp
export const verifyDeliveryOTP = async (req, res) => {
    try {
        const { orderId, otp } = req.body;

        const cachedOTP = await redisClient.get(`otp:delivery:${orderId}`);
        if (!cachedOTP) {
            return res.status(400).json({
                success: false,
                message: "OTP expired or invalid"
            });
        }

        if (cachedOTP !== otp) {
            return res.status(400).json({
                success: false,
                message: "Incorrect OTP"
            });
        }

        await redisClient.del(`otp:delivery:${orderId}`);

        const order = await Order.findById(orderId);
        order.deliveryOTP.verified = true;
        order.deliveryOTP.verifiedAt = Date.now();
        order.status = "completed";
        await order.save();

        const deliveryBoy = await DeliveryBoy.findById(order.deliveryBoy);
        deliveryBoy.currentOrder = null;
        deliveryBoy.isAvailable = true;
        deliveryBoy.totalDeliveries += 1;
        deliveryBoy.pendingEarnings += order.deliveryBoyEarnings;

        deliveryBoy.completedDeliveries.push({
            orderId: order._id,
            completedAt: Date.now(),
            earnings: order.deliveryBoyEarnings
        });

        await deliveryBoy.save();

        await redisClient.hIncrBy(`delivery:earnings:${deliveryBoy._id}`, 'today', order.deliveryBoyEarnings);
        await redisClient.hIncrBy(`delivery:earnings:${deliveryBoy._id}`, 'week', order.deliveryBoyEarnings);

        return res.status(200).json({
            success: true,
            message: "Delivery completed successfully",
            data: { earnings: order.deliveryBoyEarnings }
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Delivery verification failed",
            error: err.message
        });
    }
};

//earning summaryu of that guy
export const getEarningsSummary = async (req, res) => {
    try {
        const { deliveryBoyId } = req.params;

        const todayEarnings = await redisClient.hGet(`delivery:earnings:${deliveryBoyId}`, 'today') || 0;
        const weekEarnings = await redisClient.hGet(`delivery:earnings:${deliveryBoyId}`, 'week') || 0;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);

        return res.status(200).json({
            success: true,
            data: {
                today: parseInt(todayEarnings),
                thisWeek: parseInt(weekEarnings),
                pending: deliveryBoy.pendingEarnings,
                total: deliveryBoy.totalEarnings
            }
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch earnings",
            error: err.message
        });
    }
};

//delivery history
export const getDeliveryHistory = async (req, res) => {
    try {
        const { deliveryBoyId } = req.params;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId)
            .populate('completedDeliveries.orderId')
            .lean();

        return res.status(200).json({
            success: true,
            count: deliveryBoy.completedDeliveries.length,
            data: deliveryBoy.completedDeliveries
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch delivery history",
            error: err.message
        });
    }
};

//curent order
export const getCurrentOrder = async (req, res) => {
    try {
        const { deliveryBoyId } = req.params;

        const deliveryBoy = await DeliveryBoy.findById(deliveryBoyId);
        if (!deliveryBoy.currentOrder) {
            return res.status(200).json({
                success: true,
                message: "No active order",
                data: null
            });
        }

        const cachedOrder = await redisClient.get(`order:details:${deliveryBoy.currentOrder}`);
        if (cachedOrder) {
            return res.status(200).json({
                success: true,
                data: JSON.parse(cachedOrder)
            });
        }

        const order = await Order.findById(deliveryBoy.currentOrder)
            .populate('fisherman buyer listing');

        return res.status(200).json({
            success: true,
            data: order
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch current order",
            error: err.message
        });
    }
};