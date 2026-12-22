/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — AI: VALIDATOR.JS (CHẶNG 4C.2)
   Trích xuất, kiểm định và chuẩn hóa phản hồi JSON 4 tầng + Hội đồng 6 Tác nhân
   ============================================================================ */

import { clamp, formatYear, generateId } from '../core/utils.js';
import { AI_SCHEMA_VERSION, SOURCE_TYPES } from './schema.js';

const VALID_ILLUSTRATIONS = new Set(['harbor', 'crisis', 'mapScroll']);
const VALID_PATCH_KINDS = new Set(['zone', 'blockade', 'route', 'marker']);
const VALID_AGENT_IDS = ['environment', 'economy', 'society', 'culture', 'politics', 'military'];
const VALID_CARTO_TYPES = new Set([
  'palace', 'major_citadel', 'medium_citadel', 'fortress',
  'battle', 'port', 'disaster', 'revolt', 'reform', 'diplomacy'
]);

const PATCH_DEFAULTS = {
  blockade: { color: '#8F2D24', icon: '⚔' },
  zone:     { color: '#9A7738', icon: '◈' },
  route:    { color: '#2A4D69', icon: '〰' },
  marker:   { color: '#2D6A4F', icon: '⚓' }
};

export function extractJsonFromText(rawText) {
  if (rawText && typeof rawText === 'object') return rawText;
  const text = String(rawText || '').trim();
  if (!text) {
    throw new Error('Nội dung phản hồi trống — chưa có dữ liệu JSON để đọc.');
  }

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;

  try {
    return JSON.parse(candidate);
  } catch (_) {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(sliced);
      } catch (err2) {
        throw new Error(`Không phân tích được cú pháp JSON từ AI: ${err2.message}`);
      }
    }
    throw new Error('Phản hồi không chứa đối tượng JSON hợp lệ ({ ... }).');
  }
}

function isValidLatLngPair(pair) {
  return Array.isArray(pair)
    && pair.length >= 2
    && typeof pair[0] === 'number'
    && typeof pair[1] === 'number'
    && !Number.isNaN(pair[0])
    && !Number.isNaN(pair[1])
    && pair[0] >= -90 && pair[0] <= 90
    && pair[1] >= -180 && pair[1] <= 180;
}

function normalizePatchCoords(kind, rawCoords, fallbackCoords) {
  if (isValidLatLngPair(rawCoords)) {
    const pt = [Number(rawCoords[0].toFixed(5)), Number(rawCoords[1].toFixed(5))];
    return (kind === 'route') ? null : pt;
  }
  if (Array.isArray(rawCoords)) {
    const pts = rawCoords
      .filter(isValidLatLngPair)
      .map(p => [Number(p[0].toFixed(5)), Number(p[1].toFixed(5))]);
    if (kind === 'marker') return pts[0] || fallbackCoords;
    if (kind === 'route') return pts.length >= 2 ? pts : null;
    if (pts.length >= 3) return pts;
    if (pts.length === 1) return pts[0];
  }
  return kind === 'route' ? null : fallbackCoords;
}

/* Chuẩn hóa báo cáo Hội đồng 6 Tác nhân & khóa biên độ [-18, +18] bằng Code */
function normalizeAgentReports(rawReports, fallbackDeltas) {
  const reports = [];
  const agentDeltas = {};
  const seen = new Set();

  const pushEntry = (agentId, item) => {
    const id = String(agentId || '').trim().toLowerCase();
    if (!VALID_AGENT_IDS.includes(id) || seen.has(id)) return;
    if (!item || typeof item !== 'object') return;
    seen.add(id);

    const rawDelta = Number(item.delta ?? item.change ?? 0);
    const delta = Number.isFinite(rawDelta) ? clamp(Math.round(rawDelta), -18, 18) : 0;
    const assessment = String(item.assessment || item.summary || item.note || '').trim().slice(0, 240);
    const crossEffect = String(item.crossEffect || item.feedback || item.pressure || '').trim().slice(0, 200);

    agentDeltas[id] = delta;
    if (assessment || crossEffect || delta !== 0) {
      reports.push({ id, delta, assessment, crossEffect });
    }
  };

  if (Array.isArray(rawReports)) {
    rawReports.forEach(item => {
      if (item && typeof item === 'object') {
        pushEntry(item.id || item.agent || item.agentId || item.domain, item);
      }
    });
  } else if (rawReports && typeof rawReports === 'object') {
    VALID_AGENT_IDS.forEach(id => {
      if (rawReports[id]) pushEntry(id, rawReports[id]);
    });
  }

  /* Tương thích ngược với JSON 1.5c/1.5.1 cũ chưa có agentReports */
  if (reports.length === 0 && fallbackDeltas) {
    const eco = clamp(Math.round((Number(fallbackDeltas.economy) || 0) * 0.65), -18, 18);
    const pol = clamp(Math.round((Number(fallbackDeltas.stability) || 0) * 0.65), -18, 18);
    const soc = clamp(Math.round((Number(fallbackDeltas.stability) || 0) * 0.45), -18, 18);
    const mil = clamp(Math.round((Number(fallbackDeltas.logistics) || 0) * 0.65), -18, 18);
    if (eco) agentDeltas.economy = eco;
    if (pol) agentDeltas.politics = pol;
    if (soc) agentDeltas.society = soc;
    if (mil) agentDeltas.military = mil;
  }

  return { agentReports: reports, agentDeltas };
}

export function validateAndNormalizeAIResult(rawInput, context = {}) {
  const parsed = extractJsonFromText(rawInput);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Dữ liệu AI phải là một đối tượng JSON (JSON Object).');
  }

  const fallbackYear = typeof context.year === 'number' ? context.year : 1840;
  const fallbackCoords = isValidLatLngPair(context.coords) ? context.coords : [16.4637, 107.5909];
  const providerLabel = context.providerLabel || 'Mô hình AI';

  const rawEvent = parsed.event && typeof parsed.event === 'object' ? parsed.event : {};
  const rawAnalysis = parsed.analysis && typeof parsed.analysis === 'object' ? parsed.analysis : {};
  const rawDeltas = parsed.deltas && typeof parsed.deltas === 'object' ? parsed.deltas : {};
  const rawAudit = parsed.audit && typeof parsed.audit === 'object' ? parsed.audit : {};

  let targetYear = parseInt(rawEvent.year ?? parsed.year ?? fallbackYear, 10);
  if (Number.isNaN(targetYear)) targetYear = fallbackYear;
  if (typeof context.minYear === 'number' && typeof context.maxYear === 'number') {
    targetYear = clamp(targetYear, context.minYear, context.maxYear);
  }

  const coords = isValidLatLngPair(rawEvent.coords)
    ? [Number(rawEvent.coords[0].toFixed(5)), Number(rawEvent.coords[1].toFixed(5))]
    : fallbackCoords;

  const reality = String(rawAnalysis.reality || parsed.reality || 'Chịu giới hạn về ngân khố, năng lực hậu cần và sức ì thể chế địa phương.').trim();
  const shortTerm = String(rawAnalysis.shortTerm || parsed.shortTerm || 'Tạo chuyển biến bước đầu tại khu vực trọng điểm trong 1–3 năm đầu.').trim();
  const longTerm = String(rawAnalysis.longTerm || parsed.longTerm || 'Tác động dài hạn phụ thuộc vào khả năng duy trì nguồn lực và cải cách đồng bộ.').trim();

  const deltas = {
    economy: clamp(Math.round(Number(rawDeltas.economy) || 0), -35, 35),
    stability: clamp(Math.round(Number(rawDeltas.stability) || 0), -35, 35),
    logistics: clamp(Math.round(Number(rawDeltas.logistics) || 0), -35, 35)
  };

  const { agentReports, agentDeltas } = normalizeAgentReports(parsed.agentReports, deltas);

  const fmtSigned = (n) => (n > 0 ? `+${n}` : `${n}`);
  const defaultImpact = `Ngân khố ${fmtSigned(deltas.economy)} • Nội trị ${fmtSigned(deltas.stability)} • Hậu cần ${fmtSigned(deltas.logistics)}`;

  const illustration = VALID_ILLUSTRATIONS.has(rawEvent.illustration)
    ? rawEvent.illustration
    : 'mapScroll';

  const event = {
    year: targetYear,
    title: String(rawEvent.title || parsed.title || `Biến cố phân tích AI (${formatYear(targetYear)})`).trim(),
    region: String(rawEvent.region || context.regionName || 'Đại Nam').trim(),
    category: String(rawEvent.category || 'Phản thực').trim(),
    coords,
    illustration,
    caption: String(rawEvent.caption || `Sơ đồ phân tích nhân quả năm ${formatYear(targetYear)}`).trim(),
    summary: String(rawEvent.summary || `${reality} ${longTerm}`).trim(),
    impact: String(rawEvent.impact || defaultImpact).trim()
  };

  const sourceType = SOURCE_TYPES.includes(rawAudit.sourceType)
    ? rawAudit.sourceType
    : 'Suy luận AI';

  const rawConf = Number(rawAudit.confidence);
  const confidence = Number.isNaN(rawConf)
    ? 0.75
    : Number(clamp(rawConf > 1 ? rawConf / 100 : rawConf, 0.05, 1).toFixed(2));

  const audit = {
    reason: String(rawAudit.reason || `${event.title}: ${shortTerm}`).trim(),
    sourceType,
    citation: String(rawAudit.citation || `Phân tích nhân quả qua ${providerLabel}`).trim(),
    confidence
  };

  const rawPatches = Array.isArray(parsed.mapPatches) ? parsed.mapPatches : [];
  const mapPatches = [];

  rawPatches.forEach(item => {
    if (!item || typeof item !== 'object') return;
    const kind = VALID_PATCH_KINDS.has(item.kind) ? item.kind : 'zone';
    const rawCarto = String(item.cartoType || '').trim().toLowerCase();
    const cartoType = rawCarto === 'citadel'
      ? 'medium_citadel'
      : (VALID_CARTO_TYPES.has(rawCarto) ? rawCarto : undefined);
    const normCoords = normalizePatchCoords(kind, item.coords, coords);
    if (!normCoords) return;

    const def = PATCH_DEFAULTS[kind];
    const yStart = typeof item.yearStart === 'number' && !Number.isNaN(item.yearStart)
      ? Math.round(item.yearStart)
      : targetYear;
    const yEnd = typeof item.yearEnd === 'number' && !Number.isNaN(item.yearEnd)
      ? Math.round(item.yearEnd)
      : yStart + 20;

    mapPatches.push({
      id: generateId('patch'),
      kind,
      name: String(item.name || `${event.region} (${formatYear(yStart)})`).trim(),
      iconLabel: String(item.iconLabel || def.icon).trim(),
      yearStart: yStart,
      yearEnd: yEnd,
      coords: normCoords,
      radius: typeof item.radius === 'number' && item.radius > 0 ? Math.round(item.radius) : undefined,
      color: typeof item.color === 'string' && item.color.trim() ? item.color.trim() : def.color,
      fillOpacity: typeof item.fillOpacity === 'number' ? clamp(item.fillOpacity, 0.05, 0.85) : undefined,
      dashArray: typeof item.dashArray === 'string' ? item.dashArray : undefined,
      source: 'ai',
      reason: String(item.reason || shortTerm).trim()
    });
  });

  const rawLayerFb = Array.isArray(parsed.layerFeedback) ? parsed.layerFeedback : [];
  const layerFeedback = rawLayerFb
    .filter(item => item && typeof item === 'object' && String(item.change || '').trim())
    .slice(0, 6)
    .map(item => ({
      layer: [1, 2, 3, 4].includes(Number(item.layer)) ? Number(item.layer) : 4,
      change: String(item.change).trim().slice(0, 260),
      feedback: String(item.feedback || '').trim().slice(0, 240)
    }));

  const rawCanon = Array.isArray(parsed.canonUpdates) ? parsed.canonUpdates : [];
  const canonUpdates = rawCanon
    .filter(item => item && (typeof item === 'string' ? item.trim() : String(item.fact || '').trim()))
    .slice(0, 6)
    .map(item => {
      if (typeof item === 'string') {
        return { year: targetYear, layer: null, fact: item.trim().slice(0, 220), effect: '' };
      }
      const cYear = parseInt(item.year ?? targetYear, 10);
      return {
        year: Number.isNaN(cYear) ? targetYear : cYear,
        layer: [1, 2, 3, 4].includes(Number(item.layer)) ? Number(item.layer) : null,
        fact: String(item.fact).trim().slice(0, 220),
        effect: String(item.effect || '').trim().slice(0, 180)
      };
    });

  const citedSources = Array.isArray(parsed.citedSources)
    ? Array.from(new Set(
        parsed.citedSources
          .map(s => String(s || '').trim())
          .filter(Boolean)
      )).slice(0, 10)
    : [];

  const rawArticle = parsed.article && typeof parsed.article === 'object' ? parsed.article : null;
  const article = rawArticle && String(rawArticle.content || '').trim().length >= 40
    ? {
        title: String(rawArticle.title || event.title).trim(),
        content: String(rawArticle.content).trim(),
        citation: audit.citation,
        sourceType: audit.sourceType,
        confidence: audit.confidence
      }
    : null;

  return {
    schemaVersion: String(parsed.schemaVersion || AI_SCHEMA_VERSION),
    event,
    analysis: { reality, shortTerm, longTerm },
    agentReports,
    agentDeltas,
    layerFeedback,
    canonUpdates,
    citedSources,
    deltas,
    audit,
    mapPatches,
    article
  };
}