/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5b — MODULES: BRANCHES.JS
   Quản lý Đa nhánh trên IndexedDB v3, Phả hệ Cha-Con & Xuất/Nhập dữ liệu
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { createDefaultBranchData } from '../core/data-loader.js';
import { deepClone, escapeHtml, formatYear, generateId } from '../core/utils.js';
import {
  getEffectiveSmoothLevel,
  smoothPolygonChaikin,
  smoothPolylineChaikin
} from '../map/geometry.js';

const ACTIVE_BRANCH_STORAGE_KEY = 'BienNienDiaDo_ActiveBranchId';

let branchModalMode = 'create';
let renamingBranchId = null;
let forkSourceBranchId = null;

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);

/* ---------------- CHUẨN HÓA & KHỞI TẠO KHO NHÁNH (IDB V3) ---------------- */
export function normalizeBranch(br) {
  const presets = store.get('presets') || {};
  const defTl = presets.timeline || { min: 1802, max: 1865, defaultYear: 1832, label: 'Toàn khung (1802–1865)' };
  const defStats = presets.statsConfig || {
    panelTitle: 'Hiện trạng Đại Nam',
    labels: { economy: 'Ngân khố & Vật lực', stability: 'Ổn định Nội trị', logistics: 'Hậu cần & Hàng hải' },
    showSparkline: true
  };

  if (!br.timelineRange) {
    br.timelineRange = { min: defTl.min, max: defTl.max, label: defTl.label };
  }
  if (!br.statsConfig) br.statsConfig = deepClone(defStats);
  if (!br.statsConfig.labels) br.statsConfig.labels = deepClone(defStats.labels);
  if (!Array.isArray(br.statKeyframes)) br.statKeyframes = [];
  if (!Array.isArray(br.phases) || br.phases.length === 0) br.phases = deepClone(presets.defaultPhases || []);
  if (!Array.isArray(br.chronicleEvents)) br.chronicleEvents = [];
  if (!Array.isArray(br.historicalCharacters)) br.historicalCharacters = [];
  if (!Array.isArray(br.chatHistory)) br.chatHistory = [];
  if (!Array.isArray(br.altMapEffects)) br.altMapEffects = [];
  if (!Array.isArray(br.mapPatches)) br.mapPatches = [];
  if (!Array.isArray(br.customLandmasses)) br.customLandmasses = [];
  if (!Array.isArray(br.customTerritories)) br.customTerritories = [];
  if (!Array.isArray(br.customRoutes)) br.customRoutes = [];
  if (typeof br.showBaseVietnam !== 'boolean') br.showBaseVietnam = true;
  if (typeof br.showBaseRivers !== 'boolean') br.showBaseRivers = true;
  if (typeof br.smartLabels !== 'boolean') br.smartLabels = true;
  if (typeof br.currentYear !== 'number') br.currentYear = defTl.defaultYear;
  if (br.parentBranchId === undefined) br.parentBranchId = null;
  if (br.forkYear === undefined) br.forkYear = null;
  if (typeof br.forkReason !== 'string') br.forkReason = '';
  if (br.eraId === undefined) br.eraId = null;
if (typeof br.polity !== 'string') br.polity = '';
if (typeof br.capital !== 'string') br.capital = '';
if (!Array.isArray(br.materialConstraints)) br.materialConstraints = [];
if (!Array.isArray(br.canonLedger)) br.canonLedger = [];
if (!Array.isArray(br.eraCities)) br.eraCities = [];
  return br;
}

export function initBranches() {
  store.on('branch:save', () => persistActiveBranch());
  store.on('branch:switch', (id) => { if (id) switchBranch(id); });
  store.on('branch:fork', (id) => openForkBranchModal(id));
  store.on('ui:closeMenus', () => closeAllHeaderMenus());
  document.addEventListener('click', closeAllHeaderMenus);
}

export async function bootstrapWorkspace() {
  /* Tự động di chuyển dữ liệu cũ từ Bản 1.4.4 (v2) sang v3 nếu lần đầu mở 1.5 */
  const migrated = await dbAPI.migrateFromLegacyIfNeeded();
  let metas = await dbAPI.getAllBranchesMeta();

  if (metas.length === 0) {
    const rootBr = await createDefaultBranchData();
    await dbAPI.saveBranch(rootBr);
    metas = await dbAPI.getAllBranchesMeta();
  }

  const savedId = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
  const chosenId = metas.some(m => m.id === savedId)
    ? savedId
    : (metas.find(m => m.id === 'branch-root')?.id || metas[0].id);

  await activateBranchById(chosenId, { silent: true });

  const statusEl = document.getElementById('save-status');
  if (statusEl) {
    statusEl.textContent = migrated
      ? '● Đã nâng cấp dữ liệu sang IDB v3'
      : `● Đã tải kho v3 (${metas.length} nhánh)`;
  }
}

export async function activateBranchById(branchId, { silent = false } = {}) {
  let payload = await dbAPI.getBranchPayload(branchId);
  if (!payload) {
    payload = await createDefaultBranchData({ id: branchId });
    await dbAPI.saveBranch(payload);
  }
  normalizeBranch(payload);

  const metas = await dbAPI.getAllBranchesMeta();
  localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, payload.id);

  store.setState({
    activeBranchId: payload.id,
    activeBranch: payload,
    branchesMeta: metas
  }, 'branch:loaded');

  updateBranchIndicatorUI();
  if (!silent) {
    toast(`Đã chuyển sang nhánh: "${payload.name}" (Năm ${formatYear(payload.currentYear)})`);
  }
}

export async function persistActiveBranch() {
  const br = getActiveBranch();
  if (!br) return;

  const statusEl = document.getElementById('save-status');
  if (statusEl) statusEl.textContent = '● Đang lưu...';

  try {
    await dbAPI.saveBranch(br);
    const metas = await dbAPI.getAllBranchesMeta();
    store.setState({ branchesMeta: metas }, null);

    const timeStr = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    if (statusEl) statusEl.textContent = `● Đã lưu lúc ${timeStr}`;
  } catch (err) {
    console.error('[Branches] Lỗi lưu IndexedDB v3:', err);
    if (statusEl) statusEl.textContent = '● Lỗi lưu tự động';
  }
}

/* ---------------- MENU ĐA NHÁNH & KHO DỮ LIỆU ---------------- */
export function closeAllHeaderMenus() {
  document.getElementById('data-dropdown')?.classList.remove('open');
  document.getElementById('branch-dropdown')?.classList.remove('open');
}

export function toggleDataMenu(event) {
  event.stopPropagation();
  document.getElementById('branch-dropdown')?.classList.remove('open');
  document.getElementById('data-dropdown')?.classList.toggle('open');
}

export function toggleBranchMenu(event) {
  event.stopPropagation();
  document.getElementById('data-dropdown')?.classList.remove('open');
  const bMenu = document.getElementById('branch-dropdown');
  if (!bMenu) return;
  const willOpen = !bMenu.classList.contains('open');
  bMenu.classList.toggle('open', willOpen);
  if (willOpen) renderBranchDropdown();
}

export async function renderBranchDropdown() {
  const listEl = document.getElementById('branch-list');
  const countEl = document.getElementById('branch-count-tag');
  if (!listEl || !countEl) return;

  const metas = await dbAPI.getAllBranchesMeta();
  const activeId = store.get('activeBranchId');
  const payloads = await Promise.all(metas.map(m => dbAPI.getBranchPayload(m.id)));
  const branches = payloads.filter(Boolean);
  const nameMap = new Map(branches.map(b => [b.id, b.name]));

  countEl.textContent = `${branches.length} nhánh`;

  listEl.innerHTML = branches.map(b => {
    const isActive = b.id === activeId;
    const customTotal = (b.customLandmasses?.length || 0) + (b.customTerritories?.length || 0) + (b.customRoutes?.length || 0);
    const evTotal = b.chronicleEvents?.length || 0;
    const dotClass = b.isAlt ? 'dot-alt' : 'dot-main';
    const parentName = b.parentBranchId ? nameMap.get(b.parentBranchId) : null;
    const lineageHtml = parentName
      ? `<br><span style="color:var(--gold-dark);">↳ Rẽ từ "${escapeHtml(parentName)}"${b.forkYear != null ? ` (${formatYear(b.forkYear)})` : ''}</span>`
      : '';

    return `
      <div class="branch-row ${isActive ? 'active' : ''}">
        <div class="branch-row-head">
          <button class="branch-select-btn" onclick="switchBranch('${b.id}')">
            <span class="${dotClass}">●</span>
            <span>${escapeHtml(b.name)}</span>
          </button>
          ${isActive ? '<span style="font-size:10.5px; color:var(--sage); font-weight:700;">Đang mở</span>' : ''}
        </div>
        <div class="branch-row-meta">
          Năm ${formatYear(b.currentYear ?? 1832)} • ${evTotal} sự kiện • ${customTotal} lớp tự tạo
          ${lineageHtml}
          ${b.desc ? `<br><em>${escapeHtml(b.desc)}</em>` : ''}
        </div>
        <div class="branch-row-actions">
          ${!isActive ? `<button class="mini-btn" onclick="switchBranch('${b.id}')">Mở nhánh</button>` : ''}
          <button class="mini-btn" onclick="openForkBranchModal('${b.id}')">Rẽ nhánh</button>
          <button class="mini-btn" onclick="openRenameBranchModal('${b.id}')">Đổi tên</button>
          ${branches.length > 1 ? `<button class="mini-btn danger" onclick="deleteBranch('${b.id}')">Xóa</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

export async function switchBranch(targetId) {
  if (targetId === store.get('activeBranchId')) {
    closeAllHeaderMenus();
    return;
  }
  store.emit('timeline:stopPlay');
  if (store.get('drawMode')) store.emit('draw:cancel', { silent: true });
  if (store.get('isPickingCoords')) store.emit('event:cancelPickCoords', { silent: true });
  if (store.get('isMeasuringLogistics')) store.emit('ruler:toggle', false);

  await persistActiveBranch();
  closeAllHeaderMenus();
  document.getElementById('chronicle-badge')?.classList.remove('show');
  await activateBranchById(targetId, { silent: false });
}

export async function openCreateBranchModal(sourcePreset = 'clone', sourceBranchId = null) {
  closeAllHeaderMenus();
  store.emit('timeline:stopPlay');
  branchModalMode = 'create';
  renamingBranchId = null;

  const activeBr = getActiveBranch();
  let sourceBr = activeBr;
  if (sourceBranchId && sourceBranchId !== activeBr?.id) {
    sourceBr = (await dbAPI.getBranchPayload(sourceBranchId)) || activeBr;
  }
  forkSourceBranchId = sourcePreset === 'clone' && sourceBr ? sourceBr.id : null;

  const titleEl = document.getElementById('branch-modal-title');
  if (titleEl) {
    titleEl.textContent = sourceBranchId && sourceBr
      ? `Rẽ Nhánh Con Từ "${sourceBr.name}"`
      : 'Tạo Nhánh Thời Gian Mới';
  }
  document.getElementById('br-name').value = '';
  document.getElementById('br-source-group').style.display = sourceBranchId ? 'none' : 'flex';
  document.getElementById('br-source-mode').value = sourcePreset;
  document.getElementById('br-desc').value = sourcePreset === 'clone' && sourceBr
    ? `Rẽ nhánh từ "${sourceBr.name}" (mốc năm ${formatYear(sourceBr.currentYear)})`
    : 'Kịch bản độc lập khởi đầu từ Lịch sử gốc Đại Nam';
  document.getElementById('br-is-alt').checked = true;

  document.getElementById('branch-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('br-name')?.focus(), 50);
}

export function openForkBranchModal(sourceBranchId) {
  return openCreateBranchModal('clone', sourceBranchId);
}

export async function openRenameBranchModal(branchId) {
  closeAllHeaderMenus();
  const br = branchId === store.get('activeBranchId')
    ? getActiveBranch()
    : await dbAPI.getBranchPayload(branchId);
  if (!br) return;

  branchModalMode = 'rename';
  renamingBranchId = branchId;
  forkSourceBranchId = null;

  document.getElementById('branch-modal-title').textContent = 'Đổi Tên & Ghi Chú Nhánh';
  document.getElementById('br-name').value = br.name;
  document.getElementById('br-source-group').style.display = 'none';
  document.getElementById('br-desc').value = br.desc || '';
  document.getElementById('br-is-alt').checked = Boolean(br.isAlt);

  document.getElementById('branch-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('br-name')?.focus(), 50);
}

export function closeBranchModal() {
  forkSourceBranchId = null;
  document.getElementById('branch-modal-backdrop')?.classList.remove('open');
}

export async function saveBranchFromModal() {
  const name = document.getElementById('br-name').value.trim();
  if (!name) {
    toast('Bạn hãy đặt tên cho nhánh thời gian nhé.');
    document.getElementById('br-name')?.focus();
    return;
  }

  const desc = document.getElementById('br-desc').value.trim();
  const isAlt = document.getElementById('br-is-alt').checked;

  if (branchModalMode === 'rename' && renamingBranchId) {
    const isCurrent = renamingBranchId === store.get('activeBranchId');
    const br = isCurrent ? getActiveBranch() : await dbAPI.getBranchPayload(renamingBranchId);
    if (!br) return;

    br.name = name;
    br.desc = desc;
    if (br.parentBranchId && !br.forkReason) br.forkReason = desc;
    br.isAlt = isAlt;
    if (isAlt) br.isCounterfactual = true;

    await dbAPI.saveBranch(br);
    closeBranchModal();
    if (isCurrent) {
      await activateBranchById(br.id, { silent: true });
    } else {
      const metas = await dbAPI.getAllBranchesMeta();
      store.setState({ branchesMeta: metas }, 'branches:changed');
      updateBranchIndicatorUI();
    }
    store.emit('branches:changed');
    toast(`Đã cập nhật nhánh "${name}".`);
    return;
  }

  const newId = generateId('branch');
  const sourceMode = forkSourceBranchId
    ? 'clone'
    : document.getElementById('br-source-mode').value;
  const activeBr = getActiveBranch();
  let sourceBr = activeBr;
  if (forkSourceBranchId && forkSourceBranchId !== activeBr?.id) {
    sourceBr = (await dbAPI.getBranchPayload(forkSourceBranchId)) || activeBr;
  }

  let newBranch;
  if (sourceMode === 'clone' && sourceBr) {
    newBranch = deepClone(sourceBr);
    newBranch.id = newId;
    newBranch.name = name;
    newBranch.desc = desc;
    newBranch.isAlt = isAlt;
    newBranch.parentBranchId = sourceBr.id;
    newBranch.forkYear = sourceBr.currentYear;
    newBranch.forkReason = desc;
    if (isAlt) newBranch.isCounterfactual = true;
    newBranch.createdAt = new Date().toISOString();
  } else {
    newBranch = await createDefaultBranchData({
      id: newId,
      name,
      isAlt,
      desc,
      parentBranchId: null,
      forkYear: null,
      forkReason: desc
    });
  }

  await dbAPI.saveBranch(newBranch);
  closeBranchModal();
  await activateBranchById(newId, { silent: true });
  store.emit('branches:changed');
  toast(`Đã tạo và mở nhánh mới: "${name}".`);
}

export async function reparentBranch(branchId, newParentId, forkYear = null, forkReason = null) {
  if (!branchId || branchId === newParentId) {
    toast('Một nhánh không thể tự làm nhánh cha của chính nó.');
    return false;
  }

  const metas = await dbAPI.getAllBranchesMeta();
  const metaMap = new Map(metas.map(m => [m.id, m]));

  /* Chống tạo vòng lặp cha-con trong cây phả hệ */
  let cursor = newParentId || null;
  while (cursor) {
    if (cursor === branchId) {
      toast('Không thể gắn nhánh con làm nhánh cha (sẽ tạo vòng lặp).');
      return false;
    }
    cursor = metaMap.get(cursor)?.parentBranchId || null;
  }

  const isCurrent = branchId === store.get('activeBranchId');
  const br = isCurrent ? getActiveBranch() : await dbAPI.getBranchPayload(branchId);
  if (!br) return false;

  br.parentBranchId = newParentId || null;
  if (!br.parentBranchId) {
    br.forkYear = null;
  } else if (forkYear !== null && forkYear !== undefined && !Number.isNaN(Number(forkYear))) {
    br.forkYear = Number(forkYear);
  }
  if (typeof forkReason === 'string') {
    br.forkReason = forkReason.trim();
  }

  await dbAPI.saveBranch(br);
  const updatedMetas = await dbAPI.getAllBranchesMeta();
  store.setState({ branchesMeta: updatedMetas }, 'branches:changed');
  updateBranchIndicatorUI();
  toast(`Đã cập nhật liên kết phả hệ cho nhánh "${br.name}".`);
  return true;
}

export async function deleteBranch(branchId) {
  const metas = await dbAPI.getAllBranchesMeta();
  if (metas.length <= 1) {
    toast('Phải giữ lại ít nhất 1 nhánh thời gian trong dự án.');
    return;
  }

  const targetMeta = metas.find(m => m.id === branchId);
  if (!targetMeta) return;
  if (!confirm(`Bạn có chắc muốn xóa nhánh "${targetMeta.name}" cùng toàn bộ dữ liệu riêng của nhánh này không?`)) return;

  /* Tự động nối lại nhánh con lên nhánh cha của nhánh bị xóa để không đứt cây */
  const fallbackParentId = targetMeta.parentBranchId || null;
  const childMetas = metas.filter(m => m.parentBranchId === branchId);
  for (const childMeta of childMetas) {
    const isChildActive = childMeta.id === store.get('activeBranchId');
    const childBr = isChildActive ? getActiveBranch() : await dbAPI.getBranchPayload(childMeta.id);
    if (childBr) {
      childBr.parentBranchId = fallbackParentId;
      await dbAPI.saveBranch(childBr);
    }
  }

  await dbAPI.deleteBranch(branchId);
  const remaining = await dbAPI.getAllBranchesMeta();

  if (store.get('activeBranchId') === branchId) {
    await activateBranchById(remaining[0].id, { silent: true });
  } else {
    store.setState({ branchesMeta: remaining }, null);
    updateBranchIndicatorUI();
  }
  store.emit('branches:changed');
  await renderBranchDropdown();
  toast(`Đã xóa nhánh "${targetMeta.name}".`);
}

export function updateBranchIndicatorUI() {
  const br = getActiveBranch();
  if (!br) return;
  const metas = store.get('branchesMeta') || [];
  const count = Math.max(1, metas.length);

  const pill = document.getElementById('branch-indicator');
  if (pill) {
    pill.textContent = `● Nhánh: ${br.name}${count > 1 ? ` (${count})` : ''} ▾`;
    pill.classList.toggle('alt', Boolean(br.isAlt || br.isCounterfactual));
  }
  const chatSub = document.getElementById('chat-branch-sub');
  if (chatSub) chatSub.textContent = `Đang ghi vào: ${br.name}`;
}

/* ---------------- XUẤT / NHẬP SAO LƯU & ĐẶT LẠI KHO ---------------- */
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportBackupJSON() {
  await persistActiveBranch();
  const metas = await dbAPI.getAllBranchesMeta();
  const branchesMap = {};
  for (const m of metas) {
    const p = await dbAPI.getBranchPayload(m.id);
    if (p) branchesMap[p.id] = p;
  }

  const exportPkg = {
    schemaVersion: '1.5.1',
    exportedAt: new Date().toISOString(),
    activeBranchId: store.get('activeBranchId'),
    branches: branchesMap
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BienNienDiaDo_v1.5_${dateTag}.json`;
  downloadFile(JSON.stringify(exportPkg, null, 2), filename, 'application/json');
  toast(`Đã tải xuống tệp sao lưu toàn bộ (${metas.length} nhánh): ${filename}`);
}

export function exportGeoJSON() {
  const br = getActiveBranch();
  if (!br) return;
  const landmasses = br.customLandmasses || [];
  const territories = br.customTerritories || [];
  const routes = br.customRoutes || [];

  if (landmasses.length === 0 && territories.length === 0 && routes.length === 0) {
    toast(`Nhánh "${br.name}" chưa có vùng đất, lãnh thổ hoặc tuyến đường tự vẽ nào để xuất GeoJSON.`);
    return;
  }

  const features = [];

  landmasses.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    const ring = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    if (ring.length > 0) ring.push([...ring[0]]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id, name: item.name, branch: br.name, layerType: 'landmass',
        terrain: item.terrain || 'delta', yearStart: item.yearStart, yearEnd: item.yearEnd, notes: item.notes || ''
      },
      geometry: { type: 'Polygon', coordinates: [ring] }
    });
  });

  territories.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    const ring = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    if (ring.length > 0) ring.push([...ring[0]]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id, name: item.name, branch: br.name, layerType: 'territory',
        yearStart: item.yearStart, yearEnd: item.yearEnd, color: item.color, lineStyle: item.lineStyle, notes: item.notes || ''
      },
      geometry: { type: 'Polygon', coordinates: [ring] }
    });
  });

  routes.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolylineChaikin(item.coords, lvl) : item.coords;
    const line = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id, name: item.name, branch: br.name,
        layerType: item.routeKind === 'river' ? 'river' : 'route',
        yearStart: item.yearStart, yearEnd: item.yearEnd, color: item.color, lineStyle: item.lineStyle, notes: item.notes || ''
      },
      geometry: { type: 'LineString', coordinates: line }
    });
  });

  const geojson = {
    type: 'FeatureCollection',
    name: `BienNienDiaDo_${br.name}`,
    generatedAt: new Date().toISOString(),
    features
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BienNienDiaDo_LopTuVe_${dateTag}.geojson`;
  downloadFile(JSON.stringify(geojson, null, 2), filename, 'application/geo+json');
  toast(`Đã xuất ${features.length} đối tượng của nhánh "${br.name}" sang GeoJSON.`);
}

export function triggerImportJSON() {
  document.getElementById('import-file-input')?.click();
}

export function importBackupJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      let incomingBranches = [];
      let targetActiveId = null;

      if (parsed && parsed.branches) {
        incomingBranches = Array.isArray(parsed.branches)
          ? parsed.branches
          : Object.values(parsed.branches);
        targetActiveId = parsed.activeBranchId || incomingBranches[0]?.id;
      } else if (parsed && Array.isArray(parsed.chronicleEvents) && parsed.worldStats) {
        const base = await createDefaultBranchData({
          id: 'branch-root',
          name: parsed.isCounterfactual ? (parsed.branchLabel || 'Nhánh Phản Thực') : 'Lịch sử gốc',
          isAlt: Boolean(parsed.isCounterfactual),
          desc: 'Khôi phục từ tệp sao lưu cũ'
        });
        incomingBranches = [{ ...base, ...parsed, id: 'branch-root' }];
        targetActiveId = 'branch-root';
      } else {
        throw new Error('Cấu trúc tệp không hợp lệ');
      }

      store.emit('timeline:stopPlay');
      for (const br of incomingBranches) {
        if (!br || !br.id) continue;
        normalizeBranch(br);
        await dbAPI.saveBranch(br);
      }

      if (targetActiveId) {
        await activateBranchById(targetActiveId, { silent: true });
      }
      store.emit('branches:changed');
      toast(`Đã khôi phục ${incomingBranches.length} nhánh từ tệp sao lưu!`);
    } catch (err) {
      console.error('[Branches] Lỗi nhập tệp sao lưu:', err);
      toast('Tệp sao lưu bị lỗi hoặc không đúng định dạng THIÊN DIỄN TRƯỜNG CA.');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

export async function resetCurrentBranchToDefault() {
  const br = getActiveBranch();
  if (!br) return;
  if (!confirm(`Đặt lại nhánh "${br.name}" về mốc Lịch sử gốc ban đầu? Các nhánh khác vẫn được giữ nguyên.`)) return;

  store.emit('timeline:stopPlay');
  store.emit('draw:cancel', { silent: true });
  store.emit('ruler:toggle', false);

  const freshBranch = await createDefaultBranchData({
    id: br.id,
    name: br.name,
    isAlt: br.isAlt,
    desc: br.desc,
    parentBranchId: br.parentBranchId || null,
    forkYear: br.forkYear ?? null,
    forkReason: br.forkReason || ''
  });
  freshBranch.createdAt = br.createdAt;
  await dbAPI.saveBranch(freshBranch);

  document.getElementById('chronicle-badge')?.classList.remove('show');
  await activateBranchById(br.id, { silent: true });
  store.emit('map:flyTo', { coords: [16.15, 106.8], zoom: 6, duration: 0.9 });
  toast(`Đã đặt lại nhánh "${br.name}" về mốc gốc.`);
}

export async function resetAllToDefault() {
  if (!confirm('Xóa toàn bộ các nhánh phụ, vùng đất/lớp tự vẽ và dữ liệu chỉnh sửa để quay về 1 nhánh Lịch sử gốc duy nhất?')) return;

  store.emit('timeline:stopPlay');
  store.emit('draw:cancel', { silent: true });
  store.emit('ruler:toggle', false);

  const metas = await dbAPI.getAllBranchesMeta();
  for (const m of metas) {
    await dbAPI.deleteBranch(m.id);
  }
  const rootBr = await createDefaultBranchData();
  await dbAPI.saveBranch(rootBr);

  document.getElementById('chronicle-badge')?.classList.remove('show');
  await activateBranchById(rootBr.id, { silent: true });
  store.emit('branches:changed');
  store.emit('map:flyTo', { coords: [16.15, 106.8], zoom: 6, duration: 0.9 });
  toast('Đã khôi phục toàn bộ kho về mốc Lịch sử gốc.');
}
/* ---------------- KHỞI TẠO NHÁNH TỪ GIAI ĐOẠN VIỆT NAM (BẢN 1.5.1) ---------------- */
export async function createBranchFromEra(eraCfg) {
  const newId = generateId('branch');
  const minY = Number(eraCfg.yearStart ?? 1802);
  const maxY = Number(eraCfg.yearEnd ?? 1865);
  const focusY = Number(eraCfg.defaultYear ?? minY);
  const polity = eraCfg.polity || eraCfg.name || 'Chính thể Việt Nam';
  const eco = Number(eraCfg.initialStats?.economy ?? 65);
  const sta = Number(eraCfg.initialStats?.stability ?? 65);
  const log = Number(eraCfg.initialStats?.logistics ?? 55);

  const base = await createDefaultBranchData({
    id: newId,
    name: eraCfg.branchName || eraCfg.name || 'Nhánh Giai đoạn mới',
    isAlt: Boolean(eraCfg.isAlt),
    desc: eraCfg.desc || eraCfg.summary || '',
    parentBranchId: null,
    forkYear: null,
    forkReason: eraCfg.desc || ''
  });

  const normalizedPhases = Array.isArray(eraCfg.phases) && eraCfg.phases.length > 0
    ? eraCfg.phases.map((p, idx) => ({
        id: p.id || `ph_${idx + 1}`,
        name: p.name || p.title || `Phân kỳ ${idx + 1}`,
        start: Number(p.start ?? p.yearStart ?? minY),
        end: Number(p.end ?? p.yearEnd ?? maxY),
        color: p.color || '#9A7738',
        institution: p.institution || `Thể chế ${polity}`,
        logistics: p.logistics || (eraCfg.constraints?.[0] || 'Chịu tác động điều kiện tự nhiên và hạ tầng đương thời.'),
        summary: p.summary || eraCfg.summary || ''
      }))
    : [{
        id: 'ph_era_main',
        name: eraCfg.name || `${polity} (${formatYear(minY)}–${formatYear(maxY)})`,
        start: minY,
        end: maxY,
        color: '#9A7738',
        institution: `Trung tâm quyền lực tại ${eraCfg.capital || 'Kinh đô'} (${polity}).`,
        logistics: eraCfg.constraints?.[0] || 'Hậu cần đường thủy và đường bộ chịu chi phối bởi địa hình và gió mùa.',
        summary: eraCfg.summary || ''
      }];

  base.eraId = eraCfg.id || null;
  base.polity = polity;
  base.capital = eraCfg.capital || '';
  base.materialConstraints = Array.isArray(eraCfg.constraints) ? [...eraCfg.constraints] : [];
  base.canonLedger = [];
  base.eraCities = Array.isArray(eraCfg.cities) ? deepClone(eraCfg.cities) : [];
  base.timelineRange = {
    min: minY,
    max: maxY,
    label: `${eraCfg.name || polity} (${formatYear(minY)}–${formatYear(maxY)})`
  };
  base.currentYear = focusY;
  base.statsConfig = {
    panelTitle: `Hiện trạng ${polity}`,
    labels: {
      economy: 'Ngân khố & Vật lực',
      stability: 'Ổn định Nội trị',
      logistics: 'Hậu cần & Hàng hải'
    },
    showSparkline: true
  };
  base.worldStats = { economy: eco, stability: sta, logistics: log };
  base.statKeyframes = [{
    year: minY,
    era: eraCfg.name || polity,
    economy: eco,
    stability: sta,
    logistics: log,
    note: eraCfg.summary || `Mốc mở màn của ${polity}.`
  }];
  base.phases = normalizedPhases;
  base.chronicleEvents = [];
  base.historicalCharacters = [];
  base.chatHistory = [];
  base.altMapEffects = [];
  base.mapPatches = [];
  base.customLandmasses = [];
  base.customTerritories = [];
  base.customRoutes = [];
  base.createdAt = new Date().toISOString();

  normalizeBranch(base);
  await dbAPI.saveBranch(base);
  await activateBranchById(newId, { silent: true });
  store.emit('branches:changed');

  if (Array.isArray(eraCfg.coords) && eraCfg.coords.length === 2) {
    store.emit('map:flyTo', { coords: eraCfg.coords, zoom: eraCfg.zoom || 6, duration: 0.9 });
  }
  toast(`Đã khởi tạo nhánh "${base.name}" (${formatYear(minY)}–${formatYear(maxY)}).`);
  return base;
}