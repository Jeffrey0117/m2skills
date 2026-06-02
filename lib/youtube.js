'use strict';

// Extract YouTube video IDs from arbitrary pasted text.
// Supports: watch?v=, youtu.be/, /shorts/, /embed/, /live/, and raw 11-char IDs.

const ID = '[A-Za-z0-9_-]{11}';

const PATTERNS = [
  new RegExp(`youtu\\.be/(${ID})`, 'g'),
  new RegExp(`youtube\\.com/watch\\?[^\\s]*?v=(${ID})`, 'g'),
  new RegExp(`youtube\\.com/shorts/(${ID})`, 'g'),
  new RegExp(`youtube\\.com/embed/(${ID})`, 'g'),
  new RegExp(`youtube\\.com/live/(${ID})`, 'g'),
];

/**
 * Parse all YouTube links out of a blob of text.
 * @param {string} text
 * @returns {{videoId: string, url: string}[]} deduped, in first-seen order
 */
function parseLinks(text) {
  if (!text || typeof text !== 'string') return [];
  const seen = new Set();
  const out = [];

  for (const pattern of PATTERNS) {
    pattern.lastIndex = 0;
    let m;
    while ((m = pattern.exec(text)) !== null) {
      const videoId = m[1];
      if (!seen.has(videoId)) {
        seen.add(videoId);
        out.push({ videoId, url: `https://www.youtube.com/watch?v=${videoId}` });
      }
    }
  }

  return out;
}

/**
 * Fetch a video's title + channel via YouTube oEmbed (no API key needed).
 * @param {string} videoId
 * @returns {Promise<{title:string, channel:string}|null>}
 */
async function fetchMeta(videoId) {
  const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const j = await res.json();
    return { title: j.title || '', channel: j.author_name || '' };
  } catch {
    return null;
  }
}

module.exports = { parseLinks, fetchMeta };
