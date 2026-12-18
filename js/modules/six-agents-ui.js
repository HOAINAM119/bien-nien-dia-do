/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — MODULE: SIX-AGENTS-UI.JS (CHẶNG 4C.1)
   Giao diện Hội đồng 6 Tác nhân Phân hệ & Cờ Căng thẳng Hệ thống trên bản đồ
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import { AGENT_META, evaluateSixAgents, buildSixAgentsPromptBlock } from '../core/six-agents.js';

let panelEl = null;
let isCollapsed = false;
let expandedAgentId = null;

function injectSixAgentsStyles() {
  if (document.getElementById('six-agents-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'six-agents-ui-styles';
  style.textContent = `
    #six-agents-hud {
      position: absolute; top: 92px; right: 10px; z-index: 620;
      width: 248px; max-height: calc(100% - 265px);
      display: flex; flex-direction: column;
      background: rgba(255, 253, 247, 0.94);
      border: 1px solid #C5AF82; border-radius: 7px;
      box-shadow: 0 4px 16px rgba(43, 33, 24, 0.14);
      color: #2B2118;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      overflow: hidden;
    }
    #six-agents-hud.collapsed { width: auto; max-height: none; }
    .sa-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 7px 10px; background: linear-gradient(180deg, #F8F1E1 0%, #EFE3C8 100%);
      border-bottom: 1px solid #D9C8A2; cursor: pointer; user-select: none;
    }
    #six-agents-hud.collapsed .sa-head { border-bottom: none; }
    .sa-title {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 12.5px; font-weight: 700; display: flex; align-items: center; gap: 5px;
    }
    .sa-badge {
      font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700;
      padding: 1px 5px; border-radius: 99px; background: #8F2D24; color: #FFF;
    }
    .sa-badge.ok { background: #4F7D5B; }
    .sa-toggle {
      font-size: 10px; color: #5C4B3B; border: 1px solid #C5AF82;
      background: #FFFDF7; border-radius: 4px; padding: 1px 5px;
    }
    .sa-body {
      padding: 8px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;
    }
    #six-agents-hud.collapsed .sa-body { display: none; }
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

/* Dọn tự động nhãn trạng thái cũ "Nền sạch chờ Lưới Tiểu vùng 4B" ở cột trái */
function refreshLegacyStatusLabel() {
  const candidates = document.querySelectorAll('div, span, p');
  candidates.forEach(el => {
    if (el.children.length === 0 && el.textContent && el.textContent.includes('Nền sạch chờ Lưới Tiểu vùng 4B')) {
      el.textContent = el.textContent.replace('Nền sạch chờ Lưới Tiểu vùng 4B', 'Bản đồ Lai 2 tầng • 6 Tác nhân');
    }
  });
}

function mountPanelIfNeeded() {
  if (panelEl && document.body.contains(panelEl)) return panelEl;
  const host = document.getElementById('map') || document.body;

  panelEl = document.createElement('div');
  panelEl.id = 'six-agents-hud';
  host.appendChild(panelEl);

  if (window.L?.DomEvent) {
    window.L.DomEvent.disableClickPropagation(panelEl);
    window.L.DomEvent.disableScrollPropagation(panelEl);
  }
  return panelEl;
}

export function renderSixAgentsHUD() {
  const br = store.get('activeBranch');
  if (!br) return;

  refreshLegacyStatusLabel();
  const container = mountPanelIfNeeded();
  const snap = evaluateSixAgents(br, br.currentYear);
  if (!snap) return;

  container.classList.toggle('collapsed', isCollapsed);

  const tensionCount = snap.tensions.length;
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
    <div class="sa-head" id="sa-head-toggle">
      <div class="sa-title">
        <span>◈ 6 Tác nhân</span>
        ${badgeHtml}
      </div>
      <span class="sa-toggle">${isCollapsed ? 'Mở' : 'Thu gọn'}</span>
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

  container.querySelector('#sa-head-toggle')?.addEventListener('click', () => {
    isCollapsed = !isCollapsed;
    renderSixAgentsHUD();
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
}