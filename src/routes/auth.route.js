import express from "express";
import {
    RegisterUser,
    LoginUser,
    verifyOtp,
    resendOtp,
    refreshAccessToken,
    logoutUser,
    getMe,
    updateProfile,
} from "../controller/auth.controller.js";

import { authmiddleware, verifiedOnly, validate } from "../middleware/auth.middleware.js";

import {
    registerValidate,
    loginValidate,
    verifyValidate,
    updateUserValidate,
} from "../validators/joi.validate.js";

const router = express.Router();

// ── Public Routes ─────────────────────────────────────────

// POST /api/auth/register
// Body: { phonenumber, name, role }
router.post("/register", validate(registerValidate), RegisterUser);

// POST /api/auth/login
// Body: { phonenumber }
// → hashes OTP, saves to user doc, sends SMS
router.post("/login", validate(loginValidate), LoginUser);

// POST /api/auth/verify
// Body: { phonenumber, otp }
// → verifies OTP, creates Session in DB + Redis, sets cookies
router.post("/verify", validate(verifyValidate), verifyOtp);

// POST /api/auth/resend-otp
// Body: { phonenumber }
// → generates fresh OTP for existing user
router.post("/resend-otp", resendOtp);

// POST /api/auth/refresh
// Cookie: refreshToken
// → Redis first, DB fallback, issues new accessToken cookie
router.post("/refresh", refreshAccessToken);

// ── Protected Routes ──────────────────────────────────────

// POST /api/auth/logout
// Cookie: refreshToken — deletes Session from Redis + DB
router.post("/logout", authmiddleware, logoutUser);

// GET /api/auth/me
// → returns full user doc for logged-in user
router.get("/me", authmiddleware, getMe);

// PUT /api/auth/update-profile
// Body: { name?, location? }
// verifiedOnly ensures unverified users cannot update profile
router.put(
    "/update-profile",
    authmiddleware,
    verifiedOnly,
    validate(updateUserValidate),
    updateProfile
);

export default router;