/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MAP: DRAW-TOOLS.JS
   Vẽ Vùng đất, Lãnh thổ, Tuyến/Sông (chấm điểm & vẽ tự do) + Bảng Lớp tự tạo
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import {
  getEffectiveSmoothLevel,
  getDashArray,
  smoothPolygonChaikin,
  smoothPolylineChaikin,
  simplifyRDP,
  rebalancePoints
} from './geometry.js';

const FALLBACK_TERRAIN = {
  delta: { label: 'Đồng bằng châu thổ', fill: '#E5DFC5', coast: '#7A6343', shelf: '#9BBAC3' }
};

let mapRef = null;
let draftDrawGroup = null;
let landmassGroup = null;
let customDrawGroup = null;

let drawMode = null;             // null | 'landmass' | 'territory' | 'route'
let drawInputMode = 'click';     // 'click' | 'freehand'
let draftSmoothLevel = 3;        // 0..4
let editingCustomItem = null;    // { type, id } | null
let draftPoints = [];
let isFreehandMouseDown = false;
let freehandStrokePoints = [];
let selectedDrawColor = '#8F2D24';

const getActiveBranch = () => store.get('activeBranch');
const formatYearRange = (a, b) => `${formatYear(a)}–${formatYear(b)}`;
const getTerrainPresets = () => store.get('presets')?.terrainPresets || FALLBACK_TERRAIN;
const toast = (msg) => store.emit('ui:toast', msg);

/* ---------------- KHỞI TẠO & SỰ KIỆN CHUỘT TRÊN BẢN ĐỒ ---------------- */
export function initDrawTools({ map, draftGroup, landGroup, customGroup }) {
  mapRef = map;
  draftDrawGroup = draftGroup;
  landmassGroup = landGroup;
  customDrawGroup = customGroup;

  mapRef.on('click', (e) => {
    if (store.get('isPickingCoords')) {
      const lat = Number(e.latlng.lat.toFixed(4));
      const lng = Number(e.latlng.lng.toFixed(4));
      const latEl = document.getElementById('ev-lat');
      const lngEl = document.getElementById('ev-lng');
      if (latEl) latEl.value = lat;
      if (lngEl) lngEl.value = lng;
      store.emit('event:coordsPicked', { lat, lng });
      return;
    }

    if (store.get('isMeasuringLogistics')) return;
    if (!drawMode || drawInputMode !== 'click') return;

    draftPoints.push([Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]);
    renderDraftPreview();
    updateDrawStatusBar();
  });

  mapRef.on('mousedown', (e) => {
    if (!drawMode || drawInputMode !== 'freehand') return;
    if (e.originalEvent && e.originalEvent.button !== 0) return;
    isFreehandMouseDown = true;
    freehandStrokePoints = [[Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]];
  });

  mapRef.on('mousemove', (e) => {
    if (!isFreehandMouseDown || !drawMode || drawInputMode !== 'freehand') return;
    const pt = [Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))];
    const last = freehandStrokePoints[freehandStrokePoints.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.01) {
      freehandStrokePoints.push(pt);
      const saved = draftPoints;
      draftPoints = draftPoints.concat(freehandStrokePoints);
      renderDraftPreview();
      draftPoints = saved;
    }
  });

  mapRef.on('mouseup', finishFreehandStroke);
  document.addEventListener('mouseup', finishFreehandStroke);

  /* Giao tiếp liên mô-đun qua Event Bus */
  store.on('draw:cancel', ({ silent = true } = {}) => cancelDrawing(silent));
  store.on('layers:togglePanel', (state) => toggleCustomLayersPanel(state));
  store.on('branch:loaded', () => {
    renderCustomDrawnLayers();
    renderCustomLayersPanel();
  });
  store.on('year:changed', () => {
    renderCustomDrawnLayers();
    const panel = document.getElementById('custom-layers-panel');
    if (panel?.classList.contains('open')) renderCustomLayersPanel();
  });
}

function finishFreehandStroke() {
  if (!isFreehandMouseDown) return;
  isFreehandMouseDown = false;

  if (freehandStrokePoints.length >= 2 && mapRef) {
    const zoom = mapRef.getZoom();
    const eps = 0.12 / Math.pow(2, Math.max(0, zoom - 4));
    const simplified = simplifyRDP(freehandStrokePoints, eps);
    draftPoints = draftPoints.concat(simplified);
  }
  freehandStrokePoints = [];
  renderDraftPreview();
  updateDrawStatusBar();
}

/* ---------------- ĐIỀU KHIỂN CHẾ ĐỘ VẼ & XEM TRƯỚC ---------------- */
export function setDrawInputMode(mode) {
  drawInputMode = mode;
  document.getElementById('pill-mode-click')?.classList.toggle('active', mode === 'click');
  document.getElementById('pill-mode-freehand')?.classList.toggle('active', mode === 'freehand');

  const mapEl = document.getElementById('map');
  if (mode === 'freehand' && drawMode) {
    mapRef?.dragging.disable();
    mapEl?.classList.add('freehand-active');
  } else {
    mapRef?.dragging.enable();
    mapEl?.classList.remove('freehand-active');
  }
  updateDrawStatusBar();
}

export function onSmoothSliderChange(val) {
  draftSmoothLevel = val;
  const valEl = document.getElementById('draw-smooth-val');
  if (valEl) valEl.textContent = val === 0 ? 'Góc thẳng' : `Mức ${val}`;
  const chk = document.getElementById('draw-smooth');
  if (chk) chk.checked = val > 0;
  renderDraftPreview();
}

export function balanceCurrentDraft() {
  const closed = drawMode !== 'route';
  const minPts = closed ? 3 : 2;
  if (draftPoints.length < minPts) {
    toast(`Cần ít nhất ${minPts} điểm để cân đối đường nét.`);
    return;
  }
  draftPoints = rebalancePoints(draftPoints, closed);
  if (draftSmoothLevel < 2) {
    onSmoothSliderChange(2);
    const slider = document.getElementById('draw-smooth-level');
    if (slider) slider.value = 2;
  } else {
    renderDraftPreview();
  }
  updateDrawStatusBar();
  toast('Đã giãn đều điểm mốc & làm dịu góc nhọn cho đường nét.');
}

export function startDrawing(mode, existingItem = null) {
  if (store.get('isPickingCoords')) store.emit('event:cancelPickCoords', { silent: true });
  if (store.get('isMeasuringLogistics')) store.emit('ruler:toggle', false);
  if (!existingItem && drawMode === mode) {
    cancelDrawing();
    return;
  }
  cancelDrawing(true);

  drawMode = mode;
  store.setState({ drawMode: mode }, null);
  editingCustomItem = existingItem ? { type: mode, id: existingItem.id } : null;
  draftPoints = existingItem ? existingItem.coords.map(p => [...p]) : [];
  draftSmoothLevel = existingItem ? getEffectiveSmoothLevel(existingItem) : 3;

  const slider = document.getElementById('draw-smooth-level');
  if (slider) slider.value = draftSmoothLevel;
  const valEl = document.getElementById('draw-smooth-val');
  if (valEl) valEl.textContent = draftSmoothLevel === 0 ? 'Góc thẳng' : `Mức ${draftSmoothLevel}`;

  document.getElementById('map')?.classList.add('drawing-active');
  mapRef?.doubleClickZoom.disable();
  toggleCustomLayersPanel(false);

  document.getElementById('btn-draw-land')?.classList.toggle('active', mode === 'landmass');
  document.getElementById('btn-draw-poly')?.classList.toggle('active', mode === 'territory');
  document.getElementById('btn-draw-route')?.classList.toggle('active', mode === 'route');

  const show = (id, disp) => { const el = document.getElementById(id); if (el) el.style.display = disp; };
  show('draw-input-switch', 'flex');
  show('draw-balance-row', 'flex');
  show('btn-draw-undo', 'inline-block');
  show('btn-draw-finish', 'inline-block');

  setDrawInputMode('click');
  renderDraftPreview();
  updateDrawStatusBar();
  document.getElementById('draw-status-bar')?.classList.add('show');
}

export function editCustomItemStroke(type, id) {
  const br = getActiveBranch();
  if (!br) return;
  const arr = type === 'landmass'
    ? br.customLandmasses
    : (type === 'territory' ? br.customTerritories : br.customRoutes);
  const item = (arr || []).find(i => i.id === id);
  if (!item) return;

  if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) {
    const clamped = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, item.yearStart));
    store.emit('year:request', { year: clamped, silent: true });
  }
  startDrawing(type, item);
  const bounds = L.latLngBounds(item.coords);
  mapRef?.flyToBounds(bounds.pad(0.25), { duration: 0.7 });
  toast(`Đang chỉnh nét "${item.name}" — dùng Vẽ tự do, Chấm điểm hoặc Cân đối nét.`);
}

function updateDrawStatusBar() {
  const minPts = drawMode === 'route' ? 2 : 3;
  const label = drawMode === 'landmass' ? 'Vùng đất' : (drawMode === 'territory' ? 'Lãnh thổ' : 'Tuyến / Sông');
  const editTag = editingCustomItem ? ' [Sửa nét]' : '';
  const count = draftPoints.length;
  const textEl = document.getElementById('draw-status-text');
  if (!textEl) return;

  if (drawInputMode === 'freehand') {
    textEl.textContent = `${label}${editTag} (${count} mốc) — Nhấn giữ chuột trái & kéo tay tự do trên bản đồ.`;
  } else if (count < minPts) {
    textEl.textContent = `${label}${editTag} (${count} điểm) — Nhấp chuột trái chấm ít nhất ${minPts} điểm.`;
  } else {
    textEl.textContent = `${label}${editTag} (${count} điểm) — Chấm thêm, bấm "Cân đối nét" hoặc "Hoàn tất".`;
  }
}

function renderDraftPreview() {
  if (!draftDrawGroup) return;
  draftDrawGroup.clearLayers();
  if (!drawMode || draftPoints.length === 0) return;

  if (draftPoints.length <= 45) {
    draftPoints.forEach((pt, idx) => {
      L.circleMarker(pt, {
        pane: 'draftPane',
        radius: idx === 0 ? 5.2 : 3.6,
        color: '#2B2118',
        weight: 1.4,
        fillColor: idx === 0 ? '#8F2D24' : '#FAF6EC',
        fillOpacity: 1
      }).addTo(draftDrawGroup);
    });
  }

  if (draftPoints.length >= 2) {
    if (drawMode === 'landmass' && draftPoints.length >= 3) {
      const previewCoords = draftSmoothLevel > 0 ? smoothPolygonChaikin(draftPoints, draftSmoothLevel) : draftPoints;
      L.polygon(previewCoords, {
        pane: 'draftPane', color: '#9BBAC3', weight: 10, opacity: 0.45,
        fill: false, lineJoin: 'round', smoothFactor: 0.25
      }).addTo(draftDrawGroup);
      L.polygon(previewCoords, {
        pane: 'draftPane', color: '#7A6343', weight: 2.2, dashArray: '4 3',
        fillColor: '#E5DFC5', fillOpacity: 0.85, lineJoin: 'round', smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    } else if (drawMode === 'territory' && draftPoints.length >= 3) {
      const previewCoords = draftSmoothLevel > 0 ? smoothPolygonChaikin(draftPoints, draftSmoothLevel) : draftPoints;
      L.polygon(previewCoords, {
        pane: 'draftPane', color: '#8F2D24', weight: 2.2, dashArray: '5 4',
        fillColor: '#8F2D24', fillOpacity: 0.24, lineJoin: 'round', lineCap: 'round', smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    } else {
      const previewCoords = (draftPoints.length >= 3 && draftSmoothLevel > 0)
        ? smoothPolylineChaikin(draftPoints, draftSmoothLevel)
        : draftPoints;
      L.polyline(previewCoords, {
        pane: 'draftPane', color: '#2A4D69', weight: 2.8, dashArray: '6 5',
        lineCap: 'round', lineJoin: 'round', smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    }
  }
}

export function undoLastDrawPoint() {
  if (!drawMode || draftPoints.length === 0) return;
  draftPoints.pop();
  renderDraftPreview();
  updateDrawStatusBar();
}

export function handleStatusCancel() {
  if (store.get('isPickingCoords')) {
    store.emit('event:cancelPickCoords', { silent: false });
  } else {
    cancelDrawing();
  }
}

export function cancelDrawing(silent = false) {
  drawMode = null;
  editingCustomItem = null;
  draftPoints = [];
  isFreehandMouseDown = false;
  freehandStrokePoints = [];
  store.setState({ drawMode: null }, null);
  draftDrawGroup?.clearLayers();

  const mapEl = document.getElementById('map');
  if (!store.get('isMeasuringLogistics') && !store.get('isPickingCoords')) {
    mapEl?.classList.remove('drawing-active');
  }
  mapEl?.classList.remove('freehand-active');
  mapRef?.dragging.enable();
  mapRef?.doubleClickZoom.enable();

  ['btn-draw-land', 'btn-draw-poly', 'btn-draw-route'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  document.getElementById('draw-status-bar')?.classList.remove('show');
  document.getElementById('draw-modal-backdrop')?.classList.remove('open');

  if (!silent) toast('Đã hủy thao tác vẽ.');
}

/* ---------------- HỘP THOẠI LƯU & HIỂN THỊ LỚP TỰ VẼ ---------------- */
export function openSaveDrawModal() {
  const minPts = drawMode === 'route' ? 2 : 3;
  if (draftPoints.length < minPts) {
    toast(`Cần ít nhất ${minPts} điểm trên bản đồ trước khi lưu.`);
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  const isLand = drawMode === 'landmass';
  const isRoute = drawMode === 'route';

  let existing = null;
  if (editingCustomItem) {
    const arr = isLand ? br.customLandmasses : (isRoute ? br.customRoutes : br.customTerritories);
    existing = (arr || []).find(i => i.id === editingCustomItem.id) || null;
  }

  document.getElementById('draw-modal-title').textContent = existing
    ? `Cập Nhật "${existing.name}"`
    : (isLand ? 'Lưu Vùng Đất / Đảo Mới' : (isRoute ? 'Lưu Tuyến Đường / Sông Ngòi' : 'Lưu Vùng Lãnh Thổ Mới'));

  document.getElementById('draw-name').value = existing ? existing.name : '';
  document.getElementById('draw-year-start').value = existing ? existing.yearStart : (isLand ? br.timelineRange.min : br.currentYear);
  document.getElementById('draw-year-end').value = existing ? existing.yearEnd : br.timelineRange.max;
  document.getElementById('draw-notes').value = existing ? (existing.notes || '') : '';
  document.getElementById('draw-smooth').checked = draftSmoothLevel > 0;

  document.getElementById('draw-terrain-group').style.display = isLand ? 'flex' : 'none';
  document.getElementById('draw-show-label-group').style.display = isLand ? 'flex' : 'none';
  document.getElementById('draw-route-kind-group').style.display = isRoute ? 'flex' : 'none';
  document.getElementById('draw-color-style-row').style.display = isLand ? 'none' : 'grid';

  if (isLand) {
    document.getElementById('draw-terrain').value = existing ? (existing.terrain || 'delta') : 'delta';
    document.getElementById('draw-show-label').checked = existing ? (existing.showLabel !== false) : true;
  } else if (isRoute) {
    document.getElementById('draw-route-kind').value = existing ? (existing.routeKind || 'route') : 'route';
    document.getElementById('draw-style').value = existing ? (existing.lineStyle || 'dashed') : 'dashed';
    const col = existing ? existing.color : '#2A4D69';
    pickDrawColor(col, document.querySelector(`.color-dot[data-color="${col}"]`));
  } else {
    document.getElementById('draw-style').value = existing ? (existing.lineStyle || 'solid') : 'solid';
    const col = existing ? existing.color : '#8F2D24';
    pickDrawColor(col, document.querySelector(`.color-dot[data-color="${col}"]`));
  }

  document.getElementById('draw-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('draw-name')?.focus(), 50);
}

export function onRouteKindChange(kind) {
  if (kind === 'river') {
    document.getElementById('draw-style').value = 'solid';
    pickDrawColor('#4F819C', document.querySelector('.color-dot[data-color="#4F819C"]'));
  } else {
    document.getElementById('draw-style').value = 'dashed';
    pickDrawColor('#2A4D69', document.querySelector('.color-dot[data-color="#2A4D69"]'));
  }
}

export function closeSaveDrawModal() {
  document.getElementById('draw-modal-backdrop')?.classList.remove('open');
}

export function pickDrawColor(hex, btnEl) {
  selectedDrawColor = hex;
  const colorInput = document.getElementById('draw-color');
  if (colorInput) colorInput.value = hex;
  document.querySelectorAll('.color-dot').forEach(dot => dot.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
}

export function syncCustomColor(hex) {
  selectedDrawColor = hex;
  document.querySelectorAll('.color-dot').forEach(dot => dot.classList.remove('active'));
}

export function confirmSaveDrawing() {
  const name = document.getElementById('draw-name').value.trim();
  if (!name) {
    toast('Bạn hãy đặt tên cho đối tượng trước khi lưu nhé.');
    document.getElementById('draw-name')?.focus();
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  let yearStart = parseInt(document.getElementById('draw-year-start').value, 10);
  let yearEnd = parseInt(document.getElementById('draw-year-end').value, 10);
  if (Number.isNaN(yearStart)) yearStart = br.currentYear;
  if (Number.isNaN(yearEnd)) yearEnd = br.timelineRange.max;
  if (yearEnd < yearStart) [yearStart, yearEnd] = [yearEnd, yearStart];

  const useSmooth = document.getElementById('draw-smooth').checked;
  const finalSmoothLevel = useSmooth ? Math.max(1, draftSmoothLevel) : 0;

  if (!Array.isArray(br.customLandmasses)) br.customLandmasses = [];
  if (!Array.isArray(br.customTerritories)) br.customTerritories = [];
  if (!Array.isArray(br.customRoutes)) br.customRoutes = [];

  if (drawMode === 'landmass') {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('lnd-' + Date.now()),
      name,
      coords: draftPoints.map(p => [...p]),
      terrain: document.getElementById('draw-terrain').value,
      showLabel: document.getElementById('draw-show-label').checked,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customLandmasses.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customLandmasses[idx] = payload;
    } else {
      br.customLandmasses.push(payload);
    }
  } else if (drawMode === 'territory') {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('ter-' + Date.now()),
      name,
      coords: draftPoints.map(p => [...p]),
      color: selectedDrawColor,
      lineStyle: document.getElementById('draw-style').value,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customTerritories.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customTerritories[idx] = payload;
    } else {
      br.customTerritories.push(payload);
    }
  } else {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('rte-' + Date.now()),
      name,
      routeKind: document.getElementById('draw-route-kind').value,
      coords: draftPoints.map(p => [...p]),
      color: selectedDrawColor,
      lineStyle: document.getElementById('draw-style').value,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customRoutes.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customRoutes[idx] = payload;
    } else {
      br.customRoutes.push(payload);
    }
  }

  const wasEdit = Boolean(editingCustomItem);
  cancelDrawing(true);
  renderCustomDrawnLayers();
  renderCustomLayersPanel();
  store.emit('branch:save');
  toast(wasEdit ? `Đã cập nhật đường nét cho "${name}".` : `Đã lưu "${name}" (${formatYearRange(yearStart, yearEnd)}) lên bản đồ.`);
}

export function renderCustomDrawnLayers() {
  if (!landmassGroup || !customDrawGroup) return;
  landmassGroup.clearLayers();
  customDrawGroup.clearLayers();

  const br = getActiveBranch();
  if (!br) return;
  const terrainPresets = getTerrainPresets();

  (br.customLandmasses || []).forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const preset = terrainPresets[item.terrain] || terrainPresets.delta || FALLBACK_TERRAIN.delta;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;

    L.polygon(displayCoords, {
      pane: 'landmassPane', color: preset.shelf, weight: 10, opacity: 0.44,
      fill: false, lineJoin: 'round', smoothFactor: 0.25, interactive: false
    }).addTo(landmassGroup);

    const landPoly = L.polygon(displayCoords, {
      pane: 'landmassPane', color: preset.coast, weight: 2.2, opacity: 0.92,
      fillColor: preset.fill, fillOpacity: 1.0, lineJoin: 'round', smoothFactor: 0.25
    }).addTo(landmassGroup);

    landPoly.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Vùng đất tự tạo:</strong> ${preset.label}<br>
        <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú địa lý.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('landmass', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('landmass', '${item.id}')">Xóa</button>
      </div>
    `);

    if (item.showLabel !== false) {
      const center = landPoly.getBounds().getCenter();
      const labelIcon = L.divIcon({
        className: '',
        html: `<div class="landmass-label">${escapeHtml(item.name)}</div>`,
        iconSize: null
      });
      L.marker(center, { pane: 'landmassPane', icon: labelIcon, interactive: false }).addTo(landmassGroup);
    }
  });

  (br.customTerritories || []).forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;

    L.polygon(displayCoords, {
      color: item.color, weight: 6.5, opacity: 0.2, fill: false,
      lineJoin: 'round', lineCap: 'round', smoothFactor: 0.25, interactive: false
    }).addTo(customDrawGroup);

    const poly = L.polygon(displayCoords, {
      color: item.color, weight: 2.2, opacity: 0.94, dashArray: getDashArray(item.lineStyle),
      fillColor: item.color, fillOpacity: 0.24, lineJoin: 'round', lineCap: 'round', smoothFactor: 0.25
    }).addTo(customDrawGroup);

    poly.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> Lãnh thổ tự vẽ • <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú sử học.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('territory', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('territory', '${item.id}')">Xóa</button>
      </div>
    `);
  });

  (br.customRoutes || []).forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolylineChaikin(item.coords, lvl) : item.coords;
    const isRiver = item.routeKind === 'river';

    if (isRiver) {
      L.polyline(displayCoords, {
        pane: 'routePane', color: '#A9C8D8', weight: 6, opacity: 0.45,
        lineCap: 'round', lineJoin: 'round', smoothFactor: 0.25, interactive: false
      }).addTo(customDrawGroup);
    }

    const line = L.polyline(displayCoords, {
      pane: 'routePane', color: item.color, weight: isRiver ? 2.8 : 3,
      dashArray: getDashArray(item.lineStyle), opacity: 0.92,
      lineCap: 'round', lineJoin: 'round', smoothFactor: 0.25
    }).addTo(customDrawGroup);

    line.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> ${isRiver ? 'Sông ngòi tự nhiên' : 'Tuyến đường tự vẽ'} • <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú sử học.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('route', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('route', '${item.id}')">Xóa</button>
      </div>
    `);
  });

  updateCustomCountBadge();
}

export function updateCustomCountBadge() {
  const br = getActiveBranch();
  if (!br) return;
  const total = (br.customLandmasses?.length || 0)
    + (br.customTerritories?.length || 0)
    + (br.customRoutes?.length || 0);
  const el = document.getElementById('custom-count');
  if (el) el.textContent = total;
}

export function toggleCustomLayersPanel(forceState) {
  const panel = document.getElementById('custom-layers-panel');
  if (!panel) return;
  const shouldOpen = typeof forceState === 'boolean' ? forceState : !panel.classList.contains('open');
  if (shouldOpen && store.get('isMeasuringLogistics')) store.emit('ruler:toggle', false);
  panel.classList.toggle('open', shouldOpen);
  if (shouldOpen) renderCustomLayersPanel();
}

export function renderCustomLayersPanel() {
  const br = getActiveBranch();
  const listEl = document.getElementById('custom-layers-list');
  if (!br || !listEl) return;
  const terrainPresets = getTerrainPresets();

  const allItems = [
    ...(br.customLandmasses || []).map(i => ({
      ...i,
      _type: 'landmass',
      _color: (terrainPresets[i.terrain] || terrainPresets.delta || FALLBACK_TERRAIN.delta).fill,
      _label: 'Vùng đất'
    })),
    ...(br.customTerritories || []).map(i => ({ ...i, _type: 'territory', _color: i.color, _label: 'Lãnh thổ' })),
    ...(br.customRoutes || []).map(i => ({
      ...i,
      _type: 'route',
      _color: i.color,
      _label: i.routeKind === 'river' ? 'Sông ngòi' : 'Tuyến đường'
    }))
  ];

  updateCustomCountBadge();

  if (allItems.length === 0) {
    listEl.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); padding:10px 4px; text-align:center;">Nhánh "<strong>${escapeHtml(br.name)}</strong>" chưa có lớp tự tạo nào.</div>`;
    return;
  }

  listEl.innerHTML = allItems.map(item => {
    const activeNow = br.currentYear >= item.yearStart && br.currentYear <= item.yearEnd;
    return `
      <div class="custom-item">
        <div class="custom-item-top">
          <span class="custom-color-dot" style="background:${item._color}"></span>
          <span>${escapeHtml(item.name)}</span>
        </div>
        <div class="custom-item-meta">
          ${item._label} • ${formatYearRange(item.yearStart, item.yearEnd)} • ${activeNow ? '<strong style="color:var(--sage)">Đang hiện</strong>' : 'Ẩn ở mốc năm này'}
        </div>
        <div class="custom-item-actions">
          <button class="mini-btn" onclick="focusCustomItem('${item._type}', '${item.id}')">Đi tới</button>
          <button class="mini-btn" onclick="editCustomItemStroke('${item._type}', '${item.id}')">Sửa nét</button>
          <button class="mini-btn danger" onclick="deleteCustomItem('${item._type}', '${item.id}')">Xóa</button>
        </div>
      </div>
    `;
  }).join('');
}

export function focusCustomItem(type, id) {
  const br = getActiveBranch();
  if (!br) return;
  const arr = type === 'landmass'
    ? br.customLandmasses
    : (type === 'territory' ? br.customTerritories : br.customRoutes);
  const item = (arr || []).find(i => i.id === id);
  if (!item || !item.coords || item.coords.length === 0) return;

  if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) {
    const clamped = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, item.yearStart));
    store.emit('year:request', { year: clamped, silent: false });
  }
  const bounds = L.latLngBounds(item.coords);
  mapRef?.flyToBounds(bounds.pad(0.25), { duration: 0.9 });
}

export function deleteCustomItem(type, id) {
  if (!confirm('Bạn có chắc muốn xóa đối tượng này khỏi bản đồ của nhánh hiện tại?')) return;

  const br = getActiveBranch();
  if (!br) return;
  if (type === 'landmass') {
    br.customLandmasses = (br.customLandmasses || []).filter(i => i.id !== id);
  } else if (type === 'territory') {
    br.customTerritories = (br.customTerritories || []).filter(i => i.id !== id);
  } else {
    br.customRoutes = (br.customRoutes || []).filter(i => i.id !== id);
  }

  renderCustomDrawnLayers();
  renderCustomLayersPanel();
  store.emit('branch:save');
  toast('Đã xóa đối tượng tự vẽ.');
}