const express = require('express');
const mongoose = require('mongoose');
const Score = require('../models/Score');
const Progress = require('../models/Progress');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/scores — submit a score for a game
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { gameKey, score, level, durationMs, metadata } = req.body;

    if (!gameKey || typeof gameKey !== 'string' || gameKey.length > 60) {
      return res.status(400).json({ error: 'gameKey 无效' });
    }
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: 'score 必须是非负数字' });
    }

    const entry = await Score.create({
      user: req.user._id,
      gameKey,
      score,
      level: level || 1,
      durationMs: durationMs || 0,
      metadata: metadata || {}
    });

    // Keep the user's aggregate total and per-game best in sync
    req.user.totalScore += score;
    req.user.gamesPlayed += 1;
    await req.user.save();

    await Progress.findOneAndUpdate(
      { user: req.user._id, gameKey },
      {
        $max: { bestScore: score },
        $setOnInsert: { unlockedLevel: 1, highestLevel: 1 }
      },
      { upsert: true }
    );

    res.status(201).json({ score: entry });
  } catch (err) {
    next(err);
  }
});

// GET /api/scores/leaderboard/:gameKey?limit=20
router.get('/leaderboard/:gameKey', optionalAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const rows = await Score.aggregate([
      { $match: { gameKey: req.params.gameKey } },
      // best entry per user
      { $sort: { score: -1, createdAt: 1 } },
      {
        $group: {
          _id: '$user',
          score: { $first: '$score' },
          level: { $first: '$level' },
          achievedAt: { $first: '$createdAt' }
        }
      },
      { $sort: { score: -1, achievedAt: 1 } },
      { $limit: limit },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          username: '$user.username',
          displayName: { $ifNull: ['$user.displayName', '$user.username'] },
          avatar: '$user.avatar',
          score: 1,
          level: 1,
          achievedAt: 1
        }
      }
    ]);

    res.json({
      gameKey: req.params.gameKey,
      entries: rows.map((r, i) => ({ rank: i + 1, ...r }))
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/scores/me?gameKey=xxx — my score history
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const filter = { user: req.user._id };
    if (req.query.gameKey) filter.gameKey = req.query.gameKey;
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const scores = await Score.find(filter).sort({ createdAt: -1 }).limit(limit);
    res.json({ scores });
  } catch (err) {
    next(err);
  }
});

// GET /api/scores/rank/:gameKey — my rank in a game
router.get('/rank/:gameKey', requireAuth, async (req, res, next) => {
  try {
    const best = await Score.findOne({ user: req.user._id, gameKey: req.params.gameKey })
      .sort({ score: -1 })
      .lean();

    if (!best) {
      return res.json({ rank: null, score: null, totalPlayers: 0 });
    }

    const betterCount = await Score.aggregate([
      { $match: { gameKey: req.params.gameKey } },
      { $group: { _id: '$user', score: { $max: '$score' } } },
      { $match: { score: { $gt: best.score } } },
      { $count: 'n' }
    ]);

    const players = await Score.aggregate([
      { $match: { gameKey: req.params.gameKey } },
      { $group: { _id: '$user' } },
      { $count: 'n' }
    ]);

    res.json({
      rank: (betterCount[0]?.n || 0) + 1,
      score: best.score,
      totalPlayers: players[0]?.n || 0
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
