/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — CORE: MEMORY-COMPRESSOR.JS (CHẶNG 4C.2)
   Nén Ký ức 3 Tầng + Đồng bộ Địa danh/Biên giới tùy chỉnh + Hội đồng 6 Tác nhân
   ============================================================================ */

import { formatYear, generateId } from './utils.js';
import { retrieveSourcesForContext } from './source-retriever.js';
import { evaluateSixAgents, buildSixAgentsPromptBlock } from './six-agents.js';

const DEFAULT_RECENT_LIMIT = 4;
const DEFAULT_MAX_CANON = 18;
const DEFAULT_MAX_SUMMARY_ITEMS = 12;

function truncate(text = '', maxLen = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function getActivePhaseLabel(branch, year) {
  const phases = Array.isArray(branch?.phases) ? branch.phases : [];
  const found = phases.find((p) => year >= p.start && year <= p.end);
  return found ? `${found.name} (${formatYear(found.start)}–${formatYear(found.end)})` : 'Chưa phân kỳ';
}

/* Lọc các địa danh tự đặt & vùng đổi biên đang có hiệu lực tại mốc năm */
function collectActiveGeoOverrides(branch, year) {
  const rawNames = Array.isArray(branch?.unitNameOverrides) ? branch.unitNameOverrides : [];
  const latestNames = new Map();
  rawNames
    .filter((item) => item && item.unitId && item.name && (item.year === null || item.year === undefined || Number(item.year) <= year))
    .sort((a, b) => {
      const ya = (a.year === null || a.year === undefined) ? -999999 : Number(a.year);
      const yb = (b.year === null || b.year === undefined) ? -999999 : Number(b.year);
      return ya - yb;
    })
    .forEach((item) => latestNames.set(item.unitId, item));

  const rawBorders = Array.isArray(branch?.territoryOverrides) ? branch.territoryOverrides : [];
  const latestBorders = new Map();
  rawBorders
    .filter((ov) => ov && ov.regionId && Number(ov.year) <= year)
    .sort((a, b) => Number(a.year) - Number(b.year))
    .forEach((ov) => latestBorders.set(ov.regionId, ov));

  return {
    customNames: Array.from(latestNames.values()).slice(-12),
    borderTransfers: Array.from(latestBorders.values()).slice(-12)
  };
}

/* ---------------- TẠO GÓI KÝ ỨC 3 TẦNG TỪ NHÁNH HIỆN TẠI ---------------- */
export function buildThreeTierMemory(branch, {
  currentYear = null,
  recentLimit = DEFAULT_RECENT_LIMIT,
  maxCanonItems = DEFAULT_MAX_CANON
} = {}) {
  const year = Number.isFinite(Number(currentYear))
    ? Number(currentYear)
    : Number(branch?.currentYear ?? 1832);

  /* === TẦNG 1: SỔ PHÂN KỲ CỨNG (CANON LEDGER & RÀNG BUỘC CẤU TRÚC) === */
  const rawCanon = Array.isArray(branch?.canonLedger) ? branch.canonLedger : [];
  const sortedCanon = [...rawCanon]
    .filter((item) => item && item.fact)
    .sort((a, b) => (Number(a.year) || 0) - (Number(b.year) || 0))
    .slice(-maxCanonItems);

  const constraints = Array.isArray(branch?.materialConstraints)
    ? branch.materialConstraints.filter(Boolean)
    : [];

  const activePatches = (Array.isArray(branch?.mapPatches) ? branch.mapPatches : [])
    .filter((p) => {
      const s = Number.isFinite(p?.yearStart) ? p.yearStart : -9999;
      const e = Number.isFinite(p?.yearEnd) ? p.yearEnd : 9999;
      return year >= s && year <= e;
    })
    .slice(-6);

  const geoOverrides = collectActiveGeoOverrides(branch, year);

  /* === TẦNG 2 & 3: PHÂN TÁCH BIÊN NIÊN SỬ CŨ (NÉN) VÀ GẦN (CHI TIẾT) === */
  const eventsUpToNow = (Array.isArray(branch?.chronicleEvents) ? branch.chronicleEvents : [])
    .filter((ev) => ev && Number(ev.year) <= year)
    .sort((a, b) => Number(a.year) - Number(b.year));

  const recentEvents = eventsUpToNow.slice(-recentLimit);
  const olderEvents = eventsUpToNow.slice(0, Math.max(0, eventsUpToNow.length - recentLimit));

  const prioritizedOlder = [
    ...olderEvents.filter((e) => e.isAlt),
    ...olderEvents.filter((e) => !e.isAlt)
  ]
    .sort((a, b) => Number(a.year) - Number(b.year))
    .slice(-DEFAULT_MAX_SUMMARY_ITEMS);

  const tier2Lines = prioritizedOlder.map((ev) => {
    const tag = ev.isAlt ? '[Rẽ nhánh]' : '[Gốc]';
    const impact = ev.impact ? ` → ${truncate(ev.impact, 85)}` : '';
    return `- ${formatYear(ev.year)} ${tag} ${truncate(ev.title, 70)}${impact}`;
  });

  const recentChats = (Array.isArray(branch?.chatHistory) ? branch.chatHistory : [])
    .slice(-4)
    .map((m) => ({
      role: m.role === 'user' ? 'Người nghiên cứu' : 'Mô phỏng',
      text: truncate(m.text || m.content || '', 190)
    }));

  const stats = branch?.worldStats || { economy: 65, stability: 65, logistics: 55 };
  const labels = branch?.statsConfig?.labels || {
    economy: 'Ngân khố & Vật lực',
    stability: 'Ổn định Nội trị',
    logistics: 'Hậu cần & Hàng hải'
  };

  const sections = [];

  sections.push(
    `[TRẠNG THÁI HIỆN TẠI — ${branch?.name || 'Nhánh đang mở'}]`,
    `- Chính thể: ${branch?.polity || branch?.statsConfig?.panelTitle || 'Đại Nam'} | Kinh đô: ${branch?.capital || 'Phú Xuân'} | Năm hiện tại: ${formatYear(year)}`,
    `- Giai đoạn: ${getActivePhaseLabel(branch, year)} | Nhánh phản thực: ${branch?.isAlt || branch?.isCounterfactual ? 'CÓ (TUYỆT ĐỐI KHÔNG tự kéo về kết cục lịch sử ngoài đời)' : 'Theo dòng gốc'}`,
    `- Chỉ số vĩ mô 3 trục: ${labels.economy}: ${stats.economy}/100 | ${labels.stability}: ${stats.stability}/100 | ${labels.logistics}: ${stats.logistics}/100`
  );

  if (constraints.length > 0) {
    sections.push(
      '\n[TẦNG 1A — LỰC CẢN VẬT CHẤT NỀN CỦA GIAI ĐOẠN]',
      ...constraints.map((c) => `- ${truncate(c, 160)}`)
    );
  }

  sections.push('\n[TẦNG 1B — SỔ PHÂN KỲ CỨNG (CANON LEDGER — BẤT BIẾN)]');
  if (sortedCanon.length > 0) {
    sortedCanon.forEach((item) => {
      const layerTag = item.layer ? `[Tầng ${item.layer}] ` : '';
      const eff = item.effect ? ` (Hệ quả duy trì: ${truncate(item.effect, 100)})` : '';
      sections.push(`- ${formatYear(item.year)} ${layerTag}${truncate(item.fact, 140)}${eff}`);
    });
  } else {
    sections.push('- Chưa ghi nhận biến đổi cấu trúc bất biến nào ngoài mốc khởi đầu.');
  }

  if (geoOverrides.customNames.length > 0) {
    sections.push(
      '- Địa danh tùy chỉnh đang hiệu lực (BẮT BUỘC gọi đúng tên này): ' +
      geoOverrides.customNames.map((n) => `${n.unitId} → "${n.name}"`).join('; ')
    );
  }

  if (geoOverrides.borderTransfers.length > 0) {
    sections.push(
      '- Chuyển giao biên giới trên bản đồ GIS: ' +
      geoOverrides.borderTransfers.map((b) => `${b.regionId} thuộc ${b.ownerName} (từ ${formatYear(b.year)})`).join('; ')
    );
  }

  if (activePatches.length > 0) {
    sections.push(
      '- Biến đổi không gian bản đồ đang hiệu lực: ' +
      activePatches.map((p) => `${p.title || p.name || p.id} (${formatYear(p.yearStart)})`).join('; ')
    );
  }

  sections.push('\n[TẦNG 2 — TÓM TẮT TRUNG HẠN CÁC MỐC TRƯỚC ĐÓ]');
  if (tier2Lines.length > 0) {
    sections.push(...tier2Lines);
  } else {
    sections.push('- Chưa có biến cố trung hạn cũ hơn cửa sổ gần.');
  }

  sections.push('\n[TẦNG 3 — DIỄN BIẾN GẦN NHẤT (ĐỘ PHÂN GIẢI CAO)]');
  if (recentEvents.length > 0) {
    recentEvents.forEach((ev) => {
      const tag = ev.isAlt ? '[Rẽ nhánh]' : '[Gốc]';
      sections.push(
        `- ${formatYear(ev.year)} ${tag} ${ev.title} (${ev.region || 'Chưa rõ địa bàn'}): ${truncate(ev.summary, 200)}` +
        (ev.impact ? ` | Hệ quả: ${truncate(ev.impact, 100)}` : '')
      );
    });
  } else {
    sections.push('- Đây là lượt khởi đầu của nhánh.');
  }

  if (recentChats.length > 0) {
    sections.push('\n[TRAO ĐỔI MÔ PHỎNG GẦN NHẤT]');
    recentChats.forEach((c) => sections.push(`- ${c.role}: ${c.text}`));
  }

  return {
    tier1Canon: sortedCanon,
    tier1Constraints: constraints,
    geoOverrides,
    tier2Summary: tier2Lines,
    tier3Recent: recentEvents,
    recentChats,
    stats: {
      canonCount: sortedCanon.length,
      compressedCount: tier2Lines.length,
      recentCount: recentEvents.length,
      customNameCount: geoOverrides.customNames.length,
      borderTransferCount: geoOverrides.borderTransfers.length
    },
    formattedPromptBlock: sections.join('\n')
  };
}

/* ---------------- GHI NHẬN PHẢN HỒI CẤU TRÚC VÀO CANON LEDGER ---------------- */
export function recordCanonFromAIResult(branch, aiResult, fallbackYear = null) {
  if (!branch || !aiResult || typeof aiResult !== 'object') return [];
  if (!Array.isArray(branch.canonLedger)) branch.canonLedger = [];

  const year = Number.isFinite(Number(aiResult.year))
    ? Number(aiResult.year)
    : Number(fallbackYear ?? branch.currentYear ?? 1832);

  const incoming = [];

  if (Array.isArray(aiResult.canonUpdates)) {
    aiResult.canonUpdates.forEach((u) => {
      if (!u) return;
      if (typeof u === 'string' && u.trim()) {
        incoming.push({ year, layer: null, fact: u.trim(), effect: '' });
      } else if (u.fact) {
        incoming.push({
          year: Number.isFinite(Number(u.year)) ? Number(u.year) : year,
          layer: [1, 2, 3, 4].includes(Number(u.layer)) ? Number(u.layer) : null,
          fact: String(u.fact).trim(),
          effect: String(u.effect || '').trim()
        });
      }
    });
  }

  if (Array.isArray(aiResult.layerFeedback)) {
    aiResult.layerFeedback.forEach((fb) => {
      if (!fb || !fb.change) return;
      incoming.push({
        year,
        layer: [1, 2, 3, 4].includes(Number(fb.layer)) ? Number(fb.layer) : null,
        fact: String(fb.change).trim(),
        effect: String(fb.feedback || '').trim()
      });
    });
  }

  if (incoming.length === 0 && aiResult.title && (aiResult.impact || aiResult.summary)) {
    incoming.push({
      year,
      layer: 4,
      fact: String(aiResult.title).trim(),
      effect: truncate(aiResult.impact || aiResult.summary, 120)
    });
  }

  const existingKeys = new Set(
    branch.canonLedger.map((c) => `${c.year}|${String(c.fact || '').toLowerCase()}`)
  );

  const added = [];
  for (const item of incoming) {
    const key = `${item.year}|${item.fact.toLowerCase()}`;
    if (!item.fact || existingKeys.has(key)) continue;
    const entry = {
      id: generateId('canon'),
      year: item.year,
      layer: item.layer,
      fact: truncate(item.fact, 200),
      effect: truncate(item.effect, 160),
      createdAt: new Date().toISOString()
    };
    branch.canonLedger.push(entry);
    existingKeys.add(key);
    added.push(entry);
  }

  if (branch.canonLedger.length > 40) {
    branch.canonLedger = branch.canonLedger.slice(-40);
  }

  return added;
}

/* ---------------- TỔ HỢP GÓI NGỮ CẢNH ĐẦY ĐỦ CHO LƯỢT MÔ PHỎNG ---------------- */
export async function buildAntiDriftPromptPack({
  branch,
  year = null,
  promptText = '',
  maxSources = 6
} = {}) {
  const targetYear = Number.isFinite(Number(year))
    ? Number(year)
    : Number(branch?.currentYear ?? 1832);

  const [sourceResult, memoryResult] = await Promise.all([
    retrieveSourcesForContext({ branch, year: targetYear, promptText, maxTotal: maxSources }),
    Promise.resolve(buildThreeTierMemory(branch, { currentYear: targetYear }))
  ]);

  const sixAgents = branch ? evaluateSixAgents(branch, targetYear) : null;
  const sixAgentsBlock = branch ? buildSixAgentsPromptBlock(branch, targetYear) : '';

  const layers = sourceResult.methodology?.layers || [];
  const feedbackLoops = sourceResult.methodology?.feedbackLoops || [];

  const methodologyBlock = layers.length > 0
    ? [
        '[KHUNG PHÂN TẦNG NHÂN QUẢ 4 TẦNG — BẮT BUỘC PHẢN HỒI CHÉO]',
        ...layers.map((l) => `- ${l.name} (${l.schools.join(' + ')}): ${l.role}`),
        'Quy tắc tác động chéo:',
        ...feedbackLoops.map((r) => `  • ${r}`)
      ].join('\n')
    : '';

  const fullContextBlock = [
    memoryResult.formattedPromptBlock,
    sixAgentsBlock ? `\n${sixAgentsBlock}` : '',
    '',
    methodologyBlock,
    '',
    `[PHIẾU NGUỒN ĐỐI CHIẾU CỤC BỘ (${sourceResult.stats.selectedCount}/${sourceResult.stats.poolTotal} phiếu • ${sourceResult.stats.coveredAgentCount}/6 phân hệ khớp năm ${formatYear(targetYear)})]`,
    sourceResult.formattedPromptBlock
  ].filter((part) => part !== null && part !== undefined).join('\n');

  return {
    year: targetYear,
    memory: memoryResult,
    sources: sourceResult,
    sixAgents,
    sixAgentsBlock,
    methodologyBlock,
    fullContextBlock
  };
}