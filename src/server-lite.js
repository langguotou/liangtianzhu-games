require('dotenv').config();

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '256kb' }));
app.use(cors());
app.use(express.static(__dirname));

// ---------- helpers ----------

function signToken(user) {
  return jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '30d' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '请先登录' });
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: '用户不存在' });
    req.user = user;
    next();
  } catch (e) {
    res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name || u.username,
    avatar: u.avatar || '',
    totalScore: u.total_score,
    gamesPlayed: u.games_played
  };
}

// ---------- auth ----------

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: '用户名需为 3-20 个字符' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: '密码至少 6 位' });
    }
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return res.status(409).json({ error: '用户名已被占用' });

    const hash = await bcrypt.hash(password, 10);
    const info = db
      .prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)')
      .run(username, hash, username);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }
    db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// ---------- scores ----------

app.post('/api/scores', requireAuth, (req, res, next) => {
  try {
    const { gameKey, score, level, durationMs, metadata } = req.body || {};
    if (!gameKey || typeof gameKey !== 'string') {
      return res.status(400).json({ error: 'gameKey 无效' });
    }
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: 'score 必须是非负数字' });
    }

    const insert = db.prepare(
      'INSERT INTO scores (user_id, game_key, score, level, duration_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const info = insert.run(
      req.user.id,
      gameKey,
      score,
      level || 1,
      durationMs || 0,
      JSON.stringify(metadata || {})
    );

    db.prepare(
      'UPDATE users SET total_score = total_score + ?, games_played = games_played + 1 WHERE id = ?'
    ).run(score, req.user.id);

    db.prepare(
      `INSERT INTO progress (user_id, game_key, best_score) VALUES (?, ?, ?)
       ON CONFLICT(user_id, game_key) DO UPDATE SET
         best_score = MAX(best_score, excluded.best_score),
         updated_at = CURRENT_TIMESTAMP`
    ).run(req.user.id, gameKey, score);

    const row = db.prepare('SELECT * FROM scores WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ score: row });
  } catch (err) {
    next(err);
  }
});

app.get('/api/scores/leaderboard/:gameKey', (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const rows = db
      .prepare(
        `SELECT u.username,
                COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name,
                u.avatar,
                MAX(s.score) AS score,
                MIN(s.created_at) AS achieved_at
         FROM scores s
         JOIN users u ON u.id = s.user_id
         WHERE s.game_key = ?
         GROUP BY s.user_id
         ORDER BY score DESC, achieved_at ASC
         LIMIT ?`
      )
      .all(req.params.gameKey, limit);

    res.json({
      gameKey: req.params.gameKey,
      entries: rows.map((r, i) => ({
        rank: i + 1,
        username: r.username,
        displayName: r.display_name,
        avatar: r.avatar,
        score: r.score,
        achievedAt: r.achieved_at
      }))
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/scores/me', requireAuth, (req, res, next) => {
  try {
    const filter = ['s.user_id = ?'];
    const params = [req.user.id];
    if (req.query.gameKey) {
      filter.push('s.game_key = ?');
      params.push(req.query.gameKey);
    }
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const rows = db
      .prepare(
        `SELECT s.* FROM scores s WHERE ${filter.join(' AND ')}
         ORDER BY s.created_at DESC LIMIT ?`
      )
      .all(...params, limit);
    res.json({ scores: rows });
  } catch (err) {
    next(err);
  }
});

app.get('/api/scores/rank/:gameKey', requireAuth, (req, res, next) => {
  try {
    const mine = db
      .prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, req.params.gameKey);

    if (!mine || mine.best === null) {
      return res.json({ rank: null, score: null, totalPlayers: 0 });
    }

    const better = db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT user_id, MAX(score) AS best FROM scores
           WHERE game_key = ? GROUP BY user_id
         ) WHERE best > ?`
      )
      .get(req.params.gameKey, mine.best);

    const total = db
      .prepare(
        'SELECT COUNT(DISTINCT user_id) AS n FROM scores WHERE game_key = ?'
      )
      .get(req.params.gameKey);

    res.json({ rank: better.n + 1, score: mine.best, totalPlayers: total.n });
  } catch (err) {
    next(err);
  }
});

// ---------- progress ----------

app.get('/api/progress', requireAuth, (req, res, next) => {
  try {
    const rows = db
      .prepare('SELECT * FROM progress WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user.id);
    res.json({ progress: rows });
  } catch (err) {
    next(err);
  }
});

app.get('/api/progress/:gameKey', requireAuth, (req, res, next) => {
  try {
    const row = db
      .prepare('SELECT * FROM progress WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, req.params.gameKey);
    res.json({ progress: row || null });
  } catch (err) {
    next(err);
  }
});

app.put('/api/progress/:gameKey', requireAuth, (req, res, next) => {
  try {
    const { unlockedLevel, highestLevel, bestScore, state, playCount } = req.body || {};
    const gameKey = req.params.gameKey;

    db.prepare(
      `INSERT INTO progress (user_id, game_key, unlocked_level, highest_level, best_score, state, play_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, game_key) DO UPDATE SET
         unlocked_level = MAX(unlocked_level, excluded.unlocked_level),
         highest_level = MAX(highest_level, excluded.highest_level),
         best_score = MAX(best_score, excluded.best_score),
         state = CASE WHEN excluded.state != '{}' THEN excluded.state ELSE state END,
         play_count = play_count + excluded.play_count,
         updated_at = CURRENT_TIMESTAMP`
    ).run(
      req.user.id,
      gameKey,
      unlockedLevel || 1,
      highestLevel || 1,
      bestScore || 0,
      JSON.stringify(state || {}),
      playCount || 0
    );

    const row = db
      .prepare('SELECT * FROM progress WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, gameKey);
    res.json({ progress: row });
  } catch (err) {
    next(err);
  }
});

// ---------- health ----------

app.get('/health', (req, res) => {
  res.json({ ok: true, db: 'sqlite', time: new Date().toISOString() });
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(require('path').join(__dirname, '..', 'index.html'));
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器错误' });
});

app.listen(PORT, () => console.log(`API listening on port ${PORT}`));
