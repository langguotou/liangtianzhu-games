const express = require('express');
const Progress = require('../models/Progress');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/progress — all games for the current user
router.get('/', async (req, res, next) => {
  try {
    const items = await Progress.find({ user: req.user._id }).sort({ updatedAt: -1 });
    res.json({ progress: items });
  } catch (err) {
    next(err);
  }
});

// GET /api/progress/:gameKey
router.get('/:gameKey', async (req, res, next) => {
  try {
    const item = await Progress.findOne({
      user: req.user._id,
      gameKey: req.params.gameKey
    });
    if (!item) {
      return res.json({ progress: null });
    }
    res.json({ progress: item });
  } catch (err) {
    next(err);
  }
});

// PUT /api/progress/:gameKey — save progress (levels, best score, arbitrary state)
router.put('/:gameKey', async (req, res, next) => {
  try {
    const { unlockedLevel, highestLevel, bestScore, state, playCount } = req.body;

    const inc = {};
    if (typeof playCount === 'number' && playCount > 0) inc.playCount = playCount;

    const max = {};
    if (typeof unlockedLevel === 'number') max.unlockedLevel = unlockedLevel;
    if (typeof highestLevel === 'number') max.highestLevel = highestLevel;
    if (typeof bestScore === 'number') max.bestScore = bestScore;

    const set = {};
    if (state !== undefined) set.state = state;

    const update = {};
    if (Object.keys(inc).length) update.$inc = inc;
    if (Object.keys(max).length) update.$max = max;
    if (Object.keys(set).length) update.$set = set;
    if (!Object.keys(update).length) {
      return res.status(400).json({ error: '没有要保存的进度' });
    }

    const item = await Progress.findOneAndUpdate(
      { user: req.user._id, gameKey: req.params.gameKey },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ progress: item });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
