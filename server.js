'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const { parseLinks, fetchMeta } = require('./lib/youtube');
const store = require('./db');

// Fetch titles/channels for any videos that don't have one yet (sequential, polite).
async function backfillTitles() {
  const pending = store.videosMissingTitle();
  let filled = 0;
  for (const v of pending) {
    const meta = await fetchMeta(v.video_id);
    if (meta && meta.title) {
      store.updateVideo(v.id, { title: meta.title, channel: meta.channel });
      filled++;
    }
  }
  return { checked: pending.length, filled };
}

const PORT = process.env.PORT || 4178;
const HOST = process.env.HOST || '127.0.0.1';

const PUBLIC_DIR = path.join(__dirname, 'public');

function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 5_000_000) reject(new Error('body too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({ _raw: raw });
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, urlPath) {
  let file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.join(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(full, (err, buf) => {
    if (err) return send(res, 404, { error: 'not found' });
    const ext = path.extname(full).toLowerCase();
    const type =
      ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
      : ext === '.js' ? 'text/javascript; charset=utf-8'
      : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = url;

  try {
    // ---- API ----
    if (pathname === '/api/videos' && req.method === 'GET') {
      return send(res, 200, { videos: store.listVideos() });
    }

    if (pathname === '/api/videos' && req.method === 'POST') {
      const body = await readBody(req);
      const text = body.text || body._raw || '';
      const links = parseLinks(text);
      const result = store.addVideos(links);
      // Fire-and-forget: grab titles in the background so the UI returns instantly.
      backfillTitles().catch(() => {});
      return send(res, 200, { ...result, videos: store.listVideos() });
    }

    // Backfill titles on demand (for links added before this feature existed).
    if (pathname === '/api/fetch-titles' && req.method === 'POST') {
      const r = await backfillTitles();
      return send(res, 200, { ...r, videos: store.listVideos() });
    }

    const idMatch = pathname.match(/^\/api\/videos\/(\d+)$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      if (req.method === 'PATCH') {
        const body = await readBody(req);
        const v = store.updateVideo(id, body);
        if (!v) return send(res, 404, { error: 'not found' });
        return send(res, 200, { video: v });
      }
      if (req.method === 'DELETE') {
        return send(res, 200, { deleted: store.deleteVideo(id) });
      }
    }

    // Export source list to paste into NotebookLM, plus an analysis prompt.
    if (pathname === '/api/export/notebooklm' && req.method === 'GET') {
      const videos = store.listVideos();
      const urls = videos.map((v) => v.url).join('\n');
      const prompt = [
        '你是一個內容策略分析師。以下是我蒐集的 YouTube 影片來源。',
        '請針對每支影片(或整體)分析:',
        '1. 影片主題 (topic)',
        '2. 它代表的「賺錢點子 / 商業模式」',
        '3. 建議的分類 (category),例如:投資理財 / AI工具 / 副業 / 行銷 / 個人成長',
        '4. 如果我要把它「重拍成一堂線上課程」,課程切入點與大綱建議 (course_note)',
        '請以表格或條列輸出,方便我整理。',
      ].join('\n');
      return send(
        res,
        200,
        { count: videos.length, sources: urls, prompt },
        { 'Content-Type': 'application/json; charset=utf-8' }
      );
    }

    if (pathname === '/api/health') {
      return send(res, 200, { ok: true, db: store.DB_PATH });
    }

    // ---- static ----
    if (req.method === 'GET') return serveStatic(res, pathname);

    return send(res, 404, { error: 'not found' });
  } catch (err) {
    return send(res, 500, { error: String(err && err.message || err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  m2skills running:  http://${HOST}:${PORT}`);
  console.log(`  DB:                ${store.DB_PATH}\n`);
});
