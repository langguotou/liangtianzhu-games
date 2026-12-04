const mongoose = require('mongoose');

const progressSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    gameKey: {
      type: String,
      required: true,
      trim: true
    },
    unlockedLevel: {
      type: Number,
      default: 1,
      min: 1
    },
    highestLevel: {
      type: Number,
      default: 1,
      min: 1
    },
    bestScore: {
      type: Number,
      default: 0
    },
    // Arbitrary per-game save data (inventory, settings, mid-level state...)
    state: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    playCount: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

progressSchema.index({ user: 1, gameKey: 1 }, { unique: true });

module.exports = mongoose.model('Progress', progressSchema);
