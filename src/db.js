const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'games.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    avatar TEXT DEFAULT '',
    total_score INTEGER DEFAULT 0,
    games_played INTEGER DEFAULT 0,
    is_guest INTEGER DEFAULT 0,
    guest_no INTEGER,
    last_login_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game_key TEXT NOT NULL,
    score INTEGER NOT NULL,
    level INTEGER DEFAULT 1,
    duration_ms INTEGER DEFAULT 0,
    metadata TEXT DEFAULT '{}',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS progress (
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
  );

  CREATE INDEX IF NOT EXISTS idx_scores_game_key ON scores(game_key);
  CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id);
`);

// 旧库补字段：之前没有游客概念，这里做一次性迁移
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userColumns.includes('is_guest')) {
  db.exec('ALTER TABLE users ADD COLUMN is_guest INTEGER DEFAULT 0');
}
if (!userColumns.includes('guest_no')) {
  db.exec('ALTER TABLE users ADD COLUMN guest_no INTEGER');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_users_guest ON users(is_guest, guest_no)');

module.exports = db;
