import mongoose from 'mongoose';

/**
 * UpcomingFish Schema
 * Represents expected fish arrivals (Upcoming Fish page)
 * Once arrived, admin moves it → Fish collection via "Move to Available"
 */
const upcomingFishSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Fish name is required'],
      trim: true,
    },

    emoji: { type: String, default: '🐟' },

    expectedQty: {
      type: Number,
      required: [true, 'Expected quantity is required'],
      min: 1,
    },

    pricePerKg: {
      type: Number,
      required: [true, 'Price per kg is required'],
      min: 0,
    },

    expectedArrivalDate: {
      type: Date,
      required: [true, 'Expected arrival date is required'],
    },

    source: {
      type: String,
      trim: true,
      // fisherman name / region, e.g. "Karwar Fisheries"
    },

    // 'pending' → waiting; 'arrived' → moved to Fish inventory
    status: {
      type: String,
      enum: ['pending', 'arrived', 'cancelled'],
      default: 'pending',
    },

    // Reference to Fish doc created when moved to available
    movedToFishId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Fish',
      default: null,
    },
  },
  { timestamps: true }
);

const UpcomingFish = mongoose.model('UpcomingFish', upcomingFishSchema);

export default UpcomingFish;