/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MODULES: TIMELINE.JS
   Thanh Dữ Kiện Giai Đoạn, Chấm Sự Kiện, Nút Phát, Chỉ số Động & Sparkline
   ============================================================================ */

import { store } from '../core/store.js';
import { clamp, deepClone, escapeHtml, formatYear, generateId } from '../core/utils.js';

const FALLBACK_STATS_CONFIG = {
  panelTitle: 'Hiện trạng Đại Nam',
  labels: {
    economy: 'Ngân khố & Vật lực',
    stability: 'Ổn định Nội trị',
    logistics: 'Hậu cần & Hàng hải'
  },
  showSparkline: true
};

let timelinePlayTimer = null;
let editingPhaseId = null;

const getActiveBranch = () => store.get('activeBranch');
const getPresets = () => store.get('presets') || {};
const getDefaultStatsConfig = () => getPresets().statsConfig || FALLBACK_STATS_CONFIG;
const getDefaultPhases = () => deepClone(getPresets().defaultPhases || []);
const clampStat = (v) => clamp(Math.round(Number(v) || 0), 5, 100);
const formatYearRange = (a, b) => `${formatYear(a)}–${formatYear(b)}`;
const toast = (msg) => store.emit('ui:toast', msg);

/* ---------------- KHỞI TẠO & LẮNG NGHE EVENT BUS ---------------- */
export function initTimeline() {
  store.on('branch:loaded', () => {
    stopTimelinePlay();
    syncTimelineRangeControls();
    const br = getActiveBranch();
    if (br) setYear(br.currentYear, true);
  });

  store.on('year:request', ({ year, silent = false } = {}) => {
    setYear(year, silent);
  });

  store.on('chronicle:updated', () => {
    syncTimelineRangeControls();
    renderTimelineEventTicks();
  });

  store.on('stats:refresh', () => {
    updateStatsUI();
    updateCleanViewBanner();
  });

  store.on('timeline:stopPlay', () => stopTimelinePlay());
}

/* ============================================================================
   1. QUẢN LÝ DỮ KIỆN GIAI ĐOẠN (PHASE RIBBON & TRÌNH BIÊN TẬP)
   ============================================================================ */
export function getSortedPhases(br) {
  const list = Array.isArray(br?.phases) && br.phases.length > 0
    ? br.phases
    : getDefaultPhases();
  return [...list].sort((a, b) => a.startYear - b.startYear);
}

export function getPhaseForYear(br, year) {
  const phases = getSortedPhases(br);
  return phases.find(p => year >= p.startYear && year <= p.endYear) || null;
}

export function renderPhaseRibbon() {
  const ribbonEl = document.getElementById('phase-ribbon');
  const br = getActiveBranch();
  if (!ribbonEl || !br) return;

  const minY = br.timelineRange.min;
  const maxY = Math.max(minY + 1, br.timelineRange.max);
  const totalSpan = maxY - minY;
  const phases = getSortedPhases(br);

  const visibleSegments = [];
  phases.forEach(p => {
    const segStart = Math.max(minY, p.startYear);
    const segEnd = Math.min(maxY, p.endYear);
    if (segEnd >= segStart) {
      const span = Math.max(0.6, segEnd - segStart + (segEnd === maxY ? 0 : 0.4));
      visibleSegments.push({ phase: p, segStart, segEnd, span });
    }
  });

  if (visibleSegments.length === 0) {
    ribbonEl.innerHTML = `
      <button type="button" class="phase-segment active" style="flex:1; background:#9A7738;" onclick="openPhaseModal()" title="Nhấn để tạo dữ kiện giai đoạn cho khung năm này">
        Chưa có phân kỳ cho khung ${formatYearRange(minY, maxY)} — Nhấn để thêm giai đoạn
      </button>
    `;
    return;
  }

  const activePhase = getPhaseForYear(br, br.currentYear);

  ribbonEl.innerHTML = visibleSegments.map(({ phase, segStart, segEnd }) => {
    const widthPct = Math.max(5, ((Math.max(1, segEnd - segStart)) / totalSpan) * 100);
    const isActive = activePhase && activePhase.id === phase.id;
    const jumpYear = Math.min(maxY, Math.max(minY, segStart));
    const tooltip = `${phase.name} (${formatYearRange(phase.startYear, phase.endYear)}) — ${phase.summary || ''}`;

    return `
      <button type="button"
        class="phase-segment ${isActive ? 'active' : ''}"
        style="flex: ${widthPct.toFixed(2)} 1 0%; background: ${phase.color || '#9A7738'};"
        title="${escapeHtml(tooltip)}"
        onclick="jumpToPhase('${phase.id}', ${jumpYear})">
        ${escapeHtml(phase.name)}
      </button>
    `;
  }).join('');
}

export function jumpToPhase(phaseId, targetYear) {
  stopTimelinePlay();
  setYear(targetYear);
  const br = getActiveBranch();
  const phase = getSortedPhases(br).find(p => p.id === phaseId);
  if (phase) {
    toast(`Giai đoạn: ${phase.name} (${formatYearRange(phase.startYear, phase.endYear)})`);
  }
}

export function renderTimelineEventTicks() {
  const wrap = document.getElementById('timeline-event-ticks');
  const br = getActiveBranch();
  if (!wrap || !br) return;

  const minY = br.timelineRange.min;
  const maxY = Math.max(minY + 1, br.timelineRange.max);
  const span = maxY - minY;

  const events = (br.chronicleEvents || []).filter(ev => ev.year >= minY && ev.year <= maxY);
  if (events.length === 0) {
    wrap.innerHTML = '';
    return;
  }

  wrap.innerHTML = events.map(ev => {
    const pct = Math.max(1, Math.min(99, ((ev.year - minY) / span) * 100));
    const label = `${formatYear(ev.year)} — ${ev.title}${ev.isAlt ? ' [Biến cố nhánh]' : ''}`;
    return `
      <button type="button"
        class="event-tick ${ev.isAlt ? 'alt' : ''}"
        style="left: ${pct.toFixed(2)}%;"
        title="${escapeHtml(label)}"
        onclick="jumpToTimelineEvent('${ev.id}')"></button>
    `;
  }).join('');
}

export function jumpToTimelineEvent(eventId) {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;
  const ev = (br.chronicleEvents || []).find(e => e.id === eventId);
  if (!ev) return;

  setYear(ev.year);
  if (Array.isArray(ev.coords) && ev.coords.length >= 2) {
    store.emit('map:flyTo', { coords: ev.coords, minZoom: 7, duration: 0.85 });
  }
  toast(`Mốc ${formatYear(ev.year)}: ${ev.title}`);
}

/* ---------------- TRÌNH BIÊN TẬP GIAI ĐOẠN (MODAL 6) ---------------- */
export function openPhaseModal(phaseId = null) {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;
  const currentPhase = phaseId
    ? getSortedPhases(br).find(p => p.id === phaseId)
    : getPhaseForYear(br, br.currentYear);

  if (currentPhase) {
    loadPhaseIntoForm(currentPhase.id);
  } else {
    resetPhaseForm();
  }

  renderPhaseEditorList();
  document.getElementById('phase-modal-backdrop')?.classList.add('open');
}

export function closePhaseModal() {
  document.getElementById('phase-modal-backdrop')?.classList.remove('open');
}

export function resetPhaseForm() {
  const br = getActiveBranch();
  if (!br) return;
  editingPhaseId = null;
  document.getElementById('phase-form-title').textContent = 'Thêm phân kỳ giai đoạn mới';
  document.getElementById('ph-name').value = '';
  document.getElementById('ph-color').value = '#2A4D69';
  document.getElementById('ph-start').value = br.currentYear;
  document.getElementById('ph-end').value = Math.min(br.timelineRange.max, br.currentYear + 15);
  document.getElementById('ph-institution').value = '';
  document.getElementById('ph-logistics').value = '';
  document.getElementById('ph-summary').value = '';
}

export function loadPhaseIntoForm(phaseId) {
  const br = getActiveBranch();
  if (!br) return;
  const ph = getSortedPhases(br).find(p => p.id === phaseId);
  if (!ph) return;

  editingPhaseId = ph.id;
  document.getElementById('phase-form-title').textContent = `Đang sửa giai đoạn: ${ph.name}`;
  document.getElementById('ph-name').value = ph.name || '';
  document.getElementById('ph-color').value = ph.color || '#9A7738';
  document.getElementById('ph-start').value = ph.startYear;
  document.getElementById('ph-end').value = ph.endYear;
  document.getElementById('ph-institution').value = ph.institution || '';
  document.getElementById('ph-logistics').value = ph.logistics || '';
  document.getElementById('ph-summary').value = ph.summary || '';
}

export function savePhaseFromModal() {
  const name = document.getElementById('ph-name').value.trim();
  let startYear = parseInt(document.getElementById('ph-start').value, 10);
  let endYear = parseInt(document.getElementById('ph-end').value, 10);
  const summary = document.getElementById('ph-summary').value.trim();

  if (!name || Number.isNaN(startYear) || Number.isNaN(endYear) || !summary) {
    toast('Vui lòng nhập đủ Tên giai đoạn, Từ năm, Đến năm và Tóm tắt bối cảnh.');
    return;
  }
  if (endYear < startYear) [startYear, endYear] = [endYear, startYear];

  const br = getActiveBranch();
  if (!br) return;
  if (!Array.isArray(br.phases)) br.phases = getDefaultPhases();

  const payload = {
    id: editingPhaseId || generateId('ph'),
    name,
    startYear,
    endYear,
    color: document.getElementById('ph-color').value || '#9A7738',
    institution: document.getElementById('ph-institution').value.trim(),
    logistics: document.getElementById('ph-logistics').value.trim(),
    summary
  };

  if (editingPhaseId) {
    const idx = br.phases.findIndex(p => p.id === editingPhaseId);
    if (idx >= 0) br.phases[idx] = payload;
    else br.phases.push(payload);
  } else {
    br.phases.push(payload);
  }

  br.phases.sort((a, b) => a.startYear - b.startYear);
  editingPhaseId = payload.id;

  renderPhaseEditorList();
  syncTimelineRangeControls();
  updateStatsUI();
  updateCleanViewBanner();
  store.emit('branch:save');
  toast(`Đã lưu giai đoạn "${name}" (${formatYearRange(startYear, endYear)}).`);
}

export function deletePhase(phaseId) {
  const br = getActiveBranch();
  if (!br) return;
  if ((br.phases || []).length <= 1) {
    toast('Cần giữ lại ít nhất 1 phân kỳ giai đoạn trong nhánh.');
    return;
  }
  br.phases = (br.phases || []).filter(p => p.id !== phaseId);
  if (editingPhaseId === phaseId) resetPhaseForm();

  renderPhaseEditorList();
  syncTimelineRangeControls();
  updateStatsUI();
  updateCleanViewBanner();
  store.emit('branch:save');
  toast('Đã xóa phân kỳ giai đoạn.');
}

export function resetBranchPhasesToDefault() {
  const br = getActiveBranch();
  if (!br) return;
  br.phases = getDefaultPhases();
  resetPhaseForm();
  renderPhaseEditorList();
  syncTimelineRangeControls();
  updateStatsUI();
  updateCleanViewBanner();
  store.emit('branch:save');
  toast('Đã khôi phục bộ phân kỳ giai đoạn mặc định cho nhánh này.');
}

function renderPhaseEditorList() {
  const br = getActiveBranch();
  const listEl = document.getElementById('phase-editor-list');
  if (!br || !listEl) return;

  const phases = getSortedPhases(br);
  listEl.innerHTML = phases.map(p => `
    <div class="keyframe-item">
      <div class="keyframe-item-main">
        <div class="keyframe-item-head" style="display:flex; align-items:center; gap:6px;">
          <span class="custom-color-dot" style="background:${p.color || '#9A7738'}"></span>
          <span>${escapeHtml(p.name)} (${formatYearRange(p.startYear, p.endYear)})</span>
        </div>
        <div class="keyframe-item-note">${escapeHtml(p.summary)}</div>
        ${p.logistics ? `<div class="keyframe-item-vals">Lực cản: ${escapeHtml(p.logistics)}</div>` : ''}
      </div>
      <div style="display:flex; gap:5px; flex-shrink:0;">
        <button type="button" class="mini-btn" onclick="loadPhaseIntoForm('${p.id}')">Sửa</button>
        <button type="button" class="mini-btn danger" onclick="deletePhase('${p.id}')">Xóa</button>
      </div>
    </div>
  `).join('');
}

/* ============================================================================
   2. CHỈ SỐ ĐỘNG THEO THỜI GIAN, KEYFRAME & BIỂU ĐỒ SPARKLINE
   ============================================================================ */
function getDefaultHistoricalBaseline(year, br) {
  const phase = getPhaseForYear(br, year);
  const fallbackEra = phase ? phase.name : (year < 0 ? 'Thời kỳ Cổ đại' : (year < 1802 ? 'Giai đoạn tiền 1802' : 'Giai đoạn mở rộng'));
  const fallbackSummary = phase
    ? phase.summary
    : 'Mốc năm nằm ngoài phân kỳ mặc định. Bấm "Sửa giai đoạn" hoặc nút ✎ để thiết lập bối cảnh & mốc chỉ số riêng.';

  if (year < 1802) return { economy: 48, stability: 55, logistics: 36, era: fallbackEra, summary: fallbackSummary };
  if (year < 1820) return { economy: 58, stability: 66, logistics: 46, era: phase ? phase.name : 'Triều Gia Long', summary: fallbackSummary };
  if (year < 1832) return { economy: 66, stability: 72, logistics: 51, era: phase ? phase.name : 'Triều Minh Mạng', summary: fallbackSummary };
  if (year < 1841) return { economy: 70, stability: 76, logistics: 54, era: phase ? phase.name : 'Triều Minh Mạng', summary: fallbackSummary };
  if (year < 1848) return { economy: 65, stability: 70, logistics: 50, era: phase ? phase.name : 'Triều Thiệu Trị', summary: fallbackSummary };
  if (year < 1858) return { economy: 59, stability: 61, logistics: 47, era: phase ? phase.name : 'Triều Tự Đức', summary: fallbackSummary };
  if (year <= 1883) return { economy: 48, stability: 52, logistics: 39, era: phase ? phase.name : 'Triều Tự Đức', summary: fallbackSummary };
  return { economy: 44, stability: 46, logistics: 45, era: fallbackEra, summary: fallbackSummary };
}

export function computeStatsAtYear(br, year) {
  let base;
  const kfs = Array.isArray(br?.statKeyframes)
    ? [...br.statKeyframes].sort((a, b) => a.year - b.year)
    : [];

  if (kfs.length > 0) {
    const defBase = getDefaultHistoricalBaseline(year, br);
    if (year <= kfs[0].year) {
      base = {
        economy: kfs[0].economy,
        stability: kfs[0].stability,
        logistics: kfs[0].logistics,
        era: kfs[0].era || defBase.era,
        summary: kfs[0].note || defBase.summary
      };
    } else if (year >= kfs[kfs.length - 1].year) {
      const last = kfs[kfs.length - 1];
      base = {
        economy: last.economy,
        stability: last.stability,
        logistics: last.logistics,
        era: last.era || defBase.era,
        summary: last.note || defBase.summary
      };
    } else {
      let prev = kfs[0];
      let next = kfs[kfs.length - 1];
      for (let i = 0; i < kfs.length - 1; i++) {
        if (year >= kfs[i].year && year <= kfs[i + 1].year) {
          prev = kfs[i];
          next = kfs[i + 1];
          break;
        }
      }
      const span = Math.max(1, next.year - prev.year);
      const t = (year - prev.year) / span;
      base = {
        economy: prev.economy + (next.economy - prev.economy) * t,
        stability: prev.stability + (next.stability - prev.stability) * t,
        logistics: prev.logistics + (next.logistics - prev.logistics) * t,
        era: prev.era || defBase.era,
        summary: prev.note || defBase.summary
      };
    }
  } else {
    base = getDefaultHistoricalBaseline(year, br);
  }

  let deltaEco = 0;
  let deltaSta = 0;
  let deltaLog = 0;

  (br?.altMapEffects || []).forEach(ef => {
    if (ef.year <= year && ef.deltas) {
      deltaEco += Number(ef.deltas.economy) || 0;
      deltaSta += Number(ef.deltas.stability) || 0;
      deltaLog += Number(ef.deltas.logistics) || 0;
    }
  });

  return {
    economy: clampStat(base.economy + deltaEco),
    stability: clampStat(base.stability + deltaSta),
    logistics: clampStat(base.logistics + deltaLog),
    deltas: {
      economy: Math.round(deltaEco),
      stability: Math.round(deltaSta),
      logistics: Math.round(deltaLog)
    },
    era: base.era,
    summary: base.summary
  };
}

function updateStatDeltaBadge(elId, delta) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.className = 'stat-delta';
  if (delta > 0) {
    el.textContent = `+${delta}`;
    el.classList.add('pos');
  } else if (delta < 0) {
    el.textContent = `${delta}`;
    el.classList.add('neg');
  } else {
    el.textContent = '';
  }
}

export function updateStatsUI() {
  const br = getActiveBranch();
  if (!br) return;
  const defCfg = getDefaultStatsConfig();
  const cfg = br.statsConfig || defCfg;
  const computed = computeStatsAtYear(br, br.currentYear);
  const phase = getPhaseForYear(br, br.currentYear);

  br.worldStats = {
    economy: computed.economy,
    stability: computed.stability,
    logistics: computed.logistics
  };

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt('stats-panel-title', cfg.panelTitle || defCfg.panelTitle);
  setTxt('label-economy', cfg.labels?.economy || defCfg.labels.economy);
  setTxt('label-stability', cfg.labels?.stability || defCfg.labels.stability);
  setTxt('label-logistics', cfg.labels?.logistics || defCfg.labels.logistics);

  setTxt('val-economy', `${computed.economy} / 100`);
  const barEco = document.getElementById('bar-economy');
  if (barEco) barEco.style.width = `${computed.economy}%`;
  updateStatDeltaBadge('delta-economy', computed.deltas.economy);

  setTxt('val-stability', `${computed.stability} / 100`);
  const barSta = document.getElementById('bar-stability');
  if (barSta) barSta.style.width = `${computed.stability}%`;
  updateStatDeltaBadge('delta-stability', computed.deltas.stability);

  setTxt('val-logistics', `${computed.logistics} / 100`);
  const barLog = document.getElementById('bar-logistics');
  if (barLog) barLog.style.width = `${computed.logistics}%`;
  updateStatDeltaBadge('delta-logistics', computed.deltas.logistics);

  setTxt('year-era', phase ? phase.name : computed.era);
  setTxt('era-summary', computed.summary);

  const phaseNameEl = document.getElementById('phase-dossier-name');
  const constraintEl = document.getElementById('phase-constraint-line');
  if (phaseNameEl) {
    phaseNameEl.textContent = phase
      ? `${phase.name} (${formatYearRange(phase.startYear, phase.endYear)})`
      : computed.era;
  }
  if (constraintEl) {
    const constraintText = phase && (phase.logistics || phase.institution)
      ? (phase.logistics || phase.institution)
      : 'Chưa ghi nhận lực cản vật chất đặc thù — bấm "Sửa giai đoạn" để bổ sung.';
    constraintEl.innerHTML = `<strong>Lực cản:</strong> ${escapeHtml(constraintText)}`;
  }

  const sparkWrap = document.getElementById('stats-sparkline-wrap');
  const sparkBtn = document.getElementById('btn-toggle-sparkline');
  const showSpark = cfg.showSparkline !== false;
  if (sparkWrap) sparkWrap.classList.toggle('collapsed', !showSpark);
  if (sparkBtn) sparkBtn.textContent = showSpark ? 'Thu gọn' : 'Hiện biểu đồ';

  if (showSpark) renderStatsSparkline();
}

export function toggleSparkline() {
  const br = getActiveBranch();
  if (!br) return;
  if (!br.statsConfig) br.statsConfig = deepClone(getDefaultStatsConfig());
  br.statsConfig.showSparkline = br.statsConfig.showSparkline === false;
  updateStatsUI();
  store.emit('branch:save');
}

export function renderStatsSparkline() {
  const svg = document.getElementById('stats-sparkline-svg');
  const br = getActiveBranch();
  if (!svg || !br) return;

  const minY = br.timelineRange.min;
  const maxY = Math.max(minY + 1, br.timelineRange.max);
  const W = 216;
  const H = 50;
  const padX = 5;
  const padY = 5;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const sampleSet = new Set([minY, maxY, br.currentYear]);
  for (let i = 0; i <= 22; i++) {
    sampleSet.add(Math.round(minY + ((maxY - minY) * i) / 22));
  }
  (br.statKeyframes || []).forEach(k => {
    if (k.year >= minY && k.year <= maxY) sampleSet.add(k.year);
  });
  (br.altMapEffects || []).forEach(ef => {
    if (ef.year >= minY && ef.year <= maxY) {
      if (ef.year - 1 >= minY) sampleSet.add(ef.year - 1);
      sampleSet.add(ef.year);
    }
  });

  const years = Array.from(sampleSet).sort((a, b) => a - b);
  const mapX = y => padX + ((y - minY) / (maxY - minY)) * innerW;
  const mapY = v => padY + ((100 - v) / 100) * innerH;

  const ptsEco = [];
  const ptsSta = [];
  const ptsLog = [];

  years.forEach(y => {
    const s = computeStatsAtYear(br, y);
    const x = mapX(y).toFixed(1);
    ptsEco.push(`${x},${mapY(s.economy).toFixed(1)}`);
    ptsSta.push(`${x},${mapY(s.stability).toFixed(1)}`);
    ptsLog.push(`${x},${mapY(s.logistics).toFixed(1)}`);
  });

  const curX = mapX(br.currentYear).toFixed(1);
  const curS = computeStatsAtYear(br, br.currentYear);

  svg.innerHTML = `
    <line x1="${padX}" y1="${mapY(75).toFixed(1)}" x2="${W - padX}" y2="${mapY(75).toFixed(1)}" stroke="#D6C7A3" stroke-width="0.6" stroke-dasharray="2 2"/>
    <line x1="${padX}" y1="${mapY(50).toFixed(1)}" x2="${W - padX}" y2="${mapY(50).toFixed(1)}" stroke="#C8B48A" stroke-width="0.7" stroke-dasharray="2 2"/>
    <line x1="${padX}" y1="${mapY(25).toFixed(1)}" x2="${W - padX}" y2="${mapY(25).toFixed(1)}" stroke="#D6C7A3" stroke-width="0.6" stroke-dasharray="2 2"/>
    <polyline fill="none" stroke="#9A7738" stroke-width="1.5" stroke-linejoin="round" points="${ptsEco.join(' ')}" />
    <polyline fill="none" stroke="#4E6B52" stroke-width="1.5" stroke-linejoin="round" points="${ptsSta.join(' ')}" />
    <polyline fill="none" stroke="#2A4D69" stroke-width="1.5" stroke-linejoin="round" points="${ptsLog.join(' ')}" />
    <line x1="${curX}" y1="2" x2="${curX}" y2="${H - 2}" stroke="#8F2D24" stroke-width="1" stroke-dasharray="2 2" opacity="0.8"/>
    <circle cx="${curX}" cy="${mapY(curS.economy).toFixed(1)}" r="2.4" fill="#9A7738" stroke="#FFFDF7" stroke-width="0.8"/>
    <circle cx="${curX}" cy="${mapY(curS.stability).toFixed(1)}" r="2.4" fill="#4E6B52" stroke="#FFFDF7" stroke-width="0.8"/>
    <circle cx="${curX}" cy="${mapY(curS.logistics).toFixed(1)}" r="2.4" fill="#2A4D69" stroke="#FFFDF7" stroke-width="0.8"/>
  `;
}

export function openStatsModal() {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;
  const defCfg = getDefaultStatsConfig();
  const cfg = br.statsConfig || defCfg;
  const cur = computeStatsAtYear(br, br.currentYear);

  document.getElementById('st-panel-title').value = cfg.panelTitle || defCfg.panelTitle;
  document.getElementById('st-name-eco').value = cfg.labels?.economy || defCfg.labels.economy;
  document.getElementById('st-name-sta').value = cfg.labels?.stability || defCfg.labels.stability;
  document.getElementById('st-name-log').value = cfg.labels?.logistics || defCfg.labels.logistics;

  document.getElementById('kf-year').value = br.currentYear;
  document.getElementById('kf-era').value = cur.era || '';
  document.getElementById('kf-eco').value = cur.economy;
  document.getElementById('kf-sta').value = cur.stability;
  document.getElementById('kf-log').value = cur.logistics;
  document.getElementById('kf-note').value = cur.summary || '';

  renderKeyframeList();
  document.getElementById('stats-modal-backdrop')?.classList.add('open');
}

export function closeStatsModal() {
  document.getElementById('stats-modal-backdrop')?.classList.remove('open');
}

function renderKeyframeList() {
  const br = getActiveBranch();
  const listEl = document.getElementById('keyframe-list');
  if (!br || !listEl) return;

  const kfs = [...(br.statKeyframes || [])].sort((a, b) => a.year - b.year);
  if (kfs.length === 0) {
    listEl.innerHTML = '<div class="keyframe-empty">Chưa có mốc tùy chỉnh — đang dùng đường nền lịch sử mặc định.</div>';
    return;
  }

  const labels = br.statsConfig?.labels || getDefaultStatsConfig().labels;
  listEl.innerHTML = kfs.map(k => `
    <div class="keyframe-item">
      <div class="keyframe-item-main">
        <div class="keyframe-item-head">Năm ${formatYear(k.year)}${k.era ? ` • ${escapeHtml(k.era)}` : ''}</div>
        <div class="keyframe-item-vals">
          ${escapeHtml(labels.economy)}: <strong>${k.economy}</strong> |
          ${escapeHtml(labels.stability)}: <strong>${k.stability}</strong> |
          ${escapeHtml(labels.logistics)}: <strong>${k.logistics}</strong>
        </div>
        ${k.note ? `<div class="keyframe-item-note">${escapeHtml(k.note)}</div>` : ''}
      </div>
      <div style="display:flex; gap:5px; flex-shrink:0;">
        <button type="button" class="mini-btn" onclick="loadKeyframeIntoForm(${k.year})">Nạp</button>
        <button type="button" class="mini-btn danger" onclick="deleteStatKeyframe(${k.year})">Xóa</button>
      </div>
    </div>
  `).join('');
}

export function loadKeyframeIntoForm(year) {
  const br = getActiveBranch();
  const kf = (br?.statKeyframes || []).find(k => k.year === year);
  if (!kf) return;
  document.getElementById('kf-year').value = kf.year;
  document.getElementById('kf-era').value = kf.era || '';
  document.getElementById('kf-eco').value = kf.economy;
  document.getElementById('kf-sta').value = kf.stability;
  document.getElementById('kf-log').value = kf.logistics;
  document.getElementById('kf-note').value = kf.note || '';
}

export function saveStatKeyframe() {
  const year = parseInt(document.getElementById('kf-year').value, 10);
  const eco = parseInt(document.getElementById('kf-eco').value, 10);
  const sta = parseInt(document.getElementById('kf-sta').value, 10);
  const log = parseInt(document.getElementById('kf-log').value, 10);

  if ([year, eco, sta, log].some(Number.isNaN)) {
    toast('Vui lòng nhập đủ năm và giá trị hợp lệ (5–100) cho cả 3 chỉ số.');
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  if (!Array.isArray(br.statKeyframes)) br.statKeyframes = [];

  const payload = {
    year,
    era: document.getElementById('kf-era').value.trim(),
    economy: clampStat(eco),
    stability: clampStat(sta),
    logistics: clampStat(log),
    note: document.getElementById('kf-note').value.trim()
  };

  const idx = br.statKeyframes.findIndex(k => k.year === year);
  if (idx >= 0) br.statKeyframes[idx] = payload;
  else br.statKeyframes.push(payload);

  br.statKeyframes.sort((a, b) => a.year - b.year);
  renderKeyframeList();
  updateStatsUI();
  store.emit('branch:save');
  toast(`Đã lưu mốc chỉ số cho năm ${formatYear(year)}.`);
}

export function deleteStatKeyframe(year) {
  const br = getActiveBranch();
  if (!br) return;
  br.statKeyframes = (br.statKeyframes || []).filter(k => k.year !== year);
  renderKeyframeList();
  updateStatsUI();
  store.emit('branch:save');
  toast(`Đã xóa mốc chỉ số năm ${formatYear(year)}.`);
}

export function saveStatsLabelsFromModal() {
  const br = getActiveBranch();
  if (!br) return;
  const defCfg = getDefaultStatsConfig();
  const title = document.getElementById('st-panel-title').value.trim();
  const eco = document.getElementById('st-name-eco').value.trim();
  const sta = document.getElementById('st-name-sta').value.trim();
  const log = document.getElementById('st-name-log').value.trim();

  br.statsConfig = {
    ...(br.statsConfig || {}),
    panelTitle: title || defCfg.panelTitle,
    labels: {
      economy: eco || defCfg.labels.economy,
      stability: sta || defCfg.labels.stability,
      logistics: log || defCfg.labels.logistics
    }
  };

  closeStatsModal();
  updateStatsUI();
  updateCleanViewBanner();
  store.emit('branch:save');
  toast('Đã cập nhật cấu hình bảng chỉ số cho nhánh hiện tại.');
}

/* ============================================================================
   3. THANH THỜI GIAN, KHUNG NĂM & NÚT PHÁT (TIMELINE PLAYER)
   ============================================================================ */
/* ============================================================================
3. THANH THỜI GIAN: GIAI ĐOẠN MÔ PHỎNG & NHỊP THỰC (1 GIÂY = 1 NGÀY)
   ============================================================================ */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function getDaysInMonth(year, month) {
  if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) return 29;
  return DAYS_IN_MONTH[Math.max(0, Math.min(11, month - 1))] || 30;
}

function ensureBranchDate(br) {
  if (!br) return { year: 1832, month: 1, day: 1 };
  if (!br.currentDate || typeof br.currentDate !== 'object') {
    br.currentDate = { year: br.currentYear, month: 1, day: 1 };
  }
  if (Number(br.currentDate.year) !== Number(br.currentYear)) {
    br.currentDate.year = br.currentYear;
  }
  br.currentDate.month = clamp(Number(br.currentDate.month) || 1, 1, 12);
  br.currentDate.day = clamp(Number(br.currentDate.day) || 1, 1, getDaysInMonth(br.currentDate.year, br.currentDate.month));
  return br.currentDate;
}

function updateDateSubUI(br) {
  const dateEl = document.getElementById('date-sub-display');
  if (!dateEl || !br) return;
  const d = ensureBranchDate(br);
  const dd = String(d.day).padStart(2, '0');
  const mm = String(d.month).padStart(2, '0');
  dateEl.textContent = `Ngày ${dd} Thg ${mm}`;
}

function collectSimulationStops(br) {
  const { min, max } = br.timelineRange;
  const stops = new Set([min, max]);
  getSortedPhases(br).forEach(p => {
    if (p.startYear >= min && p.startYear <= max) stops.add(p.startYear);
  });
  (br.chronicleEvents || []).forEach(ev => {
    if (ev && ev.year >= min && ev.year <= max) stops.add(ev.year);
  });
  return Array.from(stops).sort((a, b) => a - b);
}

/* Nút ⏮ / ⏭ nhảy thẳng theo các mốc Giai đoạn & Biến cố mô phỏng */
export function stepSimulationStage(direction = 1) {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;

  const stops = collectSimulationStops(br);
  const cur = br.currentYear;
  let target = null;

  if (direction > 0) {
    target = stops.find(y => y > cur) ?? null;
  } else {
    for (let i = stops.length - 1; i >= 0; i--) {
      if (stops[i] < cur) { target = stops[i]; break; }
    }
  }

  if (target === null) {
    toast(direction > 0 ? 'Đã ở mốc giai đoạn cuối cùng của khung thời gian.' : 'Đã ở mốc khởi đầu của khung thời gian.');
    return;
  }

  br.currentDate = { year: target, month: 1, day: 1 };
  setYear(target, false);
  const phase = getPhaseForYear(br, target);
  toast(`Mốc ${formatYear(target)}${phase ? ` • ${phase.name}` : ''}`);
}

function advanceSimulationDays(daysToAdd = 1) {
  const br = getActiveBranch();
  if (!br) return;
  const d = ensureBranchDate(br);
  const prevYear = d.year;

  let day = d.day + daysToAdd;
  let month = d.month;
  let year = d.year;

  while (day > getDaysInMonth(year, month)) {
    day -= getDaysInMonth(year, month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  if (year > br.timelineRange.max) {
    br.currentDate = { year: br.timelineRange.max, month: 12, day: 31 };
    setYear(br.timelineRange.max, true);
    stopTimelinePlay();
    store.emit('branch:save');
    toast(`Đã chạy hết khung mô phỏng tới ${formatYear(br.timelineRange.max)}.`);
    return;
  }

  br.currentDate = { year, month, day };
  updateDateSubUI(br);

  /* Chỉ vẽ lại toàn bộ bản đồ khi bước sang năm mới; từng ngày vẫn phát date:changed cho động cơ mô phỏng */
  if (year !== prevYear) {
    setYear(year, true, true);
  }
  store.emit('date:changed', { ...br.currentDate });
}

export function toggleTimelinePlay() {
  if (timelinePlayTimer) {
    stopTimelinePlay();
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  if (br.currentYear >= br.timelineRange.max) {
    br.currentDate = { year: br.timelineRange.min, month: 1, day: 1 };
    setYear(br.timelineRange.min, true);
  }

  const speedMode = document.getElementById('play-speed-select')?.value || 'day1';
  const btn = document.getElementById('btn-play-timeline');
  if (btn) {
    btn.textContent = '⏸ Dừng';
    btn.classList.add('playing');
  }
  store.setState({ isPlaying: true }, null);

  if (speedMode === 'stage') {
    timelinePlayTimer = setInterval(() => {
      const activeBr = getActiveBranch();
      if (!activeBr) return;
      const stops = collectSimulationStops(activeBr);
      const nextStop = stops.find(y => y > activeBr.currentYear);
      if (nextStop === undefined) {
        stopTimelinePlay();
        store.emit('branch:save');
        toast(`Đã chạy qua toàn bộ các giai đoạn tới ${formatYear(activeBr.timelineRange.max)}.`);
        return;
      }
      activeBr.currentDate = { year: nextStop, month: 1, day: 1 };
      setYear(nextStop, true);
    }, 2400);
    return;
  }

  /* Chế độ nhịp ngày thực: 1 ngày/s (mặc định), 7 ngày/s hoặc 30 ngày/s */
  const daysPerTick = speedMode === 'day30' ? 30 : (speedMode === 'day7' ? 7 : 1);
  timelinePlayTimer = setInterval(() => {
    advanceSimulationDays(daysPerTick);
  }, 1000);
}

export function stopTimelinePlay() {
  if (timelinePlayTimer) {
    clearInterval(timelinePlayTimer);
    timelinePlayTimer = null;
  }
  store.setState({ isPlaying: false }, null);
  const btn = document.getElementById('btn-play-timeline');
  if (btn) {
    btn.textContent = '▶ Phát';
    btn.classList.remove('playing');
  }
}

export function onPlaySpeedChange() {
  if (timelinePlayTimer) {
    stopTimelinePlay();
    toggleTimelinePlay();
  }
}

export function toggleStageInputBox(forceOpen = null) {
  const drawer = document.getElementById('stage-input-drawer');
  const btn = document.getElementById('btn-toggle-stage-box');
  if (!drawer || !btn) return;
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !drawer.classList.contains('open');
  drawer.classList.toggle('open', shouldOpen);
  btn.classList.toggle('active', shouldOpen);

  if (shouldOpen) {
    const br = getActiveBranch();
    if (!br) return;
    document.getElementById('stage-label-input').value = br.timelineRange.label || '';
    document.getElementById('stage-start-input').value = br.timelineRange.min;
    document.getElementById('stage-end-input').value = br.timelineRange.max;
    document.getElementById('stage-start-input').focus();
  }
}

export function applyCustomStageRange() {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;
  let startY = parseInt(document.getElementById('stage-start-input').value, 10);
  let endY = parseInt(document.getElementById('stage-end-input').value, 10);

  if (Number.isNaN(startY) || Number.isNaN(endY)) {
    toast('Vui lòng nhập năm bắt đầu và năm kết thúc hợp lệ.');
    return;
  }
  if (endY < startY) [startY, endY] = [endY, startY];
  if (startY === endY) endY = startY + 1;

  const customLabel = document.getElementById('stage-label-input').value.trim()
    || `Khung ${formatYearRange(startY, endY)}`;

  br.timelineRange = { min: startY, max: endY, label: customLabel };

  const clampedYear = Math.min(endY, Math.max(startY, br.currentYear));
  syncTimelineRangeControls();
  setYear(clampedYear, false);
  toast(`Đã đặt thanh trượt theo "${customLabel}" (${formatYearRange(startY, endY)}).`);
}

export function resetFullStageRange() {
  stopTimelinePlay();
  const br = getActiveBranch();
  if (!br) return;
  const tlDef = getPresets().timeline || { min: 1802, max: 1865, label: 'Toàn khung (1802–1865)' };
  br.timelineRange = { min: tlDef.min, max: tlDef.max, label: tlDef.label };

  document.getElementById('stage-label-input').value = br.timelineRange.label;
  document.getElementById('stage-start-input').value = br.timelineRange.min;
  document.getElementById('stage-end-input').value = br.timelineRange.max;

  const clampedYear = Math.min(tlDef.max, Math.max(tlDef.min, br.currentYear));
  syncTimelineRangeControls();
  setYear(clampedYear, false);
  toast(`Đã khôi phục khung thanh thời gian mặc định (${formatYearRange(tlDef.min, tlDef.max)}).`);
}

export function syncTimelineRangeControls() {
  const br = getActiveBranch();
  if (!br) return;
  const { min, max } = br.timelineRange;
  const slider = document.getElementById('year-slider');
  if (slider) {
    slider.min = min;
    slider.max = max;
  }

  const clamped = Math.min(max, Math.max(min, br.currentYear));
  br.currentYear = clamped;
  ensureBranchDate(br);
  updateDateSubUI(br);
  if (slider) slider.value = clamped;

  const rangeBadge = document.getElementById('timeline-range-badge');
  if (rangeBadge) rangeBadge.textContent = `Khung: ${formatYearRange(min, max)}`;

  const phases = getSortedPhases(br);
  const quickList = [];
  const seenYears = new Set();

  phases.forEach(p => {
    if (p.startYear >= min && p.startYear <= max && !seenYears.has(p.startYear)) {
      seenYears.add(p.startYear);
      const shortName = p.name.split('•')[0].trim();
      quickList.push({ y: p.startYear, t: `${formatYear(p.startYear)} • ${shortName}` });
    }
  });

  (br.chronicleEvents || [])
    .filter(ev => ev.isAlt && ev.year >= min && ev.year <= max)
    .slice(0, 2)
    .forEach(ev => {
      if (!seenYears.has(ev.year)) {
        seenYears.add(ev.year);
        quickList.push({ y: ev.year, t: `★ ${formatYear(ev.year)} • Biến cố` });
      }
    });

  quickList.sort((a, b) => a.y - b.y);
  const midY = Math.round((min + max) / 2);
  const milestonesToRender = quickList.length >= 2
    ? quickList.slice(0, 6)
    : [
        { y: min, t: `${formatYear(min)} • Khởi đầu` },
        { y: midY, t: `${formatYear(midY)} • Giữa kỳ` },
        { y: max, t: `${formatYear(max)} • Kết thúc` }
      ];

  const bar = document.getElementById('milestones-bar');
  if (bar) {
    bar.innerHTML = milestonesToRender
      .map(m => `<button class="milestone-btn" onclick="setYear(${m.y})">${escapeHtml(m.t)}</button>`)
      .join('');
  }

  renderPhaseRibbon();
  renderTimelineEventTicks();
}

export function updateCleanViewBanner() {
  const titleEl = document.getElementById('atlas-clean-title');
  const subEl = document.getElementById('atlas-clean-sub');
  const br = getActiveBranch();
  if (!titleEl || !subEl || !br) return;

  const phase = getPhaseForYear(br, br.currentYear);
  const cfg = br.statsConfig || getDefaultStatsConfig();
  titleEl.textContent = `${(cfg.panelTitle || 'THIÊN DIỄN TRƯỜNG CA').toUpperCase()} — NĂM ${formatYear(br.currentYear)}`;
  subEl.textContent = `Nhánh: ${br.name} • ${phase ? phase.name : br.timelineRange.label}`;
}

export function setYear(year, skipSave = false, keepDate = false) {
  const br = getActiveBranch();
  if (!br) return;
  const { min, max } = br.timelineRange;
  const parsed = parseInt(year, 10);
  const clampedYear = Math.min(max, Math.max(min, Number.isNaN(parsed) ? br.currentYear : parsed));
  const yearChanged = br.currentYear !== clampedYear;
  br.currentYear = clampedYear;

  if (!keepDate && (yearChanged || !br.currentDate)) {
    br.currentDate = { year: clampedYear, month: 1, day: 1 };
  } else {
    ensureBranchDate(br);
  }
  updateDateSubUI(br);

  const slider = document.getElementById('year-slider');
  if (slider) {
    slider.min = min;
    slider.max = max;
    slider.value = clampedYear;
  }

  const yearText = formatYear(clampedYear);
  const numEl = document.getElementById('year-num');
  const badgeEl = document.getElementById('stat-year-badge');
  if (numEl) numEl.textContent = yearText;
  if (badgeEl) badgeEl.textContent = yearText;

  updateStatsUI();
  renderPhaseRibbon();
  renderTimelineEventTicks();
  updateCleanViewBanner();

  store.setState({ currentYear: clampedYear }, 'year:changed');

  if (!skipSave) store.emit('branch:save');
}

Object.assign(window, { stepSimulationStage });