/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ — MÔ-ĐUN 4: TIMELINE.JS
   (Thanh Dữ Kiện Giai Đoạn, Chấm Sự Kiện, Nút Phát, Chỉ số Động & So sánh Nhánh)
   ============================================================================ */

let timelinePlayTimer = null;
let editingPhaseId = null;

/* ============================================================================
   1. QUẢN LÝ DỮ KIỆN GIAI ĐOẠN (PHASE RIBBON & TRÌNH BIÊN TẬP)
   ============================================================================ */
function getSortedPhases(br) {
  const list = Array.isArray(br.phases) && br.phases.length > 0
    ? br.phases
    : createDefaultPhases();
  return [...list].sort((a, b) => a.startYear - b.startYear);
}

function getPhaseForYear(br, year) {
  const phases = getSortedPhases(br);
  return phases.find(p => year >= p.startYear && year <= p.endYear) || null;
}

function renderPhaseRibbon() {
  const ribbonEl = document.getElementById('phase-ribbon');
  if (!ribbonEl) return;

  const br = getActiveBranch();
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

function jumpToPhase(phaseId, targetYear) {
  stopTimelinePlay();
  setYear(targetYear);
  const br = getActiveBranch();
  const phase = getSortedPhases(br).find(p => p.id === phaseId);
  if (phase) {
    showToast(`Giai đoạn: ${phase.name} (${formatYearRange(phase.startYear, phase.endYear)})`);
  }
}

function renderTimelineEventTicks() {
  const wrap = document.getElementById('timeline-event-ticks');
  if (!wrap) return;

  const br = getActiveBranch();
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

function jumpToTimelineEvent(eventId) {
  stopTimelinePlay();
  const br = getActiveBranch();
  const ev = (br.chronicleEvents || []).find(e => e.id === eventId);
  if (!ev) return;

  setYear(ev.year);
  if (Array.isArray(ev.coords) && ev.coords.length >= 2 && typeof map !== 'undefined') {
    map.flyTo(ev.coords, Math.max(map.getZoom(), 7), { duration: 0.85 });
  }
  showToast(`Mốc ${formatYear(ev.year)}: ${ev.title}`);
}

/* ---------------- TRÌNH BIÊN TẬP GIAI ĐOẠN (MODAL 6) ---------------- */
function openPhaseModal(phaseId = null) {
  stopTimelinePlay();
  const br = getActiveBranch();
  const currentPhase = phaseId
    ? getSortedPhases(br).find(p => p.id === phaseId)
    : getPhaseForYear(br, br.currentYear);

  if (currentPhase) {
    loadPhaseIntoForm(currentPhase.id);
  } else {
    resetPhaseForm();
  }

  renderPhaseEditorList();
  document.getElementById('phase-modal-backdrop').classList.add('open');
}

function closePhaseModal() {
  const modal = document.getElementById('phase-modal-backdrop');
  if (modal) modal.classList.remove('open');
}

function resetPhaseForm() {
  const br = getActiveBranch();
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

function loadPhaseIntoForm(phaseId) {
  const br = getActiveBranch();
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

function savePhaseFromModal() {
  const name = document.getElementById('ph-name').value.trim();
  let startYear = parseInt(document.getElementById('ph-start').value, 10);
  let endYear = parseInt(document.getElementById('ph-end').value, 10);
  const summary = document.getElementById('ph-summary').value.trim();

  if (!name || isNaN(startYear) || isNaN(endYear) || !summary) {
    showToast('Vui lòng nhập đủ Tên giai đoạn, Từ năm, Đến năm và Tóm tắt bối cảnh.');
    return;
  }
  if (endYear < startYear) [startYear, endYear] = [endYear, startYear];

  const br = getActiveBranch();
  if (!Array.isArray(br.phases)) br.phases = createDefaultPhases();

  const payload = {
    id: editingPhaseId || ('ph-' + Date.now()),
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
  renderPhaseRibbon();
  updateStatsUI();
  updateCleanViewBanner();
  persistWorkspace();
  showToast(`Đã lưu giai đoạn "${name}" (${formatYearRange(startYear, endYear)}).`);
}

function deletePhase(phaseId) {
  const br = getActiveBranch();
  if ((br.phases || []).length <= 1) {
    showToast('Cần giữ lại ít nhất 1 phân kỳ giai đoạn trong nhánh.');
    return;
  }
  br.phases = (br.phases || []).filter(p => p.id !== phaseId);
  if (editingPhaseId === phaseId) resetPhaseForm();

  renderPhaseEditorList();
  renderPhaseRibbon();
  updateStatsUI();
  updateCleanViewBanner();
  persistWorkspace();
  showToast('Đã xóa phân kỳ giai đoạn.');
}

function resetBranchPhasesToDefault() {
  const br = getActiveBranch();
  br.phases = createDefaultPhases();
  resetPhaseForm();
  renderPhaseEditorList();
  renderPhaseRibbon();
  updateStatsUI();
  updateCleanViewBanner();
  persistWorkspace();
  showToast('Đã khôi phục bộ phân kỳ giai đoạn mặc định cho nhánh này.');
}

function renderPhaseEditorList() {
  const br = getActiveBranch();
  const listEl = document.getElementById('phase-editor-list');
  if (!listEl) return;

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

function computeStatsAtYear(br, year) {
  let base;
  const kfs = Array.isArray(br.statKeyframes)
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

  (br.altMapEffects || []).forEach(ef => {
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

function updateStatsUI() {
  const br = getActiveBranch();
  const cfg = br.statsConfig || DEFAULT_STATS_CONFIG;
  const computed = computeStatsAtYear(br, br.currentYear);
  const phase = getPhaseForYear(br, br.currentYear);

  br.worldStats = {
    economy: computed.economy,
    stability: computed.stability,
    logistics: computed.logistics
  };

  document.getElementById('stats-panel-title').textContent = cfg.panelTitle || DEFAULT_STATS_CONFIG.panelTitle;
  document.getElementById('label-economy').textContent = cfg.labels?.economy || DEFAULT_STATS_CONFIG.labels.economy;
  document.getElementById('label-stability').textContent = cfg.labels?.stability || DEFAULT_STATS_CONFIG.labels.stability;
  document.getElementById('label-logistics').textContent = cfg.labels?.logistics || DEFAULT_STATS_CONFIG.labels.logistics;

  document.getElementById('val-economy').textContent = `${computed.economy} / 100`;
  document.getElementById('bar-economy').style.width = `${computed.economy}%`;
  updateStatDeltaBadge('delta-economy', computed.deltas.economy);

  document.getElementById('val-stability').textContent = `${computed.stability} / 100`;
  document.getElementById('bar-stability').style.width = `${computed.stability}%`;
  updateStatDeltaBadge('delta-stability', computed.deltas.stability);

  document.getElementById('val-logistics').textContent = `${computed.logistics} / 100`;
  document.getElementById('bar-logistics').style.width = `${computed.logistics}%`;
  updateStatDeltaBadge('delta-logistics', computed.deltas.logistics);

  document.getElementById('year-era').textContent = phase ? phase.name : computed.era;
  document.getElementById('era-summary').textContent = computed.summary;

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

function toggleSparkline() {
  const br = getActiveBranch();
  br.statsConfig.showSparkline = br.statsConfig.showSparkline === false;
  updateStatsUI();
  persistWorkspace();
}

function renderStatsSparkline() {
  const svg = document.getElementById('stats-sparkline-svg');
  if (!svg) return;

  const br = getActiveBranch();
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

function openStatsModal() {
  stopTimelinePlay();
  const br = getActiveBranch();
  const cfg = br.statsConfig || DEFAULT_STATS_CONFIG;
  const cur = computeStatsAtYear(br, br.currentYear);

  document.getElementById('st-panel-title').value = cfg.panelTitle || DEFAULT_STATS_CONFIG.panelTitle;
  document.getElementById('st-name-eco').value = cfg.labels?.economy || DEFAULT_STATS_CONFIG.labels.economy;
  document.getElementById('st-name-sta').value = cfg.labels?.stability || DEFAULT_STATS_CONFIG.labels.stability;
  document.getElementById('st-name-log').value = cfg.labels?.logistics || DEFAULT_STATS_CONFIG.labels.logistics;

  document.getElementById('kf-year').value = br.currentYear;
  document.getElementById('kf-era').value = cur.era || '';
  document.getElementById('kf-eco').value = cur.economy;
  document.getElementById('kf-sta').value = cur.stability;
  document.getElementById('kf-log').value = cur.logistics;
  document.getElementById('kf-note').value = cur.summary || '';

  renderKeyframeList();
  document.getElementById('stats-modal-backdrop').classList.add('open');
}

function closeStatsModal() {
  const modal = document.getElementById('stats-modal-backdrop');
  if (modal) modal.classList.remove('open');
}

function renderKeyframeList() {
  const br = getActiveBranch();
  const listEl = document.getElementById('keyframe-list');
  const kfs = [...(br.statKeyframes || [])].sort((a, b) => a.year - b.year);

  if (kfs.length === 0) {
    listEl.innerHTML = '<div class="keyframe-empty">Chưa có mốc tùy chỉnh — đang dùng đường nền lịch sử mặc định.</div>';
    return;
  }

  const labels = br.statsConfig?.labels || DEFAULT_STATS_CONFIG.labels;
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

function loadKeyframeIntoForm(year) {
  const br = getActiveBranch();
  const kf = (br.statKeyframes || []).find(k => k.year === year);
  if (!kf) return;
  document.getElementById('kf-year').value = kf.year;
  document.getElementById('kf-era').value = kf.era || '';
  document.getElementById('kf-eco').value = kf.economy;
  document.getElementById('kf-sta').value = kf.stability;
  document.getElementById('kf-log').value = kf.logistics;
  document.getElementById('kf-note').value = kf.note || '';
}

function saveStatKeyframe() {
  const year = parseInt(document.getElementById('kf-year').value, 10);
  const eco = parseInt(document.getElementById('kf-eco').value, 10);
  const sta = parseInt(document.getElementById('kf-sta').value, 10);
  const log = parseInt(document.getElementById('kf-log').value, 10);

  if (isNaN(year) || isNaN(eco) || isNaN(sta) || isNaN(log)) {
    showToast('Vui lòng nhập đủ năm và giá trị hợp lệ (5–100) cho cả 3 chỉ số.');
    return;
  }

  const br = getActiveBranch();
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
  persistWorkspace();
  showToast(`Đã lưu mốc chỉ số cho năm ${formatYear(year)}.`);
}

function deleteStatKeyframe(year) {
  const br = getActiveBranch();
  br.statKeyframes = (br.statKeyframes || []).filter(k => k.year !== year);
  renderKeyframeList();
  updateStatsUI();
  persistWorkspace();
  showToast(`Đã xóa mốc chỉ số năm ${formatYear(year)}.`);
}

function saveStatsLabelsFromModal() {
  const br = getActiveBranch();
  const title = document.getElementById('st-panel-title').value.trim();
  const eco = document.getElementById('st-name-eco').value.trim();
  const sta = document.getElementById('st-name-sta').value.trim();
  const log = document.getElementById('st-name-log').value.trim();

  br.statsConfig = {
    ...br.statsConfig,
    panelTitle: title || DEFAULT_STATS_CONFIG.panelTitle,
    labels: {
      economy: eco || DEFAULT_STATS_CONFIG.labels.economy,
      stability: sta || DEFAULT_STATS_CONFIG.labels.stability,
      logistics: log || DEFAULT_STATS_CONFIG.labels.logistics
    }
  };

  closeStatsModal();
  updateStatsUI();
  persistWorkspace();
  showToast('Đã cập nhật cấu hình bảng chỉ số cho nhánh hiện tại.');
}

/* ============================================================================
   3. THANH THỜI GIAN, KHUNG NĂM & NÚT PHÁT (TIMELINE PLAYER — 1.4.4)
   ============================================================================ */
function toggleTimelinePlay() {
  if (timelinePlayTimer) {
    stopTimelinePlay();
    return;
  }

  const br = getActiveBranch();
  if (br.currentYear >= br.timelineRange.max) {
    setYear(br.timelineRange.min, true);
  }

  const speedEl = document.getElementById('play-speed-select');
  const yearsPerSec = Math.max(1, parseInt(speedEl ? speedEl.value : '3', 10) || 3);
  const intervalMs = Math.round(1000 / yearsPerSec);

  const btn = document.getElementById('btn-play-timeline');
  if (btn) {
    btn.textContent = '⏸ Dừng';
    btn.classList.add('playing');
  }

  timelinePlayTimer = setInterval(() => {
    const activeBr = getActiveBranch();
    if (activeBr.currentYear >= activeBr.timelineRange.max) {
      stopTimelinePlay();
      persistWorkspace();
      showToast(`Đã chạy hết khung thời gian tới năm ${formatYear(activeBr.timelineRange.max)}.`);
      return;
    }
    setYear(activeBr.currentYear + 1, true);
  }, intervalMs);
}

function stopTimelinePlay() {
  if (timelinePlayTimer) {
    clearInterval(timelinePlayTimer);
    timelinePlayTimer = null;
  }
  const btn = document.getElementById('btn-play-timeline');
  if (btn) {
    btn.textContent = '▶ Phát';
    btn.classList.remove('playing');
  }
}

function onPlaySpeedChange() {
  if (timelinePlayTimer) {
    stopTimelinePlay();
    toggleTimelinePlay();
  }
}

function toggleStageInputBox(forceOpen = null) {
  const drawer = document.getElementById('stage-input-drawer');
  const btn = document.getElementById('btn-toggle-stage-box');
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !drawer.classList.contains('open');
  drawer.classList.toggle('open', shouldOpen);
  btn.classList.toggle('active', shouldOpen);

  if (shouldOpen) {
    const br = getActiveBranch();
    document.getElementById('stage-label-input').value = br.timelineRange.label || '';
    document.getElementById('stage-start-input').value = br.timelineRange.min;
    document.getElementById('stage-end-input').value = br.timelineRange.max;
    document.getElementById('stage-start-input').focus();
  }
}

function applyCustomStageRange() {
  stopTimelinePlay();
  const br = getActiveBranch();
  let startY = parseInt(document.getElementById('stage-start-input').value, 10);
  let endY = parseInt(document.getElementById('stage-end-input').value, 10);

  if (isNaN(startY) || isNaN(endY)) {
    showToast('Vui lòng nhập năm bắt đầu và năm kết thúc hợp lệ.');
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
  showToast(`Đã đặt thanh trượt theo "${customLabel}" (${formatYearRange(startY, endY)}).`);
}

function resetFullStageRange() {
  stopTimelinePlay();
  const br = getActiveBranch();
  br.timelineRange = {
    min: DEFAULT_TIMELINE_MIN,
    max: DEFAULT_TIMELINE_MAX,
    label: 'Toàn khung (1802–1865)'
  };
  document.getElementById('stage-label-input').value = br.timelineRange.label;
  document.getElementById('stage-start-input').value = br.timelineRange.min;
  document.getElementById('stage-end-input').value = br.timelineRange.max;

  const clampedYear = Math.min(DEFAULT_TIMELINE_MAX, Math.max(DEFAULT_TIMELINE_MIN, br.currentYear));
  syncTimelineRangeControls();
  setYear(clampedYear, false);
  showToast('Đã khôi phục khung thanh thời gian mặc định (1802–1865).');
}

function syncTimelineRangeControls() {
  const br = getActiveBranch();
  const { min, max } = br.timelineRange;
  const slider = document.getElementById('year-slider');
  slider.min = min;
  slider.max = max;

  const clamped = Math.min(max, Math.max(min, br.currentYear));
  br.currentYear = clamped;
  slider.value = clamped;

  document.getElementById('timeline-range-badge').textContent = `Khung: ${formatYearRange(min, max)}`;

  // Đồng bộ nút mốc nhanh từ các phân kỳ giai đoạn + biến cố nổi bật trong khung năm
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

  document.getElementById('milestones-bar').innerHTML = milestonesToRender
    .map(m => `<button class="milestone-btn" onclick="setYear(${m.y})">${escapeHtml(m.t)}</button>`)
    .join('');

  renderPhaseRibbon();
  renderTimelineEventTicks();
}

function updateCleanViewBanner() {
  const titleEl = document.getElementById('atlas-clean-title');
  const subEl = document.getElementById('atlas-clean-sub');
  if (!titleEl || !subEl) return;

  const br = getActiveBranch();
  const phase = getPhaseForYear(br, br.currentYear);
  const cfg = br.statsConfig || DEFAULT_STATS_CONFIG;
  titleEl.textContent = `${(cfg.panelTitle || 'BIÊN NIÊN ĐỊA ĐỒ').toUpperCase()} — NĂM ${formatYear(br.currentYear)}`;
  subEl.textContent = `Nhánh: ${br.name} • ${phase ? phase.name : br.timelineRange.label}`;
}

function setYear(year, skipSave = false) {
  const br = getActiveBranch();
  const { min, max } = br.timelineRange;
  const parsed = parseInt(year, 10);
  const clampedYear = Math.min(max, Math.max(min, isNaN(parsed) ? br.currentYear : parsed));
  br.currentYear = clampedYear;

  const slider = document.getElementById('year-slider');
  slider.min = min;
  slider.max = max;
  slider.value = clampedYear;

  const yearText = formatYear(clampedYear);
  document.getElementById('year-num').textContent = yearText;
  document.getElementById('stat-year-badge').textContent = yearText;

  updateStatsUI();
  renderPhaseRibbon();
  renderTimelineEventTicks();
  renderBaseMapData();
  renderCustomLayersPanel();
  renderChronicle();
  updateCleanViewBanner();

  if (!skipSave) persistWorkspace();
}

/* ============================================================================
   4. BẢNG SO SÁNH ĐA NHÁNH SONG SONG (BRANCH DIFF — BẢN 1.4.4)
   ============================================================================ */
function openBranchDiffModal() {
  closeAllHeaderMenus();
  stopTimelinePlay();

  const branches = Object.values(workspace.branches || {});
  const selA = document.getElementById('diff-branch-a');
  const selB = document.getElementById('diff-branch-b');
  const yearInput = document.getElementById('diff-year-input');
  const activeBr = getActiveBranch();

  const optionsHtml = branches
    .map(b => `<option value="${b.id}">${escapeHtml(b.name)}${b.isAlt ? ' (Phản thực)' : ''}</option>`)
    .join('');

  selA.innerHTML = optionsHtml;
  selB.innerHTML = optionsHtml;

  const rootId = workspace.branches['branch-root'] ? 'branch-root' : branches[0].id;
  selA.value = rootId;
  selB.value = activeBr.id !== rootId
    ? activeBr.id
    : (branches.find(b => b.id !== rootId)?.id || rootId);

  yearInput.value = activeBr.currentYear;
  renderBranchDiffContent();
  document.getElementById('diff-modal-backdrop').classList.add('open');
}

function closeBranchDiffModal() {
  const modal = document.getElementById('diff-modal-backdrop');
  if (modal) modal.classList.remove('open');
}

function renderBranchDiffContent() {
  const bodyEl = document.getElementById('diff-comparison-body');
  if (!bodyEl) return;

  const idA = document.getElementById('diff-branch-a').value;
  const idB = document.getElementById('diff-branch-b').value;
  const brA = workspace.branches[idA];
  const brB = workspace.branches[idB];
  if (!brA || !brB) return;

  const targetYear = parseInt(document.getElementById('diff-year-input').value, 10) || brB.currentYear;
  const stA = computeStatsAtYear(brA, targetYear);
  const stB = computeStatsAtYear(brB, targetYear);
  const labels = brA.statsConfig?.labels || DEFAULT_STATS_CONFIG.labels;

  const minY = Math.min(brA.timelineRange.min, brB.timelineRange.min, targetYear - 5);
  const maxY = Math.max(brA.timelineRange.max, brB.timelineRange.max, targetYear + 5);
  const W = 610;
  const H = 96;
  const padX = 10;
  const padY = 8;
  const mapX = y => padX + ((y - minY) / Math.max(1, maxY - minY)) * (W - padX * 2);
  const mapY = v => padY + ((100 - v) / 100) * (H - padY * 2);

  const years = [];
  for (let i = 0; i <= 26; i++) {
    years.push(Math.round(minY + ((maxY - minY) * i) / 26));
  }
  if (!years.includes(targetYear)) years.push(targetYear);
  years.sort((a, b) => a - b);

  const avgA = years.map(y => {
    const s = computeStatsAtYear(brA, y);
    const avg = (s.economy + s.stability + s.logistics) / 3;
    return `${mapX(y).toFixed(1)},${mapY(avg).toFixed(1)}`;
  });
  const avgB = years.map(y => {
    const s = computeStatsAtYear(brB, y);
    const avg = (s.economy + s.stability + s.logistics) / 3;
    return `${mapX(y).toFixed(1)},${mapY(avg).toFixed(1)}`;
  });

  const curX = mapX(targetYear).toFixed(1);
  const sameWarning = idA === idB
    ? '<p class="modal-hint" style="color:var(--crimson); margin-bottom:8px;">Hiện mới chọn cùng 1 nhánh. Bạn hãy tạo hoặc nhân bản thêm nhánh thứ hai trong menu Nhánh để đối chiếu rẽ nhánh rõ nhất.</p>'
    : '';

  const metrics = [
    { key: 'economy', label: labels.economy, a: stA.economy, b: stB.economy, color: '#9A7738' },
    { key: 'stability', label: labels.stability, a: stA.stability, b: stB.stability, color: '#4E6B52' },
    { key: 'logistics', label: labels.logistics, a: stA.logistics, b: stB.logistics, color: '#2A4D69' }
  ];

  const metricsHtml = metrics.map(m => {
    const diff = m.b - m.a;
    const chipCls = diff > 0 ? 'pos' : (diff < 0 ? 'neg' : 'zero');
    const chipTxt = diff > 0 ? `+${diff}` : (diff < 0 ? `${diff}` : 'Bằng nhau');
    return `
      <div class="diff-metric-card">
        <div class="diff-metric-head">
          <span>${escapeHtml(m.label)}</span>
          <span class="diff-delta-chip ${chipCls}">B so A: ${chipTxt}</span>
        </div>
        <div class="diff-bar-line"><span>Nhánh A</span><strong>${m.a}/100</strong></div>
        <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${m.a}%; background:${m.color};"></div></div>
        <div class="diff-bar-line"><span>Nhánh B</span><strong>${m.b}/100</strong></div>
        <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${m.b}%; background:var(--crimson);"></div></div>
      </div>
    `;
  }).join('');

  const evA = (brA.chronicleEvents || []).filter(e => e.year <= targetYear).sort((x, y) => y.year - x.year).slice(0, 5);
  const evB = (brB.chronicleEvents || []).filter(e => e.year <= targetYear).sort((x, y) => y.year - x.year).slice(0, 5);

  const renderEvCol = (br, list, titlePrefix) => `
    <div class="diff-ev-col">
      <h4>${titlePrefix}: ${escapeHtml(br.name)}</h4>
      ${list.length === 0
        ? '<div class="diff-ev-item"><em>Chưa có sự kiện nào tới mốc năm này.</em></div>'
        : list.map(e => `<div class="diff-ev-item"><strong>${formatYear(e.year)}</strong>${e.isAlt ? ' ★' : ''}: ${escapeHtml(e.title)}</div>`).join('')}
    </div>
  `;

  bodyEl.innerHTML = `
    ${sameWarning}
    <div class="diff-spark-box">
      <div class="diff-legend-row">
        <span><strong>Quỹ đạo Tổng lực trung bình (${formatYearRange(minY, maxY)})</strong></span>
        <span>
          <span style="color:#2A4D69; font-weight:700;">━━ A: ${escapeHtml(brA.name)}</span>
           | 
          <span style="color:#8F2D24; font-weight:700;">╌╌ B: ${escapeHtml(brB.name)}</span>
        </span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:94px; display:block;">
        <line x1="${padX}" y1="${mapY(50).toFixed(1)}" x2="${W - padX}" y2="${mapY(50).toFixed(1)}" stroke="#D6C7A3" stroke-width="0.8" stroke-dasharray="3 3"/>
        <polyline fill="none" stroke="#2A4D69" stroke-width="2" points="${avgA.join(' ')}" />
        <polyline fill="none" stroke="#8F2D24" stroke-width="2" stroke-dasharray="5 3" points="${avgB.join(' ')}" />
        <line x1="${curX}" y1="4" x2="${curX}" y2="${H - 4}" stroke="#9A7738" stroke-width="1.2" stroke-dasharray="2 2"/>
      </svg>
    </div>

    <div class="diff-grid">${metricsHtml}</div>

    <div class="diff-events-cols">
      ${renderEvCol(brA, evA, 'Nhánh A')}
      ${renderEvCol(brB, evB, 'Nhánh B')}
    </div>
  `;
}