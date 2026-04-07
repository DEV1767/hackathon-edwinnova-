 import Listing from "../models/listing.model.js";
import redisClient from "../config/redis.js";
import { Listingvalidate, UpdateListingValidate } from "../validators/joi.validate.js";


export const createListing = async (req, res) => {
    try {
        const { error, value } = Listingvalidate.validate(req.body)
        if (error) {
            return res.status(400).json({
                success: false,
                message: error.details[0].message,
            })
        }

        const { fishName, quantity, pricePerKg, description, freshnessStatus, image, location } = value;

        const mandiId = req.user.role === "Mandi"
            ? req.user.userId
            : value.mandiId ?? null

        const listing = await Listing.create({
            sellerId: req.user.role === "Seller" ? req.user.userId : null,
            mandiId: req.user.role === "Mandi" ? req.user.userId : null,
            fishName,
            quantity,
            pricePerKg,
            description,
            freshnessStatus,
            images: image ? [image] : [],
            location,
        });

        await redisClient.del("listings:all")

        res.status(201).json({
            success: true,
            message: "Fish is listed",
            data: listing
        })

        // DEBUG — paste what this prints in terminal
        console.log("[DEBUG] values going into upsert:", {
            fishName,
            mandiId,
            pricePerKg,
            quantity
        })

        if (mandiId) {
            setImmediate(async () => {
                try {
                    await upsertDailyPrice(fishName, mandiId, pricePerKg, quantity)
                } catch (err) {
                    console.error("[PriceHistory] failed to update:", err.message)
                }
            })
        }

    } catch (error) {
        console.log("[Create listing error]", error)
        res.status(500).json({
            success: false,
            message: "Internal server error"
        })
    }
}

export const getAllListing = async (req, res) => {
    try {
        const { fishName, minPrice, maxPrice, freshness, sort, lat, lng, radius = 5000 } = req.query

        const cacheKey = `listings:${JSON.stringify(req.query)}`;
        const cached = await redisClient.get(cacheKey);
        if (cached) {
            return res.status(200).json({
                success: true,
                source: "cache",
                data: JSON.parse(cached),
            });
        }
        let query = {};

        if (fishName) {
            query.$text = { $search: fishName };
        }

        if (minPrice || maxPrice) {
            query.pricePerKg = {};
            if (minPrice) query.pricePerKg.$gte = Number(minPrice);
            if (maxPrice) query.pricePerKg.$lte = Number(maxPrice);
        }

        if (freshness) {
            query.freshnessStatus = freshness;
        }

        query.status = "available";
        query.expiresAt = { $gt: new Date() };

        if (lat && lng) {
            query.location = {
                $geoWithin: {
                    $centerSphere: [
                        [parseFloat(lng), parseFloat(lat)],
                        radius / 6378137
                    ]
                }
            };
        }

        let sortOption = { isFeatured: -1, createdAt: -1 };
        if (sort === "price_asc") sortOption = { pricePerKg: 1 };
        if (sort === "price_desc") sortOption = { pricePerKg: -1 };
        if (sort === "latest") sortOption = { createdAt: -1 };

        const listings = await Listing.find(query)
            .sort(sortOption)
            .limit(50);

        await redisClient.setEx(cacheKey, 60, JSON.stringify(listings));

        return res.status(200).json({
            success: true,
            source: "db",
            data: listings,
        });

    } catch (error) {
        console.error("[getAllListings Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
        });
    }
}

export const getListingsByMandiId = async (req, res) => {
    try {
        const { mandiId } = req.params;
        const cacheKey = `mandi:${mandiId}:listings`;
        const cached = await redisClient.get(cacheKey);
        if (cached) {
            return res.status(200).json({
                success: true,
                source: "cache",
                data: JSON.parse(cached),
            });
        }

        const listings = await Listing.find({
            mandiId,
            status: "available",
            expiresAt: { $gt: new Date() },
        }).sort({ isFeatured: -1, createdAt: -1 });

        if (!listings.length) {
            return res.status(404).json({
                success: false,
                message: "No listings found for this mandi",
            });
        }

        await redisClient.setEx(cacheKey, 60, JSON.stringify(listings));

        return res.status(200).json({
            success: true,
            source: "db",
            data: listings,
        });

    } catch (error) {
        console.error("[getListingsByMandi Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
        });
    }
};

export const getListingBySellerId = async (req, res) => {
    try {
        const { sellerId } = req.params
        const cacheKey = `Seller:${sellerId}:listings`;
        const cached = await redisClient.get(cacheKey);
        if (cached) {
            return res.status(200).json({
                success: true,
                source: "cache",
                data: JSON.parse(cached),
            });
        }

        const listings = await Listing.find({
            sellerId,
            status: "available",
            expiresAt: { $gt: new Date() },
        }).sort({ isFeatured: -1, createdAt: -1 });

        if (!listings.length) {
            return res.status(404).json({
                success: false,
                message: "No listings found for this Seller",
            });
        }

        await redisClient.setEx(cacheKey, 60, JSON.stringify(listings));

        return res.status(200).json({
            success: true,
            source: "db",
            data: listings,
        });

    } catch (error) {
        console.error("Get listing by sellerId:", error)
        res.status(500).json({
            success: false,
            message: "Internal server error"
        })
    }
}

export const updateListing = async (req, res) => {
    try {
        const { id } = req.params;
        const listing = await Listing.findById(id)
        if (!listing) {
            return res.status(404).json({
                success: false,
                message: "Listing not found"
            })
        }

        const { error, value } = UpdateListingValidate.validate(req.body)
        if (error) {
            return res.status(400).json({
                success: false,
                message: error.details[0].message
            })
        }

        const { fishName, quantity, pricePerKg, description, freshnessStatus, image, location } = value
        if (fishName) listing.fishName = fishName;
        if (quantity !== undefined) listing.quantity = quantity;
        if (pricePerKg) listing.pricePerKg = pricePerKg;
        if (description) listing.description = description;
        if (freshnessStatus) listing.freshnessStatus = freshnessStatus;
        if (image) listing.images = [image];
        if (location) listing.location = location;

        if (listing.quantity === 0) {
            listing.status = "sold";
        } else {
            listing.status = "available";
        }

        await listing.save();

        await redisClient.del(`listing:${id}`);
        await redisClient.del(`mandi:${listing.mandiId}:listings`);
        await redisClient.del("listings:*");

        return res.status(200).json({
            success: true,
            message: "Listing updated successfully",
            data: listing,
        });

    } catch (error) {
        console.error("Update listing error:", error)
        res.status(500).json({
            success: false,
            message: "Internal server error"
        })
    }
}

export const deleteListing = async (req, res) => {
    try {
        const { id } = req.params
        const listing = await Listing.findById(id)
        if (!listing) {
            return res.status(400).json({
                success: false,
                message: "Listing not found"
            })
        }

        await listing.deleteOne();
        await redisClient.del(`listing:${id}`);
        await redisClient.del(`mandi:${listing.mandiId}:listings`);
        await redisClient.del("listings:*");

        return res.status(200).json({
            success: true,
            message: "Listing deleted successfully",
        });

    } catch (error) {
        console.error("[deleteListing Error]", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error",
        });
    }
}