import jwt from "jsonwebtoken";
import User from "../models/user.model.js";


export const authmiddleware = (req, res, next) => {
    try {
        const token =
            req.cookies.accessToken ||
            req.headers.authorization?.split(" ")[1];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
        }

        const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

        req.user = {
            userId: decoded.userId,
            role:   decoded.role,
        };

        next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token",
        });
    }
};


export const authorized = (...role) => {
    return (req, res, next) => {
        if (!role.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: `Role '${req.user.role}' is not authorized to perform this action`,
            });
        }
        next();
    };
};


export const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({
            success: false,
            message: error.details[0].message,
        });
    }
    req.body = value;
    next();
};


export const verifiedOnly = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.userId).select("isVerified isActive");

        if (!user) {
            return res.status(401).json({ success: false, message: "User not found" });
        }

        if (!user.isVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your phone number first",
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Account has been disabled",
            });
        }

        next();
    } catch (err) {
        return res.status(500).json({ success: false, message: "Something went wrong" });
    }
};