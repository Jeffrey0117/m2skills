'use strict';

const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.M2_DB || path.join(__dirname, 'data', 'm2skills.db');

// Ensure data dir exists.
require('node:fs').mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id    TEXT UNIQUE NOT NULL,
    url         TEXT NOT NULL,
    title       TEXT,
    status      TEXT NOT NULL DEFAULT 'new',   -- new | analyzing | analyzed
    category    TEXT,                           -- 分類 (e.g. 投資, AI工具, 副業)
    topic       TEXT,                           -- 影片主題
    money_idea  TEXT,                           -- 賺錢點子
    course_note TEXT,                           -- 可重拍成課程的筆記
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// --- migrations: add columns introduced after first release ---
const cols = db.prepare(`PRAGMA table_info(videos)`).all().map((c) => c.name);
if (!cols.includes('channel')) {
  db.exec(`ALTER TABLE videos ADD COLUMN channel TEXT`);
}

const stmts = {
  insert: db.prepare(
    `INSERT OR IGNORE INTO videos (video_id, url) VALUES (?, ?)`
  ),
  list: db.prepare(`SELECT * FROM videos ORDER BY created_at DESC, id DESC`),
  get: db.prepare(`SELECT * FROM videos WHERE id = ?`),
  delete: db.prepare(`DELETE FROM videos WHERE id = ?`),
};

const UPDATABLE = ['title', 'channel', 'status', 'category', 'topic', 'money_idea', 'course_note', 'notes'];

/**
 * Insert many parsed links. Returns counts.
 * @param {{videoId:string, url:string}[]} links
 */
function addVideos(links) {
  let added = 0;
  let duplicate = 0;
  for (const { videoId, url } of links) {
    const res = stmts.insert.run(videoId, url);
    if (res.changes > 0) added++;
    else duplicate++;
  }
  return { added, duplicate, total: links.length };
}

function listVideos() {
  return stmts.list.all();
}

function getVideo(id) {
  return stmts.get.get(id);
}

function updateVideo(id, fields) {
  const keys = Object.keys(fields).filter((k) => UPDATABLE.includes(k));
  if (keys.length === 0) return getVideo(id);
  const setClause = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k]);
  db.prepare(`UPDATE videos SET ${setClause} WHERE id = ?`).run(...values, id);
  return getVideo(id);
}

function deleteVideo(id) {
  const res = stmts.delete.run(id);
  return res.changes > 0;
}

function videosMissingTitle() {
  return db.prepare(`SELECT * FROM videos WHERE title IS NULL OR title = ''`).all();
}

module.exports = { db, addVideos, listVideos, getVideo, updateVideo, deleteVideo, videosMissingTitle, DB_PATH };
