import express from "express";
import Shop from "../models/shop.mandi.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const shops = await Shop.find({ isActive: true })
            .sort({ isVerified: -1, avgRating: -1, featuredTill: -1, createdAt: -1 })
            .lean();

        return res.status(200).json({
            success: true,
            count: shops.length,
            data: shops,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch shops",
            error: error.message,
        });
    }
});

router.get("/nearby", async (req, res) => {
    try {
        const { lat, lng, radius = 20 } = req.query;

        if (lat === undefined || lng === undefined) {
            return res.status(400).json({
                success: false,
                message: "lat and lng are required",
            });
        }

        const shops = await Shop.aggregate([
            {
                $geoNear: {
                    near: {
                        type: "Point",
                        coordinates: [Number(lng), Number(lat)],
                    },
                    distanceField: "distanceMeters",
                    spherical: true,
                    query: { isActive: true },
                    maxDistance: Number(radius) * 1000,
                },
            },
            {
                $addFields: {
                    distanceKm: { $round: [{ $divide: ["$distanceMeters", 1000] }, 2] },
                },
            },
        ]);

        return res.status(200).json({
            success: true,
            count: shops.length,
            data: shops,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch nearby shops",
            error: error.message,
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const shop = await Shop.findById(req.params.id).lean();

        if (!shop) {
            return res.status(404).json({
                success: false,
                message: "Shop not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: shop,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch shop",
            error: error.message,
        });
    }
});

export default router;