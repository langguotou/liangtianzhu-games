const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array().map((e) => e.msg)
    });
  }
  next();
};

router.post(
  '/register',
  [
    body('username').trim().isLength({ min: 3, max: 20 }).withMessage('用户名需为 3-20 个字符'),
    body('password').isLength({ min: 6, max: 72 }).withMessage('密码需为 6-72 个字符')
  ],
  validate,
  async (req, res, next) => {
    try {
      const { username, password, displayName } = req.body;
      const existing = await User.findOne({ username });
      if (existing) {
        return res.status(409).json({ error: '用户名已被占用' });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await User.create({
        username,
        passwordHash,
        displayName: displayName || username
      });
      res.status(201).json({ token: signToken(user), user: user.toPublic() });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/login',
  [
    body('username').trim().notEmpty().withMessage('请输入用户名'),
    body('password').notEmpty().withMessage('请输入密码')
  ],
  validate,
  async (req, res, next) => {
    try {
      const { username, password } = req.body;
      const user = await User.findOne({ username }).select('+passwordHash');
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ error: '用户名或密码错误' });
      }
      user.lastLoginAt = new Date();
      await user.save();
      res.json({ token: signToken(user), user: user.toPublic() });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

module.exports = router;
