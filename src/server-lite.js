require('dotenv').config();

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '256kb' }));
app.use(cors());

// ---------- 静态资源：分层缓存 ----------
// 带内容哈希的目录（/releases/<hash>/）内容永不改变 → 一年 immutable
// 图片/音频/模型等媒体 → 7 天，回访不发请求（这是省带宽的大头）
// HTML/JS/CSS/JSON → 每次用 ETag 校验（304 不重传），保证改完立刻生效
const HASHED_DIR = /\/releases\/[0-9a-f]{8,}\//i;
const MEDIA_EXT = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|bmp|woff2?|ttf|otf|eot|mp3|wav|ogg|oga|m4a|aac|mp4|webm|glb|gltf|fbx|obj|mtl|bin|ktx2|basis|hdr|exr|dds|wasm)$/i;
const CODE_EXT = /\.(?:js|mjs|css|json|map|html?)$/i;

// 不对外暴露数据库文件与依赖目录
app.use(function (req, res, next) {
  if (/^\/(?:data|node_modules|\.)/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
});

app.use(express.static(__dirname, {
  etag: true,
  lastModified: true,
  setHeaders: function (res, filePath) {
    var p = String(filePath).replace(/\\/g, '/');
    if (HASHED_DIR.test(p)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (MEDIA_EXT.test(p)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    } else if (CODE_EXT.test(p)) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  }
}));

// ---------- helpers ----------

function signToken(user) {
  return jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '30d' });
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '请先登录' });
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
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
    gamesPlayed: u.games_played,
    isGuest: !!u.is_guest,
    guestNo: u.guest_no || null
  };
}

// ---------- auth ----------

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: '用户名需为 3-20 个字符' });
    }
    if (/^guest_/i.test(username)) {
      return res.status(400).json({ error: '该用户名前缀已被系统保留，请换一个' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: '密码至少 6 位' });
    }
    const exists = await db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return res.status(409).json({ error: '用户名已被占用' });

    const hash = await bcrypt.hash(password, 10);
    const info = await db
      .prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)')
      .run(username, hash, username);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const user = await db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }
    await db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// ---------- guest ----------

// 同一 IP 每小时最多新建 12 个游客，防止脚本刷出成千上万个号
const guestCreates = new Map();
function allowGuestCreate(ip) {
  const now = Date.now();
  const WINDOW = 60 * 60 * 1000;
  const MAX = 12;
  const rec = guestCreates.get(ip);
  if (!rec || now > rec.resetAt) {
    guestCreates.set(ip, { count: 1, resetAt: now + WINDOW });
    return true;
  }
  rec.count += 1;
  return rec.count <= MAX;
}

app.post('/api/auth/guest', async (req, res, next) => {
  try {
    // 带着有效令牌来的：游客复用原号，正式账号原样返回
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      try {
        const payload = jwt.verify(header.slice(7), JWT_SECRET);
        const known = await db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
        if (known) {
          await db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(known.id);
          return res.json({ token: signToken(known), user: publicUser(known) });
        }
      } catch (e) {
        // 令牌过期或伪造，按新访客处理
      }
    }

    if (!allowGuestCreate(req.ip)) {
      return res.status(429).json({ error: '游客创建过于频繁，请稍后再试' });
    }

    const no = (await db.prepare('SELECT COALESCE(MAX(guest_no), 0) + 1 AS n FROM users WHERE is_guest = 1').get()).n;
    const uname = 'guest_' + crypto.randomBytes(5).toString('hex');
    const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
    const info = await db
      .prepare(
        'INSERT INTO users (username, password_hash, display_name, is_guest, guest_no) VALUES (?, ?, ?, 1, ?)'
      )
      .run(uname, hash, '游客' + no, no);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

// ---------- scores ----------

// ---------- farm（农场存档）----------

app.get('/api/farm/save', requireAuth, async (req, res, next) => {
  try {
    const row = await db.prepare('SELECT data, rev, updated_at FROM farm_saves WHERE user_id = ?')
      .get(req.user.id);
    res.json({
      data: row ? row.data : null,
      rev: row ? (row.rev || 0) : 0,
      updatedAt: row ? row.updated_at : null
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/farm/save', requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = body.data;
    if (typeof data !== 'string' || !data.trim()) {
      return res.status(400).json({ error: 'data 无效' });
    }
    if (data.length > 512 * 1024) {
      return res.status(413).json({ error: '存档过大' });
    }

    const cur = await db.prepare('SELECT rev FROM farm_saves WHERE user_id = ?').get(req.user.id);
    const serverRev = cur ? (cur.rev || 0) : 0;

    // 带了版本号且落后于服务端：说明管理员刚改过，拒绝覆盖并把最新存档交回去
    if (body.rev !== undefined && Number(body.rev) < serverRev) {
      const latest = await db.prepare('SELECT data, rev FROM farm_saves WHERE user_id = ?')
        .get(req.user.id);
      return res.status(409).json({
        error: '存档已被更新，以云端为准',
        data: latest ? latest.data : null,
        rev: serverRev
      });
    }

    const nextRev = serverRev + 1;
    await db.prepare(
      `INSERT INTO farm_saves (user_id, data, rev, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         data = excluded.data,
         rev = excluded.rev,
         updated_at = CURRENT_TIMESTAMP`
    ).run(req.user.id, data, nextRev);

    res.json({ ok: true, size: data.length, rev: nextRev });
  } catch (err) {
    next(err);
  }
});

// 兑换码：可选奖励，每用户每码一次
const FARM_REDEEM_CODES = {
  ltznb: { gems: 5000, coins: 20000, xp: 1000 },
  '123': { gems: 5000, coins: 20000, xp: 1000 }
};

app.post('/api/farm/redeem', requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const code = String(body.code || '').trim().toLowerCase();
    const kind = String(body.kind || '').trim();

    const cfg = FARM_REDEEM_CODES[code];
    if (!cfg) return res.status(400).json({ error: '兑换码无效' });
    if (['gems', 'coins', 'xp'].indexOf(kind) < 0) {
      return res.status(400).json({ error: '请选择要兑换的奖励' });
    }

    const unlimited = code === '123';
    if (!unlimited) {
      const used = await db.prepare('SELECT 1 AS n FROM farm_redeems WHERE user_id = ? AND code = ?')
        .get(req.user.id, code);
      if (used) return res.status(400).json({ error: '这个兑换码你已经用过了' });
    }

    const row = await db.prepare('SELECT data FROM farm_saves WHERE user_id = ?').get(req.user.id);
    if (!row) return res.status(400).json({ error: '请先进入一次农场，再回来兑换' });

    let o;
    try { o = JSON.parse(row.data); } catch (e) {
      return res.status(400).json({ error: '存档格式异常' });
    }

    const add = cfg[kind];
    o[kind] = (Number(o[kind]) || 0) + add;

    await db.prepare(
      'UPDATE farm_saves SET data = ?, rev = COALESCE(rev, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?'
    ).run(JSON.stringify(o), req.user.id);
    if (!unlimited) {
      await db.prepare('INSERT INTO farm_redeems (user_id, code, kind) VALUES (?, ?, ?)')
        .run(req.user.id, code, kind);
    }

    res.json({
      ok: true,
      kind: kind,
      added: add,
      unlimited: unlimited,
      farm: {
        coins: Number(o.coins) || 0,
        gems: Number(o.gems) || 0,
        xp: Number(o.xp) || 0,
        lvl: Number(o.lvl) || 1
      }
    });
  } catch (err) {
    next(err);
  }
});

// ---------- points（游玩时长积分）----------

app.post('/api/points', requireAuth, async (req, res, next) => {
  try {
    const raw = Number((req.body || {}).seconds);
    if (!Number.isFinite(raw) || raw <= 0) {
      return res.status(400).json({ error: 'seconds 无效' });
    }
    // 单次最多计 1 小时，避免脚本刷分
    const seconds = Math.min(Math.floor(raw), 3600);
    // 时长积分与游戏分数累计进同一个 total_score；play_seconds 单列存时长，便于后台区分
    await db.prepare(
      `UPDATE users SET
         play_seconds = COALESCE(play_seconds, 0) + ?,
         total_score = COALESCE(total_score, 0) + ?
       WHERE id = ?`
    ).run(seconds, seconds, req.user.id);
    const row = await db.prepare('SELECT total_score, play_seconds FROM users WHERE id = ?').get(req.user.id);
    res.json({
      points: (row && row.total_score) || 0,
      seconds: (row && row.play_seconds) || 0,
      added: seconds
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/scores', requireAuth, async (req, res, next) => {
  try {
    const { gameKey, score, level, durationMs, metadata } = req.body || {};
    if (!gameKey || typeof gameKey !== 'string') {
      return res.status(400).json({ error: 'gameKey 无效' });
    }
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: 'score 必须是非负数字' });
    }

    const info = await db.prepare(
      'INSERT INTO scores (user_id, game_key, score, level, duration_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      req.user.id,
      gameKey,
      score,
      level || 1,
      durationMs || 0,
      JSON.stringify(metadata || {})
    );

    await db.prepare(
      'UPDATE users SET total_score = total_score + ?, games_played = games_played + 1 WHERE id = ?'
    ).run(score, req.user.id);

    await db.prepare(
      `INSERT INTO progress (user_id, game_key, best_score) VALUES (?, ?, ?)
       ON CONFLICT(user_id, game_key) DO UPDATE SET
         best_score = MAX(best_score, excluded.best_score),
         updated_at = CURRENT_TIMESTAMP`
    ).run(req.user.id, gameKey, score);

    const row = await db.prepare('SELECT * FROM scores WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ score: row });
  } catch (err) {
    next(err);
  }
});

/* ───────────── 联运 / 外链游戏埋点（对账用，不含游戏内容） ─────────────
   open  : 打开时登记一条记录，返回 playId
   close : 关闭时回填停留时长（sendBeacon 也能发）
   stats : 按游戏/渠道聚合，用于跟运营方核对分成           */

app.post('/api/partner/open', async (req, res, next) => {
  try {
    const body = req.body || {};
    const gameKey = String(body.gameKey || '').slice(0, 40).trim();
    if (!gameKey) return res.status(400).json({ error: 'gameKey 无效' });
    const userId = gameUser(req);
    const info = await db.prepare(
      'INSERT INTO partner_plays (user_id, game_key, channel, uid) VALUES (?, ?, ?, ?)'
    ).run(userId, gameKey, String(body.channel || '').slice(0, 40), String(body.uid || '').slice(0, 64));
    res.status(201).json({ ok: true, playId: info.lastInsertRowid });
  } catch (err) { next(err); }
});

app.post('/api/partner/close', async (req, res, next) => {
  try {
    const body = req.body || {};
    const playId = Number(body.playId) || 0;
    if (!playId) return res.status(400).json({ error: 'playId 无效' });
    // 单次上限 12 小时，防止开着页面过夜把时长刷爆
    const dur = Math.max(0, Math.min(Number(body.durationMs) || 0, 12 * 3600 * 1000));
    await db.prepare(
      'UPDATE partner_plays SET duration_ms = ?, closed_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(Math.round(dur), playId);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

app.get('/api/partner/stats', async (req, res, next) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
    const rows = await db.prepare(
      `SELECT game_key,
              IFNULL(channel, '') AS channel,
              COUNT(*) AS opens,
              COUNT(DISTINCT IFNULL(user_id, 0)) AS users,
              SUM(duration_ms) AS total_ms,
              SUM(CASE WHEN duration_ms > 0 THEN 1 ELSE 0 END) AS sessions
       FROM partner_plays
       WHERE opened_at >= datetime('now', ?)
       GROUP BY game_key, channel
       ORDER BY opens DESC`
    ).all('-' + days + ' days');
    res.json({
      days: days,
      entries: rows.map(function (r) {
        const sec = Math.round(Number(r.total_ms || 0) / 1000);
        return {
          gameKey: r.game_key,
          channel: r.channel,
          opens: Number(r.opens || 0),
          users: Number(r.users || 0),
          minutes: Math.round(sec / 60),
          avgMinutes: r.sessions ? Math.round(sec / r.sessions / 6) / 10 : 0
        };
      })
    });
  } catch (err) { next(err); }
});

app.get('/api/scores/leaderboard/:gameKey', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const rows = await db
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

app.get('/api/scores/me', requireAuth, async (req, res, next) => {
  try {
    const filter = ['s.user_id = ?'];
    const params = [req.user.id];
    if (req.query.gameKey) {
      filter.push('s.game_key = ?');
      params.push(req.query.gameKey);
    }
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const rows = await db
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

app.get('/api/scores/rank/:gameKey', requireAuth, async (req, res, next) => {
  try {
    const mine = await db
      .prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, req.params.gameKey);

    if (!mine || mine.best === null) {
      return res.json({ rank: null, score: null, totalPlayers: 0 });
    }

    const better = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT user_id, MAX(score) AS best FROM scores
           WHERE game_key = ? GROUP BY user_id
         ) WHERE best > ?`
      )
      .get(req.params.gameKey, mine.best);

    const total = await db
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

app.get('/api/progress', requireAuth, async (req, res, next) => {
  try {
    const rows = await db
      .prepare('SELECT * FROM progress WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user.id);
    res.json({ progress: rows });
  } catch (err) {
    next(err);
  }
});

app.get('/api/progress/:gameKey', requireAuth, async (req, res, next) => {
  try {
    const row = await db
      .prepare('SELECT * FROM progress WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, req.params.gameKey);
    res.json({ progress: row || null });
  } catch (err) {
    next(err);
  }
});

app.put('/api/progress/:gameKey', requireAuth, async (req, res, next) => {
  try {
    const { unlockedLevel, highestLevel, bestScore, state, playCount } = req.body || {};
    const gameKey = req.params.gameKey;

    await db.prepare(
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

    const row = await db
      .prepare('SELECT * FROM progress WHERE user_id = ? AND game_key = ?')
      .get(req.user.id, gameKey);
    res.json({ progress: row });
  } catch (err) {
    next(err);
  }
});

// ---------- admin ----------

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';const ADMIN_TOKEN_TTL = '12h';

const loginAttempts = new Map();
function allowAdminAttempt(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  rec.count += 1;
  return rec.count <= 5;
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '需要管理员登录' });
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    if (!payload || payload.role !== 'admin') {
      return res.status(403).json({ error: '权限不足' });
    }
    req.admin = payload;
    next();
  } catch (e) {
    res.status(401).json({ error: '管理登录已过期，请重新登录' });
  }
}

function adminUserRow(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name || u.username,
    avatar: u.avatar || '',
    totalScore: u.total_score,
    gamesPlayed: u.games_played,
    playSeconds: u.play_seconds || 0,
    lastLoginAt: u.last_login_at,
    createdAt: u.created_at,
    isGuest: !!u.is_guest,
    guestNo: u.guest_no || null,
    scoreCount: u.score_count !== undefined ? u.score_count : undefined,
    bestScore: u.best_score !== undefined ? u.best_score : undefined
  };
}

// 改过分数记录后，把用户的汇总字段按明细重算，避免统计漂移
// 注意：total_score = 游戏分数明细之和 + 时长积分（play_seconds），否则会把时长积分抹掉
async function recalcUser(userId) {
  await db.prepare(
    `UPDATE users SET
       total_score = (SELECT COALESCE(SUM(score), 0) FROM scores WHERE user_id = ?)
                     + COALESCE(play_seconds, 0),
       games_played = (SELECT COUNT(*) FROM scores WHERE user_id = ?)
     WHERE id = ?`
  ).run(userId, userId, userId);
}

app.post('/api/admin/login', async (req, res) => {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ error: '服务端未配置 ADMIN_PASSWORD，管理后台已禁用' });
  }
  if (!allowAdminAttempt(req.ip)) {
    return res.status(429).json({ error: '尝试过于频繁，请 5 分钟后再试' });
  }
  const { password } = req.body || {};
  if (!password || !safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: '管理密码错误' });
  }
  loginAttempts.delete(req.ip);
  res.json({ token: jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: ADMIN_TOKEN_TTL }) });
});

app.get('/api/admin/overview', requireAdmin, async (req, res, next) => {
  try {
    const users = (await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n;
    const guests = (await db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_guest = 1').get()).n;
    const scores = (await db.prepare('SELECT COUNT(*) AS n FROM scores').get()).n;
    const totalScore = (await db.prepare('SELECT COALESCE(SUM(score), 0) AS n FROM scores').get()).n;
    const usersToday = (await db.prepare("SELECT COUNT(*) AS n FROM users WHERE date(created_at) = date('now')").get()).n;
    const playersToday = (await db.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM scores WHERE date(created_at) = date('now')").get()).n;
    const totalDuration = (await db.prepare('SELECT COALESCE(SUM(duration_ms), 0) AS n FROM scores').get()).n;
    const games = await db
      .prepare(
        `SELECT game_key AS gameKey, COUNT(*) AS plays, COUNT(DISTINCT user_id) AS players,
                COALESCE(MAX(score), 0) AS best,
                COALESCE(SUM(score), 0) AS totalScore,
                COALESCE(SUM(duration_ms), 0) AS totalDuration,
                MAX(created_at) AS lastPlayed
         FROM scores GROUP BY game_key ORDER BY plays DESC`
      )
      .all();
    res.json({ users, guests, scores, totalScore, totalDuration, usersToday, playersToday, games });
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/users', requireAdmin, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const offset = (page - 1) * limit;
    const orders = {
      new: 'u.id DESC',
      old: 'u.id ASC',
      score: 'u.total_score DESC',
      active: 'u.last_login_at DESC'
    };
    const order = orders[req.query.sort] || orders.new;

    let where = '';
    const params = [];
    if (q) {
      where = 'WHERE u.username LIKE ? OR COALESCE(u.display_name, \'\') LIKE ?';
      params.push('%' + q + '%', '%' + q + '%');
    }

    const total = (await db.prepare(`SELECT COUNT(*) AS n FROM users u ${where}`).get(...params)).n;
    const rows = await db
      .prepare(
        `SELECT u.*,
                (SELECT COUNT(*) FROM scores s WHERE s.user_id = u.id) AS score_count,
                (SELECT COALESCE(MAX(score), 0) FROM scores s WHERE s.user_id = u.id) AS best_score
         FROM users u ${where} ORDER BY ${order} LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    res.json({ total, page, limit, users: rows.map(adminUserRow) });
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/users/:id', requireAdmin, async (req, res, next) => {
  try {
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
    if (!user) return res.status(404).json({ error: '用户不存在' });
    const scores = await db
      .prepare('SELECT * FROM scores WHERE user_id = ? ORDER BY id DESC LIMIT 200')
      .all(user.id);
    const progress = await db
      .prepare('SELECT * FROM progress WHERE user_id = ? ORDER BY updated_at DESC')
      .all(user.id);
    const farmRow = await db
      .prepare('SELECT data, updated_at FROM farm_saves WHERE user_id = ?')
      .get(user.id);
    let farm = null;
    if (farmRow) {
      try {
        const o = JSON.parse(farmRow.data);
        farm = {
          coins: Number(o.coins) || 0,
          gems: Number(o.gems) || 0,
          xp: Number(o.xp) || 0,
          lvl: Number(o.lvl) || 1,
          size: farmRow.data.length,
          updatedAt: farmRow.updated_at
        };
      } catch (e) {
        farm = { error: '存档解析失败', size: farmRow.data.length, updatedAt: farmRow.updated_at };
      }
    }
    res.json({ user: adminUserRow(user), scores, progress, farm });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/admin/users/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: '用户不存在' });

    const { displayName, avatar, password } = req.body || {};

    if (displayName !== undefined) {
      const name = String(displayName).trim();
      if (!name || name.length > 20) {
        return res.status(400).json({ error: '显示名需为 1-20 个字符' });
      }
      await db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, id);
    }

    if (avatar !== undefined) {
      await db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(String(avatar).slice(0, 300), id);
    }

    if (password !== undefined && password !== '') {
      if (String(password).length < 6) {
        return res.status(400).json({ error: '新密码至少 6 位' });
      }
      const hash = await bcrypt.hash(String(password), 10);
      await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
    }

    const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.json({ user: adminUserRow(fresh) });
  } catch (err) {
    next(err);
  }
});

// 修改某玩家的农场存档数值（金币/钻石/经验/等级）
app.patch('/api/admin/farm/:userId', requireAdmin, async (req, res, next) => {
  try {
    const uid = Number(req.params.userId);
    const row = await db.prepare('SELECT data FROM farm_saves WHERE user_id = ?').get(uid);
    if (!row) return res.status(404).json({ error: '该玩家还没有农场存档' });

    let o;
    try { o = JSON.parse(row.data); } catch (e) {
      return res.status(400).json({ error: '存档格式异常，无法编辑' });
    }

    const body = req.body || {};
    ['coins', 'gems', 'xp'].forEach((k) => {
      if (body[k] !== undefined) {
        const v = Math.floor(Number(body[k]));
        o[k] = Number.isFinite(v) ? Math.max(0, v) : 0;
      }
    });
    if (body.lvl !== undefined) {
      const v = Math.floor(Number(body.lvl));
      o.lvl = Number.isFinite(v) ? Math.max(1, v) : 1;
    }

    await db.prepare(
      'UPDATE farm_saves SET data = ?, rev = COALESCE(rev, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?'
    ).run(JSON.stringify(o), uid);

    res.json({
      ok: true,
      farm: {
        coins: Number(o.coins) || 0,
        gems: Number(o.gems) || 0,
        xp: Number(o.xp) || 0,
        lvl: Number(o.lvl) || 1
      }
    });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/users/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    await db.prepare('DELETE FROM scores WHERE user_id = ?').run(id);
    await db.prepare('DELETE FROM progress WHERE user_id = ?').run(id);
    await db.prepare('DELETE FROM farm_saves WHERE user_id = ?').run(id);
    await db.prepare('DELETE FROM users WHERE id = ?').run(id);
    res.json({ ok: true, deleted: adminUserRow(user) });
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/scores', requireAdmin, async (req, res, next) => {
  try {
    const filters = [];
    const params = [];
    if (req.query.userId) {
      filters.push('s.user_id = ?');
      params.push(Number(req.query.userId));
    }
    if (req.query.gameKey) {
      filters.push('s.game_key = ?');
      params.push(String(req.query.gameKey));
    }
    if (req.query.q) {
      filters.push('u.username LIKE ?');
      params.push('%' + String(req.query.q).trim() + '%');
    }
    if (req.query.cheat === '1') {
      filters.push("s.metadata LIKE ?");
      params.push('%"cheatUsed":true%');
    }
    const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const offset = (page - 1) * limit;

    const agg = await db
      .prepare(
        `SELECT COUNT(*) AS n,
                COALESCE(SUM(s.score), 0) AS sumScore,
                COALESCE(SUM(s.duration_ms), 0) AS sumDuration,
                COUNT(DISTINCT s.user_id) AS players
         FROM scores s JOIN users u ON u.id = s.user_id ${where}`
      )
      .get(...params);
    const rows = await db
      .prepare(
        `SELECT s.*, u.username, COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name
         FROM scores s JOIN users u ON u.id = s.user_id
         ${where} ORDER BY s.id DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    res.json({
      total: agg.n,
      sumScore: agg.sumScore,
      sumDuration: agg.sumDuration,
      players: agg.players,
      page, limit,
      scores: rows
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/scores', requireAdmin, async (req, res, next) => {
  try {
    const { userId, gameKey, score, level, durationMs } = req.body || {};
    const user = await db.prepare('SELECT id FROM users WHERE id = ?').get(Number(userId));
    if (!user) return res.status(404).json({ error: '用户不存在' });
    if (!gameKey) return res.status(400).json({ error: '缺少 gameKey' });
    const value = Number(score);
    if (!Number.isFinite(value) || value < 0) {
      return res.status(400).json({ error: 'score 必须是非负数字' });
    }
    const info = await db
      .prepare(
        'INSERT INTO scores (user_id, game_key, score, level, duration_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(user.id, String(gameKey), Math.round(value), Number(level) || 1, Number(durationMs) || 0, '{}');
    await recalcUser(user.id);
    res.status(201).json({ score: await db.prepare('SELECT * FROM scores WHERE id = ?').get(info.lastInsertRowid) });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/admin/scores/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await db.prepare('SELECT * FROM scores WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: '记录不存在' });
    const { score, level, gameKey } = req.body || {};
    if (score !== undefined) {
      const value = Number(score);
      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({ error: 'score 必须是非负数字' });
      }
      await db.prepare('UPDATE scores SET score = ? WHERE id = ?').run(Math.round(value), id);
    }
    if (level !== undefined) {
      await db.prepare('UPDATE scores SET level = ? WHERE id = ?').run(Number(level) || 1, id);
    }
    if (gameKey !== undefined && gameKey !== '') {
      await db.prepare('UPDATE scores SET game_key = ? WHERE id = ?').run(String(gameKey), id);
    }
    await recalcUser(row.user_id);
    await db.prepare(
      `UPDATE progress SET best_score = (SELECT COALESCE(MAX(score), 0) FROM scores WHERE user_id = ? AND game_key = ?)
       WHERE user_id = ? AND game_key = ?`
    ).run(row.user_id, row.game_key, row.user_id, row.game_key);
    res.json({ score: await db.prepare('SELECT * FROM scores WHERE id = ?').get(id) });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/scores/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await db.prepare('SELECT * FROM scores WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: '记录不存在' });
    await db.prepare('DELETE FROM scores WHERE id = ?').run(id);
    await recalcUser(row.user_id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/scores', requireAdmin, async (req, res, next) => {
  try {
    const userId = Number(req.query.userId);
    if (!userId) return res.status(400).json({ error: '缺少 userId' });
    const info = await db.prepare('DELETE FROM scores WHERE user_id = ?').run(userId);
    await recalcUser(userId);
    res.json({ ok: true, removed: info.changes });
  } catch (err) {
    next(err);
  }
});

app.put('/api/admin/progress/:userId/:gameKey', requireAdmin, async (req, res, next) => {
  try {
    const userId = Number(req.params.userId);
    const gameKey = String(req.params.gameKey);
    const user = await db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    const { unlockedLevel, highestLevel, bestScore, playCount } = req.body || {};
    await db.prepare(
      `INSERT INTO progress (user_id, game_key, unlocked_level, highest_level, best_score, play_count, state)
       VALUES (?, ?, ?, ?, ?, ?, '{}')
       ON CONFLICT(user_id, game_key) DO UPDATE SET
         unlocked_level = excluded.unlocked_level,
         highest_level = excluded.highest_level,
         best_score = excluded.best_score,
         play_count = excluded.play_count,
         updated_at = CURRENT_TIMESTAMP`
    ).run(
      userId,
      gameKey,
      Number(unlockedLevel) || 1,
      Number(highestLevel) || 1,
      Number(bestScore) || 0,
      Number(playCount) || 0
    );
    res.json({ progress: await db.prepare('SELECT * FROM progress WHERE user_id = ? AND game_key = ?').get(userId, gameKey) });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/progress/:userId/:gameKey', requireAdmin, async (req, res, next) => {
  try {
    await db.prepare('DELETE FROM progress WHERE user_id = ? AND game_key = ?').run(
      Number(req.params.userId),
      String(req.params.gameKey)
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});


// ---------- 外部游戏接入：奶蛙小窝云存档（/api/v3/cloud/*）----------
// 游戏自带的云端由这里接管：跨端存档、按站点账号存，离开浏览器也不丢
function gameUser(req) {
  const head = String(req.headers['x-ltz-user'] || '').trim();
  const auth = String(req.headers.authorization || '');
  const raw = head || (auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '');
  if (!raw) return null;
  try {
    const payload = jwt.verify(raw, JWT_SECRET);
    if (payload && payload.id) return Number(payload.id);
    if (payload && payload.role === 'admin') return null;
  } catch (e) { /* 过期或非法 */ }
  return null;
}

async function nxwAccount(userId) {
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return null;
  const row = await db.prepare('SELECT * FROM nxw_cloud WHERE user_id = ?').get(userId);
  let hasSave = false;
  try { hasSave = !!(row && row.data && Object.keys(JSON.parse(row.data)).length); } catch (e) { hasSave = false; }
  return {
    ok: true,
    token: signToken(user),
    account_id: 'nw' + user.id,
    social_uid: 's' + user.id,
    username: user.display_name || user.username,
    revision: (row && row.revision) || 0,
    savedAt: (row && row.saved_at) || 0,
    hasSave: hasSave,
    created: false
  };
}

app.post(['/api/v3/cloud/auth-233', '/api/v3/cloud/login'], async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: '请先在网站登录' });
    const acc = await nxwAccount(uid);
    if (!acc) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: '账号不存在' });
    res.json(acc);
  } catch (err) { next(err); }
});

app.post('/api/v3/cloud/load', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: '登录已过期' });
    const row = await db.prepare('SELECT * FROM nxw_cloud WHERE user_id = ?').get(uid);
    if (!row || !row.data) return res.json({ ok: true, hasSave: false, keys: {}, revision: 0, checksum: '', savedAt: 0 });
    let keys = {};
    try { keys = JSON.parse(row.data) || {}; } catch (e) { keys = {}; }
    res.json({
      ok: true,
      hasSave: Object.keys(keys).length > 0,
      keys: keys,
      revision: row.revision || 0,
      checksum: String(row.revision || 0),
      savedAt: row.saved_at || 0
    });
  } catch (err) { next(err); }
});

app.post('/api/v3/cloud/upload', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: '登录已过期' });
    const body = req.body || {};
    const keys = body.keys;
    if (!keys || typeof keys !== 'object') return res.status(400).json({ ok: false, error: '存档格式不正确' });

    const row = await db.prepare('SELECT * FROM nxw_cloud WHERE user_id = ?').get(uid);
    const rev = (row && row.revision) || 0;
    if (!body.forceOverwrite && typeof body.expectedRevision === 'number' && body.expectedRevision !== rev) {
      let cur = {};
      try { cur = JSON.parse(row.data) || {}; } catch (e) { cur = {}; }
      return res.json({ ok: false, code: 'CONFLICT', revision: rev, keys: cur, error: '云端有更新版本' });
    }

    const nextRev = rev + 1;
    await db.prepare(
      `INSERT INTO nxw_cloud (user_id, data, revision, saved_at, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET
         data = excluded.data, revision = excluded.revision,
         saved_at = excluded.saved_at, updated_at = CURRENT_TIMESTAMP`
    ).run(uid, JSON.stringify(keys), nextRev, Date.now());

    res.json({ ok: true, revision: nextRev, savedAt: Date.now(), keyCount: Object.keys(keys).length });
  } catch (err) { next(err); }
});

app.post('/api/v3/cloud/bridge-v2', async (req, res) => {
  res.json({ ok: false, code: 'V2_TOKEN_EXPIRED', error: '旧版云账号已停用，请用当前网站账号' });
});

app.post('/api/v3/ops/mail/list', async (req, res) => res.json({ ok: true, items: [], unread: 0 }));
app.post('/api/v3/ops/boosts', async (req, res) => res.json({ ok: true, items: [], boosts: [] }));
app.post('/api/v3/*', async (req, res) => res.json({ ok: true }));

// ---------- 外部游戏接入：奶蛙神跑存档（/mp/api/*）----------
app.get('/mp/api/save', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: '未登录' });
    const row = await db.prepare('SELECT * FROM nw_save WHERE user_id = ?').get(uid);
    let save = null;
    try { save = row && row.data ? JSON.parse(row.data) : null; } catch (e) { save = null; }
    res.json({ ok: true, save: save || {} });
  } catch (err) { next(err); }
});

app.post('/mp/api/save', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: '未登录' });
    const row = await db.prepare('SELECT * FROM nw_save WHERE user_id = ?').get(uid);
    let cur = {};
    try { cur = row && row.data ? JSON.parse(row.data) : {}; } catch (e) { cur = {}; }
    const body = req.body || {};
    const patch = body.save && typeof body.save === 'object' ? body.save : body;
    const merged = Object.assign({}, cur, patch && typeof patch === 'object' ? patch : {});
    await db.prepare(
      `INSERT INTO nw_save (user_id, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`
    ).run(uid, JSON.stringify(merged));
    res.json({ ok: true, save: merged });
  } catch (err) { next(err); }
});


// 神跑账号：直接用站点账号体系（注册/登录都落到 users 表）
function mpUserView(user, best, rank) {
  return {
    ok: true,
    username: user.display_name || user.username,
    best: best || 0,
    dailyRank: rank || 0,
    rank: rank || 0,
    avatar: '',
    hero: '',
    frame: '',
    mail: 0,
    token: signToken(user)
  };
}

app.post('/mp/api/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,16}$/.test(username)) return res.status(400).json({ ok: false, msg: '用户名 2-16 位，字母数字或中文' });
    if (password.length < 6) return res.status(400).json({ ok: false, msg: '密码至少 6 位' });
    const exist = await db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exist) return res.status(409).json({ ok: false, msg: '这个名字已经被用了' });
    const hash = await bcrypt.hash(password, 10);
    const info = await db.prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)').run(username, hash, username);
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(mpUserView(user, 0, 0));
  } catch (err) { next(err); }
});

app.post('/mp/api/login', async (req, res, next) => {
  try {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = await db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) return res.status(401).json({ ok: false, msg: '账号不存在' });
    const okPwd = await bcrypt.compare(password, user.password_hash || '');
    if (!okPwd) return res.status(401).json({ ok: false, msg: '密码不对' });
    await db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    const row = await db.prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ? AND game_key = ?').get(user.id, 'naiwame');
    res.json(mpUserView(user, (row && row.best) || 0, 0));
  } catch (err) { next(err); }
});

app.get('/mp/api/me', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, msg: '未登录' });
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!user) return res.status(401).json({ ok: false, msg: '账号不存在' });
    const row = await db.prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ? AND game_key = ?').get(uid, 'naiwame');
    const better = await db.prepare(
      `SELECT COUNT(*) AS n FROM (SELECT user_id, MAX(score) AS b FROM scores WHERE game_key = 'naiwame' GROUP BY user_id) WHERE b > ?`
    ).get((row && row.best) || 0);
    res.json(mpUserView(user, (row && row.best) || 0, better.n + 1));
  } catch (err) { next(err); }
});

app.post('/mp/api/score', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, msg: '未登录' });
    const body = req.body || {};
    const distance = Math.max(0, Math.floor(Number(body.distance) || 0));
    const coins = Math.max(0, Math.floor(Number(body.coins) || 0));
    if (!distance) return res.json({ ok: true, best: 0, dailyRank: 0, record: false });
    const prev = await db.prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ? AND game_key = ?').get(uid, 'naiwame');
    const bestBefore = (prev && prev.best) || 0;
    await db.prepare(
      'INSERT INTO scores (user_id, game_key, score, level, duration_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uid, 'naiwame', distance, 1, 0, JSON.stringify({ coins: coins, source: 'naiwa.me' }));
    await db.prepare('UPDATE users SET total_score = COALESCE(total_score, 0) + ?, games_played = COALESCE(games_played, 0) + 1 WHERE id = ?').run(distance, uid);
    await db.prepare(
      `INSERT INTO progress (user_id, game_key, best_score) VALUES (?, ?, ?)
       ON CONFLICT(user_id, game_key) DO UPDATE SET best_score = MAX(best_score, excluded.best_score), updated_at = CURRENT_TIMESTAMP`
    ).run(uid, 'naiwame', distance);
    const better = await db.prepare(
      `SELECT COUNT(*) AS n FROM (SELECT user_id, MAX(score) AS b FROM scores WHERE game_key = 'naiwame' GROUP BY user_id) WHERE b > ?`
    ).get(Math.max(bestBefore, distance));
    res.json({ ok: true, best: Math.max(bestBefore, distance), dailyRank: better.n + 1, record: distance > bestBefore, dailyRecord: distance > bestBefore });
  } catch (err) { next(err); }
});

app.get('/mp/api/leaderboard', async (req, res, next) => {
  try {
    const rows = await db.prepare(
      `SELECT u.username, COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name, MAX(s.score) AS best
       FROM scores s JOIN users u ON u.id = s.user_id
       WHERE s.game_key = 'naiwame' AND s.score > 0 GROUP BY s.user_id ORDER BY best DESC LIMIT 50`
    ).all();
    res.json({
      ok: true,
      day: new Date().toISOString().slice(0, 10),
      board: rows.map(function (r, i) { return { rank: i + 1, username: r.display_name || r.username, best: r.best }; }),
      daily: [],
      yesterday: null
    });
  } catch (err) { next(err); }
});

app.post('/mp/api/logout', async (req, res) => res.json({ ok: true }));

app.get('/mp/api/chars', async (req, res) => res.json({ ok: true, outfits: [], rarityStyle: {} }));
app.get('/mp/api/notice', async (req, res) => res.json({ ok: true, enabled: false, text: '', id: '' }));
app.get('/mp/api/announce', async (req, res) => res.json({ ok: true, enabled: false, text: '', id: '' }));
app.get('/mp/api/resumeinfo', async (req, res) => res.json({ ok: true }));
app.all('/mp/api/*', async (req, res) => res.json({ ok: true }));


// ---------- 奶娃Jump：排行榜 / 昵称 / 成绩（原来是 Supabase Edge Function）----------
function njDisplay(user) {
  return String(user.display_name || user.username || '奶娃').slice(0, 16);
}

async function njProfile(uid) {
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  if (!user) return null;
  const row = await db.prepare('SELECT nickname FROM nj_profile WHERE user_id = ?').get(uid);
  return { user: user, nickname: (row && row.nickname) || njDisplay(user) };
}

async function njBoard(uid, profile) {
  const rows = await db.prepare(
    `SELECT s.user_id, MAX(s.score) AS best
     FROM scores s WHERE s.game_key = 'naiwaijump' AND s.score > 0
     GROUP BY s.user_id ORDER BY best DESC, s.user_id ASC LIMIT 20`
  ).all();
  const names = new Map();
  for (const r of rows) {
    const u = await db.prepare('SELECT username, display_name FROM users WHERE id = ?').get(r.user_id);
    names.set(r.user_id, u ? ((u.display_name || u.username || '').slice(0, 16) || '奶娃') : '奶娃');
  }
  const entries = rows.map(function (r, i) {
    return { id: String(r.user_id), rank: i + 1, nickname: names.get(r.user_id) || '奶娃', score: r.best };
  });
  const mine = rows.findIndex(function (r) { return r.user_id === uid; });
  const me = mine >= 0
    ? { id: String(uid), score: rows[mine].best, rank: mine + 1 }
    : null;
  return { nickname: profile ? profile.nickname : '奶娃', entries: entries, me: me, pending: 0 };
}

app.post('/nj/api/leaderboard', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: 'auth_failed', message: '请先登录网站' });
    const body = req.body || {};
    const op = String(body.op || '');
    const profile = await njProfile(uid);
    if (!profile) return res.status(401).json({ ok: false, error: 'auth_failed' });

    if (op === 'start') {
      const runId = String(body.runId || '').slice(0, 80);
      if (runId) {
        await db.prepare(
          'INSERT OR IGNORE INTO nj_runs (run_id, user_id, score, duration_ms) VALUES (?, ?, 0, 0)'
        ).run(runId, uid);
      }
      return res.json({ ok: true });
    }

    if (op === 'profile') {
      const nick = String(body.nickname || '').trim().slice(0, 16);
      if (!nick) return res.status(400).json({ ok: false, error: 'invalid_nickname' });
      await db.prepare(
        `INSERT INTO nj_profile (user_id, nickname, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id) DO UPDATE SET nickname = excluded.nickname, updated_at = CURRENT_TIMESTAMP`
      ).run(uid, nick);
      return res.json({ ok: true, nickname: nick });
    }

    if (op === 'read') {
      return res.json(await njBoard(uid, profile));
    }

    if (op === 'submit') {
      const runId = String(body.runId || '').slice(0, 80);
      const score = Math.max(0, Math.min(1000000, Math.floor(Number(body.score) || 0)));
      const durationMs = Math.max(0, Math.floor(Number(body.durationMs) || 0));
      const run = runId ? await db.prepare('SELECT * FROM nj_runs WHERE run_id = ?').get(runId) : null;
      if (!run || run.user_id !== uid) return res.json({ ok: true, verdict: 'rejected' });
      if (run.score > 0) return res.json({ ok: true, verdict: 'accepted' });

      await db.prepare('UPDATE nj_runs SET score = ?, duration_ms = ? WHERE run_id = ?').run(score, durationMs, runId);
      if (score > 0) {
        await db.prepare(
          'INSERT INTO scores (user_id, game_key, score, level, duration_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(uid, 'naiwaijump', score, 1, durationMs, JSON.stringify({ source: 'naiwai-jump', runId: runId }));
        await db.prepare(
          'INSERT INTO progress (user_id, game_key, best_score) VALUES (?, ?, ?) ON CONFLICT(user_id, game_key) DO UPDATE SET best_score = MAX(best_score, excluded.best_score), updated_at = CURRENT_TIMESTAMP'
        ).run(uid, 'naiwaijump', score);
        await db.prepare(
          'UPDATE users SET total_score = COALESCE(total_score, 0) + ?, games_played = COALESCE(games_played, 0) + 1, play_seconds = COALESCE(play_seconds, 0) + ? WHERE id = ?'
        ).run(score, Math.round(durationMs / 1000), uid);
      }
      return res.json({ ok: true, verdict: 'accepted' });
    }

    return res.status(400).json({ ok: false, error: 'unknown_op' });
  } catch (err) { next(err); }
});


// ---------- MochiTree：手写贺卡云端同步 ----------
app.get('/api/mochitree/cards', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: '请先登录' });
    const row = await db.prepare('SELECT data FROM mochitree_cards WHERE user_id = ?').get(uid);
    let cards = [];
    try { cards = row && row.data ? JSON.parse(row.data) : []; } catch (e) { cards = []; }
    if (!Array.isArray(cards)) cards = [];
    res.json({ ok: true, cards: cards.slice(0, 10) });
  } catch (err) { next(err); }
});

app.post('/api/mochitree/cards', async (req, res, next) => {
  try {
    const uid = gameUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: '请先登录' });
    let cards = (req.body && req.body.cards) || [];
    if (!Array.isArray(cards)) return res.status(400).json({ ok: false, error: '贺卡格式不正确' });
    cards = cards.slice(0, 10).map(function (c) {
      return {
        to: String(c.to || '').slice(0, 40),
        body: String(c.body || '').slice(0, 400),
        from: String(c.from || '').slice(0, 40),
        paper: String(c.paper || 'custard').slice(0, 20),
        userCreated: true
      };
    });
    await db.prepare(
      `INSERT INTO mochitree_cards (user_id, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`
    ).run(uid, JSON.stringify(cards));
    res.json({ ok: true, cards: cards });
  } catch (err) { next(err); }
});

// ---------- health ----------

app.get('/health', async (req, res) => {
  res.json({ ok: true, db: 'sqlite', time: new Date().toISOString() });
});

// ---------- 数据库体积 / 配额自查 ----------
// 只返回聚合数字（表名 + 行数 + 字节），不含任何用户内容
let dbStatsCache = null;
const DB_QUOTA = { storageBytes: 5 * 1024 * 1024 * 1024, rowsReadPerMonth: 500000000, rowsWrittenPerMonth: 10000000 };

function humanBytes(n) {
  n = Number(n) || 0;
  if (n <= 0) return '0 B';
  var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n)) + ' ' + u[i];
}

app.get('/health/db', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (dbStatsCache && Date.now() - dbStatsCache.at < 60000) return res.json(dbStatsCache.payload);

    var names = (await db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\' ORDER BY name"
    ).all()).map(function (r) { return r.name; });

    var tables = [], dataRows = 0, dataBytes = 0;
    for (var i = 0; i < names.length; i++) {
      var t = names[i];
      var cols = [];
      try {
        cols = (await db.prepare("SELECT name FROM pragma_table_info('" + t + "')").all())
          .map(function (r) { return r.name; })
          .filter(Boolean);
      } catch (e) { /* 老库不支持表函数时退化为只数行数 */ }
      var expr = cols.length
        ? cols.map(function (c) { return 'LENGTH(COALESCE("' + c + '",\'\'))'; }).join(' + ')
        : '0';
      try {
        var row = await db.prepare('SELECT COUNT(*) AS c, IFNULL(SUM(' + expr + '),0) AS b FROM "' + t + '"').get();
        var n = Number(row.c || 0), b = Number(row.b || 0);
        dataRows += n; dataBytes += b;
        tables.push({ table: t, rows: n, bytes: b, human: humanBytes(b) });
      } catch (e) {
        tables.push({ table: t, rows: null, bytes: null, error: 'unavailable' });
      }
    }

    var pages = null;
    try {
      var ps = Object.values((await db.prepare('PRAGMA page_size').get()) || {})[0];
      var pc = Object.values((await db.prepare('PRAGMA page_count').get()) || {})[0];
      var fl = Object.values((await db.prepare('PRAGMA freelist_count').get()) || {})[0];
      if (ps && pc) {
        pages = { pageSize: Number(ps), pageCount: Number(pc), freePages: Number(fl || 0) };
      }
    } catch (e) { /* 远程 libsql 可能不给 PRAGMA，用估算值 */ }

    var sizeBytes = pages ? pages.pageSize * pages.pageCount : Math.round(dataBytes * 1.35);
    var payload = {
      ok: true,
      driver: (process.env.TURSO_DATABASE_URL || '').trim() ? 'turso' : 'sqlite-local',
      checkedAt: new Date().toISOString(),
      size: { bytes: sizeBytes, human: humanBytes(sizeBytes), method: pages ? 'page_count' : 'estimated' },
      data: { rows: dataRows, bytes: dataBytes, human: humanBytes(dataBytes) },
      tables: tables,
      quota: {
        plan: 'Turso Free',
        storageBytes: DB_QUOTA.storageBytes,
        storageHuman: '5 GB',
        rowsReadPerMonth: DB_QUOTA.rowsReadPerMonth,
        rowsWrittenPerMonth: DB_QUOTA.rowsWrittenPerMonth
      },
      remaining: {
        storageBytes: Math.max(0, DB_QUOTA.storageBytes - sizeBytes),
        storageHuman: humanBytes(Math.max(0, DB_QUOTA.storageBytes - sizeBytes)),
        storageUsedPct: Math.round((sizeBytes / DB_QUOTA.storageBytes) * 10000) / 100
      }
    };
    dbStatsCache = { at: Date.now(), payload: payload };
    res.json(payload);
  } catch (err) { next(err); }
});

// 管理后台页面
app.get(['/admin', '/admin/'], async (req, res) => {
  res.sendFile(require('path').join(__dirname, '..', 'admin.html'), {
    cacheControl: false,
    headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' }
  });
});

// SPA fallback
app.get('*', async (req, res) => {
  res.sendFile(require('path').join(__dirname, '..', 'index.html'), {
    cacheControl: false,
    headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' }
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器错误' });
});

db.ready
  .then(() => {
    app.listen(PORT, () => console.log(`API listening on port ${PORT}`));
  })
  .catch((e) => {
    console.error('数据库初始化失败，服务未启动:', e && e.message ? e.message : e);
    process.exit(1);
  });
