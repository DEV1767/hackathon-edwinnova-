import mongoose from 'mongoose';

/**
 * Notification Schema
 * Bell-icon notifications shown in admin topbar
 */
const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'new_order', 
        'order_delivered', 
        'low_stock', 
        'upcoming_arrival', 
        'order_rejected', 
        'payment_received'
      ],
      required: true,
    },

    title: { type: String },
    message: { type: String, required: true },

    isRead: { type: Boolean, default: false },

    // Optional: link to the relevant document
    refModel: { 
      type: String, 
      enum: ['Order', 'Fish', 'UpcomingFish', 'Payment'] 
    },
    refId: { type: mongoose.Schema.Types.ObjectId },

    // Target admin user (null = broadcast to all admins)
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;