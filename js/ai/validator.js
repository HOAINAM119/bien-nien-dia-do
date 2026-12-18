/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5c — AI: VALIDATOR.JS
   Trích xuất, kiểm định và chuẩn hóa phản hồi JSON từ Gemini / Claude / OpenAI
   ============================================================================ */

import { clamp, formatYear, generateId } from '../core/utils.js';
import { AI_SCHEMA_VERSION, SOURCE_TYPES } from './schema.js';

const VALID_ILLUSTRATIONS = new Set(['harbor', 'crisis', 'mapScroll']);
const VALID_PATCH_KINDS = new Set(['zone', 'blockade', 'route', 'marker']);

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

  /* Bỏ vỏ bọc markdown ```json ... ``` nếu mô hình AI tự thêm vào */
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

  /* Chuẩn hóa danh sách mapPatches (tương thích hoàn toàn với map-patches.js 1.5b) */
  const rawPatches = Array.isArray(parsed.mapPatches) ? parsed.mapPatches : [];
  const mapPatches = [];

  rawPatches.forEach(item => {
    if (!item || typeof item !== 'object') return;
    const kind = VALID_PATCH_KINDS.has(item.kind) ? item.kind : 'zone';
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

  /* Chuẩn hóa phản hồi chéo 4 tầng (layerFeedback) — Bản 1.5.1 */
  const rawLayerFb = Array.isArray(parsed.layerFeedback) ? parsed.layerFeedback : [];
  const layerFeedback = rawLayerFb
    .filter(item => item && typeof item === 'object' && String(item.change || '').trim())
    .slice(0, 6)
    .map(item => ({
      layer: [1, 2, 3, 4].includes(Number(item.layer)) ? Number(item.layer) : 4,
      change: String(item.change).trim().slice(0, 260),
      feedback: String(item.feedback || '').trim().slice(0, 240)
    }));

  /* Chuẩn hóa cập nhật Sổ Phân kỳ Cứng (canonUpdates) — Bản 1.5.1 */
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

  /* Chuẩn hóa mã phiếu nguồn đã trích dẫn (citedSources) — Bản 1.5.1 */
  const citedSources = Array.isArray(parsed.citedSources)
    ? Array.from(new Set(
        parsed.citedSources
          .map(s => String(s || '').trim())
          .filter(Boolean)
      )).slice(0, 10)
    : [];

  /* Bài phân tích dài tùy chọn để lưu vào IndexedDB (articles_store) */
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
    layerFeedback,
    canonUpdates,
    citedSources,
    deltas,
    audit,
    mapPatches,
    article
  };
}