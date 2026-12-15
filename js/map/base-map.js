/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5 — MAP: BASE-MAP.JS
   Bản đồ Leaflet, nạp lười GeoJSON giai đoạn & thủy văn, chống đè nhãn thông minh
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import {
  loadStageGeoJSON,
  loadRiversGeoJSON,
  getStageMetaForYear,
  geoRingToLatLngs
} from '../core/data-loader.js';
import { smoothPolygonChaikin, smoothPolylineChaikin } from './geometry.js';

let map = null;
let currentBaseLayer = null;
let renderSeq = 0;

let oceanGridGroup = null;
let landmassGroup = null;
let territoryGroup = null;
let riverGroup = null;
let routeGroup = null;
let customDrawGroup = null;
let markerGroup = null;
let altGroup = null;
let draftDrawGroup = null;

const baseLayers = {
  relief: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 13,
    maxZoom: 13,
    attribution: 'Địa hình: Esri Shaded Relief'
  }),
  physical: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 8,
    maxZoom: 12,
    attribution: 'Địa lý tự nhiên: Esri World Physical'
  }),
  clean: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 16,
    maxZoom: 16,
    attribution: 'Giấy vẽ tối giản: Esri Light Gray Base'
  })
};

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);

export function initBaseMap() {
  const mapEl = document.getElementById('map');
  if (mapEl) {
    if (mapEl._leaflet_id) {
      delete mapEl._leaflet_id;
    }
    mapEl.innerHTML = '';
  }

  map = L.map('map', {
    center: [16.15, 106.8],
    zoom: 6,
    minZoom: 3,
    maxZoom: 11,
    zoomControl: false
  });

  L.control.zoom({ position: 'bottomleft' }).addTo(map);

  map.createPane('oceanGridPane');
  map.getPane('oceanGridPane').style.zIndex = 250;
  map.getPane('oceanGridPane').style.pointerEvents = 'none';

  map.createPane('landmassPane');
  map.getPane('landmassPane').style.zIndex = 360;

  map.createPane('riverPane');
  map.getPane('riverPane').style.zIndex = 410;

  map.createPane('routePane');
  map.getPane('routePane').style.zIndex = 425;

  map.createPane('draftPane');
  map.getPane('draftPane').style.zIndex = 460;

  oceanGridGroup = L.layerGroup().addTo(map);
  landmassGroup = L.layerGroup().addTo(map);
  territoryGroup = L.layerGroup().addTo(map);
  riverGroup = L.layerGroup().addTo(map);
  routeGroup = L.layerGroup().addTo(map);
  customDrawGroup = L.layerGroup().addTo(map);
  markerGroup = L.layerGroup().addTo(map);
  altGroup = L.layerGroup().addTo(map);
  draftDrawGroup = L.layerGroup().addTo(map);

  map.on('zoomend', () => renderSmartMarkersAndEffects());

  store.on('branch:loaded', () => {
    const br = getActiveBranch();
    if (!br) return;
    const vnChk = document.getElementById('toggle-base-vn');
    if (vnChk) vnChk.checked = br.showBaseVietnam !== false;
    const rivChk = document.getElementById('toggle-base-rivers');
    if (rivChk) rivChk.checked = br.showBaseRivers !== false;
    const smartChk = document.getElementById('toggle-smart-labels');
    if (smartChk) smartChk.checked = br.smartLabels !== false;

    setBaseLayer(br.activeBaseLayer || 'relief', null, true);
  });

  store.on('year:changed', () => {
    renderBaseMapData();
  });

  store.on('map:flyTo', ({ coords, zoom = null, minZoom = null, duration = 0.9 } = {}) => {
    if (!map || !Array.isArray(coords)) return;
    const targetZoom = zoom ?? Math.max(map.getZoom(), minZoom || 7);
    map.flyTo(coords, targetZoom, { duration });
  });

  store.on('map:invalidate', () => {
    if (!map) return;
    map.invalidateSize();
    renderSmartMarkersAndEffects();
  });

  return { map, draftGroup: draftDrawGroup, landGroup: landmassGroup, customGroup: customDrawGroup };
}

export function getMapInstance() {
  return map;
}

function renderOceanGrid() {
  oceanGridGroup.clearLayers();
  const style = {
    pane: 'oceanGridPane',
    color: '#6C8A8E',
    weight: 0.75,
    opacity: 0.36,
    dashArray: '4 5',
    interactive: false
  };
  for (let lat = -60; lat <= 70; lat += 5) {
    L.polyline([[lat, -180], [lat, 180]], style).addTo(oceanGridGroup);
  }
  for (let lng = -180; lng <= 180; lng += 5) {
    L.polyline([[-70, lng], [75, lng]], style).addTo(oceanGridGroup);
  }
}

export function setBaseLayer(key, btnEl = null, skipSave = false) {
  const br = getActiveBranch();
  const mapEl = document.getElementById('map');
  if (!br || !map || !mapEl) return;

  if (currentBaseLayer) {
    map.removeLayer(currentBaseLayer);
    currentBaseLayer = null;
  }
  oceanGridGroup.clearLayers();
  mapEl.classList.remove('ocean-mode');

  if (key === 'ocean') {
    mapEl.classList.add('ocean-mode');
    renderOceanGrid();
    br.activeBaseLayer = 'ocean';
    if (!skipSave) {
      toast('Đã bật Mặt biển cổ điển — mở "Lớp" nếu muốn ẩn bản đồ Đại Nam gốc.');
    }
  } else {
    const resolvedKey = baseLayers[key] ? key : 'relief';
    currentBaseLayer = baseLayers[resolvedKey].addTo(map);
    br.activeBaseLayer = resolvedKey;
  }

  document.querySelectorAll('.layer-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.layer === br.activeBaseLayer);
  });

  if (!skipSave) store.emit('branch:save');
}

export function toggleBaseVietnam(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.showBaseVietnam = checked;
  renderBaseMapData();
  store.emit('branch:save');
}

export function toggleBaseRivers(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.showBaseRivers = checked;
  renderBaseMapData();
  store.emit('branch:save');
  toast(checked ? 'Đã bật lớp thủy văn Sông Hồng & Cửu Long.' : 'Đã ẩn lớp thủy văn nền.');
}

export function toggleSmartLabels(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.smartLabels = checked;
  renderSmartMarkersAndEffects();
  store.emit('branch:save');
  toast(checked ? 'Đã bật chống đè nhãn & phân cấp theo độ phóng.' : 'Đã tắt chống đè nhãn (hiển thị toàn bộ nhãn).');
}

export async function renderBaseMapData() {
  const br = getActiveBranch();
  if (!br || !map) return;

  const seq = ++renderSeq;
  const year = br.currentYear;

  let stageData = null;
  let riversGeo = null;
  try {
    [stageData, riversGeo] = await Promise.all([
      loadStageGeoJSON(year),
      loadRiversGeoJSON()
    ]);
  } catch (err) {
    console.error('[BaseMap] Lỗi nạp GeoJSON:', err);
    return;
  }

  /* Bỏ qua nếu người dùng đã kéo sang năm khác trong lúc chờ nạp */
  if (seq !== renderSeq) return;

  territoryGroup.clearLayers();
  riverGroup.clearLayers();
  routeGroup.clearLayers();

  const stageMeta = stageData?.meta;
  const stageGeo = stageData?.geojson;

  const stageBadge = document.getElementById('stage-layer-badge');
  if (stageBadge) {
    stageBadge.textContent = br.showBaseVietnam !== false
      ? (stageMeta?.label || 'Lớp lãnh thổ Đại Nam')
      : 'Lớp nền Việt Nam: Đang ẩn';
  }

  if (br.showBaseVietnam !== false && stageMeta && stageGeo) {
    (stageGeo.features || []).forEach(feat => {
      const key = feat.properties?.regionKey;
      const regStyle = stageMeta.regionStyles?.[key] || {
        name: feat.properties?.defaultName || 'Lãnh thổ',
        color: '#8A682C',
        fillColor: '#B58F46',
        info: ''
      };

      const ring = feat.geometry?.coordinates?.[0];
      if (!Array.isArray(ring) || ring.length < 3) return;

      /* Bỏ đỉnh khép trùng cuối của GeoJSON trước khi làm mượt đa giác kín */
      const openRing = ring.length > 3 &&
        ring[0][0] === ring[ring.length - 1][0] &&
        ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;

      const latLngs = geoRingToLatLngs(openRing);
      const smoothRegCoords = smoothPolygonChaikin(latLngs, 2);

      L.polygon(smoothRegCoords, {
        color: regStyle.color,
        weight: (stageMeta.strokeWeight || 1.8) + 4.2,
        opacity: 0.17,
        fill: false,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25,
        interactive: false
      }).addTo(territoryGroup);

      const poly = L.polygon(smoothRegCoords, {
        color: regStyle.color,
        weight: stageMeta.strokeWeight || 1.8,
        opacity: 0.94,
        dashArray: stageMeta.dashArray || '',
        fillColor: regStyle.fillColor,
        fillOpacity: stageMeta.fillOpacity ?? 0.21,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25
      }).addTo(territoryGroup);

      poly.bindPopup(`
        <div class="popup-title">${escapeHtml(regStyle.name)}</div>
        <div class="popup-meta">${escapeHtml(regStyle.info)}<br><em>Lớp giai đoạn: ${escapeHtml(stageMeta.label)} • Năm ${formatYear(year)}</em></div>
      `);
    });

    if (year >= 1858 && year <= 1883) {
      L.circle([16.0544, 108.2022], {
        radius: 48000,
        color: '#8F2D24',
        weight: 1.5,
        fillColor: '#8F2D24',
        fillOpacity: 0.16,
        dashArray: '5 4'
      }).addTo(territoryGroup).bindPopup('<div class="popup-title">Điểm nóng quân sự 1858</div><div class="popup-meta">Khu vực giao tranh và phong tỏa tại cửa biển Đà Nẵng.</div>');
    }
  }

  /* Vẽ thủy văn (Sông Hồng & Cửu Long) + Tuyến hải vận từ data/rivers.geojson */
  if (riversGeo && Array.isArray(riversGeo.features)) {
    riversGeo.features.forEach(feat => {
      const props = feat.properties || {};
      const coords = feat.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;

      const latLngs = geoRingToLatLngs(coords);
      const smoothLine = smoothPolylineChaikin(latLngs, 2);

      if (props.kind === 'maritime') {
        if (br.showBaseVietnam === false) return;
        L.polyline(smoothLine, {
          pane: 'routePane',
          color: '#2A4D69',
          weight: 2,
          dashArray: '6 6',
          opacity: 0.78,
          lineJoin: 'round',
          lineCap: 'round',
          smoothFactor: 0.25
        }).addTo(routeGroup).bindPopup(`
          <div class="popup-title">${escapeHtml(props.name || 'Tuyến hải vận Bắc - Nam')}</div>
          <div class="popup-meta">${escapeHtml(props.info || '')}</div>
        `);
      } else if (br.showBaseRivers !== false) {
        const w = props.weight || 2.2;
        L.polyline(smoothLine, {
          pane: 'riverPane',
          color: '#B5D2E0',
          weight: w + 3.2,
          opacity: 0.42,
          lineCap: 'round',
          lineJoin: 'round',
          smoothFactor: 0.25,
          interactive: false
        }).addTo(riverGroup);

        L.polyline(smoothLine, {
          pane: 'riverPane',
          color: '#4F819C',
          weight: w,
          opacity: 0.88,
          lineCap: 'round',
          lineJoin: 'round',
          smoothFactor: 0.25
        }).addTo(riverGroup).bindPopup(`
          <div class="popup-title">${escapeHtml(props.name)}</div>
          <div class="popup-meta"><strong>Thủy văn huyết mạch:</strong> ${escapeHtml(props.info || '')}</div>
        `);
      }
    });
  }

  renderSmartMarkersAndEffects();
}

function boxesOverlap(a, b, pad = 4) {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  );
}

/* Phân cấp biểu tượng & tự giãn vị trí nhãn chống đè theo độ phóng */
export function renderSmartMarkersAndEffects() {
  const br = getActiveBranch();
  if (!br || !map || !markerGroup || !altGroup) return;

  markerGroup.clearLayers();
  altGroup.clearLayers();

  const presets = store.get('presets') || {};
  const keyCities = presets.keyCities || [];
  const stageMeta = getStageMetaForYear(br.currentYear, presets);

  const zoom = map.getZoom();
  const useSmart = br.smartLabels !== false;
  const candidates = [];

  const visibleEffects = (br.altMapEffects || [])
    .filter(ef => ef.year <= br.currentYear)
    .sort((a, b) => b.year - a.year);

  visibleEffects.forEach((ef, idx) => {
    const popupHtml = `
      <div class="popup-title">[${escapeHtml(br.name)} • ${formatYear(ef.year)}]</div>
      <div class="popup-meta"><strong>${escapeHtml(ef.title)}</strong><br>${escapeHtml(ef.shortTerm)}</div>
    `;

    L.circle(ef.coords, {
      radius: ef.radius || 62000,
      color: '#8F2D24',
      weight: 1.8,
      fillColor: '#C44536',
      fillOpacity: 0.18,
      dashArray: '6 4'
    }).addTo(altGroup).bindPopup(popupHtml);

    candidates.push({
      group: altGroup,
      coords: ef.coords,
      label: `★ Biến cố ${formatYear(ef.year)}`,
      kind: 'alt',
      priority: idx === 0 ? 1 : 2.2,
      minZoom: idx === 0 ? 4 : 6,
      popupHtml
    });
  });

  if (br.showBaseVietnam !== false) {
    const citiesToShow = [...keyCities, ...(stageMeta?.extraCities || [])];
    citiesToShow.forEach(city => {
      candidates.push({
        group: markerGroup,
        coords: city.coords,
        label: city.name,
        kind: city.kind || 'capital',
        priority: city.priority || 2,
        minZoom: city.minZoom || 4,
        popupHtml: `<div class="popup-title">${escapeHtml(city.name)}</div><div class="popup-meta">${escapeHtml(city.desc)}</div>`
      });
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);
  const placedBoxes = [];

  candidates.forEach(item => {
    const pt = map.latLngToLayerPoint(item.coords);
    const estW = Math.max(76, Math.min(188, item.label.length * 6.4 + 26));
    const estH = 24;

    let showPill = true;
    let chosenOffset = [10, -Math.round(estH / 2)];

    if (useSmart) {
      if (zoom < item.minZoom) {
        showPill = false;
      } else {
        const offsets = [
          [10, -Math.round(estH / 2)],
          [-Math.round(estW / 2), -estH - 10],
          [-estW - 10, -Math.round(estH / 2)],
          [-Math.round(estW / 2), 10],
          [8, -estH - 8],
          [-estW - 8, 8]
        ];

        let found = false;
        for (const [dx, dy] of offsets) {
          const box = {
            x1: pt.x + dx,
            y1: pt.y + dy,
            x2: pt.x + dx + estW,
            y2: pt.y + dy + estH
          };
          if (!placedBoxes.some(pb => boxesOverlap(box, pb, 4))) {
            chosenOffset = [dx, dy];
            placedBoxes.push(box);
            found = true;
            break;
          }
        }
        if (!found) showPill = false;
      }
    }

    if (showPill) {
      const cls = item.kind === 'alt' ? 'city-pin alt-marker' : `city-pin ${item.kind}`;
      const dotHtml = item.kind === 'alt' ? '<span class="pulse-dot"></span>' : '<span class="dot"></span>';

      const icon = L.divIcon({
        className: '',
        html: `<div class="${cls}">${dotHtml}${escapeHtml(item.label)}</div>`,
        iconSize: null,
        iconAnchor: [-chosenOffset[0], -chosenOffset[1]]
      });

      L.marker(item.coords, { icon }).addTo(item.group).bindPopup(item.popupHtml);
    } else {
      const dotCls = item.kind === 'alt'
        ? 'city-dot-only alt'
        : (item.kind === 'port' ? 'city-dot-only port' : 'city-dot-only');

      const dotIcon = L.divIcon({
        className: '',
        html: `<div class="${dotCls}" title="${escapeHtml(item.label)}"></div>`,
        iconSize: [10, 10],
        iconAnchor: [5, 5]
      });

      L.marker(item.coords, { icon: dotIcon })
        .addTo(item.group)
        .bindTooltip(escapeHtml(item.label), { direction: 'top', offset: [0, -6] })
        .bindPopup(item.popupHtml);
    }
  });
}