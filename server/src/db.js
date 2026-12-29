import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
export const db = new DatabaseSync(config.dbPath);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, settings TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS conversations(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, role TEXT NOT NULL, content TEXT NOT NULL, created INTEGER NOT NULL);
/* One flexible table for user-owned records: task, goal, habit, memory, exam, attempt, lesson, lessondone, plan */
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS items_user_type ON items(user_id, type);
CREATE TABLE IF NOT EXISTS devices(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, platform TEXT NOT NULL, token TEXT UNIQUE NOT NULL, info TEXT NOT NULL DEFAULT '{}', capabilities TEXT NOT NULL DEFAULT '{}', disabled TEXT NOT NULL DEFAULT '[]', last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pairings(code TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS commands(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE, action TEXT NOT NULL, args TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created INTEGER NOT NULL);
`);

// Added after the first release: per-device permission to receive the daily schedule.
if (!db.prepare('PRAGMA table_info(devices)').all().some((c) => c.name === 'share')) db.exec('ALTER TABLE devices ADD COLUMN share INTEGER NOT NULL DEFAULT 0');
db.exec(`
CREATE TABLE IF NOT EXISTS push_subs(endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, tz TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS push_sent(key TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS server_keys(name TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

const parse = (row) => row && { ...JSON.parse(row.data), id: row.id, created: row.created };

/** Every query is scoped by user_id so one account can never reach another's records. */
export const items = {
  list: (uid, type) => db.prepare('SELECT * FROM items WHERE user_id=? AND type=? ORDER BY id').all(uid, type).map(parse),
  get: (uid, type, id) => parse(db.prepare('SELECT * FROM items WHERE user_id=? AND type=? AND id=?').get(uid, type, Number(id))),
  add(uid, type, data) {
    const r = db.prepare('INSERT INTO items(user_id,type,data,created) VALUES(?,?,?,?)').run(uid, type, JSON.stringify(data), Date.now());
    return this.get(uid, type, r.lastInsertRowid);
  },
  update(uid, type, id, patch) {
    const current = this.get(uid, type, id);
    if (!current) return null;
    const { id: _i, created: _c, ...data } = { ...current, ...patch };
    db.prepare('UPDATE items SET data=? WHERE id=? AND user_id=?').run(JSON.stringify(data), Number(id), uid);
    return this.get(uid, type, id);
  },
  remove: (uid, type, id) => db.prepare('DELETE FROM items WHERE user_id=? AND type=? AND id=?').run(uid, type, Number(id)).changes > 0,
};
