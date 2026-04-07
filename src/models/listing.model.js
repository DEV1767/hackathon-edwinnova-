import mongoose from "mongoose";

//listing schema(updated one)
const listingSchema = new mongoose.Schema(
  {
    fishName: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    pricePerKg: {
      type: Number,
      required: true,
      min: 1,
    },
    freshnessStatus: {
      type: String,
      enum: ["Fresh", "Medium", "Old"],
      required: true,
    },

    images: [
      {
        type: String,
      },
    ],
    isFeatured: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["Alive", "Freshdead", "iced", "solded"],
      default: "available",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);



listingSchema.pre("validate", async function () {
  if (!this.sellerId && !this.mandiId) {
    throw new Error("Either sellerId or mandiId is required");
  }

  if (this.sellerId && this.mandiId) {
    throw new Error("Only one of sellerId or mandiId should exist");
  }
});


listingSchema.pre("save", async function () {
  const now = new Date();

  // ⏱ set expiry (24h)
  if (!this.expiresAt) {
    this.expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  }

  // 🛒 sold logic
  if (this.quantity === 0) {
    this.status = "sold";
  }

  // ⌛ expired logic
  if (this.expiresAt <= now) {
    this.status = "expired";
  }
});


//  INDEXES
listingSchema.index({ sellerId: 1 });
listingSchema.index({ mandiId: 1 });
listingSchema.index({ pricePerKg: 1 });
listingSchema.index({ location: "2dsphere" });

//  TEXT SEARCH
listingSchema.index({ fishName: "text", description: "text" });

//  COMPOUND INDEXES
listingSchema.index({ mandiId: 1, fishName: 1 });
listingSchema.index({ pricePerKg: 1, freshnessStatus: 1 });
listingSchema.index({ status: 1, expiresAt: 1 });


//  QUERY HELPER
listingSchema.statics.getActiveListings = function () {
  return this.find({
    status: "available",
    expiresAt: { $gt: new Date() },
  });
};




export default mongoose.model("Listing", listingSchema);