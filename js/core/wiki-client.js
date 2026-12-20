/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.6 — CORE: WIKI-CLIENT.JS (CHẶNG 6C)
   Trình tra cứu nguồn mở 0đ (Wikipedia VI & Wikisource VI — hỗ trợ CORS origin=*)
   Kèm bộ nhớ đệm IndexedDB cục bộ 14 ngày để chạy ngoại tuyến 0 ms & timeout an toàn
   ============================================================================ */

const WIKI_CACHE_DB = 'bndd_open_wiki_cache_v1';
const WIKI_CACHE_STORE = 'queries';
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 ngày
const FETCH_TIMEOUT_MS = 3800;

const memoryCache = new Map();
let dbPromise = null;

function openWikiCacheDB() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(WIKI_CACHE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WIKI_CACHE_STORE)) {
          db.createObjectStore(WIKI_CACHE_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function readCache(key) {
  if (memoryCache.has(key)) {
    const hit = memoryCache.get(key);
    if (Date.now() - hit.savedAt < CACHE_TTL_MS) return hit.data;
  }
  const db = await openWikiCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readonly');
      const req = tx.objectStore(WIKI_CACHE_STORE).get(key);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && Date.now() - rec.savedAt < CACHE_TTL_MS) {
          memoryCache.set(key, rec);
          resolve(rec.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCache(key, data) {
  const rec = { key, savedAt: Date.now(), data };
  memoryCache.set(key, rec);
  const db = await openWikiCacheDB();
  if (!db) return;
  try {
    const tx = db.transaction(WIKI_CACHE_STORE, 'readwrite');
    tx.objectStore(WIKI_CACHE_STORE).put(rec);
  } catch { /* Bỏ qua nếu trình duyệt chặn ghi IDB */ }
}

function stripHtmlTags(str = '') {
  return String(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* Tra cứu Wikipedia tiếng Việt (lấy danh sách khớp + đoạn tóm tắt thực của bài top 1) */
export async function searchWikipediaVI(queryText, limit = 2) {
  const q = String(queryText || '').trim();
  if (!q) return [];
  const cacheKey = `wiki_vi:${q.toLowerCase()}:${limit}`;
  const cached = await readCache(cacheKey);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const searchUrl = `https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=${limit}&utf8=1&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(searchUrl);
  const hits = data?.query?.search || [];
  if (hits.length === 0) return [];

  /* Lấy thêm đoạn trích dẫn mở đầu (plain text ~420 ký tự) của kết quả khớp nhất */
  let topExtract = '';
  const topPageId = hits[0]?.pageid;
  if (topPageId) {
    const extUrl = `https://vi.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exchars=420&pageids=${topPageId}&format=json&origin=*`;
    const extData = await fetchJsonWithTimeout(extUrl, 2800);
    topExtract = String(extData?.query?.pages?.[topPageId]?.extract || '').replace(/\s+/g, ' ').trim();
  }

  const results = hits.map((h, idx) => ({
    sourceType: 'wikipedia',
    sourceLabel: 'Wikipedia Tiếng Việt',
    title: h.title,
    snippet: idx === 0 && topExtract.length > 60 ? topExtract : stripHtmlTags(h.snippet),
    url: `https://vi.wikipedia.org/wiki/${encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))}`,
    fromCache: false
  }));

  await writeCache(cacheKey, results.map(r => ({ ...r, fromCache: true })));
  return results;
}

/* Tra cứu Wikisource tiếng Việt (nguyên văn Đại Việt sử ký toàn thư, Cương mục, Thực lục...) */
export async function searchWikisourceVI(queryText, limit = 2) {
  const q = String(queryText || '').trim();
  if (!q) return [];
  const cacheKey = `wikisource_vi:${q.toLowerCase()}:${limit}`;
  const cached = await readCache(cacheKey);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const url = `https://vi.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=${limit}&utf8=1&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url);
  const hits = data?.query?.search || [];
  if (hits.length === 0) return [];

  const results = hits.map(h => ({
    sourceType: 'wikisource',
    sourceLabel: 'Wikisource (Văn bản cổ)',
    title: h.title,
    snippet: stripHtmlTags(h.snippet),
    url: `https://vi.wikisource.org/wiki/${encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))}`,
    fromCache: false
  }));

  await writeCache(cacheKey, results.map(r => ({ ...r, fromCache: true })));
  return results;
}

/* Truy vấn song song cả Wikipedia & Wikisource, gom sạch trùng lặp */
export async function queryOpenHistoricalSources({ wikiQuery, wikisourceQuery } = {}) {
  const tasks = [];
  if (wikiQuery) tasks.push(searchWikipediaVI(wikiQuery, 2));
  if (wikisourceQuery) tasks.push(searchWikisourceVI(wikisourceQuery, 2));
  if (tasks.length === 0) return [];

  const settled = await Promise.allSettled(tasks);
  const out = [];
  const seen = new Set();

  settled.forEach(res => {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) return;
    res.value.forEach(item => {
      const key = `${item.sourceType}:${item.title}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    });
  });

  return out;
}