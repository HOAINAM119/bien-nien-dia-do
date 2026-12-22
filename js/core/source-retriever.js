/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — CORE: SOURCE-RETRIEVER.JS (CHẶNG 4C.2)
   Truy xuất phiếu nguồn đối chiếu cục bộ cân bằng theo Khung 4 Tầng &
   Hội đồng 6 Tác nhân, khóa trần cứng (tối đa 6 phiếu / ~960 từ).
   ============================================================================ */

import { getAllSources } from './db.js';
import {
  getInstalledPacks,
  loadBuiltInSourcePack,
  loadBuiltInMethodologyPack
} from './pack-manager.js';
import { formatYear } from './utils.js';

const DEFAULT_MAX_CARDS = 6;
const DEFAULT_MAX_WORDS = 960;

const LAYER_FALLBACK_KEYWORDS = {
  1: ['dia ly', 'tu nhien', 'khi hau', 'gio mua', 'thuy van', 'de dieu', 'song', 'lu lut', 'han han', 'moi truong', 'kenh dao', 'dia hinh', 'annales'],
  2: ['lang xa', 'nong dan', 'dan phu', 'suu dich', 'luu dan', 'tam thuc', 'tin nguong', 'thien menh', 'khoi nghia', 'dan sinh', 'van hoa', 'ben duoi'],
  3: ['the che', 'kinh te', 'thue', 'ngan kho', 'so dinh', 'dan so', 'cong dien', 'ruong dat', 'tien te', 'bac', 'lam phat', 'tai khoa', 'tinh hoa', 'cliodynamics', 'cai cach'],
  4: ['mang luoi', 'thuong cang', 'hai van', 'tiep van', 'hau can', 'tram dich', 'truyen tin', 'dong ho', 'phe phai', 'ngoai giao', 'thuong mai', 'phong toa', 'hanh lang']
};

const AGENT_KEYWORDS = {
  environment: ['dia ly', 'tu nhien', 'khi hau', 'gio mua', 'thuy van', 'de dieu', 'song', 'lu lut', 'han han', 'moi truong', 'kenh dao', 'sinh thai'],
  economy:     ['kinh te', 'thue', 'ngan kho', 'cong dien', 'ruong dat', 'tien te', 'bac', 'lam phat', 'tai khoa', 'thuong cang', 'thuong mai', 'lua gao'],
  society:     ['nong dan', 'dan phu', 'suu dich', 'luu dan', 'dan so', 'so dinh', 'khoi nghia', 'dan sinh', 'doi kem'],
  culture:     ['tam thuc', 'tin nguong', 'thien menh', 'van hoa', 'lang xa', 'tu tri', 'chinh danh', 'nho giao', 'ton giao', 'tap quan'],
  politics:    ['the che', 'tinh hoa', 'phe phai', 'ngoai giao', 'hanh chinh', 'cai cach', 'trieu dinh', 'quan lai', 'tram dich', 'truyen tin'],
  military:    ['quan su', 'binh luc', 'hai quan', 'thuy su', 'phong toa', 'hau can', 'tiep van', 'vu khi', 'khi tai', 'cua bien', 'chien tranh', 'bien gioi']
};

const AGENT_LABELS = {
  environment: 'Môi trường',
  economy:     'Kinh tế',
  society:     'Xã hội',
  culture:     'Văn hóa',
  politics:    'Chính trị',
  military:    'Quân sự'
};

const SOURCE_TYPE_LABELS = {
  primary: 'Sử liệu gốc',
  empirical: 'Địa lý / Thực chứng',
  scholarship: 'Nghiên cứu tổng hợp'
};

export function normalizeText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

function extractTokens(text = '') {
  const norm = normalizeText(text);
  const words = norm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  return Array.from(new Set(words));
}

function countWords(text = '') {
  return String(text).trim().split(/\s+/).filter(Boolean).length;
}

export function inferSourceLayer(card, methodology = null) {
  const explicit = Number(card?.layer);
  if ([1, 2, 3, 4].includes(explicit)) return explicit;

  const haystack = normalizeText(
    `${card?.category || ''} ${card?.title || ''} ${(card?.tags || []).join(' ')}`
  );

  const layers = methodology?.layers || [];
  let bestLayer = 1;
  let bestHits = -1;

  for (let id = 1; id <= 4; id++) {
    const def = layers.find((l) => l.id === id);
    const keywords = def?.sourceTags?.length
      ? def.sourceTags.map(normalizeText)
      : LAYER_FALLBACK_KEYWORDS[id];
    let hits = 0;
    for (const kw of keywords) {
      if (kw && haystack.includes(kw)) hits += kw.includes(' ') ? 2 : 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestLayer = id;
    }
  }
  return bestLayer;
}

export function inferSourceAgent(card) {
  if (card?.agentId && AGENT_LABELS[card.agentId]) return card.agentId;

  const haystack = normalizeText(
    `${card?.category || ''} ${card?.title || ''} ${(card?.tags || []).join(' ')} ${card?.excerpt || ''}`
  );

  let bestAgent = null;
  let bestHits = 0;

  Object.entries(AGENT_KEYWORDS).forEach(([agentId, keywords]) => {
    let hits = 0;
    for (const kw of keywords) {
      if (kw && haystack.includes(kw)) hits += kw.includes(' ') ? 2 : 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestAgent = agentId;
    }
  });

  if (bestAgent) return bestAgent;
  const layerFallback = { 1: 'environment', 2: 'society', 3: 'economy', 4: 'military' };
  return layerFallback[card?.layer] || 'politics';
}

async function collectActiveSourcePool(methodology) {
  const pool = [];
  const seenIds = new Set();

  try {
    const [packs, dbSources] = await Promise.all([getInstalledPacks(), getAllSources()]);
    const enabledPackIds = new Set(packs.filter((p) => p.enabled).map((p) => p.packId));

    for (const s of dbSources) {
      if (!s || !enabledPackIds.has(s.packId)) continue;
      if (seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      const layer = inferSourceLayer(s, methodology);
      pool.push({
        ...s,
        layer,
        agentId: inferSourceAgent({ ...s, layer }),
        _isUserPack: true
      });
    }
  } catch (err) {
    console.warn('[SourceRetriever] Không đọc được bảng sources từ IDB:', err);
  }

  try {
    const builtIn = await loadBuiltInSourcePack();
    const list = Array.isArray(builtIn?.sources) ? builtIn.sources : [];
    for (const s of list) {
      if (!s || !s.id || seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      const layer = inferSourceLayer(s, methodology);
      pool.push({
        ...s,
        packId: builtIn.packId || 'core-vn-references',
        layer,
        agentId: inferSourceAgent({ ...s, layer }),
        _isUserPack: false
      });
    }
  } catch (err) {
    console.warn('[SourceRetriever] Không nạp được kho nguồn lõi:', err);
  }

  return pool;
}

function scoreSourceCard(card, { branch, year, promptNorm, promptTokens, branchContextNorm }) {
  let score = 1;
  let promptHits = 0;

  if (card._isUserPack) score += 2.5;
  if (card.sourceType === 'empirical' || card.sourceType === 'primary') score += 1;

  if (branch?.eraId && Array.isArray(card.eraIds) && card.eraIds.includes(branch.eraId)) {
    score += 5;
  }

  const span = Math.max(1, (card.yearEnd ?? 9999) - (card.yearStart ?? -9999));
  if (span <= 150) score += 2.5;
  else if (span <= 500) score += 1.2;

  const regions = Array.isArray(card.regions) ? card.regions : [];
  for (const r of regions) {
    const rNorm = normalizeText(r);
    if (!rNorm) continue;
    if (promptNorm.includes(rNorm)) {
      score += 4;
      promptHits += 1;
    } else if (branchContextNorm.includes(rNorm)) {
      score += 1.5;
    }
  }

  const tags = Array.isArray(card.tags) ? card.tags : [];
  for (const t of tags) {
    const tNorm = normalizeText(t);
    if (!tNorm) continue;
    if (promptNorm.includes(tNorm)) {
      score += 5;
      promptHits += 2;
    } else if (branchContextNorm.includes(tNorm)) {
      score += 1;
    }
  }

  const cardBodyNorm = normalizeText(`${card.title || ''} ${card.category || ''} ${card.excerpt || ''}`);
  for (const tk of promptTokens) {
    if (tk.length >= 3 && cardBodyNorm.includes(tk)) {
      score += 1.4;
      promptHits += 1;
    }
  }

  if (Number.isFinite(year) && Number.isFinite(card.yearStart) && Number.isFinite(card.yearEnd)) {
    if (year >= card.yearStart && year <= card.yearEnd) score += 0.5;
  }

  return { score, promptHits };
}

function formatCardBlock(card, methodology) {
  const layerMeta = methodology?.layers?.find((l) => l.id === card.layer);
  const layerName = layerMeta ? layerMeta.name : `Tầng ${card.layer}`;
  const agentName = AGENT_LABELS[card.agentId] || 'Tổng hợp';
  const typeLabel = SOURCE_TYPE_LABELS[card.sourceType] || 'Tham khảo';
  const spanLabel = `${formatYear(card.yearStart)}–${formatYear(card.yearEnd)}`;
  const checkLine = card.crossCheck ? `\n  • Điểm neo phản biện: ${card.crossCheck}` : '';

  return [
    `[${card.id}] (${layerName} | Tác nhân: ${agentName} | ${typeLabel} | ${spanLabel}) ${card.title}:`,
    `  • Dữ kiện: ${card.excerpt}${checkLine}`
  ].join('\n');
}

export async function retrieveSourcesForContext({
  branch = null,
  year = null,
  promptText = '',
  maxTotal = DEFAULT_MAX_CARDS,
  maxWords = DEFAULT_MAX_WORDS
} = {}) {
  const methodology = await loadBuiltInMethodologyPack().catch(() => null);
  const targetYear = Number.isFinite(Number(year))
    ? Number(year)
    : Number(branch?.currentYear ?? 1832);

  const pool = await collectActiveSourcePool(methodology);

  const timeMatched = pool.filter((card) => {
    const start = Number.isFinite(card.yearStart) ? card.yearStart : -9999;
    const end = Number.isFinite(card.yearEnd) ? card.yearEnd : 9999;
    return targetYear >= start && targetYear <= end;
  });

  const promptNorm = normalizeText(promptText);
  const promptTokens = extractTokens(promptText);
  const branchContextNorm = normalizeText([
    branch?.polity || '',
    branch?.capital || '',
    branch?.name || '',
    ...(branch?.materialConstraints || [])
  ].join(' '));

  const scored = timeMatched
    .map((card) => {
      const { score, promptHits } = scoreSourceCard(card, {
        branch,
        year: targetYear,
        promptNorm,
        promptTokens,
        branchContextNorm
      });
      return { ...card, _score: score, _promptHits: promptHits };
    })
    .sort((a, b) => b._score - a._score);

  const selected = [];
  const chosenIds = new Set();
  const coveredAgents = new Set();

  /* Suất 1: Cân bằng đủ 4 Tầng nhân quả (mỗi tầng 1 phiếu cao điểm nhất) */
  for (let layerId = 1; layerId <= 4; layerId++) {
    const topForLayer = scored.find((c) => c.layer === layerId && !chosenIds.has(c.id));
    if (topForLayer) {
      selected.push(topForLayer);
      chosenIds.add(topForLayer.id);
      coveredAgents.add(topForLayer.agentId);
    }
  }

  /* Suất 2: Bổ sung phiếu thuộc các phân hệ trong 6 Tác nhân chưa có nguồn đại diện */
  for (const candidate of scored) {
    if (selected.length >= maxTotal) break;
    if (chosenIds.has(candidate.id)) continue;
    if (!coveredAgents.has(candidate.agentId)) {
      selected.push(candidate);
      chosenIds.add(candidate.id);
      coveredAgents.add(candidate.agentId);
    }
  }

  /* Suất 3: Lấp chỗ còn trống (nếu còn) bằng phiếu sát biến cố nhất */
  for (const candidate of scored) {
    if (selected.length >= maxTotal) break;
    if (chosenIds.has(candidate.id)) continue;
    if (candidate._promptHits > 0 || selected.length < 4) {
      selected.push(candidate);
      chosenIds.add(candidate.id);
      coveredAgents.add(candidate.agentId);
    }
  }

  /* Suất 4: Bảo vệ trần từ (maxWords), luôn giữ tối thiểu 4 phiếu 4 tầng */
  const trimmed = [];
  let runningWords = 0;
  for (const card of selected) {
    const block = formatCardBlock(card, methodology);
    const w = countWords(block);
    if (trimmed.length >= 4 && runningWords + w > maxWords) break;
    trimmed.push(card);
    runningWords += w;
  }

  trimmed.sort((a, b) => a.layer - b.layer || b._score - a._score);

  const byLayer = { 1: [], 2: [], 3: [], 4: [] };
  const byAgent = { environment: [], economy: [], society: [], culture: [], politics: [], military: [] };
  for (const c of trimmed) {
    if (byLayer[c.layer]) byLayer[c.layer].push(c);
    if (byAgent[c.agentId]) byAgent[c.agentId].push(c);
  }

  const formattedPromptBlock = trimmed.length > 0
    ? trimmed.map((c) => formatCardBlock(c, methodology)).join('\n')
    : '(Không có phiếu nguồn khớp niên đại trong kho hiện tại.)';

  return {
    methodology,
    cards: trimmed,
    byLayer,
    byAgent,
    stats: {
      poolTotal: pool.length,
      timeMatchedCount: timeMatched.length,
      selectedCount: trimmed.length,
      coveredAgentCount: Object.values(byAgent).filter(arr => arr.length > 0).length,
      approxWords: runningWords
    },
    formattedPromptBlock
  };
}