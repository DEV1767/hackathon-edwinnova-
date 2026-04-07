import mongoose from "mongoose";

/**
 * User Model
 * Auth: Phone + OTP (no password)
 * Roles must match joi.validate.js registerValidate enum exactly
 */
const userSchema = new mongoose.Schema(
  {
    phonenumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    role: {
      type: String,
      
      enum: ["Fisherman", "Hotel", "Resturant", "Others", "Shop","Admin"],
      required: true,
      default: "Others",
    },

    // ── OTP fields ─────────────────────────────────────────
    otpHash: {
      type: String,
      select: false,   // never returned in queries unless explicitly selected
    },
    otpExpiry: {
      type: Date,
      select: false,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    // ── Profile extras ─────────────────────────────────────
    location: {
      lat: { type: Number },
      lng: { type: Number },
    },

    lastLogin: {
      type: Date,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);