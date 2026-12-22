/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MODULES: BRANCH-DIFF.JS
   Đối chiếu Đa nhánh Song song (đọc lười trực tiếp từ IndexedDB v3)
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import { computeStatsAtYear, stopTimelinePlay } from './timeline.js';

const FALLBACK_LABELS = {
  economy: 'Ngân khố & Vật lực',
  stability: 'Ổn định Nội trị',
  logistics: 'Hậu cần & Hàng hải'
};

const formatYearRange = (a, b) => `${formatYear(a)}–${formatYear(b)}`;

async function loadBranchForDiff(id) {
  const active = store.get('activeBranch');
  if (active && active.id === id) return active;
  return await dbAPI.getBranchPayload(id);
}

export async function openBranchDiffModal() {
  store.emit('ui:closeMenus');
  stopTimelinePlay();

  const activeBr = store.get('activeBranch');
  const metaList = await dbAPI.getAllBranchesMeta();
  if (!activeBr || metaList.length === 0) return;

  const selA = document.getElementById('diff-branch-a');
  const selB = document.getElementById('diff-branch-b');
  const yearInput = document.getElementById('diff-year-input');
  if (!selA || !selB || !yearInput) return;

  const optionsHtml = metaList
    .map(m => `<option value="${m.id}">${escapeHtml(m.name)}${m.parentBranchId ? ' (Rẽ nhánh)' : ''}</option>`)
    .join('');

  selA.innerHTML = optionsHtml;
  selB.innerHTML = optionsHtml;

  const rootMeta = metaList.find(m => m.id === 'branch-root') || metaList[0];
  selA.value = rootMeta.id;
  selB.value = activeBr.id !== rootMeta.id
    ? activeBr.id
    : (metaList.find(m => m.id !== rootMeta.id)?.id || rootMeta.id);

  yearInput.value = activeBr.currentYear;
  await renderBranchDiffContent();
  document.getElementById('diff-modal-backdrop')?.classList.add('open');
}

export function closeBranchDiffModal() {
  document.getElementById('diff-modal-backdrop')?.classList.remove('open');
}

export async function renderBranchDiffContent() {
  const bodyEl = document.getElementById('diff-comparison-body');
  if (!bodyEl) return;

  const idA = document.getElementById('diff-branch-a')?.value;
  const idB = document.getElementById('diff-branch-b')?.value;
  if (!idA || !idB) return;

  const [brA, brB] = await Promise.all([loadBranchForDiff(idA), loadBranchForDiff(idB)]);
  if (!brA || !brB) return;

  const targetYear = parseInt(document.getElementById('diff-year-input').value, 10) || brB.currentYear;
  const stA = computeStatsAtYear(brA, targetYear);
  const stB = computeStatsAtYear(brB, targetYear);
  const labels = brA.statsConfig?.labels || store.get('presets')?.statsConfig?.labels || FALLBACK_LABELS;

  const rangeA = brA.timelineRange || { min: 1802, max: 1865 };
  const rangeB = brB.timelineRange || { min: 1802, max: 1865 };
  const minY = Math.min(rangeA.min, rangeB.min, targetYear - 5);
  const maxY = Math.max(rangeA.max, rangeB.max, targetYear + 5);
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