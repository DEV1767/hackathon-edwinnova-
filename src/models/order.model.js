import mongoose from "mongoose";

/**
 * Order Model
 * Fixed: deliveryDistance type was `isNumber` (ReferenceError) → changed to Number
 */
const orderSchema = new mongoose.Schema({

    orderNumber: {
        type: String,
        unique: true,
        required: true,
    },

    fisherman: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",        // ✅ changed from "Fisherman" — single User collection
        required: true,
    },

    buyer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",        // ✅ changed from "Buyer" — single User collection
        required: true,
    },

    deliveryBoy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",        // ✅ changed from "DeliveryBoy" — single User collection
        default: null,
    },

    listing: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Listing",
        required: true,
    },

    fish: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Fish",
        default: null,
    },

    fishName: {
        type: String,
        trim: true,
    },

    qtyKg: {
        type: Number,
        min: 0,
    },

    fishSpecies: {
        type: String,
        required: true,
    },

    quantity: {
        type: Number,
        required: true,
    },

    pricePerKg: {
        type: Number,
        required: true,
    },

    totalAmount: {
        type: Number,
        required: true,
    },

    negotiationHistory: [{
        proposedBy: {
            type: String,
            enum: ["buyer", "fisherman"],
        },
        proposedPrice: Number,
        message:       String,
        timestamp: {
            type:    Date,
            default: Date.now,
        },
    }],

    finalNegotiatedPrice: {
        type: Number,
    },

    status: {
        type: String,
        enum: [
            "pending",
            "confirmed",
            "delivery_assigned",
            "at_dock",
            "picked_up",
            "in_transit",
            "delivered",
            "completed",
            "cancelled",
            "disputed",
        ],
        default: "pending",
    },

    pickupLocation: {
        address: String,
        coordinates: {
            type: {
                type:    String,
                enum:    ["Point"],
                default: "Point",
            },
            coordinates: {
                type:     [Number],
                required: true,
            },
        },
        dockName: String,
    },

    deliveryLocation: {
        address: {
            type:     String,
            required: true,
        },
        coordinates: {
            type: {
                type:    String,
                enum:    ["Point"],
                default: "Point",
            },
            coordinates: {
                type:     [Number],
                required: true,
            },
        },
        contactPerson: String,
        contactPhone:  String,
        landmark:      String,
    },

    estimatedDeliveryDate: { type: Date },
    actualDeliveryDate:    { type: Date },

    // ✅ Fixed: was `isNumber` (undefined reference) → Number
    deliveryDistance: {
        type: Number,
    },

    pickupOTP: {
        code:       String,
        verified:   { type: Boolean, default: false },
        verifiedAt: Date,
    },

    deliveryOTP: {
        code:       String,
        verified:   { type: Boolean, default: false },
        verifiedAt: Date,
    },

    qualityCheckAtPickup: {
        photos:    [String],
        notes:     String,
        checkedBy: String,
        checkedAt: Date,
        passed:    Boolean,
    },

    proofOfDelivery: {
        photos:     [String],
        signature:  String,
        receivedBy: String,
        deliveredAt: Date,
    },

    paymentStatus: {
        type: String,
        enum: ["pending", "processing", "completed", "failed", "refunded"],
        default: "pending",
    },

    paymentMethod: {
        type: String,
        enum: ["upi", "card", "net_banking", "wallet", "bank_transfer"],
    },

    transactionId: String,

    platformFee: {
        type:    Number,
        default: 0,
    },

    deliveryCharges: {
        type:    Number,
        default: 0,
    },

    fishermanEarnings:  { type: Number },
    deliveryBoyEarnings: { type: Number },

    buyerRating: {
        rating:  { type: Number, min: 1, max: 5 },
        review:  String,
        ratedAt: Date,
    },

    fishermanRating: {
        rating:  { type: Number, min: 1, max: 5 },
        review:  String,
        ratedAt: Date,
    },

    deliveryBoyRating: {
        rating:  { type: Number, min: 1, max: 5 },
        review:  String,
        ratedAt: Date,
    },

    cancellationReason: String,
    cancelledBy: {
        type: String,
        enum: ["buyer", "fisherman", "admin"],
    },
    cancelledAt: Date,

    dispute: {
        raisedBy: {
            type: String,
            enum: ["buyer", "fisherman", "delivery_boy"],
        },
        reason:      String,
        description: String,
        status: {
            type: String,
            enum: ["open", "investigating", "resolved", "closed"],
        },
        resolution: String,
        raisedAt:   Date,
        resolvedAt: Date,
    },

    timeline: [{
        status:    String,
        timestamp: { type: Date, default: Date.now },
        updatedBy: String,
        notes:     String,
    }],

    buyerInstructions: String,

    coldChainRequired: {
        type:    Boolean,
        default: true,
    },

}, { timestamps: true });

// ── Indexes ───────────────────────────────────────────────
orderSchema.index({ "pickupLocation.coordinates":  "2dsphere" });
orderSchema.index({ "deliveryLocation.coordinates": "2dsphere" });
orderSchema.index({ fisherman:   1, status: 1 });
orderSchema.index({ buyer:       1, status: 1 });
orderSchema.index({ deliveryBoy: 1, status: 1 });
orderSchema.index({ orderNumber: 1 });

export default mongoose.model("Order", orderSchema);