const path = require('path');
const fs = require('fs');
const { createClient } = require('@libsql/client');

const dataDir = path.join(__dirname, '..', 'data');
try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) { /* 只读文件系统时忽略 */ }

const REMOTE_URL = (process.env.TURSO_DATABASE_URL || '').trim();
const REMOTE_TOKEN = (process.env.TURSO_AUTH_TOKEN || '').trim();
const localFile = path.join(dataDir, 'games.db');
const localUrl = 'file:' + localFile.replace(/\\/g, '/');

const client = createClient({
  url: REMOTE_URL || localUrl,
  authToken: REMOTE_TOKEN || undefined
});

function toArgs(args) {
  const arr = (args.length === 1 && Array.isArray(args[0]))
    ? args[0]
    : Array.prototype.slice.call(args);
  // libsql 不接受 undefined，统一按 SQL NULL 处理
  return arr.map(function (v) { return v === undefined ? null : v; });
}

// 保持 prepare().get/run/all 的调用形状，只是改为返回 Promise
function prepare(sql) {
  return {
    get: function () {
      return client.execute({ sql: sql, args: toArgs(arguments) })
        .then(function (r) { return r.rows[0]; });
    },
    all: function () {
      return client.execute({ sql: sql, args: toArgs(arguments) })
        .then(function (r) { return r.rows; });
    },
    run: function () {
      return client.execute({ sql: sql, args: toArgs(arguments) })
        .then(function (r) {
          return {
            changes: Number(r.rowsAffected || 0),
            lastInsertRowid: r.lastInsertRowid === undefined || r.lastInsertRowid === null
              ? 0 : Number(r.lastInsertRowid)
          };
        });
    }
  };
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    avatar TEXT DEFAULT '',
    total_score INTEGER DEFAULT 0,
    games_played INTEGER DEFAULT 0,
    play_seconds INTEGER DEFAULT 0,
    is_guest INTEGER DEFAULT 0,
    guest_no INTEGER,
    last_login_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game_key TEXT NOT NULL,
    score INTEGER NOT NULL,
    level INTEGER DEFAULT 1,
    duration_ms INTEGER DEFAULT 0,
    metadata TEXT DEFAULT '{}',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER NOT NULL,
    game_key TEXT NOT NULL,
    unlocked_level INTEGER DEFAULT 1,
    highest_level INTEGER DEFAULT 1,
    best_score INTEGER DEFAULT 0,
    state TEXT DEFAULT '{}',
    play_count INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, game_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS idx_scores_game_key ON scores(game_key)',
  'CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id)',
  `CREATE TABLE IF NOT EXISTS farm_saves (
    user_id INTEGER PRIMARY KEY,
    data TEXT NOT NULL,
    rev INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS farm_redeems (
    user_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, code)
  )`,
  `CREATE TABLE IF NOT EXISTS nxw_cloud (
    user_id INTEGER PRIMARY KEY,
    data TEXT,
    revision INTEGER DEFAULT 0,
    saved_at INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS nw_save (
    user_id INTEGER PRIMARY KEY,
    data TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS nj_profile (
    user_id INTEGER PRIMARY KEY,
    nickname TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS nj_runs (
    run_id TEXT PRIMARY KEY,
    user_id INTEGER,
    score INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS mochitree_cards (
    user_id INTEGER PRIMARY KEY,
    data TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // 联运/外链游戏的打开记录：用于跟运营方对账（停留时长、打开次数、独立用户）
  `CREATE TABLE IF NOT EXISTS partner_plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    game_key TEXT NOT NULL,
    channel TEXT,
    uid TEXT,
    duration_ms INTEGER DEFAULT 0,
    opened_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at DATETIME
  )`
];

const ready = (async function () {
  await client.batch(SCHEMA, 'write');

  // 旧库补字段：之前没有游客概念，这里做一次性迁移
  const pr = await client.execute('PRAGMA table_info(users)');
  const names = pr.rows.map(function (c) { return c.name; });
  if (names.indexOf('is_guest') < 0) {
    await client.execute('ALTER TABLE users ADD COLUMN is_guest INTEGER DEFAULT 0');
  }
  if (names.indexOf('guest_no') < 0) {
    await client.execute('ALTER TABLE users ADD COLUMN guest_no INTEGER');
  }
  if (names.indexOf('play_seconds') < 0) {
    await client.execute('ALTER TABLE users ADD COLUMN play_seconds INTEGER DEFAULT 0');
  }

  // 农场存档加版本号：防止玩家页面还开着时用旧内存值覆盖管理员改动
  const farmCols = await client.execute('PRAGMA table_info(farm_saves)');
  const farmNames = farmCols.rows.map(function (c) { return c.name; });
  if (farmNames.indexOf('rev') < 0) {
    await client.execute('ALTER TABLE farm_saves ADD COLUMN rev INTEGER DEFAULT 0');
  }
  await client.execute('CREATE INDEX IF NOT EXISTS idx_users_guest ON users(is_guest, guest_no)');
  await client.execute('CREATE INDEX IF NOT EXISTS idx_partner_plays ON partner_plays(game_key, opened_at)');

  console.log(REMOTE_URL
    ? '[db] 使用 Turso 远程数据库'
    : '[db] 使用本地 SQLite 文件: ' + localFile);
})().catch(function (e) {
  console.error('[db] 初始化失败:', e && e.message ? e.message : e);
  throw e;
});

module.exports = { prepare: prepare, ready: ready, isRemote: !!REMOTE_URL };
