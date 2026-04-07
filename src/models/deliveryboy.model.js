import mongoose from "mongoose";

//delivery (updated)
const deliveryBoySchema = new mongoose.Schema({

    name: {
        type: String,
        required: true,
        trim: true
    },
    phone: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        trim: true,
        lowercase: true
    },
    profilePhoto: {
        type: String
    },
    vehicleType: {
        type: String,
        enum: ["bike", "van", "refrigerated_truck"],
        required: true
    },
    vehicleNumber: {
        type: String,
        required: true
    },
    licenseNumber: {
        type: String,
        required: true
    },
    currentOrder: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        default: null
    },

    completedDeliveries: [{
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order"
        },
        completedAt: Date,
        earnings: Number,
        rating: Number
    }],

    currentLocation: {
        type: {
            type: String,
            enum: ['Point'],
            default: 'Point'
        },
        coordinates: {
            type: [Number],
            default: [0, 0]
        }
    },
    isAvailable: {
        type: Boolean,
        default: true
    },
    isOnline: {
        type: Boolean,
        default: false
    },

    totalEarnings: {
        type: Number,
        default: 0
    },
    pendingEarnings: {
        type: Number,
        default: 0
    },
    avgRating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    totalDeliveries: {
        type: Number,
        default: 0
    },

    isVerified: {
        type: Boolean,
        default: false
    },
    documentsSubmitted: {
        type: Boolean,
        default: false
    },
    bankAccount: {
        accountNumber: String,
        ifscCode: String,
        accountHolderName: String
    }
}, {
    timestamps: true
});


deliveryBoySchema.index({ currentLocation: '2dsphere' });

export default mongoose.model("DeliveryBoy", deliveryBoySchema);