import User from "../models/user.model.js"
import redisClient from "../config/redis.js"
import mongoose from "mongoose";



//get own id (updated)
export const getUser = async (req, res) => {
    try {
        const userId = req.user.userId;
        const cachedUser = await redisClient.get(`user:${userId}`)
        if (cachedUser) {
            return res.status(200).json({
                success: true,
                source: "cache",
                user: JSON.parse(cachedUser)
            })
        }

        const user = await User.findById(userId).select("-otpHash -otpExpiry")
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            })
        }

        await redisClient.set(
            `user:${userId}`,
            JSON.stringify(user.toObject()),
            "EX",
            600
        )
        return res.status(200).json({
            success: true,
            source: "db",
            user,
        });
    } catch (error) {
        console.error("[getUser Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

//get thorugh :id (updated)
export const getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID",
            });
        }


        const cachedUser = await redisClient.get(`user:${id}`);

        if (cachedUser) {
            return res.status(200).json({
                success: true,
                source: "redis",
                user: JSON.parse(cachedUser),
            });
        }

        const user = await User.findById(id)
            .select("name role location avgRating");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found",
            });
        }

        const safeUser = {
            id: user._id,
            name: user.name,
            role: user.role,
            location: user.location,
            avgRating: user.avgRating,
        };

        await redisClient.set(
            `user:${id}`,
            JSON.stringify(safeUser),
            "EX",
            600
        );

        return res.status(200).json({
            success: true,
            source: "db",
            user: safeUser,
        });

    } catch (error) {
        console.error("[getUserById Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

//update user (updated)
export const updateUser = async (req, res) => {
    try {
        const userid = req.user.userId
        const { name, location } = req.body
        const updateDate = {}
        if (name) updateDate.name = name;
        if (location) {
            updateDate.location = {
                lat: location.lat,
                lng: location.lng,
            }
        }

        if (Object.keys(updateDate).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields to update"
            })
        }

        const user = await User.findByIdAndUpdate(
            userid,
            updateDate,
            { new: true }
        ).select("-otpHash -otpExpiry")

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            })
        }

        await redisClient.del(`user${userid}`)
        const safeUser = {
            id: user._id,
            name: user.name,
            role: user.role,
            location: user.location,
            isVerified: user.isVerified,
        };

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user: safeUser,
        });
    } catch (error) {
        console.error("[updateUser Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

//getuser (updated)
export const getUserByrole = async (req, res) => {
    try {
        const { role } = req.params
        const allowedrole = ["Fisherman", "Hotel", "Resturant", "Others"]
        if (!allowedrole.includes(role)) {
            return res.status(404).json({
                success: false,
                message: "Invalid role"
            })
        }

        const cached = await redisClient.get(`users:role:${role}`)
        if (cached) {
            return res.status(200).json({
                success: true,
                source: "redis",
                user: JSON.parse(cached)
            })
        }
        const users = await User.find({ role })
            .select("name role location avgRating")
        const safeUsers = users.map(user => ({
            id: user._id,
            name: user.name,
            role: user.role,
            location: user.location,
            avgRating: user.avgRating,
        }));


        await redisClient.set(
            `users:role:${role}`,
            JSON.stringify(safeUsers),
            "EX",
            300
        );

        return res.status(200).json({
            success: true,
            source: "db",
            users: safeUsers,
        });
    } catch (error) {
        console.error("[getUsersByRole Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}


