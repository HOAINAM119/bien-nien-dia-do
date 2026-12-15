/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5b — MAP: SPLIT-MAP.JS
   Chế độ Màn hình đôi 2 bản đồ Leaflet song song, đồng bộ góc nhìn & mốc năm
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import {
  loadStageGeoJSON,
  loadRiversGeoJSON,
  getStageMetaForYear,
  geoRingToLatLngs
} from '../core/data-loader.js';
import {
  getEffectiveSmoothLevel,
  smoothPolygonChaikin,
  smoothPolylineChaikin
} from './geometry.js';

const TERRAIN_FILLS = {
  delta: '#E5DFC5',
  highland: '#D8C7A2',
  mountain: '#C6B494',
  arid: '#E7D4A7',
  volcanic: '#BFB5A8'
};

let leftMap = null;
let rightMap = null;
let rightBaseLayer = null;
let rightGroups = null;

let isSplitActive = false;
let syncCamera = true;
let syncYear = true;
let isSyncingCam = false;
let rightRenderSeq = 0;

let rightBranchId = null;
let rightBranchData = null;
let rightYear = 1832;
let rightBaseKey = 'relief';
let chatWasOpenBeforeSplit = false;

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);

function createTileLayer(key) {
  if (key === 'physical') {
    return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
      maxNativeZoom: 8, maxZoom: 12, attribution: 'Esri World Physical'
    });
  }
  if (key === 'clean') {
    return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxNativeZoom: 16, maxZoom: 16, attribution: 'Esri Light Gray Base'
    });
  }
  return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 13, maxZoom: 13, attribution: 'Esri Shaded Relief'
  });
}

function resolveDash(lineStyle) {
  if (lineStyle === 'dashed') return '7 5';
  if (lineStyle === 'dotted') return '2 5';
  return '';
}

function computeStatsAtYear(br, year) {
  const fallback = {
    economy: br?.worldStats?.economy ?? 70,
    stability: br?.worldStats?.stability ?? 76,
    logistics: br?.worldStats?.logistics ?? 54
  };
  const kfs = Array.isArray(br?.statKeyframes)
    ? [...br.statKeyframes].filter(k => typeof k?.year === 'number').sort((a, b) => a.year - b.year)
    : [];

  if (kfs.length === 0) return fallback;
  if (year <= kfs[0].year) return pickStats(kfs[0], fallback);
  if (year >= kfs[kfs.length - 1].year) return pickStats(kfs[kfs.length - 1], fallback);

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (year >= a.year && year <= b.year) {
      const span = Math.max(1, b.year - a.year);
      const t = (year - a.year) / span;
      const sa = pickStats(a, fallback);
      const sb = pickStats(b, fallback);
      return {
        economy: Math.round(sa.economy + (sb.economy - sa.economy) * t),
        stability: Math.round(sa.stability + (sb.stability - sa.stability) * t),
        logistics: Math.round(sa.logistics + (sb.logistics - sa.logistics) * t)
      };
    }
  }
  return fallback;
}

function pickStats(obj, fallback) {
  return {
    economy: typeof obj.economy === 'number' ? obj.economy : fallback.economy,
    stability: typeof obj.stability === 'number' ? obj.stability : fallback.stability,
    logistics: typeof obj.logistics === 'number' ? obj.logistics : fallback.logistics
  };
}

/* ---------------- KHỞI TẠO UI & ĐĂNG KÝ EVENT BUS ---------------- */
export function initSplitMap(mainMapInstance) {
  leftMap = mainMapInstance;
  injectSplitButton();
  mountSplitOverlayDOM();

  store.on('year:changed', () => {
    if (!isSplitActive) return;
    const leftBr = getActiveBranch();
    if (syncYear && leftBr) {
      rightYear = leftBr.currentYear;
      const yearInput = document.getElementById('split-year-input');
      if (yearInput) yearInput.value = rightYear;
      renderRightMapData();
    } else {
      renderSplitHUD();
    }
  });

  store.on('branch:loaded', async () => {
    if (!isSplitActive) return;
    const leftBr = getActiveBranch();
    if (leftBr) {
      if (syncYear) rightYear = leftBr.currentYear;
      rightBaseKey = leftBr.activeBaseLayer || 'relief';
      applyRightBaseLayer(rightBaseKey);
      const baseSel = document.getElementById('split-base-select');
      if (baseSel) baseSel.value = rightBaseKey;
    }
    await populateRightBranchSelect();
    await loadRightBranch(rightBranchId);
  });

  store.on('branches:changed', async () => {
    if (!isSplitActive) return;
    await populateRightBranchSelect();
    await loadRightBranch(rightBranchId);
  });

  store.on('split:open', (targetRightId) => {
    openSplitMap(targetRightId || null);
  });
}

function injectSplitButton() {
  if (document.getElementById('btn-split-map')) return;
  const cleanBtn = document.getElementById('btn-clean-view');
  if (!cleanBtn?.parentNode) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-split-map';
  btn.className = 'btn-outline';
  btn.title = 'Mở chế độ 2 bản đồ song song đối chiếu đa nhánh';
  btn.textContent = '◫ Màn hình đôi';
  btn.onclick = () => toggleSplitMap();
  cleanBtn.parentNode.insertBefore(btn, cleanBtn);
}

function mountSplitOverlayDOM() {
  const mapView = document.getElementById('map-view');
  if (!mapView || document.getElementById('split-map-pane')) return;

  /* Thẻ nhãn & chỉ số mini cho bản đồ TRÁI khi bật song song */
  const leftHud = document.createElement('div');
  leftHud.id = 'split-left-hud';
  leftHud.className = 'split-hud split-hud-left';
  leftHud.innerHTML = `
    <div class="split-hud-top">
      <span class="split-side-tag">Bản đồ Trái (Đang mở)</span>
      <span class="split-year-pill" id="split-left-year">1832</span>
    </div>
    <div class="split-hud-name" id="split-left-name">Lịch sử gốc</div>
    <div class="split-hud-stats" id="split-left-stats"></div>
  `;
  mapView.appendChild(leftHud);

  /* Khung bản đồ PHẢI + thanh điều khiển đồng bộ */
  const rightPane = document.createElement('div');
  rightPane.id = 'split-map-pane';
  rightPane.className = 'split-map-pane';
  rightPane.innerHTML = `
    <div class="split-toolbar">
      <div class="split-toolbar-row">
        <span class="split-side-tag alt">Đối chiếu</span>
        <select id="split-branch-select" class="split-branch-select" title="Chọn nhánh hiển thị ở bản đồ phải"></select>
        <select id="split-base-select" class="split-base-select" title="Đổi nền bản đồ đồng bộ cả hai bên">
          <option value="relief">Địa hình nổi</option>
          <option value="physical">Địa lý tự nhiên</option>
          <option value="clean">Giấy tối giản</option>
          <option value="ocean">Mặt biển cổ</option>
        </select>
        <button type="button" class="mini-btn split-close-btn" id="btn-split-close" title="Thoát chế độ Màn hình đôi">✕ Thoát</button>
      </div>
      <div class="split-toolbar-row split-sync-row">
        <label class="split-check">
          <input type="checkbox" id="split-sync-cam" checked />
          <span>Khóa góc nhìn</span>
        </label>
        <label class="split-check">
          <input type="checkbox" id="split-sync-year" checked />
          <span>Khóa năm</span>
        </label>
        <div class="split-custom-year-wrap" id="split-custom-year-wrap">
          <span>Năm phải:</span>
          <input type="number" id="split-year-input" class="split-year-input" value="1832" min="-5000" max="5000" />
        </div>
        <button type="button" class="mini-btn" id="btn-split-swap" title="Mở nhánh bên phải sang khung chính">⇄ Đưa sang trái</button>
      </div>
    </div>

    <div id="split-map-canvas" class="split-map-canvas"></div>

    <div class="split-hud split-hud-right" id="split-right-hud">
      <div class="split-hud-top">
        <span class="split-side-tag alt">Bản đồ Phải</span>
        <span class="split-year-pill alt" id="split-right-year">1832</span>
      </div>
      <div class="split-hud-name" id="split-right-name">—</div>
      <div class="split-hud-stats" id="split-right-stats"></div>
      <div class="split-hud-stage" id="split-right-stage"></div>
    </div>
  `;
  mapView.appendChild(rightPane);

  /* Gắn sự kiện cho thanh điều khiển bên phải */
  rightPane.querySelector('#btn-split-close').addEventListener('click', () => closeSplitMap(false));

  rightPane.querySelector('#split-branch-select').addEventListener('change', (e) => {
    loadRightBranch(e.target.value);
  });

  rightPane.querySelector('#split-base-select').addEventListener('change', (e) => {
    rightBaseKey = e.target.value;
    applyRightBaseLayer(rightBaseKey);
    window.setBaseLayer?.(rightBaseKey);
  });

  rightPane.querySelector('#split-sync-cam').addEventListener('change', (e) => {
    syncCamera = e.target.checked;
    if (syncCamera && leftMap && rightMap) {
      isSyncingCam = true;
      rightMap.setView(leftMap.getCenter(), leftMap.getZoom(), { animate: false });
      isSyncingCam = false;
    }
  });

  rightPane.querySelector('#split-sync-year').addEventListener('change', (e) => {
    syncYear = e.target.checked;
    updateYearLockUI();
    if (syncYear) {
      const leftBr = getActiveBranch();
      if (leftBr) rightYear = leftBr.currentYear;
      const inp = document.getElementById('split-year-input');
      if (inp) inp.value = rightYear;
      renderRightMapData();
    }
  });

  rightPane.querySelector('#split-year-input').addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    if (Number.isNaN(val)) return;
    rightYear = val;
    if (syncYear) {
      syncYear = false;
      const chk = document.getElementById('split-sync-year');
      if (chk) chk.checked = false;
      updateYearLockUI();
    }
    renderRightMapData();
  });

  rightPane.querySelector('#btn-split-swap').addEventListener('click', async () => {
    const leftId = store.get('activeBranchId');
    if (!rightBranchId || rightBranchId === leftId) {
      toast('Hai bên đang mở cùng một nhánh.');
      return;
    }
    const targetToLeft = rightBranchId;
    rightBranchId = leftId;
    store.emit('branch:switch', targetToLeft);
  });
}

function updateYearLockUI() {
  const wrap = document.getElementById('split-custom-year-wrap');
  const inp = document.getElementById('split-year-input');
  if (wrap) wrap.classList.toggle('unlocked', !syncYear);
  if (inp) inp.disabled = syncYear;
}

/* ---------------- BẬT / TẮT CHẾ ĐỘ MÀN HÌNH ĐÔI ---------------- */
export function toggleSplitMap() {
  if (isSplitActive) closeSplitMap(false);
  else openSplitMap();
}

export async function openSplitMap(preferredRightId = null) {
  if (!leftMap) return;
  const mapView = document.getElementById('map-view');
  if (!mapView) return;

  store.emit('view:switch', 'map');
  store.emit('ui:closeMenus');
  if (store.get('drawMode')) store.emit('draw:cancel', { silent: true });
  if (store.get('isMeasuringLogistics')) store.emit('ruler:toggle', false);

  /* Tạm thu gọn khung Can Thiệp để hai bản đồ đủ rộng trên màn hình laptop */
  const chatPanel = document.getElementById('chat-panel');
  if (chatPanel && !isSplitActive) {
    chatWasOpenBeforeSplit = !chatPanel.classList.contains('collapsed');
    if (chatWasOpenBeforeSplit) chatPanel.classList.add('collapsed');
  }

  isSplitActive = true;
  mapView.classList.add('split-active');
  document.getElementById('btn-split-map')?.classList.add('active');

  const leftBr = getActiveBranch();
  rightBaseKey = leftBr?.activeBaseLayer || 'relief';
  const baseSel = document.getElementById('split-base-select');
  if (baseSel) baseSel.value = rightBaseKey;

  const metas = await populateRightBranchSelect(preferredRightId);

  /* Nếu chỉ có 1 nhánh duy nhất, tự mở khóa năm để tiện so sánh 2 mốc thời kỳ */
  if (metas.length <= 1) {
    syncYear = false;
    const chk = document.getElementById('split-sync-year');
    if (chk) chk.checked = false;
    const minY = leftBr?.timelineRange?.min ?? 1802;
    rightYear = leftBr && leftBr.currentYear === minY ? Math.min(minY + 30, leftBr.timelineRange?.max ?? 1865) : minY;
  } else {
    syncYear = true;
    const chk = document.getElementById('split-sync-year');
    if (chk) chk.checked = true;
    rightYear = leftBr?.currentYear ?? 1832;
  }

  const yearInp = document.getElementById('split-year-input');
  if (yearInp) yearInp.value = rightYear;
  updateYearLockUI();

  initRightLeafletInstance();
  await loadRightBranch(rightBranchId);

  setTimeout(() => {
    leftMap?.invalidateSize();
    rightMap?.invalidateSize();
    if (syncCamera && leftMap && rightMap) {
      isSyncingCam = true;
      rightMap.setView(leftMap.getCenter(), leftMap.getZoom(), { animate: false });
      isSyncingCam = false;
    }
  }, 120);

  toast(metas.length > 1
    ? 'Đã bật Màn hình đôi — kéo bản đồ hoặc thanh thời gian để đối chiếu song song.'
    : 'Đã bật Màn hình đôi — hiện có 1 nhánh nên đã mở Khóa năm để đối chiếu 2 thời kỳ.');
}

export function closeSplitMap(silent = false) {
  if (!isSplitActive) return;
  isSplitActive = false;

  detachCameraSync();
  if (rightMap) {
    rightMap.remove();
    rightMap = null;
  }
  rightBaseLayer = null;
  rightGroups = null;

  const canvas = document.getElementById('split-map-canvas');
  if (canvas) {
    if (canvas._leaflet_id) delete canvas._leaflet_id;
    canvas.innerHTML = '';
  }

  document.getElementById('map-view')?.classList.remove('split-active');
  document.getElementById('btn-split-map')?.classList.remove('active');

  if (chatWasOpenBeforeSplit) {
    document.getElementById('chat-panel')?.classList.remove('collapsed');
    chatWasOpenBeforeSplit = false;
  }

  setTimeout(() => store.emit('map:invalidate'), 120);
  if (!silent) toast('Đã thoát chế độ Màn hình đôi.');
}

/* ---------------- KHỞI TẠO & ĐỒNG BỘ BẢN ĐỒ PHẢI ---------------- */
function onLeftCameraMove() {
  if (!syncCamera || isSyncingCam || !leftMap || !rightMap) return;
  isSyncingCam = true;
  rightMap.setView(leftMap.getCenter(), leftMap.getZoom(), { animate: false });
  isSyncingCam = false;
}

function onRightCameraMove() {
  if (!syncCamera || isSyncingCam || !leftMap || !rightMap) return;
  isSyncingCam = true;
  leftMap.setView(rightMap.getCenter(), rightMap.getZoom(), { animate: false });
  isSyncingCam = false;
}

function attachCameraSync() {
  if (!leftMap || !rightMap) return;
  leftMap.on('move', onLeftCameraMove);
  leftMap.on('zoom', onLeftCameraMove);
  rightMap.on('move', onRightCameraMove);
  rightMap.on('zoom', onRightCameraMove);
}

function detachCameraSync() {
  if (leftMap) {
    leftMap.off('move', onLeftCameraMove);
    leftMap.off('zoom', onLeftCameraMove);
  }
  if (rightMap) {
    rightMap.off('move', onRightCameraMove);
    rightMap.off('zoom', onRightCameraMove);
  }
}

function initRightLeafletInstance() {
  detachCameraSync();
  if (rightMap) {
    rightMap.remove();
    rightMap = null;
  }

  const canvas = document.getElementById('split-map-canvas');
  if (!canvas) return;
  if (canvas._leaflet_id) delete canvas._leaflet_id;
  canvas.innerHTML = '';

  const center = leftMap ? leftMap.getCenter() : [16.15, 106.8];
  const zoom = leftMap ? leftMap.getZoom() : 6;

  rightMap = L.map(canvas, {
    center,
    zoom,
    minZoom: 3,
    maxZoom: 11,
    zoomControl: false
  });
  L.control.zoom({ position: 'bottomright' }).addTo(rightMap);

  rightMap.createPane('oceanGridPane').style.zIndex = 250;
  rightMap.getPane('oceanGridPane').style.pointerEvents = 'none';
  rightMap.createPane('landmassPane').style.zIndex = 360;
  rightMap.createPane('riverPane').style.zIndex = 410;
  rightMap.createPane('routePane').style.zIndex = 425;

  rightGroups = {
    ocean: L.layerGroup().addTo(rightMap),
    landmass: L.layerGroup().addTo(rightMap),
    territory: L.layerGroup().addTo(rightMap),
    river: L.layerGroup().addTo(rightMap),
    route: L.layerGroup().addTo(rightMap),
    custom: L.layerGroup().addTo(rightMap),
    alt: L.layerGroup().addTo(rightMap),
    city: L.layerGroup().addTo(rightMap)
  };

  applyRightBaseLayer(rightBaseKey);
  attachCameraSync();
}

function applyRightBaseLayer(key) {
  if (!rightMap || !rightGroups) return;
  const canvas = document.getElementById('split-map-canvas');

  if (rightBaseLayer) {
    rightMap.removeLayer(rightBaseLayer);
    rightBaseLayer = null;
  }
  rightGroups.ocean.clearLayers();
  canvas?.classList.remove('ocean-mode');

  if (key === 'ocean') {
    canvas?.classList.add('ocean-mode');
    const style = {
      pane: 'oceanGridPane', color: '#6C8A8E', weight: 0.75,
      opacity: 0.36, dashArray: '4 5', interactive: false
    };
    for (let lat = -60; lat <= 70; lat += 5) {
      L.polyline([[lat, -180], [lat, 180]], style).addTo(rightGroups.ocean);
    }
    for (let lng = -180; lng <= 180; lng += 5) {
      L.polyline([[-70, lng], [75, lng]], style).addTo(rightGroups.ocean);
    }
  } else {
    rightBaseLayer = createTileLayer(key).addTo(rightMap);
  }
}

/* ---------------- NẠP NHÁNH PHẢI & VẼ DỮ LIỆU ĐỊA ĐỒ ---------------- */
async function populateRightBranchSelect(preferredId = null) {
  const metas = await dbAPI.getAllBranchesMeta();
  const sel = document.getElementById('split-branch-select');
  const leftId = store.get('activeBranchId');

  if (preferredId && metas.some(m => m.id === preferredId)) {
    rightBranchId = preferredId;
  } else if (!rightBranchId || !metas.some(m => m.id === rightBranchId)) {
    const other = metas.find(m => m.id !== leftId);
    rightBranchId = other ? other.id : (metas[0]?.id || leftId);
  }

  if (sel) {
    sel.innerHTML = metas.map(m => {
      const suffix = m.id === leftId ? ' (Đang mở bên trái)' : '';
      return `<option value="${escapeHtml(m.id)}" ${m.id === rightBranchId ? 'selected' : ''}>${escapeHtml(m.name)}${suffix}</option>`;
    }).join('');
  }
  return metas;
}

async function loadRightBranch(branchId) {
  if (!branchId) return;
  rightBranchId = branchId;
  rightBranchData = await dbAPI.getBranchPayload(branchId);
  if (!rightBranchData) return;

  const sel = document.getElementById('split-branch-select');
  if (sel && sel.value !== branchId) sel.value = branchId;

  await renderRightMapData();
}

async function renderRightMapData() {
  if (!isSplitActive || !rightMap || !rightGroups || !rightBranchData) return;

  const seq = ++rightRenderSeq;
  const br = rightBranchData;
  const year = rightYear;

  let stageData = null;
  let riversGeo = null;
  try {
    [stageData, riversGeo] = await Promise.all([
      loadStageGeoJSON(year),
      loadRiversGeoJSON()
    ]);
  } catch (err) {
    console.error('[SplitMap] Lỗi nạp GeoJSON bản đồ phải:', err);
    return;
  }
  if (seq !== rightRenderSeq || !rightMap) return;

  rightGroups.landmass.clearLayers();
  rightGroups.territory.clearLayers();
  rightGroups.river.clearLayers();
  rightGroups.route.clearLayers();
  rightGroups.custom.clearLayers();
  rightGroups.alt.clearLayers();
  rightGroups.city.clearLayers();

  const stageMeta = stageData?.meta;
  const stageGeo = stageData?.geojson;

  /* 1. Lớp lãnh thổ Đại Nam theo giai đoạn */
  if (br.showBaseVietnam !== false && stageMeta && stageGeo) {
    (stageGeo.features || []).forEach(feat => {
      const key = feat.properties?.regionKey;
      const regStyle = stageMeta.regionStyles?.[key] || {
        name: feat.properties?.defaultName || 'Lãnh thổ',
        color: '#8A682C', fillColor: '#B58F46', info: ''
      };
      const ring = feat.geometry?.coordinates?.[0];
      if (!Array.isArray(ring) || ring.length < 3) return;
      const openRing = ring.length > 3 &&
        ring[0][0] === ring[ring.length - 1][0] &&
        ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1) : ring;
      const smoothCoords = smoothPolygonChaikin(geoRingToLatLngs(openRing), 2);

      L.polygon(smoothCoords, {
        color: regStyle.color,
        weight: stageMeta.strokeWeight || 1.8,
        opacity: 0.92,
        dashArray: stageMeta.dashArray || '',
        fillColor: regStyle.fillColor,
        fillOpacity: stageMeta.fillOpacity ?? 0.21,
        lineJoin: 'round',
        lineCap: 'round'
      }).addTo(rightGroups.territory).bindPopup(`
        <div class="popup-title">${escapeHtml(regStyle.name)}</div>
        <div class="popup-meta">${escapeHtml(br.name)} • Năm ${formatYear(year)}</div>
      `);
    });
  }

  /* 2. Thủy văn & tuyến hải vận */
  if (riversGeo && Array.isArray(riversGeo.features)) {
    riversGeo.features.forEach(feat => {
      const props = feat.properties || {};
      const coords = feat.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;
      const smoothLine = smoothPolylineChaikin(geoRingToLatLngs(coords), 2);

      if (props.kind === 'maritime') {
        if (br.showBaseVietnam === false) return;
        L.polyline(smoothLine, {
          pane: 'routePane', color: '#2A4D69', weight: 1.8, dashArray: '6 6', opacity: 0.72
        }).addTo(rightGroups.route);
      } else if (br.showBaseRivers !== false) {
        L.polyline(smoothLine, {
          pane: 'riverPane', color: '#4F819C', weight: props.weight || 2, opacity: 0.85
        }).addTo(rightGroups.river);
      }
    });
  }

  /* 3. Các lớp tự tạo của nhánh phải lọc theo khoảng năm */
  const inRange = (item) => {
    const yStart = typeof item.yearStart === 'number' ? item.yearStart : -99999;
    const yEnd = typeof item.yearEnd === 'number' ? item.yearEnd : 99999;
    return year >= yStart && year <= yEnd;
  };

  (br.customLandmasses || []).filter(inRange).forEach(item => {
    if (!Array.isArray(item.coords) || item.coords.length < 3) return;
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    L.polygon(pts, {
      pane: 'landmassPane',
      color: '#7A6343',
      weight: 1.8,
      fillColor: TERRAIN_FILLS[item.terrain] || '#E5DFC5',
      fillOpacity: 0.92
    }).addTo(rightGroups.landmass).bindPopup(`<div class="popup-title">${escapeHtml(item.name)}</div><div class="popup-meta">${escapeHtml(item.notes || 'Vùng đất tự tạo')}</div>`);
  });

  (br.customTerritories || []).filter(inRange).forEach(item => {
    if (!Array.isArray(item.coords) || item.coords.length < 3) return;
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    L.polygon(pts, {
      color: item.color || '#8F2D24',
      weight: 2,
      dashArray: resolveDash(item.lineStyle),
      fillColor: item.color || '#8F2D24',
      fillOpacity: 0.24
    }).addTo(rightGroups.custom).bindPopup(`<div class="popup-title">${escapeHtml(item.name)}</div><div class="popup-meta">${escapeHtml(item.notes || 'Lãnh thổ tự vẽ')}</div>`);
  });

  (br.customRoutes || []).filter(inRange).forEach(item => {
    if (!Array.isArray(item.coords) || item.coords.length < 2) return;
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolylineChaikin(item.coords, lvl) : item.coords;
    const isRiver = item.routeKind === 'river';
    L.polyline(pts, {
      pane: isRiver ? 'riverPane' : 'routePane',
      color: item.color || (isRiver ? '#4F819C' : '#2A4D69'),
      weight: isRiver ? 2.6 : 2.3,
      dashArray: isRiver ? '' : resolveDash(item.lineStyle)
    }).addTo(rightGroups.custom).bindPopup(`<div class="popup-title">${escapeHtml(item.name)}</div><div class="popup-meta">${escapeHtml(item.notes || '')}</div>`);
  });

  /* 4. Điểm nóng can thiệp phản thực (altMapEffects) */
  (br.altMapEffects || []).filter(ef => ef.year <= year).forEach(ef => {
    const popupHtml = `
      <div class="popup-title">[${escapeHtml(br.name)} • ${formatYear(ef.year)}]</div>
      <div class="popup-meta"><strong>${escapeHtml(ef.title)}</strong><br>${escapeHtml(ef.shortTerm || '')}</div>
    `;
    L.circle(ef.coords, {
      radius: ef.radius || 62000,
      color: '#8F2D24', weight: 1.8, fillColor: '#C44536', fillOpacity: 0.2, dashArray: '6 4'
    }).addTo(rightGroups.alt).bindPopup(popupHtml);

    const icon = L.divIcon({
      className: '',
      html: `<div class="city-pin alt-marker"><span class="pulse-dot"></span>★ ${escapeHtml(formatYear(ef.year))}</div>`,
      iconSize: null,
      iconAnchor: [-8, 12]
    });
    L.marker(ef.coords, { icon }).addTo(rightGroups.alt).bindPopup(popupHtml);
  });

  /* 5. Đô thị trọng yếu gọn nhẹ (chấm + tooltip chống rối) */
  if (br.showBaseVietnam !== false) {
    const presets = store.get('presets') || {};
    const cities = [...(presets.keyCities || []), ...(stageMeta?.extraCities || [])];
    cities.forEach(city => {
      const dotCls = city.kind === 'port' ? 'city-dot-only port' : 'city-dot-only';
      const icon = L.divIcon({
        className: '',
        html: `<div class="${dotCls}" title="${escapeHtml(city.name)}"></div>`,
        iconSize: [10, 10],
        iconAnchor: [5, 5]
      });
      L.marker(city.coords, { icon })
        .addTo(rightGroups.city)
        .bindTooltip(escapeHtml(city.name), { direction: 'top', offset: [0, -6] })
        .bindPopup(`<div class="popup-title">${escapeHtml(city.name)}</div><div class="popup-meta">${escapeHtml(city.desc || '')}</div>`);
    });
  }

  renderSplitHUD(stageMeta);
}

function renderSplitHUD(stageMeta = null) {
  const leftBr = getActiveBranch();
  const rightBr = rightBranchData;
  if (!leftBr || !rightBr) return;

  const leftStats = computeStatsAtYear(leftBr, leftBr.currentYear);
  const rightStats = computeStatsAtYear(rightBr, rightYear);

  const lName = document.getElementById('split-left-name');
  const lYear = document.getElementById('split-left-year');
  const lStatsEl = document.getElementById('split-left-stats');
  if (lName) lName.textContent = leftBr.name;
  if (lYear) lYear.textContent = formatYear(leftBr.currentYear);
  if (lStatsEl) {
    lStatsEl.innerHTML = `
      <span>Ngân khố: <strong>${leftStats.economy}</strong></span>
      <span>Nội trị: <strong>${leftStats.stability}</strong></span>
      <span>Hậu cần: <strong>${leftStats.logistics}</strong></span>
    `;
  }

  const fmtDelta = (rVal, lVal) => {
    const diff = rVal - lVal;
    if (diff === 0) return `<em class="s-eq">=</em>`;
    return diff > 0
      ? `<em class="s-up">+${diff}</em>`
      : `<em class="s-dn">${diff}</em>`;
  };

  const rName = document.getElementById('split-right-name');
  const rYear = document.getElementById('split-right-year');
  const rStatsEl = document.getElementById('split-right-stats');
  const rStageEl = document.getElementById('split-right-stage');

  if (rName) rName.textContent = rightBr.name;
  if (rYear) rYear.textContent = formatYear(rightYear);
  if (rStatsEl) {
    rStatsEl.innerHTML = `
      <span>Ngân khố: <strong>${rightStats.economy}</strong> ${fmtDelta(rightStats.economy, leftStats.economy)}</span>
      <span>Nội trị: <strong>${rightStats.stability}</strong> ${fmtDelta(rightStats.stability, leftStats.stability)}</span>
      <span>Hậu cần: <strong>${rightStats.logistics}</strong> ${fmtDelta(rightStats.logistics, leftStats.logistics)}</span>
    `;
  }
  if (rStageEl) {
    const meta = stageMeta || getStageMetaForYear(rightYear, store.get('presets') || {});
    rStageEl.textContent = rightBr.showBaseVietnam !== false
      ? (meta?.label || '')
      : 'Lớp nền Việt Nam: Đang ẩn';
  }
}