/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — MODULE: SIX-AGENTS-UI.JS (CHẶNG 6B.2)
   Điều phối Hộp Nút Ngăn kéo gọn trên thanh công cụ bản đồ (không đè bản đồ)
   & Giao diện Hội đồng 6 Tác nhân Phân hệ
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import { AGENT_META, evaluateSixAgents, buildSixAgentsPromptBlock } from '../core/six-agents.js';

let panelEl = null;
let isAgentsOpen = false;
let expandedAgentId = null;

function injectSixAgentsStyles() {
  if (document.getElementById('six-agents-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'six-agents-ui-styles';
  style.textContent = `
    /* Mặc định đóng gọn bảng Hiện trạng bên trái để bản đồ thoáng rộng, mở bằng nút 📊 Hiện trạng */
    .stats-overlay {
      display: none !important;
    }
    .stats-overlay.is-open {
      display: block !important;
    }

    /* Hộp nút ngăn kéo tích hợp gọn gàng trên bản đồ */
    .map-dock-bar .dock-badge {
      display: inline-block;
      margin-left: 3px;
      padding: 0 5px;
      border-radius: 99px;
      font-size: 9.5px;
      font-weight: 700;
      background: #8F2D24;
      color: #FFF;
      vertical-align: middle;
    }
    .mesh-legend-slot {
      padding: 8px 10px 6px;
      border-bottom: 1px dashed #D8C7A2;
      background: rgba(248, 241, 225, 0.55);
      font-size: 11px;
    }
    .mesh-legend-slot .mesh-legend-head {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 5px; padding-bottom: 4px; border-bottom: 1px solid #E2D5B8;
    }
    .mesh-legend-slot .mesh-legend-title {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-weight: 700; font-size: 12px;
    }

    /* Ngăn kéo 6 Tác nhân (mặc định ẩn, mở ra đúng vị trí ngăn kéo góc phải) */
    #six-agents-hud {
      position: absolute; top: 96px; right: 14px; z-index: 640;
      width: 268px; max-height: calc(100% - 120px);
      display: none; flex-direction: column;
      background: rgba(255, 253, 247, 0.96);
      border: 1px solid #C5AF82; border-radius: 8px;
      box-shadow: 0 8px 24px rgba(43, 33, 24, 0.18);
      color: #2B2118;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      overflow: hidden;
    }
    #six-agents-hud.is-open {
      display: flex;
    }
    .sa-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; background: linear-gradient(180deg, #F8F1E1 0%, #EFE3C8 100%);
      border-bottom: 1px solid #D9C8A2; user-select: none;
    }
    .sa-title {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 6px;
    }
    .sa-badge {
      font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700;
      padding: 1px 6px; border-radius: 99px; background: #8F2D24; color: #FFF;
    }
    .sa-badge.ok { background: #4F7D5B; }
    .sa-close-btn {
      font-size: 12px; color: #5C4B3B; border: 1px solid #C5AF82; cursor: pointer;
      background: #FFFDF7; border-radius: 4px; padding: 1px 6px; line-height: 1.2;
    }
    .sa-close-btn:hover { background: #EAD9B7; }
    .sa-body {
      padding: 8px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;
    }
    .sa-row {
      padding: 5px 6px; border-radius: 5px; border: 1px solid transparent;
      background: rgba(245, 236, 215, 0.45); cursor: pointer; transition: background 0.15s;
    }
    .sa-row:hover { background: rgba(235, 221, 190, 0.72); border-color: #D1BE96; }
    .sa-row.active { background: #FAF3E3; border-color: #B59E72; }
    .sa-row-top {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 11px; margin-bottom: 3px;
    }
    .sa-name { display: flex; align-items: center; gap: 5px; font-weight: 600; }
    .sa-layer {
      font-size: 9px; font-weight: 700; padding: 0.5px 4px; border-radius: 3px;
      background: #E8DBC0; color: #4A3B2C;
    }
    .sa-val { font-variant-numeric: tabular-nums; font-weight: 700; font-size: 11px; }
    .sa-delta { font-size: 10px; font-weight: 600; margin-left: 3px; }
    .sa-delta.pos { color: #2E6B40; }
    .sa-delta.neg { color: #9C2F24; }
    .sa-delta.neu { color: #7A6B58; }
    .sa-track {
      width: 100%; height: 5px; border-radius: 99px; background: #E4D7BC; overflow: hidden;
    }
    .sa-fill { height: 100%; border-radius: 99px; transition: width 0.25s ease; }
    .sa-detail {
      margin-top: 5px; padding-top: 5px; border-top: 1px dashed #D6C49E;
      font-size: 10.5px; line-height: 1.42; color: #4A3B2C;
    }
    .sa-pressure { font-weight: 600; color: #6E3B20; margin-bottom: 2px; }
    .sa-tensions {
      margin-top: 2px; padding-top: 6px; border-top: 1px solid #E2D5B8;
      display: flex; flex-direction: column; gap: 4px;
    }
    .sa-tension-chip {
      font-size: 10.5px; line-height: 1.35; padding: 4px 6px; border-radius: 4px;
      border-left: 3px solid #B87324; background: #FDF3E2; color: #5C3A12;
    }
    .sa-tension-chip.critical {
      border-left-color: #8F2D24; background: #FBE9E7; color: #6B1D16;
    }
    .sa-foot {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      margin-top: 2px; padding-top: 6px; border-top: 1px solid #E2D5B8;
      font-size: 10px; color: #6E5D48;
    }
    .sa-copy-btn {
      font-size: 10px; padding: 2px 6px; border-radius: 4px; cursor: pointer;
      border: 1px solid #B59E72; background: #F5ECD7; color: #3D2E1E; font-weight: 600;
    }
    .sa-copy-btn:hover { background: #EAD9B7; }
  `;
  document.head.appendChild(style);
}

function mountPanelIfNeeded() {
  if (panelEl && document.body.contains(panelEl)) return panelEl;
  const host = document.getElementById('map-view') || document.getElementById('map') || document.body;

  panelEl = document.createElement('div');
  panelEl.id = 'six-agents-hud';
  host.appendChild(panelEl);

  if (window.L?.DomEvent) {
    window.L.DomEvent.disableClickPropagation(panelEl);
    window.L.DomEvent.disableScrollPropagation(panelEl);
  }
  return panelEl;
}

function syncDockButtonsUI() {
  const statsOpen = Boolean(document.getElementById('stats-overlay-panel')?.classList.contains('is-open'));
  const layersOpen = Boolean(document.getElementById('custom-layers-panel')?.classList.contains('open'));
  const rulerOpen = Boolean(store.get('isMeasuringLogistics'));

  document.getElementById('btn-dock-stats')?.classList.toggle('active', statsOpen);
  document.getElementById('btn-dock-agents')?.classList.toggle('active', isAgentsOpen);
  document.getElementById('btn-custom-layers')?.classList.toggle('active', layersOpen);
  document.getElementById('btn-measure-logistics')?.classList.toggle('active', rulerOpen);
}

/* Điều phối mở/đóng từng ngăn kéo, đảm bảo các bảng bên phải KHÔNG BAO GIỜ đè nhau */
export function toggleMapDrawer(drawer, forceState = null) {
  if (drawer === 'stats') {
    const el = document.getElementById('stats-overlay-panel');
    if (!el) return;
    const next = typeof forceState === 'boolean' ? forceState : !el.classList.contains('is-open');
    el.classList.toggle('is-open', next);
    syncDockButtonsUI();
    return;
  }

  if (drawer === 'agents') {
    const next = typeof forceState === 'boolean' ? forceState : !isAgentsOpen;
    if (next) {
      window.toggleCustomLayersPanel?.(false);
      if (store.get('isMeasuringLogistics')) window.toggleLogisticsRuler?.(false);
    }
    isAgentsOpen = next;
    renderSixAgentsHUD();
    syncDockButtonsUI();
    return;
  }

  if (drawer === 'layers') {
    const panel = document.getElementById('custom-layers-panel');
    const currentlyOpen = Boolean(panel?.classList.contains('open'));
    const next = typeof forceState === 'boolean' ? forceState : !currentlyOpen;
    if (next) {
      isAgentsOpen = false;
      panelEl?.classList.remove('is-open');
      if (store.get('isMeasuringLogistics')) window.toggleLogisticsRuler?.(false);
    }
    window.toggleCustomLayersPanel?.(next);
    syncDockButtonsUI();
    return;
  }

  if (drawer === 'ruler') {
    const currentlyOpen = Boolean(store.get('isMeasuringLogistics'));
    const next = typeof forceState === 'boolean' ? forceState : !currentlyOpen;
    if (next) {
      isAgentsOpen = false;
      panelEl?.classList.remove('is-open');
      window.toggleCustomLayersPanel?.(false);
    }
    window.toggleLogisticsRuler?.(next);
    syncDockButtonsUI();
  }
}

export function renderSixAgentsHUD() {
  const br = store.get('activeBranch');
  if (!br) return;

  const container = mountPanelIfNeeded();
  const snap = evaluateSixAgents(br, br.currentYear);
  if (!snap) return;

  container.classList.toggle('is-open', isAgentsOpen);

  /* Cập nhật huy hiệu cảnh báo ngay trên nút ◈ 6 Tác nhân ở thanh công cụ */
  const tensionCount = snap.tensions.length;
  const dockBadge = document.getElementById('dock-agents-badge');
  if (dockBadge) {
    dockBadge.textContent = String(tensionCount);
    dockBadge.style.display = tensionCount > 0 ? 'inline-block' : 'none';
  }

  const badgeHtml = tensionCount > 0
    ? `<span class="sa-badge" title="Số cờ căng thẳng hệ thống">${tensionCount} cảnh báo</span>`
    : `<span class="sa-badge ok">Ổn định</span>`;

  const rowsHtml = AGENT_META.map(a => {
    const val = Math.round(snap.vector[a.id]);
    const rep = snap.reports[a.id];
    const deltaCls = rep.delta > 0.2 ? 'pos' : rep.delta < -0.2 ? 'neg' : 'neu';
    const deltaStr = rep.delta > 0.2 ? `+${rep.delta}` : rep.delta < -0.2 ? `${rep.delta}` : '•';
    const isOpen = expandedAgentId === a.id;

    return `
      <div class="sa-row ${isOpen ? 'active' : ''}" data-agent="${a.id}">
        <div class="sa-row-top">
          <span class="sa-name">
            <span class="sa-layer">${a.layer}</span>
            <span>${escapeHtml(a.short)}</span>
          </span>
          <span class="sa-val">
            ${val}<span style="font-weight:400;color:#7A6B58">/100</span>
            <span class="sa-delta ${deltaCls}">${deltaStr}</span>
          </span>
        </div>
        <div class="sa-track">
          <div class="sa-fill" style="width:${val}%;background:${a.color};"></div>
        </div>
        ${isOpen ? `
          <div class="sa-detail">
            <div class="sa-pressure">⇄ ${escapeHtml(rep.pressure)}</div>
            <div>${escapeHtml(rep.summary)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  const tensionsHtml = tensionCount > 0
    ? `<div class="sa-tensions">
        ${snap.tensions.map(t => `
          <div class="sa-tension-chip ${t.severity}">
            <strong>${escapeHtml(t.title)}:</strong> ${escapeHtml(t.detail)}
          </div>
        `).join('')}
      </div>`
    : '';

  container.innerHTML = `
    <div class="sa-head">
      <div class="sa-title">
        <span>◈ Hội đồng 6 Tác nhân</span>
        ${badgeHtml}
      </div>
      <button type="button" class="sa-close-btn" id="sa-close-btn" title="Đóng">✕</button>
    </div>
    <div class="sa-body">
      <div style="font-size:10px;color:#6E5D48;display:flex;justify-content:space-between;">
        <span>Khung 4 Tầng • ${escapeHtml(formatYear(snap.year))}</span>
        <span>${snap.borderMetrics.graphNodes} nút địa lý</span>
      </div>
      ${rowsHtml}
      ${tensionsHtml}
      <div class="sa-foot">
        <span>Bấm từng trục xem lực kéo</span>
        <button type="button" class="sa-copy-btn" id="sa-copy-ctx">Chép ngữ cảnh</button>
      </div>
    </div>
  `;

  container.querySelector('#sa-close-btn')?.addEventListener('click', () => {
    toggleMapDrawer('agents', false);
  });

  container.querySelectorAll('.sa-row').forEach(row => {
    row.addEventListener('click', () => {
      const id = row.getAttribute('data-agent');
      expandedAgentId = expandedAgentId === id ? null : id;
      renderSixAgentsHUD();
    });
  });

  container.querySelector('#sa-copy-ctx')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const txt = buildSixAgentsPromptBlock(br, br.currentYear);
    try {
      await navigator.clipboard.writeText(txt);
      store.emit('ui:toast', 'Đã chép khối ngữ cảnh Hội đồng 6 Tác nhân vào bộ nhớ tạm.');
    } catch {
      console.log(txt);
      store.emit('ui:toast', 'Đã in khối ngữ cảnh 6 Tác nhân ra Console.');
    }
  });
}

export function initSixAgentsUI() {
  injectSixAgentsStyles();
  store.on('year:changed', () => renderSixAgentsHUD());
  store.on('branch:changed', () => renderSixAgentsHUD());
  store.on('branch:loaded', () => {
    renderSixAgentsHUD();
    syncDockButtonsUI();
  });

  Object.assign(window, { toggleMapDrawer });
}