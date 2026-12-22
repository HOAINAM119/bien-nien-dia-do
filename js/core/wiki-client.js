/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — CORE: WIKI-CLIENT.JS (v3.0 • CHẶNG 1B + 1C)
   Động cơ Tri thức Mở Wikimedia 0đ (CORS origin=*, hoàn toàn không cần API Key):
   1. Đa nguồn: Wikipedia VI, Wikisource VI, Wikipedia EN (fallback + langlinks),
      Wikidata (dữ liệu cấu trúc niên đại/tọa độ/P18) & Wikimedia Commons (ảnh cổ)
   2. Đọc sâu có cấu trúc: Tách cây mục lục ==/===, ánh xạ 6 lĩnh vực mô phỏng,
      chấm điểm đoạn văn theo cụm từ khóa & trích dòng thời gian tự động (TCN/CN)
   3. Hồ sơ chuyên biệt: Chân dung & tiểu sử nhân vật lịch sử, tọa độ địa danh,
      mạng liên kết liên quan, so sánh 2 chủ đề & gói nghiên cứu tổng hợp
   4. Ngoại tuyến & Hiệu năng: Cache 2 tầng (RAM LRU + IndexedDB v3), chống gọi
      trùng request, tìm mờ trong cache khi mất mạng & nạp sẵn gói thời kỳ
   ============================================================================ */

const WIKI_CACHE_DB = 'bndd_open_wiki_cache_v3';
const WIKI_CACHE_STORE = 'entries';

const CACHE_TTL_BY_NS = {
  search: 14 * 24 * 60 * 60 * 1000,     // 14 ngày cho kết quả tìm kiếm
  article: 30 * 24 * 60 * 60 * 1000,    // 30 ngày cho toàn văn bài & mục lục
  wikisource: 30 * 24 * 60 * 60 * 1000, // 30 ngày cho văn bản cổ Wikisource
  wikidata: 30 * 24 * 60 * 60 * 1000,   // 30 ngày cho dữ liệu cấu trúc Wikidata
  media: 30 * 24 * 60 * 60 * 1000,      // 30 ngày cho ảnh chân dung / bản đồ Commons
  geo: 30 * 24 * 60 * 60 * 1000,        // 30 ngày cho tọa độ địa danh
  links: 21 * 24 * 60 * 60 * 1000,      // 21 ngày cho mạng liên kết lịch sử
  bundle: 14 * 24 * 60 * 60 * 1000      // 14 ngày cho gói nghiên cứu tổng hợp
};

const MAX_MEMORY_ENTRIES = 260;
const DEFAULT_TIMEOUT_MS = 4800;
const MAX_CONCURRENT_REQUESTS = 4;

const ENDPOINTS = {
  viWiki: 'https://vi.wikipedia.org/w/api.php',
  enWiki: 'https://en.wikipedia.org/w/api.php',
  viWikisource: 'https://vi.wikisource.org/w/api.php',
  wikidata: 'https://www.wikidata.org/w/api.php',
  commons: 'https://commons.wikimedia.org/w/api.php'
};

const STOP_WORDS_NORM = new Set([
  'la', 'cua', 'va', 'trong', 'khi', 'da', 'nhu', 'ra', 'sao', 'luc', 'bay', 'gio',
  'the', 'nao', 'hay', 'cho', 'biet', 'mo', 'ta', 've', 'mot', 'cac', 'nhung', 'duoc',
  'bi', 'voi', 'tai', 'nam', 'thoi', 'ky', 'nay', 'do', 'kia', 'gi', 'co', 'khong',
  'ma', 'thi', 'den', 'tu', 'rat', 'qua', 'hon', 'nhat', 'neu', 'gia', 'su', 'thu',
  'se', 'dang', 'van', 'cung', 'chi', 'boi', 'vi', 'nen', 'tren', 'duoi', 'sau',
  'truoc', 'giua', 'nhieu', 'it', 'lon', 'nho', 'viec', 'cach', 'dieu', 'phai',
  'can', 'muon', 'anh', 'huong', 'thuc', 'day', 'bien', 'dong', 'the', 'and', 'for',
  'with', 'from', 'that', 'this', 'were', 'was', 'are', 'history', 'vietnam'
]);

/* Từ điển ánh xạ tiêu đề mục Wikipedia sang 6 lĩnh vực mô phỏng */
const DOMAIN_SECTION_LEXICON = {
  economy: [
    'kinh te', 'nong nghiep', 'thu cong', 'luyen kim', 'duc dong', 'thuong nghiep',
    'ngoai thuong', 'thuong mai', 'thue', 'tai chinh', 'tien te', 'ngan kho', 'cang thi',
    'giao thuong', 'mau dich', 'economy', 'trade', 'agriculture', 'metallurgy', 'industry'
  ],
  society: [
    'xa hoi', 'dan cu', 'dan so', 'giai tang', 'phan hoa', 'lang xa', 'cong xa',
    'doi song', 'phong tuc', 'hon nhan', 'nole', 'nong dan', 'luu dan', 'do thi',
    'society', 'social', 'population', 'demographics', 'daily life'
  ],
  culture: [
    'van hoa', 'ton giao', 'tin nguong', 'tu tuong', 'giao duc', 'khoa cu', 'van hoc',
    'nghe thuat', 'kien truc', 'chu viet', 'ngon ngu', 'triet hoc', 'nho giao', 'phat giao',
    'culture', 'religion', 'education', 'art', 'architecture', 'philosophy'
  ],
  politics: [
    'chinh tri', 'hanh chinh', 'nha nuoc', 'trieu dinh', 'to chuc', 'bo may', 'luat phap',
    'phap luat', 'cai cach', 'ngoai giao', 'quan he', 'the che', 'vua', 'chua', 'phan quyen',
    'politics', 'government', 'administration', 'law', 'diplomacy', 'state'
  ],
  military: [
    'quan su', 'chien tranh', 'khai chien', 'khang chien', 'tran danh', 'binh che',
    'vu khi', 'thanh luy', 'thanh tri', 'thuy quan', 'hai quan', 'phong thu', 'xam luoc',
    'khoi nghia', 'chien dich', 'military', 'war', 'battle', 'fortification', 'army', 'navy'
  ],
  environment: [
    'dia ly', 'tu nhien', 'khi hau', 'thuy van', 'song ngoi', 'de dieu', 'thien tai',
    'han han', 'lu lut', 'thuy loi', 'sinh thai', 'tai nguyen', 'khoang san', 'dia hinh',
    'geography', 'climate', 'environment', 'river', 'hydrology', 'resources'
  ]
};

const IGNORED_SECTION_PATTERNS = /(tham khao|chu thich|lien ket ngoai|xem them|doc them|tai lieu|sach tham khao|nguon dan|ghi chu|external links|references|see also|further reading|notes|bibliography)/;

const META_LINK_PREFIXES = [
  'Tập tin:', 'File:', 'Thể loại:', 'Category:', 'Wikipedia:', 'Bản mẫu:', 'Template:',
  'Trợ giúp:', 'Help:', 'Cổng thông tin:', 'Portal:', 'Thảo luận:', 'Talk:', 'Đặc biệt:', 'Special:'
];

/* Bộ nhớ đệm tầng 1 (LRU trong RAM) + chống gọi trùng request + hàng đợi đồng thời */
const memoryCache = new Map();
const inflightRequests = new Map();
const requestQueue = [];
let activeRequests = 0;
let dbPromise = null;

/* ============================================================================
   1. TIỆN ÍCH CHUẨN HÓA VĂN BẢN, TỪ KHÓA & BÓC TÁCH NIÊN ĐẠI
   ============================================================================ */

export function normStr(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function stripHtmlTags(str = '') {
  return String(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function trimAtSentence(text = '', maxLen = 680) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastDot = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('; '), slice.lastIndexOf('! '));
  if (lastDot > maxLen * 0.5) return slice.slice(0, lastDot + 1).trim();
  return `${slice.replace(/[,;:\s]+$/, '')}…`;
}

export function extractFocusTokens(rawText = '', maxTokens = 12) {
  const cleaned = normStr(rawText)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const words = cleaned.split(' ').filter(w => w.length >= 2);
  const tokens = [];
  const seen = new Set();

  /* Ưu tiên cụm 2 từ chuyên ngành (VD: "luyen kim", "duc dong", "quan chu", "thuy loi") */
  for (let i = 0; i < words.length - 1; i++) {
    const w1 = words[i];
    const w2 = words[i + 1];
    if (STOP_WORDS_NORM.has(w1) || STOP_WORDS_NORM.has(w2)) continue;
    const bigram = `${w1} ${w2}`;
    if (!seen.has(bigram)) {
      seen.add(bigram);
      tokens.push(bigram);
    }
    if (tokens.length >= Math.floor(maxTokens * 0.65)) break;
  }

  for (const w of words) {
    if (STOP_WORDS_NORM.has(w) || w.length < 3 || seen.has(w)) continue;
    seen.add(w);
    tokens.push(w);
    if (tokens.length >= maxTokens) break;
  }

  return tokens;
}

/* Phát hiện các lĩnh vực liên quan từ văn bản truy vấn hoặc tiêu đề mục */
export function detectDomainsFromText(text = '') {
  const n = normStr(text);
  const matched = [];
  Object.entries(DOMAIN_SECTION_LEXICON).forEach(([domainId, kws]) => {
    let hits = 0;
    kws.forEach(kw => {
      if (n.includes(kw)) hits += kw.includes(' ') ? 2 : 1;
    });
    if (hits > 0) matched.push({ domainId, score: hits });
  });
  return matched
    .sort((a, b) => b.score - a.score)
    .map(m => m.domainId);
}

/* Trích khoảng năm sinh – năm mất hoặc năm tồn tại từ đoạn mở đầu tiếng Việt/Anh */
export function extractLifespanFromText(text = '') {
  const src = String(text || '');
  if (!src) return { startYear: null, endYear: null };

  /* Dạng "(257 TCN – 179 TCN)" hoặc "(1228 – 1300)" hoặc "(1753–1792)" */
  const bceRange = src.match(/\(\s*(\d{1,4})\s*(?:TCN|trước Công nguyên|BC|BCE)\s*[–—\-]\s*(\d{1,4})\s*(?:TCN|trước Công nguyên|BC|BCE)?\s*\)/i);
  if (bceRange) {
    return {
      startYear: -parseInt(bceRange[1], 10),
      endYear: -parseInt(bceRange[2], 10)
    };
  }

  const ceRange = src.match(/\(\s*(?:khoảng\s+|c\.\s*)?(\d{3,4})\s*[–—\-]\s*(?:khoảng\s+|c\.\s*)?(\d{3,4})\s*\)/i);
  if (ceRange) {
    const a = parseInt(ceRange[1], 10);
    const b = parseInt(ceRange[2], 10);
    if (a <= 2030 && b <= 2030 && b >= a) {
      return { startYear: a, endYear: b };
    }
  }

  /* Dạng "sinh năm 1753 ... mất năm 1792" */
  const bornMatch = src.match(/(?:sinh\s+(?:năm\s+)?|born\s+)(\d{3,4})\s*(TCN|BC|BCE)?/i);
  const diedMatch = src.match(/(?:mất\s+(?:năm\s+)?|qua đời\s+(?:năm\s+)?|died\s+)(\d{3,4})\s*(TCN|BC|BCE)?/i);
  if (bornMatch || diedMatch) {
    const s = bornMatch ? parseInt(bornMatch[1], 10) * (bornMatch[2] ? -1 : 1) : null;
    const e = diedMatch ? parseInt(diedMatch[1], 10) * (diedMatch[2] ? -1 : 1) : null;
    return { startYear: s, endYear: e };
  }

  return { startYear: null, endYear: null };
}

/* Trích danh sách mốc sự kiện lịch sử (năm + câu mô tả) từ toàn văn bài viết */
export function extractTimelineFromText(fullText = '', { maxItems = 14, minYear = -3500, maxYear = 2030 } = {}) {
  const clean = String(fullText || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const events = [];
  const seenKey = new Set();

  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (sent.length < 35 || sent.length > 360) continue;

    let year = null;
    const tcn = sent.match(/(?:năm\s+|khoảng\s+)?(\d{1,4})\s*(?:TCN|trước Công nguyên)/i);
    if (tcn) {
      year = -parseInt(tcn[1], 10);
    } else {
      const cn = sent.match(/(?:năm|vào năm|từ năm|đến năm|tháng\s+\d{1,2}\s+năm)\s+(\d{3,4})\b/i);
      if (cn) year = parseInt(cn[1], 10);
    }

    if (year === null || year < minYear || year > maxYear) continue;
    const dedupKey = `${year}:${normStr(sent).slice(0, 48)}`;
    if (seenKey.has(dedupKey)) continue;
    seenKey.add(dedupKey);

    events.push({
      year,
      yearLabel: year < 0 ? `${Math.abs(year)} TCN` : `${year}`,
      text: trimAtSentence(sent, 240),
      domains: detectDomainsFromText(sent)
    });

    if (events.length >= maxItems * 2) break;
  }

  return events
    .sort((a, b) => a.year - b.year)
    .slice(0, maxItems);
}

/* ============================================================================
   2. HỆ THỐNG BỘ NHỚ ĐỆM 2 TẦNG (RAM LRU + INDEXEDDB V3) & TÌM MỜ NGOẠI TUYẾN
   ============================================================================ */

function openWikiCacheDB() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(WIKI_CACHE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WIKI_CACHE_STORE)) {
          const store = db.createObjectStore(WIKI_CACHE_STORE, { keyPath: 'key' });
          store.createIndex('ns', 'ns', { unique: false });
          store.createIndex('savedAt', 'savedAt', { unique: false });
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

function setMemoryLRU(key, rec) {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, rec);
  if (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) memoryCache.delete(oldestKey);
  }
}

async function readCache(key, ns = 'search') {
  const ttl = CACHE_TTL_BY_NS[ns] || CACHE_TTL_BY_NS.search;

  if (memoryCache.has(key)) {
    const hit = memoryCache.get(key);
    if (Date.now() - hit.savedAt < ttl) {
      setMemoryLRU(key, hit);
      return hit.data;
    }
    memoryCache.delete(key);
  }

  const db = await openWikiCacheDB();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readonly');
      const req = tx.objectStore(WIKI_CACHE_STORE).get(key);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && Date.now() - rec.savedAt < ttl) {
          setMemoryLRU(key, rec);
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

async function writeCache(key, data, ns = 'search', searchLabel = '') {
  const rec = {
    key,
    ns,
    searchLabel: normStr(searchLabel || key),
    savedAt: Date.now(),
    data
  };
  setMemoryLRU(key, rec);

  const db = await openWikiCacheDB();
  if (!db) return;
  try {
    const tx = db.transaction(WIKI_CACHE_STORE, 'readwrite');
    tx.objectStore(WIKI_CACHE_STORE).put(rec);
  } catch { /* Bỏ qua nếu trình duyệt ở chế độ riêng tư hạn chế ghi IDB */ }
}

/* Tìm kiếm mờ ngay trên các bài đã lưu trong IndexedDB khi người dùng mất mạng */
export async function searchOfflineCache(queryText, limit = 5) {
  const tokens = extractFocusTokens(queryText, 8);
  if (tokens.length === 0) return [];

  const db = await openWikiCacheDB();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readonly');
      const req = tx.objectStore(WIKI_CACHE_STORE).getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const scored = [];

        all.forEach(rec => {
          if (!rec || !rec.data) return;
          if (!['article', 'search', 'wikisource', 'bundle'].includes(rec.ns)) return;

          const hay = `${rec.searchLabel || ''} ${normStr(rec.data.title || '')} ${normStr(rec.data.summary || rec.data.snippet || '')}`;
          let score = 0;
          tokens.forEach(t => {
            if (hay.includes(t)) score += t.includes(' ') ? 4 : 1.8;
          });

          if (score >= 2.0) {
            scored.push({
              key: rec.key,
              ns: rec.ns,
              score,
              savedAt: rec.savedAt,
              title: rec.data.title || rec.data?.[0]?.title || rec.key,
              snippet: rec.data.summary || rec.data.snippet || rec.data?.[0]?.snippet || '',
              url: rec.data.url || rec.data?.[0]?.url || '',
              data: rec.data,
              fromOfflineCache: true
            });
          }
        });

        scored.sort((a, b) => b.score - a.score || b.savedAt - a.savedAt);
        resolve(scored.slice(0, limit));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/* Thống kê, dọn rác hết hạn, xóa sạch & sao lưu bộ đệm Wiki */
export async function getWikiCacheStats() {
  const db = await openWikiCacheDB();
  const base = {
    memoryEntries: memoryCache.size,
    idbEntries: 0,
    byNamespace: {},
    approxKB: 0
  };
  if (!db) return base;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readonly');
      const req = tx.objectStore(WIKI_CACHE_STORE).getAll();
      req.onsuccess = () => {
        const rows = req.result || [];
        base.idbEntries = rows.length;
        let chars = 0;
        rows.forEach(r => {
          const ns = r.ns || 'other';
          base.byNamespace[ns] = (base.byNamespace[ns] || 0) + 1;
          try { chars += JSON.stringify(r.data).length; } catch { /* noop */ }
        });
        base.approxKB = Math.round((chars * 1.4) / 1024);
        resolve(base);
      };
      req.onerror = () => resolve(base);
    } catch {
      resolve(base);
    }
  });
}

export async function pruneExpiredWikiCache() {
  const db = await openWikiCacheDB();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(WIKI_CACHE_STORE);
      const req = store.openCursor();
      let removed = 0;
      const now = Date.now();

      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(removed);
          return;
        }
        const rec = cursor.value;
        const ttl = CACHE_TTL_BY_NS[rec.ns] || CACHE_TTL_BY_NS.search;
        if (now - (rec.savedAt || 0) > ttl) {
          cursor.delete();
          memoryCache.delete(rec.key);
          removed += 1;
        }
        cursor.continue();
      };
      req.onerror = () => resolve(removed);
    } catch {
      resolve(0);
    }
  });
}

export async function clearWikiCache() {
  memoryCache.clear();
  const db = await openWikiCacheDB();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readwrite');
      const req = tx.objectStore(WIKI_CACHE_STORE).clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function exportWikiCacheBackup() {
  const db = await openWikiCacheDB();
  if (!db) return { schemaVersion: '3.0', exportedAt: new Date().toISOString(), entries: [] };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readonly');
      const req = tx.objectStore(WIKI_CACHE_STORE).getAll();
      req.onsuccess = () => resolve({
        schemaVersion: '3.0',
        exportedAt: new Date().toISOString(),
        entries: req.result || []
      });
      req.onerror = () => resolve({ schemaVersion: '3.0', exportedAt: new Date().toISOString(), entries: [] });
    } catch {
      resolve({ schemaVersion: '3.0', exportedAt: new Date().toISOString(), entries: [] });
    }
  });
}

export async function importWikiCacheBackup(payload) {
  const entries = Array.isArray(payload?.entries) ? payload.entries : [];
  if (entries.length === 0) return 0;
  const db = await openWikiCacheDB();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WIKI_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(WIKI_CACHE_STORE);
      let count = 0;
      entries.forEach(item => {
        if (!item || !item.key || !item.data) return;
        store.put(item);
        count += 1;
      });
      tx.oncomplete = () => resolve(count);
      tx.onerror = () => resolve(count);
    } catch {
      resolve(0);
    }
  });
}

/* ============================================================================
   3. LỚP MẠNG CHỐNG GỌI TRÙNG, HÀNG ĐỢI ĐỒNG THỜI & RETRY NHẸ
   ============================================================================ */

function enqueueRequest(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      activeRequests += 1;
      try {
        resolve(await fn());
      } catch (err) {
        reject(err);
      } finally {
        activeRequests -= 1;
        if (requestQueue.length > 0) {
          const next = requestQueue.shift();
          next();
        }
      }
    };

    if (activeRequests < MAX_CONCURRENT_REQUESTS) {
      run();
    } else {
      requestQueue.push(run);
    }
  });
}

async function fetchJsonSafe(url, { timeoutMs = DEFAULT_TIMEOUT_MS, retries = 1 } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (inflightRequests.has(url)) return inflightRequests.get(url);

  const task = enqueueRequest(async () => {
    let attempt = 0;
    while (attempt <= retries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });
        clearTimeout(timer);

        if (res.ok) return await res.json();
        /* Nếu gặp 429 / 503 thì nghỉ ngắn rồi thử lại 1 nhịp */
        if ((res.status === 429 || res.status >= 500) && attempt < retries) {
          await new Promise(r => setTimeout(r, 450 * (attempt + 1)));
          attempt += 1;
          continue;
        }
        return null;
      } catch {
        clearTimeout(timer);
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, 300));
          attempt += 1;
          continue;
        }
        return null;
      }
    }
    return null;
  });

  inflightRequests.set(url, task);
  try {
    return await task;
  } finally {
    inflightRequests.delete(url);
  }
}

function buildApiUrl(base, params = {}) {
  const sp = new URLSearchParams({ format: 'json', origin: '*', ...params });
  return `${base}?${sp.toString()}`;
}

/* ============================================================================
   4. BỘ PHÂN TÍCH CÂY MỤC LỤC & CHẤM ĐIỂM ĐOẠN VĂN THEO CHUYÊN ĐỀ / 6 LĨNH VỰC
   ============================================================================ */

export function parseWikiSections(fullText = '') {
  const bounded = String(fullText || '').slice(0, 32000);
  const lines = bounded.split(/\n+/);
  const sections = [];

  let current = {
    heading: 'Tổng quan',
    level: 1,
    paragraphs: [],
    domains: [],
    isIgnored: false
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) continue;

    const headMatch = line.match(/^(=+)\s*(.*?)\s*\1$/);
    if (headMatch) {
      if (current.paragraphs.length > 0 && !current.isIgnored) {
        current.text = current.paragraphs.join('\n\n');
        current.domains = detectDomainsFromText(`${current.heading} ${current.text.slice(0, 400)}`);
        sections.push(current);
      }

      const heading = headMatch[2].trim();
      const level = Math.min(4, Math.max(2, headMatch[1].length));
      const isIgnored = IGNORED_SECTION_PATTERNS.test(normStr(heading));
      current = { heading, level, paragraphs: [], domains: [], isIgnored };
      continue;
    }

    if (current.isIgnored) continue;
    if (line.length < 40) continue;
    current.paragraphs.push(line);
  }

  if (current.paragraphs.length > 0 && !current.isIgnored) {
    current.text = current.paragraphs.join('\n\n');
    current.domains = detectDomainsFromText(`${current.heading} ${current.text.slice(0, 400)}`);
    sections.push(current);
  }

  return sections;
}

/* Chấm điểm đoạn văn theo từ khóa câu hỏi + ưu tiên mục lục khớp 6 lĩnh vực */
export function selectBestPassagesFromSections(sections = [], {
  focusTokens = [],
  preferredDomains = [],
  maxPassages = 3,
  maxTotalChars = 980
} = {}) {
  const prefSet = new Set(preferredDomains || []);
  const scored = [];

  sections.forEach((sec, secIdx) => {
    const headNorm = normStr(sec.heading || '');
    let sectionBonus = 0;

    focusTokens.forEach(tok => {
      if (headNorm.includes(tok)) sectionBonus += tok.includes(' ') ? 3.5 : 1.8;
    });
    (sec.domains || []).forEach(d => {
      if (prefSet.has(d)) sectionBonus += 2.6;
    });

    sec.paragraphs.forEach((para, pIdx) => {
      if (para.length < 65) return;
      const pNorm = normStr(para);
      let score = sectionBonus;

      focusTokens.forEach(tok => {
        if (!tok) return;
        if (pNorm.includes(tok)) score += tok.includes(' ') ? 5.2 : 2.2;
      });

      /* Thưởng đoạn có lập luận nhân quả – cấu trúc xã hội */
      if (/(phan hoa|chuyen hoa|hinh thanh|giai tang|tho thu cong|luong thuc|thang du|thuy loi|mau dich|thuong cang|cai cach|co che|nha nuoc|bo lac|cong xa|phan quyen|suy thoai|tang truong|tin nguong|tu tuong)/.test(pNorm)) {
        score += 1.5;
      }
      /* Phạt nhẹ đoạn liệt kê quá nhiều năm rời rạc */
      if ((para.match(/\d{4}/g) || []).length >= 6) {
        score -= 1.2;
      }

      scored.push({
        secIdx,
        pIdx,
        heading: sec.heading,
        domains: sec.domains,
        text: para,
        score
      });
    });
  });

  if (scored.length === 0) return { passages: [], combinedText: '' };

  const matched = scored
    .filter(item => item.score >= 2.0)
    .sort((a, b) => b.score - a.score || a.secIdx - b.secIdx || a.pIdx - b.pIdx);

  const chosen = (matched.length > 0 ? matched.slice(0, maxPassages) : scored.slice(0, 1))
    .sort((a, b) => a.secIdx - b.secIdx || a.pIdx - b.pIdx);

  const perCap = Math.max(240, Math.round(maxTotalChars / Math.max(1, chosen.length)));
  const trimmed = chosen.map(item => ({
    heading: item.heading,
    domains: item.domains,
    score: Math.round(item.score * 10) / 10,
    text: trimAtSentence(item.text, perCap)
  }));

  const combinedText = trimAtSentence(trimmed.map(t => t.text).join(' '), maxTotalChars);
  return { passages: trimmed, combinedText };
}

/* ============================================================================
   5. TÌM KIẾM & ĐỌC SÂU WIKIPEDIA (VI + EN FALLBACK + LANGLINKS)
   ============================================================================ */

/* Lấy toàn văn có cấu trúc mục lục, ảnh đại diện, tọa độ, liên kết & niên đại của 1 bài Wikipedia */
export async function getWikiArticleDeep(titleOrPageId, {
  lang = 'vi',
  focusTerms = [],
  preferredDomains = []
} = {}) {
  const isId = typeof titleOrPageId === 'number' || /^\d+$/.test(String(titleOrPageId || ''));
  const keyPart = isId ? `id:${titleOrPageId}` : `title:${String(titleOrPageId || '').trim().toLowerCase()}`;
  if (!titleOrPageId) return null;

  const cacheKey = `article:${lang}:${keyPart}`;
  let article = await readCache(cacheKey, 'article');

  if (!article) {
    const endpoint = lang === 'en' ? ENDPOINTS.enWiki : ENDPOINTS.viWiki;
    const params = {
      action: 'query',
      prop: 'extracts|pageimages|coordinates|info|categories|langlinks|pageprops',
      explaintext: '1',
      exlimit: '1',
      piprop: 'thumbnail|original',
      pithumbsize: '520',
      inprop: 'url',
      cllimit: '16',
      clshow: '!hidden',
      lllang: lang === 'vi' ? 'en' : 'vi',
      ppprop: 'wikibase_item',
      redirects: '1'
    };
    if (isId) params.pageids = String(titleOrPageId);
    else params.titles = String(titleOrPageId).trim();

    const data = await fetchJsonSafe(buildApiUrl(endpoint, params), { timeoutMs: 5600 });
    const pages = data?.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || page.missing !== undefined) return null;

    const fullText = String(page.extract || '');
    const sections = parseWikiSections(fullText);
    const introSection = sections[0]?.paragraphs?.slice(0, 2).join(' ') || fullText.slice(0, 520);
    const coordsObj = Array.isArray(page.coordinates) && page.coordinates[0]
      ? { lat: page.coordinates[0].lat, lng: page.coordinates[0].lon }
      : null;

    const categories = (page.categories || [])
      .map(c => String(c.title || '').replace(/^(Thể loại|Category):/i, '').trim())
      .filter(Boolean);

    const otherLangTitle = Array.isArray(page.langlinks) && page.langlinks[0]
      ? page.langlinks[0]['*']
      : null;

    article = {
      lang,
      pageid: page.pageid,
      title: page.title,
      url: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(page.title || '').replace(/\s+/g, '_'))}`,
      wikidataId: page.pageprops?.wikibase_item || null,
      otherLangTitle,
      summary: trimAtSentence(introSection, 540),
      lifespan: extractLifespanFromText(introSection),
      coords: coordsObj,
      thumbnail: page.thumbnail?.source || null,
      originalImage: page.original?.source || null,
      categories,
      sections,
      timeline: extractTimelineFromText(fullText, { maxItems: 12 }),
      charLength: fullText.length,
      fetchedAt: Date.now()
    };

    await writeCache(cacheKey, article, 'article', `${article.title} ${categories.join(' ')}`);
  }

  /* Nếu caller truyền từ khóa chuyên đề / lĩnh vực -> chọn luôn đoạn đắt giá nhất */
  const tokens = Array.isArray(focusTerms) && focusTerms.length > 0
    ? focusTerms.map(t => normStr(t)).filter(Boolean)
    : [];
  const domains = Array.isArray(preferredDomains) ? preferredDomains : [];

  if (tokens.length > 0 || domains.length > 0) {
    const picked = selectBestPassagesFromSections(article.sections || [], {
      focusTokens: tokens,
      preferredDomains: domains,
      maxPassages: 3,
      maxTotalChars: 960
    });
    return {
      ...article,
      focusedPassages: picked.passages,
      focusedExcerpt: picked.combinedText || article.summary
    };
  }

  return {
    ...article,
    focusedPassages: [],
    focusedExcerpt: article.summary
  };
}

/* Tra cứu Wikipedia (mặc định VI, hỗ trợ lang='en', deepMode, preferredDomains & cache ngoại tuyến) */
export async function searchWikipedia(queryText, limit = 3, opts = {}) {
  const q = String(queryText || '').trim();
  if (!q) return [];

  const lang = opts.lang === 'en' ? 'en' : 'vi';
  const deepMode = Boolean(opts.deepMode);
  const preferredDomains = Array.isArray(opts.preferredDomains)
    ? opts.preferredDomains
    : detectDomainsFromText(q);
  const focusTokens = Array.isArray(opts.focusTerms) && opts.focusTerms.length > 0
    ? opts.focusTerms.map(t => normStr(t)).filter(Boolean)
    : extractFocusTokens(q, 10);

  const tokSig = deepMode ? `:${focusTokens.slice(0, 5).join('|')}:${preferredDomains.slice(0, 2).join(',')}` : '';
  const cacheKey = `search:${lang}:${deepMode ? 'deep' : 'intro'}:${normStr(q)}:${limit}${tokSig}`;
  const cached = await readCache(cacheKey, 'search');
  if (cached) return cached;

  /* Mất mạng -> lùi sang tìm kiếm mờ trong IndexedDB đã lưu */
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineHits = await searchOfflineCache(q, limit);
    return offlineHits.map(h => ({
      sourceType: 'wikipedia',
      sourceLabel: 'Bộ đệm Ngoại tuyến (IndexedDB)',
      lang,
      title: h.title,
      snippet: h.snippet,
      url: h.url,
      fromCache: true,
      isDeep: true
    }));
  }

  const endpoint = lang === 'en' ? ENDPOINTS.enWiki : ENDPOINTS.viWiki;
  const searchUrl = buildApiUrl(endpoint, {
    action: 'query',
    list: 'search',
    srsearch: q,
    srlimit: String(limit),
    utf8: '1'
  });

  const data = await fetchJsonSafe(searchUrl);
  const hits = data?.query?.search || [];
  if (hits.length === 0) return [];

  /* Đọc sâu bài top 1 (hoặc top 2 khi deepMode && limit >= 2) */
  let topArticle = null;
  if (hits[0]?.pageid) {
    if (deepMode) {
      topArticle = await getWikiArticleDeep(hits[0].pageid, {
        lang,
        focusTerms: focusTokens,
        preferredDomains
      });
    } else {
      const extUrl = buildApiUrl(endpoint, {
        action: 'query',
        prop: 'extracts|pageimages',
        exintro: '1',
        explaintext: '1',
        exchars: '460',
        piprop: 'thumbnail',
        pithumbsize: '360',
        pageids: String(hits[0].pageid)
      });
      const extData = await fetchJsonSafe(extUrl, { timeoutMs: 3200 });
      const p = extData?.query?.pages?.[hits[0].pageid];
      if (p) {
        topArticle = {
          focusedExcerpt: String(p.extract || '').replace(/\s+/g, ' ').trim(),
          thumbnail: p.thumbnail?.source || null,
          focusedPassages: [],
          timeline: [],
          sections: []
        };
      }
    }
  }

  const results = hits.map((h, idx) => {
    const isTop = idx === 0 && topArticle;
    const cleanSnippet = isTop && topArticle.focusedExcerpt && topArticle.focusedExcerpt.length > 60
      ? topArticle.focusedExcerpt
      : stripHtmlTags(h.snippet);

    return {
      sourceType: 'wikipedia',
      sourceLabel: lang === 'en'
        ? (deepMode ? 'Wikipedia EN (Trích sâu)' : 'Wikipedia EN')
        : (deepMode ? 'Wikipedia Tiếng Việt (Trích sâu)' : 'Wikipedia Tiếng Việt'),
      lang,
      pageid: h.pageid,
      title: h.title,
      snippet: cleanSnippet,
      focusedPassages: isTop ? (topArticle.focusedPassages || []) : [],
      sectionsCount: isTop ? (topArticle.sections?.length || 0) : 0,
      timeline: isTop ? (topArticle.timeline || []) : [],
      thumbnail: isTop ? (topArticle.thumbnail || null) : null,
      wikidataId: isTop ? (topArticle.wikidataId || null) : null,
      otherLangTitle: isTop ? (topArticle.otherLangTitle || null) : null,
      coords: isTop ? (topArticle.coords || null) : null,
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))}`,
      fromCache: false,
      isDeep: Boolean(isTop && deepMode)
    };
  });

  await writeCache(cacheKey, results.map(r => ({ ...r, fromCache: true })), 'search', `${q} ${results[0]?.title || ''}`);
  return results;
}

/* Giữ nguyên tên hàm tương thích ngược 100% với fact-checker.js & các mô-đun cũ */
export async function searchWikipediaVI(queryText, limit = 2, opts = {}) {
  return searchWikipedia(queryText, limit, { ...opts, lang: 'vi' });
}

export async function searchWikipediaEN(queryText, limit = 2, opts = {}) {
  return searchWikipedia(queryText, limit, { ...opts, lang: 'en' });
}

/* ============================================================================
   6. WIKISOURCE TIẾNG VIỆT (CHÍNH SỬ NGUYÊN VĂN & TRÍCH ĐOẠN CỔ)
   ============================================================================ */

export async function searchWikisourceVI(queryText, limit = 3, { deepTop = false } = {}) {
  const q = String(queryText || '').trim();
  if (!q) return [];

  const cacheKey = `wikisource:vi:${deepTop ? 'deep' : 'list'}:${normStr(q)}:${limit}`;
  const cached = await readCache(cacheKey, 'wikisource');
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const url = buildApiUrl(ENDPOINTS.viWikisource, {
    action: 'query',
    list: 'search',
    srsearch: q,
    srlimit: String(limit),
    utf8: '1'
  });

  const data = await fetchJsonSafe(url);
  const hits = data?.query?.search || [];
  if (hits.length === 0) return [];

  let topExcerpt = '';
  if (deepTop && hits[0]?.pageid) {
    topExcerpt = await getWikisourcePassage(hits[0].pageid, extractFocusTokens(q, 6));
  }

  const results = hits.map((h, idx) => ({
    sourceType: 'wikisource',
    sourceLabel: 'Wikisource (Văn bản cổ)',
    pageid: h.pageid,
    title: h.title,
    snippet: idx === 0 && topExcerpt.length > 60 ? topExcerpt : stripHtmlTags(h.snippet),
    url: `https://vi.wikisource.org/wiki/${encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))}`,
    fromCache: false
  }));

  await writeCache(cacheKey, results.map(r => ({ ...r, fromCache: true })), 'wikisource', `${q} ${results[0]?.title || ''}`);
  return results;
}

/* Đọc đoạn nguyên văn sát từ khóa trong một trang Wikisource (VD: Quyển Bản kỷ Toàn thư / Thực lục) */
export async function getWikisourcePassage(pageIdOrTitle, focusTokens = [], maxChars = 620) {
  if (!pageIdOrTitle) return '';
  const isId = typeof pageIdOrTitle === 'number' || /^\d+$/.test(String(pageIdOrTitle));
  const params = {
    action: 'parse',
    prop: 'text',
    disablelimitreport: '1',
    disableeditsection: '1'
  };
  if (isId) params.pageid = String(pageIdOrTitle);
  else params.page = String(pageIdOrTitle);

  const data = await fetchJsonSafe(buildApiUrl(ENDPOINTS.viWikisource, params), { timeoutMs: 5200 });
  const html = data?.parse?.text?.['*'];
  if (!html) return '';

  const text = stripHtmlTags(html.replace(/<\/(p|div|li|br|h\d)>/gi, '\n'));
  const paras = text.split(/\n+/).map(p => p.trim()).filter(p => p.length >= 45);
  if (paras.length === 0) return '';

  const tokens = Array.isArray(focusTokens) ? focusTokens.map(t => normStr(t)).filter(Boolean) : [];
  if (tokens.length === 0) return trimAtSentence(paras.slice(0, 2).join(' '), maxChars);

  const ranked = paras.map((p, idx) => {
    const pn = normStr(p);
    let score = 0;
    tokens.forEach(t => {
      if (pn.includes(t)) score += t.includes(' ') ? 4 : 1.8;
    });
    return { idx, p, score };
  }).sort((a, b) => b.score - a.score || a.idx - b.idx);

  const top = ranked.slice(0, 2).sort((a, b) => a.idx - b.idx);
  return trimAtSentence(top.map(x => x.p).join(' '), maxChars);
}

/* ============================================================================
   7. WIKIDATA (DỮ LIỆU CẤU TRÚC NIÊN ĐẠI, TỌA ĐỘ, P18) & WIKIMEDIA COMMONS
   ============================================================================ */

function parseWikidataYear(claim) {
  const rawTime = claim?.mainsnak?.datavalue?.value?.time;
  if (!rawTime) return null;
  const m = String(rawTime).match(/^([+-])(\d{4,})/);
  if (!m) return null;
  const val = parseInt(m[2], 10);
  if (!Number.isFinite(val)) return null;
  return m[1] === '-' ? -val : val;
}

function buildCommonsFileUrl(fileName, width = 520) {
  if (!fileName) return null;
  const safe = encodeURIComponent(String(fileName).replace(/\s+/g, '_'));
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${safe}?width=${width}`;
}

/* Tra cứu dữ liệu cấu trúc Wikidata theo Q-ID hoặc tên thực thể (nhân vật, triều đại, địa danh) */
export async function fetchWikidataEntity(entityIdOrQuery, { lang = 'vi' } = {}) {
  const input = String(entityIdOrQuery || '').trim();
  if (!input) return null;

  const isQid = /^Q\d+$/i.test(input);
  const cacheKey = `wikidata:${lang}:${input.toLowerCase()}`;
  const cached = await readCache(cacheKey, 'wikidata');
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  let qid = isQid ? input.toUpperCase() : null;
  if (!qid) {
    const searchUrl = buildApiUrl(ENDPOINTS.wikidata, {
      action: 'wbsearchentities',
      search: input,
      language: lang,
      uselang: lang,
      limit: '3'
    });
    const sData = await fetchJsonSafe(searchUrl);
    qid = sData?.search?.[0]?.id || null;
  }
  if (!qid) return null;

  const entityUrl = buildApiUrl(ENDPOINTS.wikidata, {
    action: 'wbgetentities',
    ids: qid,
    languages: 'vi|en',
    props: 'labels|descriptions|aliases|claims|sitelinks'
  });
  const eData = await fetchJsonSafe(entityUrl);
  const ent = eData?.entities?.[qid];
  if (!ent) return null;

  const claims = ent.claims || {};
  const birthYear = parseWikidataYear(claims.P569?.[0]);
  const deathYear = parseWikidataYear(claims.P570?.[0]);
  const inceptionYear = parseWikidataYear(claims.P571?.[0]);
  const dissolvedYear = parseWikidataYear(claims.P576?.[0]);
  const pointInTimeYear = parseWikidataYear(claims.P585?.[0]);

  const coordVal = claims.P625?.[0]?.mainsnak?.datavalue?.value;
  const coords = coordVal && Number.isFinite(coordVal.latitude) && Number.isFinite(coordVal.longitude)
    ? { lat: coordVal.latitude, lng: coordVal.longitude }
    : null;

  const imageFileName = claims.P18?.[0]?.mainsnak?.datavalue?.value || null;
  const mapFileName = claims.P242?.[0]?.mainsnak?.datavalue?.value || null;

  const result = {
    qid,
    label: ent.labels?.vi?.value || ent.labels?.en?.value || input,
    description: ent.descriptions?.vi?.value || ent.descriptions?.en?.value || '',
    aliases: (ent.aliases?.vi || ent.aliases?.en || []).map(a => a.value).slice(0, 6),
    birthYear,
    deathYear,
    inceptionYear,
    dissolvedYear,
    pointInTimeYear,
    coords,
    imageFileName,
    imageUrl: buildCommonsFileUrl(imageFileName, 520),
    locatorMapUrl: buildCommonsFileUrl(mapFileName, 640),
    viWikiTitle: ent.sitelinks?.viwiki?.title || null,
    enWikiTitle: ent.sitelinks?.enwiki?.title || null,
    wikidataUrl: `https://www.wikidata.org/wiki/${qid}`
  };

  await writeCache(cacheKey, result, 'wikidata', `${result.label} ${result.aliases.join(' ')}`);
  return result;
}

/* Tìm ảnh lịch sử, chân dung cổ, tranh khắc gỗ, bản đồ cổ trên Wikimedia Commons (cho Chặng 1C) */
export async function searchWikimediaCommonsMedia(queryText, limit = 4, { thumbWidth = 520 } = {}) {
  const q = String(queryText || '').trim();
  if (!q) return [];

  const cacheKey = `media:commons:${normStr(q)}:${limit}:${thumbWidth}`;
  const cached = await readCache(cacheKey, 'media');
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const url = buildApiUrl(ENDPOINTS.commons, {
    action: 'query',
    generator: 'search',
    gsrnamespace: '6', // File namespace
    gsrsearch: `${q} filetype:bitmap`,
    gsrlimit: String(Math.min(10, limit + 3)),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(thumbWidth)
  });

  const data = await fetchJsonSafe(url, { timeoutMs: 5200 });
  const pages = Object.values(data?.query?.pages || {});
  if (pages.length === 0) return [];

  const items = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !info.thumburl) continue;
    const mime = String(info.mime || '').toLowerCase();
    if (!mime.startsWith('image/') || mime.includes('svg')) continue;
    /* Lọc bỏ các biểu tượng cờ/icon quá nhỏ */
    if ((info.width || 0) < 160 || (info.height || 0) < 160) continue;

    const meta = info.extmetadata || {};
    items.push({
      title: String(p.title || '').replace(/^File:/i, ''),
      thumbUrl: info.thumburl,
      fullUrl: info.url,
      width: info.width,
      height: info.height,
      artist: stripHtmlTags(meta.Artist?.value || ''),
      license: stripHtmlTags(meta.LicenseShortName?.value || 'Wikimedia Commons'),
      description: trimAtSentence(stripHtmlTags(meta.ImageDescription?.value || ''), 180),
      sourcePage: info.descriptionurl || ''
    });

    if (items.length >= limit) break;
  }

  await writeCache(cacheKey, items, 'media', q);
  return items;
}

/* ============================================================================
   8. HỒ SƠ CHUYÊN BIỆT: NHÂN VẬT LỊCH SỬ (1C), ĐỊA DANH GPS, MẠNG LIÊN KẾT & SO SÁNH
   ============================================================================ */

/* Lấy trọn hồ sơ 1 nhân vật lịch sử: tiểu sử, năm sinh–mất, chân dung thật, vai trò & dẫn liệu cổ */
export async function fetchHistoricalFigureProfile(figureName, { eraHint = '' } = {}) {
  const name = String(figureName || '').trim();
  if (!name) return null;

  const cacheKey = `bundle:figure:${normStr(name)}:${normStr(eraHint)}`;
  const cached = await readCache(cacheKey, 'bundle');
  if (cached) return cached;

  const searchQ = eraHint ? `${name} ${eraHint}` : name;
  const [viHits, wdEntity, wsHits] = await Promise.all([
    searchWikipediaVI(searchQ, 2, { deepMode: true, focusTerms: [name, 'tiểu sử', 'sự nghiệp', 'cải cách', 'chiến công'] }),
    fetchWikidataEntity(name, { lang: 'vi' }),
    searchWikisourceVI(name, 2)
  ]);

  const top = viHits[0] || null;
  let deepArticle = null;
  if (top?.pageid) {
    deepArticle = await getWikiArticleDeep(top.pageid, { lang: 'vi' });
  }

  /* Ưu tiên ảnh chân dung theo thứ tự: Wikipedia VI PageImage -> Wikidata P18 -> Commons Search */
  let portraitUrl = deepArticle?.thumbnail || wdEntity?.imageUrl || null;
  let portraitLicense = 'Wikimedia / Wikipedia';

  if (!portraitUrl) {
    const commonsHits = await searchWikimediaCommonsMedia(`${name} Vietnam`, 2);
    if (commonsHits[0]) {
      portraitUrl = commonsHits[0].thumbUrl;
      portraitLicense = commonsHits[0].license || 'Wikimedia Commons';
    }
  }

  const birthYear = wdEntity?.birthYear ?? deepArticle?.lifespan?.startYear ?? null;
  const deathYear = wdEntity?.deathYear ?? deepArticle?.lifespan?.endYear ?? null;

  const profile = {
    name: deepArticle?.title || wdEntity?.label || name,
    queryName: name,
    shortDescription: wdEntity?.description || '',
    birthYear,
    deathYear,
    lifespanText: (birthYear !== null || deathYear !== null)
      ? `${birthYear !== null ? (birthYear < 0 ? `${Math.abs(birthYear)} TCN` : birthYear) : '?'} – ${deathYear !== null ? (deathYear < 0 ? `${Math.abs(deathYear)} TCN` : deathYear) : '?'}`
      : 'Chưa rõ niên đại sinh mất',
    summary: deepArticle?.summary || top?.snippet || '',
    portraitUrl,
    originalPortraitUrl: deepArticle?.originalImage || portraitUrl,
    portraitLicense,
    wikidataId: deepArticle?.wikidataId || wdEntity?.qid || null,
    wikiUrl: deepArticle?.url || top?.url || '',
    categories: deepArticle?.categories || [],
    timeline: deepArticle?.timeline || [],
    wikisourceMentions: wsHits
  };

  await writeCache(cacheKey, profile, 'bundle', `${profile.name} ${eraHint}`);
  return profile;
}

/* Lấy hồ sơ địa danh lịch sử kèm tọa độ GPS thực (hữu ích khi kiểm chứng vị trí thành cổ / thương cảng) */
export async function fetchPlaceGeoProfile(placeName, { regionHint = 'Việt Nam' } = {}) {
  const name = String(placeName || '').trim();
  if (!name) return null;

  const cacheKey = `geo:${normStr(name)}:${normStr(regionHint)}`;
  const cached = await readCache(cacheKey, 'geo');
  if (cached) return cached;

  const hits = await searchWikipediaVI(`${name} ${regionHint}`, 2, { deepMode: true });
  const top = hits[0];
  if (!top) return null;

  const [article, wd] = await Promise.all([
    getWikiArticleDeep(top.pageid, { lang: 'vi' }),
    top.wikidataId ? fetchWikidataEntity(top.wikidataId) : fetchWikidataEntity(top.title)
  ]);

  const coords = article?.coords || wd?.coords || null;
  const profile = {
    name: article?.title || top.title,
    coords,
    summary: article?.summary || top.snippet,
    thumbnail: article?.thumbnail || wd?.imageUrl || null,
    inceptionYear: wd?.inceptionYear ?? null,
    categories: article?.categories || [],
    url: article?.url || top.url,
    wikidataId: article?.wikidataId || wd?.qid || null
  };

  await writeCache(cacheKey, profile, 'geo', `${profile.name} ${regionHint}`);
  return profile;
}

/* Khám phá các liên kết nội bộ lịch sử quan trọng từ một bài Wikipedia */
export async function getRelatedHistoricalLinks(title, { lang = 'vi', limit = 12 } = {}) {
  const t = String(title || '').trim();
  if (!t) return [];

  const cacheKey = `links:${lang}:${normStr(t)}:${limit}`;
  const cached = await readCache(cacheKey, 'links');
  if (cached) return cached;

  const endpoint = lang === 'en' ? ENDPOINTS.enWiki : ENDPOINTS.viWiki;
  const url = buildApiUrl(endpoint, {
    action: 'query',
    titles: t,
    prop: 'links',
    plnamespace: '0',
    pllimit: '60',
    redirects: '1'
  });

  const data = await fetchJsonSafe(url);
  const page = Object.values(data?.query?.pages || {})[0];
  const rawLinks = page?.links || [];

  /* Chấm điểm liên kết ưu tiên thực thể sử học (triều đại, trận đánh, thành trì, cảng, văn hóa) */
  const ranked = rawLinks
    .map(l => String(l.title || '').trim())
    .filter(titleStr => {
      if (!titleStr || titleStr.length < 4) return false;
      if (META_LINK_PREFIXES.some(pre => titleStr.startsWith(pre))) return false;
      if (/^\d{1,4}(\s*TCN)?$/.test(titleStr)) return false;
      return true;
    })
    .map(titleStr => {
      const n = normStr(titleStr);
      let score = 1;
      if (/(nha |trieu |tran |chien tranh|khoi nghia|van hoa|thanh |cang |song |vua |chua |hoa uoc|luat |cai cach)/.test(n)) {
        score += 3;
      }
      if (detectDomainsFromText(titleStr).length > 0) score += 2;
      return {
        title: titleStr,
        score,
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(titleStr.replace(/\s+/g, '_'))}`
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  await writeCache(cacheKey, ranked, 'links', t);
  return ranked;
}

/* So sánh song song 2 chủ đề lịch sử (VD: Đàng Ngoài vs Đàng Trong, Văn Lang vs Âu Lạc) */
export async function compareWikiTopics(topicA, topicB, { focusTerms = [] } = {}) {
  const [resA, resB] = await Promise.all([
    searchWikipediaVI(topicA, 1, { deepMode: true, focusTerms }),
    searchWikipediaVI(topicB, 1, { deepMode: true, focusTerms })
  ]);

  const topA = resA[0] || null;
  const topB = resB[0] || null;

  const [artA, artB] = await Promise.all([
    topA?.pageid ? getWikiArticleDeep(topA.pageid, { lang: 'vi', focusTerms }) : Promise.resolve(null),
    topB?.pageid ? getWikiArticleDeep(topB.pageid, { lang: 'vi', focusTerms }) : Promise.resolve(null)
  ]);

  const sharedDomains = (artA && artB)
    ? [...new Set(artA.sections.flatMap(s => s.domains || []))]
        .filter(d => artB.sections.some(s => (s.domains || []).includes(d)))
    : [];

  return {
    topicA: artA || topA,
    topicB: artB || topB,
    sharedDomains
  };
}

/* ============================================================================
   9. GÓI NGHIÊN CỨU TỔNG HỢP & NẠP SẴN NGOẠI TUYẾN (OFFLINE PREFETCHER)
   ============================================================================ */

/* Điểm gọi tương thích ngược với fact-checker.js (Chặng 6C) */
export async function queryOpenHistoricalSources({
  wikiQuery,
  wikisourceQuery,
  focusTerms = [],
  preferredDomains = [],
  deepMode = false,
  allowEnglishFallback = false
} = {}) {
  const tasks = [];
  if (wikiQuery) {
    tasks.push(searchWikipediaVI(wikiQuery, 2, { focusTerms, preferredDomains, deepMode }));
  }
  if (wikisourceQuery) {
    tasks.push(searchWikisourceVI(wikisourceQuery, 2, { deepTop: deepMode }));
  }
  if (tasks.length === 0) return [];

  const settled = await Promise.allSettled(tasks);
  const out = [];
  const seen = new Set();

  settled.forEach(res => {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) return;
    res.value.forEach(item => {
      const key = `${item.sourceType}:${item.lang || 'vi'}:${item.title}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    });
  });

  /* Nếu Wikipedia VI trả về quá ít hoặc không có bài, tự dự phòng sang Wikipedia EN */
  const hasViWiki = out.some(i => i.sourceType === 'wikipedia' && i.lang === 'vi');
  if (allowEnglishFallback && wikiQuery && !hasViWiki) {
    const enHits = await searchWikipediaEN(wikiQuery, 1, { focusTerms, preferredDomains, deepMode });
    enHits.forEach(item => {
      const key = `${item.sourceType}:en:${item.title}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    });
  }

  return out;
}

/* Gói nghiên cứu toàn diện cho Chặng 1B (gom sâu 6 lĩnh vực, Wikisource, Wikidata, dòng thời gian & trích dẫn) */
export async function gatherHistoricalResearchBundle({
  prompt = '',
  eraName = '',
  polity = '',
  year = null,
  preferredDomains = [],
  includeWikidata = true,
  includeRelatedLinks = false,
  allowEnglishFallback = true
} = {}) {
  const focusTokens = extractFocusTokens(`${prompt} ${eraName} ${polity}`, 12);
  const domains = preferredDomains.length > 0 ? preferredDomains : detectDomainsFromText(prompt);

  const primaryQuery = [eraName || polity, focusTokens.slice(0, 4).join(' ')].filter(Boolean).join(' ').trim()
    || String(prompt || '').trim();
  const sourceBook = year !== null && Number(year) < 1802
    ? 'Đại Việt sử ký toàn thư'
    : 'Đại Nam thực lục';
  const wikisourceQuery = `${sourceBook} ${polity || focusTokens[0] || ''}`.trim();

  const [viWikiHits, wsHits] = await Promise.all([
    searchWikipediaVI(primaryQuery, 3, {
      deepMode: true,
      focusTerms: focusTokens,
      preferredDomains: domains
    }),
    searchWikisourceVI(wikisourceQuery, 2, { deepTop: true })
  ]);

  const topHit = viWikiHits[0] || null;
  let enFallbackArticle = null;
  let wikidata = null;
  let relatedLinks = [];

  const secondaryTasks = [];

  /* Nếu bài VI quá ngắn (< 2.500 ký tự) nhưng có liên kết bài EN -> đọc thêm bài EN để làm dày tư liệu */
  if (allowEnglishFallback && topHit?.otherLangTitle && (topHit.sectionsCount || 0) < 3) {
    secondaryTasks.push(
      getWikiArticleDeep(topHit.otherLangTitle, { lang: 'en', focusTerms: focusTokens, preferredDomains: domains })
        .then(a => { enFallbackArticle = a; })
    );
  }
  if (includeWikidata && (topHit?.wikidataId || topHit?.title)) {
    secondaryTasks.push(
      fetchWikidataEntity(topHit.wikidataId || topHit.title, { lang: 'vi' })
        .then(w => { wikidata = w; })
    );
  }
  if (includeRelatedLinks && topHit?.title) {
    secondaryTasks.push(
      getRelatedHistoricalLinks(topHit.title, { lang: 'vi', limit: 8 })
        .then(l => { relatedLinks = l; })
    );
  }

  if (secondaryTasks.length > 0) {
    await Promise.allSettled(secondaryTasks);
  }

  /* Tổng hợp trích dẫn học thuật chuẩn */
  const citations = [];
  viWikiHits.slice(0, 2).forEach(h => {
    citations.push({
      label: `[${h.sourceLabel}] ${h.title}`,
      url: h.url,
      snippet: h.snippet
    });
  });
  wsHits.slice(0, 2).forEach(h => {
    citations.push({
      label: `[${h.sourceLabel}] ${h.title}`,
      url: h.url,
      snippet: h.snippet
    });
  });
  if (enFallbackArticle) {
    citations.push({
      label: `[Wikipedia EN] ${enFallbackArticle.title}`,
      url: enFallbackArticle.url,
      snippet: enFallbackArticle.focusedExcerpt || enFallbackArticle.summary
    });
  }

  return {
    query: primaryQuery,
    focusTokens,
    detectedDomains: domains,
    primaryArticle: topHit,
    wikiHits: viWikiHits,
    wikisourceHits: wsHits,
    enFallbackArticle,
    wikidata,
    relatedLinks,
    timeline: topHit?.timeline || [],
    focusedPassages: topHit?.focusedPassages || [],
    bestExcerpt: topHit?.snippet || wsHits[0]?.snippet || enFallbackArticle?.focusedExcerpt || '',
    citations
  };
}

/* Nạp sẵn một gói chủ đề & nhân vật vào IndexedDB để chạy hoàn toàn ngoại tuyến 0 ms */
export async function prefetchHistoricalPack({
  topics = [],
  figures = [],
  places = [],
  onProgress = null
} = {}) {
  const jobs = [
    ...topics.map(t => ({ kind: 'topic', value: t })),
    ...figures.map(f => ({ kind: 'figure', value: f })),
    ...places.map(p => ({ kind: 'place', value: p }))
  ];

  const total = jobs.length;
  let done = 0;
  let succeeded = 0;

  for (const job of jobs) {
    try {
      let res = null;
      if (job.kind === 'topic') {
        res = await getWikiArticleDeep(job.value, { lang: 'vi' });
      } else if (job.kind === 'figure') {
        res = await fetchHistoricalFigureProfile(job.value);
      } else if (job.kind === 'place') {
        res = await fetchPlaceGeoProfile(job.value);
      }
      if (res) succeeded += 1;
    } catch { /* Bỏ qua từng mục lỗi để không ngắt cả gói */ }

    done += 1;
    if (typeof onProgress === 'function') {
      onProgress({ done, total, succeeded, current: job });
    }
    /* Nghỉ nhẹ 140 ms giữa các lượt để tôn trọng giới hạn tốc độ Wikimedia */
    await new Promise(r => setTimeout(r, 140));
  }

  return { total, succeeded, failed: total - succeeded };
}