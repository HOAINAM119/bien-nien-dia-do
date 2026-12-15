/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5b — MAP: MAP-PATCHES.JS
   Cơ chế Vá Bản Đồ Động có thời hạn (mapPatches) cho Can thiệp & Gói AI JSON
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
import { smoothPolygonChaikin, smoothPolylineChaikin } from './geometry.js';

let map = null;
let patchGroup = null;

const KIND_META = {
  blockade: { label: 'Phong tỏa', color: '#8F2D24', icon: '⚔' },
  zone:     { label: 'Vùng ảnh hưởng', color: '#9A7738', icon: '◈' },
  route:    { label: 'Tuyến động', color: '#2A4D69', icon: '〰' },
  marker:   { label: 'Điểm công trình', color: '#2D6A4F', icon: '⚓' }
};

const SOURCE_LABELS = {
  intervention: 'Can thiệp cục bộ',
  ai: 'Gói AI JSON',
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
  const mid = pts[Math.floor(pts.length / 2)];
  return [mid[0], mid[1]];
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

    const popupHtml = `
      <div class="popup-title">${escapeHtml(p.iconLabel || meta.icon)} ${escapeHtml(p.name || 'Bản vá địa đồ')}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> ${escapeHtml(meta.label)} • <strong>Hiệu lực:</strong> ${escapeHtml(rangeStr)}<br>
        ${p.reason ? `<strong>Nhân quả:</strong> ${escapeHtml(p.reason)}<br>` : ''}
        <em>Nguồn: ${escapeHtml(srcLabel)}</em>
      </div>
    `;

    const isPoint = Array.isArray(p.coords)
      && typeof p.coords[0] === 'number'
      && typeof p.coords[1] === 'number';

    if (p.kind === 'marker') {
      const center = getPatchFocusCoords(p);
      if (!center) return;
      const icon = L.divIcon({
        className: '',
        html: `<div class="map-patch-pin" style="--patch-color:${escapeHtml(color)}"><span>${escapeHtml(p.iconLabel || meta.icon)}</span>${escapeHtml(p.name || 'Mốc mới')}</div>`,
        iconSize: null,
        iconAnchor: [-6, 12]
      });
      L.marker(center, { icon, pane }).addTo(targetGroup).bindPopup(popupHtml);
      return;
    }

    if (p.kind === 'route') {
      if (!Array.isArray(p.coords) || p.coords.length < 2 || isPoint) return;
      const smoothPts = smoothPolylineChaikin(p.coords, 2);

      L.polyline(smoothPts, {
        pane,
        color: '#FAF6EC',
        weight: 5,
        opacity: 0.6,
        interactive: false
      }).addTo(targetGroup);

      L.polyline(smoothPts, {
        pane,
        color,
        weight: 2.6,
        opacity: 0.92,
        dashArray: p.dashArray ?? '8 5',
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(targetGroup).bindPopup(popupHtml);

      [smoothPts[0], smoothPts[smoothPts.length - 1]].forEach(pt => {
        L.circleMarker(pt, {
          pane,
          radius: 4,
          color: '#FAF6EC',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 1
        }).addTo(targetGroup).bindPopup(popupHtml);
      });
      return;
    }

    /* 'blockade' hoặc 'zone' */
    const isBlockade = p.kind === 'blockade';
    if (isPoint) {
      const radius = Number(p.radius) || (isBlockade ? 74000 : 56000);
      L.circle(p.coords, {
        pane,
        radius,
        color,
        weight: isBlockade ? 2.2 : 1.8,
        opacity: 0.9,
        dashArray: p.dashArray ?? (isBlockade ? '7 5' : '4 4'),
        fillColor: color,
        fillOpacity: p.fillOpacity ?? (isBlockade ? 0.2 : 0.16)
      }).addTo(targetGroup).bindPopup(popupHtml);

      if (isBlockade) {
        L.circle(p.coords, {
          pane,
          radius: Math.round(radius * 0.52),
          color,
          weight: 1.2,
          opacity: 0.7,
          dashArray: '3 4',
          fill: false,
          interactive: false
        }).addTo(targetGroup);
      }
    } else if (Array.isArray(p.coords) && p.coords.length >= 3) {
      const smoothRing = smoothPolygonChaikin(p.coords, 2);
      L.polygon(smoothRing, {
        pane,
        color,
        weight: isBlockade ? 2.2 : 1.8,
        opacity: 0.92,
        dashArray: p.dashArray ?? (isBlockade ? '7 5' : ''),
        fillColor: color,
        fillOpacity: p.fillOpacity ?? 0.2,
        lineJoin: 'round'
      }).addTo(targetGroup).bindPopup(popupHtml);
    }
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
  toast(checked ? 'Đã bật lớp Vá bản đồ động (mapPatches).' : 'Đã tạm ẩn lớp Vá bản đồ động.');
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
        <span>Vá bản đồ động (<strong id="mp-active-count">0</strong>/<span id="mp-total-count">0</span>)</span>
      </label>
      <button type="button" class="mini-btn" onclick="openPatchImportModal()" title="Dán gói mapPatches JSON từ AI">+ Nhập JSON</button>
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
    listEl.innerHTML = `<div class="mp-empty">Chưa có bản vá động. Hãy chạy một biến cố ở Bảng Can Thiệp hoặc bấm "+ Nhập JSON".</div>`;
    return;
  }

  listEl.innerHTML = all.map(p => {
    const active = isPatchActiveAtYear(p, br.currentYear);
    const meta = KIND_META[p.kind] || KIND_META.zone;
    const endText = typeof p.yearEnd === 'number' ? formatYear(p.yearEnd) : '∞';
    return `
      <div class="mp-item ${active ? 'active' : 'inactive'}">
        <div class="mp-item-main" onclick="focusMapPatch('${escapeHtml(p.id)}')" title="Nhấn để bay tới bản vá này">
          <div class="mp-item-title">
            <span class="mp-dot" style="background:${escapeHtml(p.color || meta.color)}"></span>
            <span>${escapeHtml(p.name || 'Bản vá')}</span>
          </div>
          <div class="mp-item-meta">
            ${escapeHtml(meta.label)} • ${escapeHtml(formatYear(p.yearStart ?? br.currentYear))}–${escapeHtml(endText)}
            ${active ? ' • <strong>Đang hiện</strong>' : ' • Ngoài mốc năm'}
          </div>
        </div>
        <button type="button" class="mini-btn danger mp-del-btn" onclick="deleteMapPatch('${escapeHtml(p.id)}')" title="Xóa bản vá">✕</button>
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
        <h3 id="mp-import-title">Nhập Gói Vá Bản Đồ Động (mapPatches JSON)</h3>
        <button type="button" class="modal-close" onclick="closePatchImportModal()" aria-label="Đóng">×</button>
      </div>
      <div class="mp-import-body">
        <p class="mp-import-hint">
          Dán mảng <code>mapPatches</code> (hoặc đối tượng chứa <code>{"mapPatches": [...]}</code>) do Gemini/Claude xuất ra.
          Hỗ trợ 4 loại: <strong>zone</strong>, <strong>blockade</strong>, <strong>route</strong>, <strong>marker</strong>.
        </p>
        <textarea id="mp-import-textarea" class="mp-import-textarea" placeholder='[{"kind":"marker","name":"Xưởng đóng tàu Đà Nẵng","yearStart":1840,"yearEnd":1865,"coords":[16.05,108.20],"color":"#2A4D69","reason":"..."}]'></textarea>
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
        name: 'Xưởng cơ khí & Thương cảng Hội An',
        iconLabel: '⚓',
        yearStart: y,
        yearEnd: y + 20,
        coords: [15.88, 108.34],
        color: '#2D6A4F',
        reason: 'Điểm thí điểm sửa chữa tàu hơi nước và giao thương kiểm soát.'
      },
      {
        kind: 'route',
        name: 'Tuyến tuần duyên Phú Xuân – Gia Định',
        yearStart: y,
        yearEnd: y + 20,
        coords: [[16.56, 107.63], [15.88, 108.34], [13.78, 109.22], [10.65, 106.75]],
        color: '#2A4D69',
        dashArray: '8 5',
        reason: 'Rút ngắn thời gian truyền tin và hộ tống thuyền lương Bắc – Nam.'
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
  toast(`Đã áp dụng ${valid.length} bản vá địa đồ động vào nhánh "${br.name}".`);
}