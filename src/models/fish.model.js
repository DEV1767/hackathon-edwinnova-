import mongoose from 'mongoose';

/**
 * Fish Schema
 * Represents fish currently available in inventory (Fish Management page)
 */
const fishSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Fish name is required'],
      trim: true,
    },

    emoji: { type: String, default: '🐟' },

    category: {
      type: String,
      enum: ['Saltwater', 'Freshwater', 'Premium'],
      required: true,
    },

    pricePerKg: {
      type: Number,
      required: [true, 'Price per kg is required'],
      min: 0,
    },

    availableQty: {
      type: Number,
      required: [true, 'Available quantity is required'],
      min: 0,
      default: 0,
    },

    description: { type: String, trim: true },

    imageUrl: { type: String },         // Uploaded image URL (S3 / Cloudinary)

    inStock: { type: Boolean, default: true },

    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Auto-set inStock false when qty hits 0
fishSchema.pre('save', function () {
  if (this.availableQty <= 0) {
    this.inStock = false;
  }
});

const Fish = mongoose.model('Fish', fishSchema);

export default Fish;