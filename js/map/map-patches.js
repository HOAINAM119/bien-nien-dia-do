/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — MAP: MAP-PATCHES.JS (CHẶNG 6B)
   Cơ chế Vá Bản Đồ Động có thời hạn (mapPatches) dùng Biểu tượng SVG cổ điển
   (Hai thanh kiếm giao đấu, Cung điện, Thành trì, Mỏ neo, Thiên tai...)
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
import { smoothPolygonChaikin, smoothPolylineChaikin } from './geometry.js';
import { CARTO_DEFAULTS, createCartoLeafletIcon, inferCartoTypeFromPatch } from './carto-icons.js';

let map = null;
let patchGroup = null;

const KIND_META = {
  blockade: { label: 'Chiến sự / Phong tỏa', color: '#8F2D24', icon: '⚔' },
  zone:     { label: 'Vùng biến động', color: '#9A7738', icon: '◈' },
  route:    { label: 'Tuyến cơ động', color: '#2A4D69', icon: '〰' },
  marker:   { label: 'Cứ điểm / Công trình', color: '#2D6A4F', icon: '⚓' }
};

const SOURCE_LABELS = {
  intervention: 'Tự mô phỏng / Cục bộ',
  ai: 'Gói AI chuyên sâu',
  manual: 'Thủ công'
};

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);

export function isPatchActiveAtYear(patch, year) {
  if (!patch) return false;
  const start = typeof patch.yearStart === 'number' ? patch.yearStart : -99999;
  const end = typeof patch.yearEnd === 'number' ? patch.yearEnd : 99999;
  return year >= start && year <= end;
}

export function getPatchFocusCoords(patch) {
  if (!patch || !Array.isArray(patch.coords) || patch.coords.length === 0) return null;
  if (typeof patch.coords[0] === 'number' && typeof patch.coords[1] === 'number') {
    return [patch.coords[0], patch.coords[1]];
  }
  const pts = patch.coords.filter(p => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number');
  if (pts.length === 0) return null;
  let sumLat = 0, sumLng = 0;
  pts.forEach(p => { sumLat += p[0]; sumLng += p[1]; });
  return [sumLat / pts.length, sumLng / pts.length];
}

/* ---------------- HÀM VẼ DÙNG CHUNG (BẢN ĐỒ CHÍNH & MÀN HÌNH ĐÔI) ---------------- */
export function renderMapPatchesToGroup(targetGroup, branch, year, { pane = 'patchPane' } = {}) {
  if (!targetGroup || !branch) return;
  targetGroup.clearLayers();
  if (branch.showMapPatches === false) return;

  const patches = (branch.mapPatches || []).filter(p => isPatchActiveAtYear(p, year));

  patches.forEach(p => {
    const meta = KIND_META[p.kind] || KIND_META.zone;
    const color = p.color || meta.color;
    const endLabel = typeof p.yearEnd === 'number' ? formatYear(p.yearEnd) : 'về sau';
    const rangeStr = `${formatYear(p.yearStart ?? year)}–${endLabel}`;
    const srcLabel = SOURCE_LABELS[p.source] || 'Tùy chỉnh';
    const cartoType = inferCartoTypeFromPatch(p);

    const popupHtml = `
      <div class="popup-title">${escapeHtml(p.name || 'Biến cố địa đồ')}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> ${escapeHtml(meta.label)} • <strong>Hiệu lực:</strong> ${escapeHtml(rangeStr)}<br>
        ${p.reason ? `<strong>Nhân quả:</strong> ${escapeHtml(p.reason)}<br>` : ''}
        <em>Nguồn: ${escapeHtml(srcLabel)}</em>
      </div>
    `;

    const isPoint = Array.isArray(p.coords)
      && typeof p.coords[0] === 'number'
      && typeof p.coords[1] === 'number';

    /* 1. Tuyến đường vận tải / tuần duyên / tiếp vận */
    if (p.kind === 'route') {
      if (!Array.isArray(p.coords) || p.coords.length < 2 || isPoint) return;
      const smoothPts = smoothPolylineChaikin(p.coords, 2);

      L.polyline(smoothPts, {
        pane,
        color: '#FAF6EC',
        weight: 4.5,
        opacity: 0.6,
        interactive: false
      }).addTo(targetGroup);

      L.polyline(smoothPts, {
        pane,
        color,
        weight: 2.4,
        opacity: 0.9,
        dashArray: p.dashArray ?? '8 5',
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(targetGroup).bindPopup(popupHtml);

      [smoothPts[0], smoothPts[smoothPts.length - 1]].forEach(pt => {
        L.circleMarker(pt, {
          pane,
          radius: 3.8,
          color: '#FAF6EC',
          weight: 1.4,
          fillColor: color,
          fillOpacity: 1
        }).addTo(targetGroup).bindPopup(popupHtml);
      });
      return;
    }

    /* 2. Điểm công trình / Chiến sự / Phong tỏa / Thiên tai (Bỏ khoanh tròn đỏ, thay bằng SVG cổ điển) */
    const center = getPatchFocusCoords(p);
    if (!center) return;

    /* Nếu là đa giác nhiều đỉnh (VD: vùng thiên tai diện rộng), chỉ vẽ đường biên mảnh nhẹ làm nền */
    if (!isPoint && Array.isArray(p.coords) && p.coords.length >= 3) {
      const smoothRing = smoothPolygonChaikin(p.coords, 2);
      L.polygon(smoothRing, {
        pane,
        color,
        weight: 1.4,
        opacity: 0.72,
        dashArray: p.dashArray ?? '5 4',
        fillColor: color,
        fillOpacity: 0.12,
        lineJoin: 'round'
      }).addTo(targetGroup).bindPopup(popupHtml);
    }

    const iconSize = CARTO_DEFAULTS[cartoType]?.size || 28;
    const shortLabel = p.name && p.name.length > 28 ? `${p.name.slice(0, 27)}…` : (p.name || '');

    const icon = createCartoLeafletIcon(cartoType, {
      label: shortLabel,
      size: iconSize
    });

    L.marker(center, {
      icon,
      pane,
      zIndexOffset: cartoType === 'battle' ? 680 : 520
    }).addTo(targetGroup).bindPopup(popupHtml);
  });
}

/* ---------------- KHỞI TẠO & ĐỒNG BỘ EVENT BUS ---------------- */
export function initMapPatches(mainMapInstance) {
  map = mainMapInstance;
  if (!map) return;

  if (!map.getPane('patchPane')) {
    map.createPane('patchPane').style.zIndex = 435;
  }
  patchGroup = L.layerGroup().addTo(map);

  injectPatchSectionIntoLayersPanel();
  mountPatchImportModal();

  store.on('branch:loaded', () => {
    const br = getActiveBranch();
    const chk = document.getElementById('toggle-map-patches');
    if (chk && br) chk.checked = br.showMapPatches !== false;
    refreshMapPatches();
  });

  store.on('year:changed', () => refreshMapPatches());
  store.on('patches:changed', () => refreshMapPatches());
}

export function refreshMapPatches() {
  const br = getActiveBranch();
  if (!br || !patchGroup) return;
  renderMapPatchesToGroup(patchGroup, br, br.currentYear, { pane: 'patchPane' });
  renderPatchPanelList();
}

export function toggleMapPatches(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.showMapPatches = checked;
  refreshMapPatches();
  store.emit('branch:save');
  toast(checked ? 'Đã bật lớp Biểu tượng biến cố động (mapPatches).' : 'Đã tạm ẩn lớp Biểu tượng biến cố động.');
}

export function focusMapPatch(patchId) {
  const br = getActiveBranch();
  const patch = (br?.mapPatches || []).find(p => p.id === patchId);
  if (!patch) return;

  if (!isPatchActiveAtYear(patch, br.currentYear) && typeof patch.yearStart === 'number') {
    store.emit('year:request', { year: patch.yearStart, silent: true });
  }
  const coords = getPatchFocusCoords(patch);
  if (coords) {
    store.emit('map:flyTo', { coords, zoom: 7, duration: 0.9 });
  }
}

export function deleteMapPatch(patchId) {
  const br = getActiveBranch();
  if (!br || !Array.isArray(br.mapPatches)) return;
  const idx = br.mapPatches.findIndex(p => p.id === patchId);
  if (idx === -1) return;

  const removed = br.mapPatches.splice(idx, 1)[0];
  store.emit('patches:changed');
  store.emit('branch:save');
  toast(`Đã xóa bản vá "${removed.name}".`);
}

/* ---------------- GIAO DIỆN QUẢN LÝ TRONG BẢNG LỚP & NHẬP JSON ---------------- */
function injectPatchSectionIntoLayersPanel() {
  const panel = document.getElementById('custom-layers-panel');
  if (!panel || document.getElementById('mp-panel-section')) return;

  const section = document.createElement('div');
  section.id = 'mp-panel-section';
  section.className = 'mp-panel-section';
  section.innerHTML = `
    <div class="mp-section-head">
      <label class="mp-toggle-label">
        <input type="checkbox" id="toggle-map-patches" checked onchange="toggleMapPatches(this.checked)" />
        <span>Biến cố địa đồ (<strong id="mp-active-count">0</strong>/<span id="mp-total-count">0</span>)</span>
      </label>
      <button type="button" class="mini-btn" onclick="openPatchImportModal()" title="Dán gói mapPatches JSON">+ Nhập JSON</button>
    </div>
    <div class="mp-list" id="mp-list"></div>
  `;

  const foot = panel.querySelector('.panel-foot');
  if (foot) panel.insertBefore(section, foot);
  else panel.appendChild(section);
}

function renderPatchPanelList() {
  const listEl = document.getElementById('mp-list');
  const activeCountEl = document.getElementById('mp-active-count');
  const totalCountEl = document.getElementById('mp-total-count');
  const br = getActiveBranch();
  if (!listEl || !br) return;

  const all = br.mapPatches || [];
  const activeCount = all.filter(p => isPatchActiveAtYear(p, br.currentYear)).length;

  if (activeCountEl) activeCountEl.textContent = String(activeCount);
  if (totalCountEl) totalCountEl.textContent = String(all.length);

  if (all.length === 0) {
    listEl.innerHTML = `<div class="mp-empty">Chưa có biến cố chiến lược động. Hãy chạy mô phỏng hoặc bấm "+ Nhập JSON".</div>`;
    return;
  }

  listEl.innerHTML = all.map(p => {
    const active = isPatchActiveAtYear(p, br.currentYear);
    const meta = KIND_META[p.kind] || KIND_META.zone;
    const endText = typeof p.yearEnd === 'number' ? formatYear(p.yearEnd) : '∞';
    return `
      <div class="mp-item ${active ? 'active' : 'inactive'}">
        <div class="mp-item-main" onclick="focusMapPatch('${escapeHtml(p.id)}')" title="Nhấn để bay tới vị trí này">
          <div class="mp-item-title">
            <span class="mp-dot" style="background:${escapeHtml(p.color || meta.color)}"></span>
            <span>${escapeHtml(p.name || 'Biến cố')}</span>
          </div>
          <div class="mp-item-meta">
            ${escapeHtml(meta.label)} • ${escapeHtml(formatYear(p.yearStart ?? br.currentYear))}–${escapeHtml(endText)}
            ${active ? ' • <strong>Đang hiện</strong>' : ' • Ngoài mốc năm'}
          </div>
        </div>
        <button type="button" class="mini-btn danger mp-del-btn" onclick="deleteMapPatch('${escapeHtml(p.id)}')" title="Xóa">✕</button>
      </div>
    `;
  }).join('');
}

function mountPatchImportModal() {
  if (document.getElementById('patch-import-modal-backdrop')) return;
  const root = document.getElementById('modals-root') || document.body;

  const backdrop = document.createElement('div');
  backdrop.id = 'patch-import-modal-backdrop';
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card mp-import-card" role="dialog" aria-modal="true" aria-labelledby="mp-import-title">
      <div class="modal-header">
        <h3 id="mp-import-title">Nhập Gói Biến Cố Địa Đồ (mapPatches JSON)</h3>
        <button type="button" class="modal-close" onclick="closePatchImportModal()" aria-label="Đóng">×</button>
      </div>
      <div class="mp-import-body">
        <p class="mp-import-hint">
          Dán mảng <code>mapPatches</code> (hoặc đối tượng chứa <code>{"mapPatches": [...]}</code>).
          Hỗ trợ 4 loại: <strong>zone</strong>, <strong>blockade</strong> (2 thanh kiếm), <strong>route</strong>, <strong>marker</strong>.
        </p>
        <textarea id="mp-import-textarea" class="mp-import-textarea" placeholder='[{"kind":"blockade","name":"Chiến sự cửa biển Đà Nẵng","yearStart":1858,"yearEnd":1860,"coords":[16.05,108.20],"reason":"..."}]'></textarea>
        <div class="mp-import-actions">
          <button type="button" class="mini-btn" onclick="fillPatchImportSample()">Điền mẫu thử 1842</button>
          <div class="mp-import-right-btns">
            <button type="button" class="mini-btn" onclick="closePatchImportModal()">Hủy</button>
            <button type="button" class="btn-primary" onclick="applyPatchImportJSON()">Áp dụng lên bản đồ</button>
          </div>
        </div>
      </div>
    </div>
  `;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closePatchImportModal();
  });
  root.appendChild(backdrop);
}

export function openPatchImportModal() {
  document.getElementById('patch-import-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('mp-import-textarea')?.focus(), 50);
}

export function closePatchImportModal() {
  document.getElementById('patch-import-modal-backdrop')?.classList.remove('open');
}

export function fillPatchImportSample() {
  const br = getActiveBranch();
  const y = br?.currentYear ?? 1842;
  const sample = {
    mapPatches: [
      {
        kind: 'marker',
        cartoType: 'port',
        name: 'Xưởng cơ khí & Thương cảng Hội An',
        yearStart: y,
        yearEnd: y + 20,
        coords: [15.88, 108.34],
        color: '#2D6A4F',
        reason: 'Điểm thí điểm sửa chữa tàu hơi nước và giao thương kiểm soát.'
      },
      {
        kind: 'blockade',
        cartoType: 'battle',
        name: 'Giao tranh cửa biển Đà Nẵng',
        yearStart: y,
        yearEnd: y + 5,
        coords: [16.07, 108.22],
        color: '#8F2D24',
        reason: 'Điểm nóng đối đầu hải quân bảo vệ hành lang Kinh kỳ.'
      }
    ]
  };
  const ta = document.getElementById('mp-import-textarea');
  if (ta) ta.value = JSON.stringify(sample, null, 2);
}

export function applyPatchImportJSON() {
  const br = getActiveBranch();
  const ta = document.getElementById('mp-import-textarea');
  if (!br || !ta) return;

  const raw = ta.value.trim();
  if (!raw) {
    toast('Bạn hãy dán nội dung JSON trước khi áp dụng.');
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    toast('JSON không hợp lệ — hãy kiểm tra lại dấu ngoặc và dấu phẩy.');
    return;
  }

  const list = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.mapPatches) ? parsed.mapPatches : [parsed]);

  const valid = [];
  list.forEach(item => {
    if (!item || !Array.isArray(item.coords) || item.coords.length === 0) return;
    const kind = KIND_META[item.kind] ? item.kind : 'zone';
    valid.push({
      id: generateId('patch'),
      kind,
      cartoType: item.cartoType || undefined,
      name: String(item.name || KIND_META[kind].label).trim(),
      iconLabel: item.iconLabel || KIND_META[kind].icon,
      yearStart: typeof item.yearStart === 'number' ? item.yearStart : br.currentYear,
      yearEnd: typeof item.yearEnd === 'number' ? item.yearEnd : null,
      coords: item.coords,
      radius: typeof item.radius === 'number' ? item.radius : undefined,
      color: item.color || KIND_META[kind].color,
      fillOpacity: typeof item.fillOpacity === 'number' ? item.fillOpacity : undefined,
      dashArray: typeof item.dashArray === 'string' ? item.dashArray : undefined,
      source: 'ai',
      reason: String(item.reason || '').trim()
    });
  });

  if (valid.length === 0) {
    toast('Không tìm thấy bản vá hợp lệ nào có trường "coords".');
    return;
  }

  if (!Array.isArray(br.mapPatches)) br.mapPatches = [];
  br.mapPatches.push(...valid);
  br.showMapPatches = true;
  const chk = document.getElementById('toggle-map-patches');
  if (chk) chk.checked = true;

  ta.value = '';
  closePatchImportModal();
  store.emit('patches:changed');
  store.emit('branch:save');

  const firstCoords = getPatchFocusCoords(valid[0]);
  if (firstCoords) store.emit('map:flyTo', { coords: firstCoords, zoom: 7, duration: 0.9 });
  toast(`Đã áp dụng ${valid.length} biểu tượng chiến lược vào nhánh "${br.name}".`);
}