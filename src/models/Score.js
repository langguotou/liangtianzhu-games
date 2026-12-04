const mongoose = require('mongoose');

const scoreSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    gameKey: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    score: {
      type: Number,
      required: true,
      min: 0
    },
    level: {
      type: Number,
      default: 1
    },
    durationMs: {
      type: Number,
      default: 0
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
);

// Leaderboard query: best score per game, fastest first for ties
scoreSchema.index({ gameKey: 1, score: -1, createdAt: 1 });
// Personal history
scoreSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Score', scoreSchema);
