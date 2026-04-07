import mongoose from 'mongoose';

/**
 * Payment Schema
 * Tracks payment records linked to Orders (Payments page)
 */
const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },

    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Refunded'],
      default: 'Pending',
    },

    method: {
      type: String,
      enum: ['Cash', 'UPI', 'NEFT', 'Cheque', 'Other'],
      default: 'Cash',
    },

    transactionId: { type: String, trim: true },   // UPI / bank ref

    paidAt: { type: Date },

    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;