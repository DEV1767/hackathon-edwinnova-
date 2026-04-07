import User from "../models/user.model.js";
import Session from "../models/session.model.js";
import redisClient from "../config/redis.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import dotenv from "dotenv";
dotenv.config();

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY, 10);
const REFRESH_TTL_SECONDS = parseInt(process.env.REFRESH_TTL_SECONDS, 10);

// ── Helpers ───────────────────────────────────────────────

// const generateOtp = () =>
    // Math.floor(100000 + Math.random() * 900000).toString();

// SHA-256 hash — used for both OTP and refresh token storage
const hashToken = (token) =>
    crypto.createHash("sha256").update(token).digest("hex");

const signAccessToken = (payload) =>
    jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, {
        expiresIn: process.env.ACCESS_TOKEN_EXPIRY,
    });

const signRefreshToken = (payload) =>
    jwt.sign(payload, process.env.REFRESH_TOKEN_SECRET, {
        expiresIn: process.env.REFRESH_TOKEN_EXPIRY,
    });

const cookieOptions = {
    httpOnly: true,
    secure: true,          // MUST be true for SameSite=None
    sameSite: "none",      
};

// ── POST /api/auth/register ───────────────────────────────
// Joi validation is handled by validate(registerValidate) middleware in route
export const RegisterUser = async (req, res) => {
    try {
        const { phonenumber, name, role } = req.body;

        const existingUser = await User.findOne({ phonenumber });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "User already exists. Please login.",
            });
        }

        const user = await User.create({ phonenumber, name, role });

        return res.status(201).json({
            success: true,
            message: "Registered successfully. Please login to continue.",
            user: {
                id: user._id,
                name: user.name,
                phonenumber: user.phonenumber,
                role: user.role,
            },
        });
    } catch (err) {
        console.error("[RegisterUser Error]", err);
        return res.status(500).json({
            success: false,
            message: "Something went wrong. Please try again.",
        });
    }
};

// ── POST /api/auth/login ──────────────────────────────────
// Joi validation handled by validate(loginValidate) middleware in route
export const LoginUser = async (req, res) => {
    try {
        const { phonenumber } = req.body;

        const user = await User.findOne({ phonenumber });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found. Please register first.",
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Account has been disabled. Contact support.",
            });
        }

        const otp = "123456";
        console.log(otp)
        const otpHash = hashToken(otp);
        const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

        // +select needed since otpHash/otpExpiry have select:false
        await User.findByIdAndUpdate(user._id, { otpHash, otpExpiry });

        // TODO: integrate SMS provider (MSG91 / Fast2SMS / Twilio)
        // await sendSms(phonenumber, `Your OTP is ${otp}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`);

        console.log(`[DEV OTP] ${phonenumber} → ${otp}`);

        return res.status(200).json({
            success: true,
            message: "OTP sent successfully.",
            ...(process.env.NODE_ENV !== "production" && { otp }),
        });
    } catch (err) {
        console.error("[LoginUser Error]", err);
        return res.status(500).json({
            success: false,
            message: "Something went wrong. Please try again.",
        });
    }
};

// ── POST /api/auth/verify ─────────────────────────────────
// Joi validation handled by validate(verifyValidate) middleware in route
export const verifyOtp = async (req, res) => {
    try {
        const { phonenumber, otp } = req.body;

        // select otpHash and otpExpiry explicitly (select:false on schema)
        const user = await User.findOne({ phonenumber }).select("+otpHash +otpExpiry");
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found. Please register first.",
            });
        }

        if (!user.otpHash || !user.otpExpiry) {
            return res.status(400).json({
                success: false,
                message: "OTP not requested. Please login first.",
            });
        }

        if (Date.now() > new Date(user.otpExpiry).getTime()) {
            return res.status(400).json({
                success: false,
                message: "OTP expired. Please request a new one.",
            });
        }

        const otpHash = hashToken(otp);
        if (otpHash !== user.otpHash) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP.",
            });
        }

        // Clear OTP fields after successful verification
        user.otpHash = undefined;
        user.otpExpiry = undefined;
        user.isVerified = true;
        user.lastLogin = new Date();
        await user.save();

        // Sign tokens — payload uses userId to match authmiddleware (decoded.userId)
        const payload = { userId: user._id, role: user.role };
        const accessToken = signAccessToken(payload);
        const refreshToken = signRefreshToken(payload);
        const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

        // Persist session to DB
        await Session.create({
            userId: user._id,
            refreshToken,
            userAgent: req.headers["user-agent"] || "unknown",
            ipAddress: req.ip,
            expiresAt,
        });

        // Cache session in Redis for fast refresh lookups
        await redisClient.set(
            `session:${refreshToken}`,
            JSON.stringify({ userId: user._id }),
            "EX",
            REFRESH_TTL_SECONDS
        );

        res.cookie("accessToken", accessToken, {
            ...cookieOptions,
            maxAge: 15 * 60 * 1000,
        });
        res.cookie("refreshToken", refreshToken, {
            ...cookieOptions,
            maxAge: REFRESH_TTL_SECONDS * 1000,
        });

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            user: {
                id: user._id,
                name: user.name,
                role: user.role,
                isVerified: user.isVerified,
            },
        });
    } catch (err) {
        console.error("[verifyOtp Error]", err);
        return res.status(500).json({
            success: false,
            message: "Something went wrong.",
        });
    }
};

// ── POST /api/auth/resend-otp ─────────────────────────────
// NEW — resend a fresh OTP to an existing registered user
export const resendOtp = async (req, res) => {
    try {
        const { phonenumber } = req.body;

        if (!phonenumber) {
            return res.status(400).json({ success: false, message: "Phone number is required." });
        }

        const user = await User.findOne({ phonenumber });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found. Please register first.",
            });
        }

        const otp = generateOtp();
        const otpHash = hashToken(otp);
        const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

        await User.findByIdAndUpdate(user._id, { otpHash, otpExpiry });

        // TODO: await sendSms(phonenumber, `Your new OTP is ${otp}`);

        console.log(`[DEV RESEND OTP] ${phonenumber} → ${otp}`);

        return res.status(200).json({
            success: true,
            message: "OTP resent successfully.",
            ...(process.env.NODE_ENV !== "production" && { otp }),
        });
    } catch (err) {
        console.error("[resendOtp Error]", err);
        return res.status(500).json({ success: false, message: "Something went wrong." });
    }
};

// ── POST /api/auth/refresh ────────────────────────────────
// ✅ Original logic kept — Redis first, DB fallback
export const refreshAccessToken = async (req, res) => {
    try {
        const refreshToken = req.cookies.refreshToken;

        if (!refreshToken) {
            return res.status(400).json({
                success: false,
                message: "Refresh token missing.",
            });
        }

        // 1. Check Redis cache first (fast path)
        const cachedSession = await redisClient.get(`session:${refreshToken}`);

        if (!cachedSession) {
            // 2. Fallback to DB
            const session = await Session.findOne({ refreshToken });

            if (!session || new Date() > session.expiresAt) {
                return res.status(401).json({
                    success: false,
                    message: "Session expired. Please login again.",
                });
            }

            // Re-cache for future requests
            await redisClient.set(
                `session:${refreshToken}`,
                JSON.stringify({ userId: session.userId }),
                "EX",
                REFRESH_TTL_SECONDS
            );
        }

        // 3. Verify token signature
        const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);

        const accessToken = signAccessToken({
            userId: decoded.userId,
            role: decoded.role,
        });

        res.cookie("accessToken", accessToken, {
            ...cookieOptions,
            maxAge: 15 * 60 * 1000,
        });

        return res.status(200).json({
            success: true,
            message: "Token refreshed.",
        });
    } catch (err) {
        console.error("[refreshAccessToken Error]", err);
        return res.status(500).json({
            success: false,
            message: "Something went wrong.",
        });
    }
};

// ── POST /api/auth/logout ─────────────────────────────────
// ✅ Original logic kept — clears Redis + DB session + cookies
export const logoutUser = async (req, res) => {
    try {
        const refreshToken = req.cookies.refreshToken;

        if (!refreshToken) {
            return res.status(400).json({
                success: false,
                message: "No refresh token.",
            });
        }

        // Delete from Redis and DB simultaneously
        await Promise.all([
            redisClient.del(`session:${refreshToken}`),
            Session.deleteOne({ refreshToken }),
        ]);

        res.clearCookie("accessToken");
        res.clearCookie("refreshToken");

        return res.status(200).json({
            success: true,
            message: "Logged out successfully.",
        });
    } catch (err) {
        console.error("[logoutUser Error]", err);
        return res.status(500).json({
            success: false,
            message: "Something went wrong.",
        });
    }
};

// ── GET /api/auth/me ──────────────────────────────────────
// NEW — get current logged-in user profile
export const getMe = async (req, res) => {
    try {
        // req.user.userId is set by authmiddleware
        const user = await User.findById(req.user.userId).select("-otpHash -otpExpiry");

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found." });
        }

        return res.status(200).json({ success: true, user });
    } catch (err) {
        console.error("[getMe Error]", err);
        return res.status(500).json({ success: false, message: "Something went wrong." });
    }
};

// ── PUT /api/auth/update-profile ──────────────────────────
// NEW — update name / location (Joi: updateUserValidate)
export const updateProfile = async (req, res) => {
    try {
        const { name, location } = req.body;

        const user = await User.findByIdAndUpdate(
            req.user.userId,
            { ...(name && { name }), ...(location && { location }) },
            { new: true, runValidators: true }
        ).select("-otpHash -otpExpiry");

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found." });
        }

        return res.status(200).json({ success: true, user });
    } catch (err) {
        console.error("[updateProfile Error]", err);
        return res.status(500).json({ success: false, message: "Something went wrong." });
    }
};