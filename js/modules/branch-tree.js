/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5b — MODULES: BRANCH-TREE.JS
   Sơ đồ Cây Rẽ Nhánh trực quan (SVG kéo thả, thu phóng & chỉnh phả hệ cha-con)
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import {
  switchBranch,
  openForkBranchModal,
  openRenameBranchModal,
  deleteBranch,
  reparentBranch,
  closeAllHeaderMenus
} from './branches.js';

const NODE_W = 220;
const NODE_H = 82;
const GAP_X = 96;
const GAP_Y = 30;
const PAD = 48;

let cachedBranches = [];
let selectedBranchId = null;
let viewState = { scale: 1, tx: 0, ty: 0 };
let dragState = { active: false, moved: false, startX: 0, startY: 0, origTx: 0, origTy: 0 };

const truncateText = (str, max = 25) => {
  const s = String(str || '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/* ---------------- KHỞI TẠO UI & GẮN NÚT VÀO MENU ĐA NHÁNH ---------------- */
export function initBranchTree() {
  mountBranchTreeModal();
  injectTreeMenuButton();

  store.on('branches:changed', () => {
    if (isTreeModalOpen()) renderBranchTreeModal();
  });
  store.on('branch:loaded', () => {
    if (isTreeModalOpen()) renderBranchTreeModal();
  });
}

function isTreeModalOpen() {
  return document.getElementById('branch-tree-modal-backdrop')?.classList.contains('open');
}

function injectTreeMenuButton() {
  const dropdown = document.getElementById('branch-dropdown');
  const listEl = document.getElementById('branch-list');
  if (!dropdown || !listEl || document.getElementById('btn-open-branch-tree')) return;

  const wrap = document.createElement('div');
  wrap.className = 'bt-menu-trigger-wrap';
  wrap.innerHTML = `
    <button id="btn-open-branch-tree" class="bt-menu-trigger-btn" type="button" onclick="openBranchTreeModal()">
      <span>✦ Sơ đồ Cây Rẽ Nhánh</span>
      <span class="bt-badge-new">1.5b</span>
    </button>
  `;
  dropdown.insertBefore(wrap, listEl);
}

function mountBranchTreeModal() {
  if (document.getElementById('branch-tree-modal-backdrop')) return;
  const root = document.getElementById('modals-root') || document.body;

  const backdrop = document.createElement('div');
  backdrop.id = 'branch-tree-modal-backdrop';
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card bt-modal-card" role="dialog" aria-modal="true" aria-labelledby="bt-modal-title">
      <div class="modal-header bt-modal-header">
        <div>
          <h3 id="bt-modal-title">Sơ Đồ Cây Rẽ Nhánh Lịch Sử</h3>
          <div class="bt-header-sub">Kéo nền để di chuyển • Cuộn chuột để thu phóng • Bấm nút nhánh để xem chi tiết & chỉnh phả hệ</div>
        </div>
        <div class="bt-header-tools">
          <button type="button" class="mini-btn" data-bt-zoom="out" title="Thu nhỏ">−</button>
          <button type="button" class="mini-btn" data-bt-zoom="reset" title="Đặt lại khung nhìn">100%</button>
          <button type="button" class="mini-btn" data-bt-zoom="in" title="Phóng to">+</button>
          <button type="button" class="mini-btn" onclick="openCreateBranchModal('clone')">+ Rẽ từ nhánh mở</button>
          <button type="button" class="modal-close" onclick="closeBranchTreeModal()" aria-label="Đóng">×</button>
        </div>
      </div>

      <div class="bt-workspace">
        <div class="bt-canvas-wrap" id="bt-canvas-wrap">
          <svg id="bt-svg" class="bt-svg" xmlns="http://www.w3.org/2000/svg"></svg>
          <div class="bt-legend">
            <span><i class="bt-dot bt-dot-main"></i> Dòng gốc</span>
            <span><i class="bt-dot bt-dot-alt"></i> Nhánh phản thực</span>
            <span><i class="bt-dot bt-dot-active"></i> Đang mở</span>
          </div>
        </div>

        <aside class="bt-inspector" id="bt-inspector"></aside>
      </div>
    </div>
  `;

  root.appendChild(backdrop);
  bindTreeInteractions(backdrop);
}

function bindTreeInteractions(backdrop) {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeBranchTreeModal();
  });

  backdrop.querySelectorAll('[data-bt-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.btZoom;
      if (action === 'in') viewState.scale = Math.min(2, +(viewState.scale + 0.15).toFixed(2));
      else if (action === 'out') viewState.scale = Math.max(0.45, +(viewState.scale - 0.15).toFixed(2));
      else viewState = { scale: 1, tx: 0, ty: 0 };
      applySvgTransform();
    });
  });

  const canvasWrap = backdrop.querySelector('#bt-canvas-wrap');
  canvasWrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    viewState.scale = Math.min(2, Math.max(0.45, +(viewState.scale + delta).toFixed(2)));
    applySvgTransform();
  }, { passive: false });

  canvasWrap.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.target.closest('.bt-node')) return;
    dragState = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origTx: viewState.tx,
      origTy: viewState.ty
    };
    canvasWrap.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragState.active) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.moved = true;
    viewState.tx = dragState.origTx + dx;
    viewState.ty = dragState.origTy + dy;
    applySvgTransform();
  });

  window.addEventListener('mouseup', () => {
    if (!dragState.active) return;
    dragState.active = false;
    canvasWrap.classList.remove('dragging');
  });

  backdrop.querySelector('#bt-svg').addEventListener('click', (e) => {
    const nodeEl = e.target.closest('.bt-node');
    if (!nodeEl || dragState.moved) return;
    selectedBranchId = nodeEl.dataset.branchId;
    renderTreeSvg();
    renderInspector();
  });

  backdrop.querySelector('#bt-inspector').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-bt-action]');
    if (!btn || !selectedBranchId) return;
    const action = btn.dataset.btAction;

    if (action === 'open') {
      closeBranchTreeModal();
      await switchBranch(selectedBranchId);
    } else if (action === 'fork') {
      closeBranchTreeModal();
      await openForkBranchModal(selectedBranchId);
    } else if (action === 'rename') {
      closeBranchTreeModal();
      await openRenameBranchModal(selectedBranchId);
    } else if (action === 'diff') {
      closeBranchTreeModal();
      window.openBranchDiffModal?.();
    } else if (action === 'delete') {
      await deleteBranch(selectedBranchId);
      await renderBranchTreeModal();
    } else if (action === 'save-parent') {
      const parentVal = document.getElementById('bt-parent-select')?.value || '';
      const forkYearRaw = document.getElementById('bt-fork-year')?.value;
      const forkReason = document.getElementById('bt-fork-reason')?.value || '';
      const parsedYear = forkYearRaw !== '' ? Number(forkYearRaw) : null;
      const ok = await reparentBranch(selectedBranchId, parentVal || null, parsedYear, forkReason);
      if (ok) await renderBranchTreeModal();
    }
  });
}

function applySvgTransform() {
  const viewport = document.getElementById('bt-viewport');
  if (viewport) {
    viewport.setAttribute('transform', `translate(${viewState.tx}, ${viewState.ty}) scale(${viewState.scale})`);
  }
  const resetBtn = document.querySelector('[data-bt-zoom="reset"]');
  if (resetBtn) resetBtn.textContent = `${Math.round(viewState.scale * 100)}%`;
}

/* ---------------- MỞ / ĐÓNG & DỰNG CÂY PHẢ HỆ ---------------- */
export async function openBranchTreeModal() {
  closeAllHeaderMenus();
  store.emit('timeline:stopPlay');
  selectedBranchId = store.get('activeBranchId');
  viewState = { scale: 1, tx: 0, ty: 0 };

  document.getElementById('branch-tree-modal-backdrop')?.classList.add('open');
  await renderBranchTreeModal();
}

export function closeBranchTreeModal() {
  document.getElementById('branch-tree-modal-backdrop')?.classList.remove('open');
}

async function renderBranchTreeModal() {
  const metas = await dbAPI.getAllBranchesMeta();
  const payloads = await Promise.all(metas.map(m => dbAPI.getBranchPayload(m.id)));
  cachedBranches = payloads.filter(Boolean);

  if (!cachedBranches.some(b => b.id === selectedBranchId)) {
    selectedBranchId = store.get('activeBranchId') || cachedBranches[0]?.id || null;
  }

  renderTreeSvg();
  renderInspector();
}

function buildForestLayout(branches) {
  const nodeMap = new Map();
  branches.forEach(b => {
    nodeMap.set(b.id, { branch: b, children: [], depth: 0, row: 0, x: 0, y: 0 });
  });

  const roots = [];
  nodeMap.forEach(node => {
    const pid = node.branch.parentBranchId;
    if (pid && pid !== node.branch.id && nodeMap.has(pid)) {
      nodeMap.get(pid).children.push(node);
    } else {
      roots.push(node);
    }
  });

  const sortByTimeline = (a, b) => {
    const ay = a.branch.forkYear ?? a.branch.currentYear ?? 0;
    const by = b.branch.forkYear ?? b.branch.currentYear ?? 0;
    if (ay !== by) return ay - by;
    return (a.branch.name || '').localeCompare(b.branch.name || '', 'vi');
  };

  roots.sort((a, b) => {
    if (a.branch.id === 'branch-root') return -1;
    if (b.branch.id === 'branch-root') return 1;
    return sortByTimeline(a, b);
  });

  const visited = new Set();
  const nodes = [];
  const edges = [];
  let nextRow = 0;

  function placeNode(node, depth) {
    if (visited.has(node.branch.id)) return;
    visited.add(node.branch.id);
    node.depth = depth;
    node.children.sort(sortByTimeline);

    const validChildren = node.children.filter(ch => !visited.has(ch.branch.id));
    if (validChildren.length === 0) {
      node.row = nextRow++;
    } else {
      validChildren.forEach(ch => {
        placeNode(ch, depth + 1);
        edges.push({ parent: node, child: ch });
      });
      const firstRow = validChildren[0].row;
      const lastRow = validChildren[validChildren.length - 1].row;
      node.row = (firstRow + lastRow) / 2;
    }

    node.x = PAD + depth * (NODE_W + GAP_X);
    node.y = PAD + node.row * (NODE_H + GAP_Y);
    nodes.push(node);
  }

  roots.forEach((root, idx) => {
    if (idx > 0) nextRow += 0.45;
    placeNode(root, 0);
  });

  /* Phòng trường hợp có chu trình cũ trong dữ liệu nhập tay */
  nodeMap.forEach(node => {
    if (!visited.has(node.branch.id)) placeNode(node, 0);
  });

  return { nodes, edges };
}

function renderTreeSvg() {
  const svg = document.getElementById('bt-svg');
  if (!svg) return;

  const activeId = store.get('activeBranchId');
  const { nodes, edges } = buildForestLayout(cachedBranches);

  const edgeMarkup = edges.map(({ parent, child }) => {
    const px = parent.x + NODE_W;
    const py = parent.y + NODE_H / 2;
    const cx = child.x;
    const cy = child.y + NODE_H / 2;
    const midX = (px + cx) / 2;
    const midY = (py + cy) / 2;
    const isAltEdge = Boolean(child.branch.isAlt || child.branch.isCounterfactual);
    const labelText = child.branch.forkYear != null ? formatYear(child.branch.forkYear) : 'Rẽ nhánh';
    const pillW = Math.max(52, labelText.length * 7 + 16);

    return `
      <g class="bt-edge ${isAltEdge ? 'alt' : ''}">
        <path class="bt-edge-path" d="M ${px} ${py} C ${midX} ${py}, ${midX} ${cy}, ${cx} ${cy}" />
        <rect class="bt-fork-pill" x="${midX - pillW / 2}" y="${midY - 11}" width="${pillW}" height="22" rx="11" />
        <text class="bt-fork-text" x="${midX}" y="${midY + 4}" text-anchor="middle">${escapeHtml(labelText)}</text>
      </g>
    `;
  }).join('');

  const nodeMarkup = nodes.map(node => {
    const b = node.branch;
    const isActive = b.id === activeId;
    const isSelected = b.id === selectedBranchId;
    const isAlt = Boolean(b.isAlt || b.isCounterfactual);
    const evCount = b.chronicleEvents?.length || 0;
    const layerCount = (b.customLandmasses?.length || 0) + (b.customTerritories?.length || 0) + (b.customRoutes?.length || 0);
    const patchCount = b.mapPatches?.length || 0;

    return `
      <g class="bt-node ${isAlt ? 'alt' : 'main'} ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}"
         data-branch-id="${escapeHtml(b.id)}"
         transform="translate(${node.x}, ${node.y})">
        <title>${escapeHtml(b.name)}${b.desc ? ` — ${escapeHtml(b.desc)}` : ''}</title>
        <rect class="bt-node-rect" width="${NODE_W}" height="${NODE_H}" rx="8" />
        <rect class="bt-node-strip" x="0" y="0" width="6" height="${NODE_H}" rx="3" />
        <circle class="bt-node-dot" cx="22" cy="24" r="5" />
        <text class="bt-node-title" x="34" y="28">${escapeHtml(truncateText(b.name, 22))}</text>
        ${isActive ? `<rect class="bt-active-tag" x="${NODE_W - 62}" y="8" width="54" height="17" rx="8" /><text class="bt-active-tag-txt" x="${NODE_W - 35}" y="19.5" text-anchor="middle">Đang mở</text>` : ''}
        <text class="bt-node-meta" x="18" y="50">Năm ${escapeHtml(formatYear(b.currentYear ?? 1832))} • ${evCount} sự kiện</text>
        <text class="bt-node-sub" x="18" y="68">${layerCount} lớp vẽ${patchCount > 0 ? ` • ${patchCount} vá bản đồ` : ''}</text>
      </g>
    `;
  }).join('');

  svg.innerHTML = `
    <g id="bt-viewport" transform="translate(${viewState.tx}, ${viewState.ty}) scale(${viewState.scale})">
      ${edgeMarkup}
      ${nodeMarkup}
    </g>
  `;
}

function renderInspector() {
  const panel = document.getElementById('bt-inspector');
  if (!panel) return;

  const br = cachedBranches.find(b => b.id === selectedBranchId);
  if (!br) {
    panel.innerHTML = `<div class="bt-empty">Chọn một nhánh trên sơ đồ để xem thông tin chi tiết.</div>`;
    return;
  }

  const activeId = store.get('activeBranchId');
  const isActive = br.id === activeId;
  const isAlt = Boolean(br.isAlt || br.isCounterfactual);
  const parentBr = cachedBranches.find(b => b.id === br.parentBranchId);
  const evCount = br.chronicleEvents?.length || 0;
  const layerCount = (br.customLandmasses?.length || 0) + (br.customTerritories?.length || 0) + (br.customRoutes?.length || 0);
  const altCount = br.altMapEffects?.length || 0;

  const parentOptions = cachedBranches
    .filter(other => other.id !== br.id)
    .map(other => `<option value="${escapeHtml(other.id)}" ${other.id === br.parentBranchId ? 'selected' : ''}>${escapeHtml(other.name)}</option>`)
    .join('');

  panel.innerHTML = `
    <div class="bt-insp-head">
      <span class="bt-insp-type ${isAlt ? 'alt' : 'main'}">${isAlt ? 'Nhánh Phản Thực' : 'Dòng Lịch Sử Gốc'}</span>
      ${isActive ? '<span class="bt-insp-open">● Đang mở</span>' : ''}
    </div>

    <h4 class="bt-insp-title">${escapeHtml(br.name)}</h4>
    <p class="bt-insp-desc">${escapeHtml(br.desc || 'Chưa có ghi chú mô tả nhánh.')}</p>

    <div class="bt-insp-stats">
      <div><span>Mốc năm</span><strong>${escapeHtml(formatYear(br.currentYear ?? 1832))}</strong></div>
      <div><span>Sự kiện</span><strong>${evCount}</strong></div>
      <div><span>Lớp tự vẽ</span><strong>${layerCount}</strong></div>
      <div><span>Can thiệp</span><strong>${altCount}</strong></div>
    </div>

    <div class="bt-insp-lineage">
      <div class="bt-insp-label">Phả hệ hiện tại</div>
      ${parentBr
        ? `<div>Rẽ từ <strong>${escapeHtml(parentBr.name)}</strong>${br.forkYear != null ? ` tại năm <strong>${escapeHtml(formatYear(br.forkYear))}</strong>` : ''}</div>`
        : `<div><em>Nhánh gốc độc lập (chưa gắn nhánh cha)</em></div>`}
      ${br.forkReason ? `<div class="bt-insp-reason">Lý do rẽ: ${escapeHtml(br.forkReason)}</div>` : ''}
    </div>

    <div class="bt-insp-actions">
      ${!isActive ? `<button type="button" class="btn-primary" data-bt-action="open">Mở nhánh này</button>` : ''}
      <button type="button" class="mini-btn" data-bt-action="fork">↳ Rẽ nhánh con</button>
      <button type="button" class="mini-btn" data-bt-action="rename">Đổi tên</button>
      ${cachedBranches.length > 1 ? `<button type="button" class="mini-btn" data-bt-action="diff">Đối chiếu 2 nhánh</button>` : ''}
      ${cachedBranches.length > 1 ? `<button type="button" class="mini-btn danger" data-bt-action="delete">Xóa nhánh</button>` : ''}
    </div>

    <div class="bt-reparent-box">
      <div class="bt-insp-label">Chỉnh liên kết Cha – Con</div>
      <label class="bt-field">
        <span>Nhánh cha</span>
        <select id="bt-parent-select">
          <option value="">— Nhánh gốc độc lập —</option>
          ${parentOptions}
        </select>
      </label>
      <label class="bt-field">
        <span>Năm rẽ nhánh</span>
        <input id="bt-fork-year" type="number" placeholder="VD: 1840" value="${br.forkYear ?? ''}" />
      </label>
      <label class="bt-field">
        <span>Lý do rẽ nhánh</span>
        <input id="bt-fork-reason" type="text" placeholder="Biến cố tạo bước ngoặt..." value="${escapeHtml(br.forkReason || '')}" />
      </label>
      <button type="button" class="mini-btn bt-save-parent-btn" data-bt-action="save-parent">Lưu liên kết phả hệ</button>
    </div>
  `;
}