import mongoose from "mongoose";

/**
 * Session Model
 * One document per active refresh token (device session)
 * Deleted on logout / expiry
 */
const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    refreshToken: {
      type: String,
      required: true,
      unique: true,
    },

    // Device info (from request headers)
    userAgent: {
      type: String,
    },

    ipAddress: {
      type: String,
    },

    expiresAt: {
      type: Date,
      required: true,
      // TTL index — MongoDB auto-deletes expired sessions
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Session", sessionSchema);