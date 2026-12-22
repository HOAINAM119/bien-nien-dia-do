/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — CORE: FACT-CHECKER.JS (CHẶNG 6C)
   Bộ kiểm định sử học tự động bằng mã nguồn (0đ, không cần AI):
   1. Đối chiếu Kho Chính sử cục bộ (packs/corpus/vn-chronicle-canon.json)
   2. Bắt lỗi vượt niên đại công nghệ (Anachronism) & sai nhân vật theo thời kỳ
   3. Truy vấn song song Wikipedia VI + Wikisource VI (có cache IndexedDB)
   4. Trả về điểm khả thi, mức lực cản & khối trích dẫn sẵn cho Chặng 6D / API
   ============================================================================ */

import { formatYear } from './utils.js';
import { queryOpenHistoricalSources } from './wiki-client.js';

const CANON_CORPUS_URL = './packs/corpus/vn-chronicle-canon.json';

let cachedCorpus = null;

function normalizeText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

export async function preloadCanonCorpus() {
  if (cachedCorpus) return cachedCorpus;
  try {
    const res = await fetch(CANON_CORPUS_URL);
    if (!res.ok) return null;
    cachedCorpus = await res.json();
    return cachedCorpus;
  } catch (err) {
    console.warn('[FactChecker] Không tải được Kho Chính sử cục bộ:', err);
    return null;
  }
}

export function getLoadedCanonCorpus() {
  return cachedCorpus;
}

/* Tìm giai đoạn chính sử khớp với mốc năm */
export function findCanonEraForYear(year, corpus = cachedCorpus) {
  if (!corpus || !Array.isArray(corpus.eras)) return null;
  const y = Number(year);
  return corpus.eras.find(e => y >= e.start && y <= e.end) || null;
}

/* Trích từ khóa cốt lõi từ câu lệnh biến cố để gửi tới Wikipedia/Wikisource */
function buildSearchQueries(promptText, year, era) {
  const raw = String(promptText || '').trim();
  const norm = normalizeText(raw);

  /* Phát hiện chủ đề nổi bật để ghép truy vấn chính xác hơn */
  const topicHints = [];
  if (/(cang|thuong mai|tau|hai quan|thuy su|bien)/.test(norm)) topicHints.push('thương cảng thủy quân');
  if (/(cai cach|hanh chinh|chia tinh|khoa cu|luat)/.test(norm)) topicHints.push('cải cách hành chính');
  if (/(chien tranh|xam luoc|phong toa|danh|tran|quan)/.test(norm)) topicHints.push('chiến tranh quân sự');
  if (/(de dieu|vo de|han han|lu lut|nong nghiep|mat mua)/.test(norm)) topicHints.push('đê điều nông nghiệp');
  if (/(doi do|kinh do|thanh tri|xay thanh)/.test(norm)) topicHints.push('kinh đô thành trì');

  const eraKeyword = era?.wikiQueries?.[0] || era?.polity || 'Lịch sử Việt Nam';
  const wikiQuery = topicHints.length > 0
    ? `${eraKeyword} ${topicHints[0]}`
    : `${eraKeyword} ${year > 0 ? year : ''}`.trim();

  /* Wikisource ưu tiên tìm trong các bộ chính sử kinh điển */
  const sourceBook = year < 1802 ? 'Đại Việt sử ký toàn thư' : 'Đại Nam thực lục';
  const wikisourceQuery = `${sourceBook} ${era?.capital || era?.polity || ''}`.trim();

  return { wikiQuery, wikisourceQuery };
}

/* Hàm kiểm định trung tâm: Chạy trước mọi lượt Tự mô phỏng 6D hoặc API chuyên sâu */
export async function verifyScenarioAgainstCanon({
  prompt = '',
  year = 1832,
  branch = null,
  enableOnlineWiki = true
} = {}) {
  const corpus = await preloadCanonCorpus();
  const targetYear = Number(year ?? branch?.currentYear ?? 1832);
  const rawPrompt = String(prompt || '').trim();
  const lowerPrompt = rawPrompt.toLowerCase();
  const normPrompt = normalizeText(rawPrompt);

  const era = findCanonEraForYear(targetYear, corpus);
  const anachronismFlags = [];
  const matchedTechs = [];

  /* 1. Kiểm tra vượt niên đại công nghệ (Technology Anachronism Check) */
  if (corpus && Array.isArray(corpus.techTimeline)) {
    corpus.techTimeline.forEach(tech => {
      const hitKw = (tech.keywords || []).find(kw => lowerPrompt.includes(kw.toLowerCase()) || normPrompt.includes(normalizeText(kw)));
      if (!hitKw) return;
      matchedTechs.push({ ...tech, matchedKeyword: hitKw });

      if (targetYear < tech.minYear) {
        const gap = tech.minYear - targetYear;
        anachronismFlags.push({
          type: 'tech_anachronism',
          severity: gap > 150 ? 'critical' : 'warning',
          keyword: hitKw,
          title: `Công nghệ vượt niên đại ("${hitKw}")`,
          detail: `${tech.label} thực tế chỉ khả thi tại Việt Nam từ khoảng ${formatYear(tech.minYear)} (sớm hơn thực tế ${gap} năm). Nếu ép đưa vào năm ${formatYear(targetYear)}, hệ thống sẽ áp lực cản chuyển giao công nghệ và bảo dưỡng cực cao.`
        });
      }
    });
  }

  /* 2. Kiểm tra sai lệch nhân vật lịch sử khác thời đại */
  if (corpus && Array.isArray(corpus.eras)) {
    corpus.eras.forEach(otherEra => {
      if (era && otherEra.id === era.id) return;
      (otherEra.figures || []).forEach(fig => {
        const figNorm = normalizeText(fig);
        if (figNorm.length < 5) return;
        if (normPrompt.includes(figNorm)) {
          /* Chỉ cảnh báo nếu nhân vật không xuất hiện trong kỷ nguyên hiện tại */
          const alsoInCurrent = (era?.figures || []).some(cf => normalizeText(cf) === figNorm);
          if (!alsoInCurrent) {
            anachronismFlags.push({
              type: 'figure_mismatch',
              severity: 'warning',
              keyword: fig,
              title: `Lệch thời đại nhân vật ("${fig}")`,
              detail: `"${fig}" gắn với giai đoạn ${otherEra.name} (${formatYear(otherEra.start)}–${formatYear(otherEra.end)}), không trùng mốc ${formatYear(targetYear)} đang mô phỏng.`
            });
          }
        }
      });
    });
  }

  /* 3. Gom phiếu trích dẫn từ Kho Chính sử Cục bộ (0 ms) */
  const canonCitations = [];
  if (era) {
    canonCitations.push({
      sourceType: 'canon_local',
      sourceLabel: era.primarySource,
      title: `${era.name} (${formatYear(era.start)}–${formatYear(era.end)})`,
      facts: era.keyFacts || [],
      constraints: era.materialConstraints || [],
      capital: era.capital,
      polity: era.polity
    });
  }

  /* 4. Truy vấn nguồn mở 0đ Wikipedia VI & Wikisource VI (có cache IndexedDB + timeout 3,8s) */
  let openCitations = [];
  if (enableOnlineWiki) {
    const queries = buildSearchQueries(rawPrompt, targetYear, era);
    openCitations = await queryOpenHistoricalSources(queries);
  }

  /* 5. Chấm điểm độ khả thi sử học (Plausibility Score) & Mức lực cản */
  let score = 88;
  anachronismFlags.forEach(f => {
    score -= f.severity === 'critical' ? 32 : 16;
  });
  if (/(toan bo|lap tuc|tuc thi|xoa so|thay doi hoan toan|tu dong)/.test(normPrompt)) {
    score -= 10;
    anachronismFlags.push({
      type: 'pace_overreach',
      severity: 'info',
      keyword: 'tốc độ biến đổi',
      title: 'Nhịp chuyển hóa quá nhanh so với lực cản cấu trúc',
      detail: 'Cấu trúc hành chính, giao thông và tập quán xã hội tiền hiện đại có độ trễ tự nhiên từ 3–15 năm; biến cố sẽ phân rã thành nhiều đợt tác động thay vì hoàn tất tức thì.'
    });
  }
  score = Math.max(15, Math.min(98, score));

  const frictionLevel = score >= 78
    ? 'moderate'
    : (score >= 55 ? 'high' : 'extreme');

  /* 6. Dựng khối văn bản trích dẫn chuẩn để nhúng thẳng vào Biên niên sử 6D & Prompt API */
  const lines = [];
  lines.push(`[KIỂM CHỨNG SỬ HỌC TỰ ĐỘNG • Mốc ${formatYear(targetYear)} • Độ khả thi: ${score}/100]`);
  if (era) {
    lines.push(`- Bối cảnh chính sử: ${era.name} (Chính thể: ${era.polity}, Kinh đô chuẩn: ${era.capital}).`);
    lines.push(`- Thư tịch đối chiếu: ${era.primarySource}.`);
    (era.materialConstraints || []).forEach(c => lines.push(`- Lực cản vật chất thời đại: ${c}`));
  }
  if (anachronismFlags.length > 0) {
    lines.push(`- Cờ kiểm định niên đại (${anachronismFlags.length}):`);
    anachronismFlags.forEach(f => lines.push(`  * [${f.severity.toUpperCase()}] ${f.title}: ${f.detail}`));
  } else {
    lines.push('- Cờ kiểm định niên đại: Không phát hiện mâu thuẫn công nghệ hay lệch nhân vật thời đại.');
  }
  if (openCitations.length > 0) {
    lines.push(`- Tư liệu đối chiếu mở (${openCitations.length} mục từ Wikipedia/Wikisource VI):`);
    openCitations.slice(0, 3).forEach(c => {
      const shortSnip = c.snippet.length > 180 ? `${c.snippet.slice(0, 178)}…` : c.snippet;
      lines.push(`  * [${c.sourceLabel}] ${c.title}: ${shortSnip}`);
    });
  }

  return {
    year: targetYear,
    era,
    plausibilityScore: score,
    frictionLevel,
    anachronismFlags,
    matchedTechs,
    canonCitations,
    openCitations,
    citationBlock: lines.join('\n')
  };
}