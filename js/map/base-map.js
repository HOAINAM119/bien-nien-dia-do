/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — MAP: BASE-MAP.JS (CHẶNG 6B)
   Nền địa hình & biển sạch 100% nhãn hiện đại, hòa trộn địa hình kiểu HOI4,
   thay vòng tròn khoanh đỏ biến cố bằng Bộ Biểu tượng Chiến lược SVG cổ điển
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
import { createCartoLeafletIcon, inferCartoTypeFromPatch } from './carto-icons.js';

let map = null;
let currentBaseLayer = null;
let renderSeq = 0;

let oceanGridGroup = null;
let landmassGroup = null;
let territoryGroup = null;
let meshGroup = null;
let riverGroup = null;
let routeGroup = null;
let customDrawGroup = null;
let markerGroup = null;
let altGroup = null;
let draftDrawGroup = null;

const baseLayers = {
  relief: L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    {
      maxNativeZoom: 13,
      maxZoom: 13,
      className: 'clean-relief-tiles',
      attribution: 'Địa hình nổi sạch nhãn: © Esri World Shaded Relief'
    }
  ),
  physical: L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}',
    {
      maxNativeZoom: 8,
      maxZoom: 12,
      className: 'clean-physical-tiles',
      attribution: 'Địa đồ Tự nhiên sạch nhãn: © Esri — US National Park Service'
    }
  )
};

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);

export function isLegacyNguyenBranch(br, year = null) {
  if (!br) return false;
  const y = Number.isFinite(Number(year)) ? Number(year) : Number(br.currentYear ?? 1832);
  if (br.eraId && br.eraId !== 'nguyen-dai-nam') return false;
  return y >= 1802 && y <= 1945;
}

function injectBaseMap4AStyles() {
  if (document.getElementById('basemap-4a-styles')) return;
  const style = document.createElement('style');
  style.id = 'basemap-4a-styles';
  style.textContent = `
    #map {
      background: #D8CEBA !important;
    }
    .leaflet-tile-pane {
      filter: contrast(1.05) saturate(0.88) sepia(0.08);
    }
    .leaflet-tile-container img.leaflet-tile {
      outline: 1px solid transparent;
    }
    .leaflet-territoryPane-pane {
      mix-blend-mode: multiply;
    }
  `;
  document.head.appendChild(style);
}

function injectEraCitiesToggleUI() {
  if (document.getElementById('toggle-era-cities')) return;
  const smartEl = document.getElementById('toggle-smart-labels');
  const hostRow = smartEl?.closest('label') || smartEl?.parentElement;
  if (!hostRow || !hostRow.parentElement) return;

  const label = document.createElement('label');
  label.className = hostRow.className || '';
  label.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:pointer;';
  label.innerHTML = `
    <input type="checkbox" id="toggle-era-cities" onchange="toggleEraCities(this.checked)" />
    <span>Hiện thêm địa danh phụ của giai đoạn</span>
  `;
  hostRow.insertAdjacentElement('afterend', label);
}

export function initBaseMap() {
  injectBaseMap4AStyles();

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
    maxZoom: 12,
    zoomControl: false
  });

  L.control.zoom({ position: 'bottomleft' }).addTo(map);

  map.createPane('oceanGridPane');
  map.getPane('oceanGridPane').style.zIndex = 250;
  map.getPane('oceanGridPane').style.pointerEvents = 'none';

  map.createPane('landmassPane');
  map.getPane('landmassPane').style.zIndex = 360;

  map.createPane('territoryPane');
  map.getPane('territoryPane').style.zIndex = 385;

  map.createPane('borderPane');
  map.getPane('borderPane').style.zIndex = 398;

  map.createPane('riverPane');
  map.getPane('riverPane').style.zIndex = 410;

  map.createPane('routePane');
  map.getPane('routePane').style.zIndex = 425;

  map.createPane('draftPane');
  map.getPane('draftPane').style.zIndex = 460;

  oceanGridGroup = L.layerGroup().addTo(map);
  landmassGroup = L.layerGroup().addTo(map);
  territoryGroup = L.layerGroup().addTo(map);
  meshGroup = L.layerGroup().addTo(map);
  riverGroup = L.layerGroup().addTo(map);
  routeGroup = L.layerGroup().addTo(map);
  customDrawGroup = L.layerGroup().addTo(map);
  markerGroup = L.layerGroup().addTo(map);
  altGroup = L.layerGroup().addTo(map);
  draftDrawGroup = L.layerGroup().addTo(map);

  injectEraCitiesToggleUI();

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
    const cityChk = document.getElementById('toggle-era-cities');
    if (cityChk) cityChk.checked = br.showEraCities === true;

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

export function getTerritoryContext() {
  return {
    map,
    territoryGroup,
    meshGroup,
    territoryPane: 'territoryPane',
    borderPane: 'borderPane'
  };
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

  const normalizedKey = key === 'clean' ? 'physical' : key;

  if (currentBaseLayer) {
    map.removeLayer(currentBaseLayer);
    currentBaseLayer = null;
  }
  oceanGridGroup.clearLayers();
  mapEl.classList.remove('ocean-mode');

  if (normalizedKey === 'ocean') {
    mapEl.classList.add('ocean-mode');
    renderOceanGrid();
    br.activeBaseLayer = 'ocean';
    if (!skipSave) {
      toast('Đã bật Mặt biển cổ điển (sạch nhãn hiện đại).');
    }
  } else {
    const resolvedKey = baseLayers[normalizedKey] ? normalizedKey : 'relief';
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
  toast(checked ? 'Đã bật lớp thủy văn tự nhiên.' : 'Đã ẩn lớp thủy văn nền.');
}

export function toggleSmartLabels(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.smartLabels = checked;
  renderSmartMarkersAndEffects();
  store.emit('branch:save');
  toast(checked ? 'Đã bật chống đè nhãn & phân cấp theo độ phóng.' : 'Đã tắt chống đè nhãn.');
}

export function toggleEraCities(checked) {
  const br = getActiveBranch();
  if (!br) return;
  br.showEraCities = Boolean(checked);
  renderSmartMarkersAndEffects();
  store.emit('branch:save');
  toast(checked ? 'Đã bật nhãn địa danh phụ của giai đoạn.' : 'Đã ẩn địa danh phụ trên bản đồ.');
}

export async function renderBaseMapData() {
  const br = getActiveBranch();
  if (!br || !map) return;

  const seq = ++renderSeq;
  const year = br.currentYear;
  const isNguyen = isLegacyNguyenBranch(br, year);

  let stageData = null;
  let riversGeo = null;
  try {
    const [sRes, rRes] = await Promise.all([
      isNguyen ? loadStageGeoJSON(year) : Promise.resolve(null),
      loadRiversGeoJSON()
    ]);
    stageData = sRes;
    riversGeo = rRes;
  } catch (err) {
    console.error('[BaseMap] Lỗi nạp GeoJSON:', err);
    return;
  }

  if (seq !== renderSeq) return;

  territoryGroup.clearLayers();
  riverGroup.clearLayers();
  routeGroup.clearLayers();

  const stageMeta = stageData?.meta;
  const stageGeo = stageData?.geojson;

  const stageBadge = document.getElementById('stage-layer-badge');
  if (stageBadge) {
    if (br.showBaseVietnam === false) {
      stageBadge.textContent = 'Lớp lãnh thổ nền: Đang ẩn';
    } else if (isNguyen && stageMeta?.label) {
      stageBadge.textContent = stageMeta.label;
    } else {
      const polityTitle = br.polity || br.name || 'Giai đoạn tùy chỉnh';
      stageBadge.textContent = `Lớp: ${polityTitle} • ${formatYear(year)} (GIS Lai v1.6 • 6 Tác nhân)`;
    }
  }

  const meshHandled = { handled: false };
  store.emit('map:renderProvinceMesh', { branch: br, year, meshGroup, state: meshHandled });

  /* Lớp dự phòng nếu Province Mesh không bật */
  if (!meshHandled.handled && br.showBaseVietnam !== false && isNguyen && stageMeta && stageGeo) {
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

      const openRing = ring.length > 3 &&
        ring[0][0] === ring[ring.length - 1][0] &&
        ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;

      const latLngs = geoRingToLatLngs(openRing);
      const smoothRegCoords = smoothPolygonChaikin(latLngs, 2);

      L.polygon(smoothRegCoords, {
        pane: 'borderPane',
        color: regStyle.color,
        weight: (stageMeta.strokeWeight || 1.8) + 3.5,
        opacity: 0.22,
        fill: false,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25,
        interactive: false
      }).addTo(territoryGroup);

      const poly = L.polygon(smoothRegCoords, {
        pane: 'territoryPane',
        color: regStyle.color,
        weight: stageMeta.strokeWeight || 1.8,
        opacity: 0.92,
        dashArray: stageMeta.dashArray || '',
        fillColor: regStyle.fillColor,
        fillOpacity: 0.42,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25
      }).addTo(territoryGroup);

      poly.bindPopup(`
        <div class="popup-title">${escapeHtml(regStyle.name)}</div>
        <div class="popup-meta">${escapeHtml(regStyle.info)}<br><em>Lớp giai đoạn: ${escapeHtml(stageMeta.label)} • Năm ${formatYear(year)}</em></div>
      `);
    });
  }

  /* Mốc chiến sự lịch sử 1858 Đà Nẵng: dùng Hai thanh kiếm giao đấu thay vì vòng tròn đỏ */
  if (br.showBaseVietnam !== false && isNguyen && year >= 1858 && year <= 1860) {
    L.marker([16.07, 108.22], {
      icon: createCartoLeafletIcon('battle', { label: 'Chiến sự Đà Nẵng 1858', size: 34 }),
      zIndexOffset: 620
    }).addTo(territoryGroup).bindPopup(
      '<div class="popup-title">Chiến sự cửa biển Đà Nẵng (1858–1860)</div><div class="popup-meta">Liên quân Pháp – Tây Ban Nha nổ súng tấn công và phong tỏa vịnh Đà Nẵng.</div>'
    );
  }

  /* Vẽ thủy văn tự nhiên */
  if (riversGeo && Array.isArray(riversGeo.features)) {
    riversGeo.features.forEach(feat => {
      const props = feat.properties || {};
      const coords = feat.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;

      const latLngs = geoRingToLatLngs(coords);
      const smoothLine = smoothPolylineChaikin(latLngs, 2);

      if (props.kind === 'maritime') {
        if (br.showBaseVietnam === false || !isNguyen) return;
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
        const w = Math.min(2.1, Math.max(1.0, (props.weight || 1.7) * 0.72));

        L.polyline(smoothLine, {
          pane: 'riverPane',
          color: '#A9C8DA',
          weight: w + 1.8,
          opacity: 0.28,
          lineCap: 'round',
          lineJoin: 'round',
          smoothFactor: 0.4,
          interactive: false
        }).addTo(riverGroup);

        L.polyline(smoothLine, {
          pane: 'riverPane',
          color: '#2B6487',
          weight: w,
          opacity: 0.86,
          lineCap: 'round',
          lineJoin: 'round',
          smoothFactor: 0.4
        }).addTo(riverGroup).bindPopup(`
          <div class="popup-title">${escapeHtml(props.name)}</div>
          <div class="popup-meta"><strong>Thủy văn tự nhiên:</strong> ${escapeHtml(props.info || '')}</div>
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

/* Hiển thị biến cố bằng Bộ Biểu tượng SVG (không vẽ vòng tròn đỏ thô) */
export function renderSmartMarkersAndEffects() {
  const br = getActiveBranch();
  if (!br || !map || !markerGroup || !altGroup) return;

  markerGroup.clearLayers();
  altGroup.clearLayers();

  const presets = store.get('presets') || {};
  const isNguyen = isLegacyNguyenBranch(br, br.currentYear);
  const stageMeta = isNguyen ? getStageMetaForYear(br.currentYear, presets) : null;

  const zoom = map.getZoom();
  const useSmart = br.smartLabels !== false;
  const showCities = br.showEraCities === true;
  const candidates = [];

  /* Chỉ hiển thị biểu tượng biến cố đang có hiệu lực (trong vòng 25 năm quanh mốc năm, hoặc tất cả nếu năm gần) */
  const visibleEffects = (br.altMapEffects || [])
    .filter(ef => ef && Array.isArray(ef.coords) && ef.year <= br.currentYear)
    .sort((a, b) => b.year - a.year);

  /* Tránh đặt đè biểu tượng nếu mapPatches đã vẽ biểu tượng ngay cùng tọa độ của sự kiện đó */
  const activePatchCoords = (br.mapPatches || [])
    .filter(p => p && p.kind !== 'route' && br.currentYear >= (p.yearStart ?? -99999) && br.currentYear <= (p.yearEnd ?? 99999))
    .map(p => (Array.isArray(p.coords) && typeof p.coords[0] === 'number' ? p.coords : null))
    .filter(Boolean);

  visibleEffects.forEach((ef, idx) => {
    const popupHtml = `
      <div class="popup-title">[${escapeHtml(br.name)} • ${escapeHtml(formatYear(ef.year))}]</div>
      <div class="popup-meta"><strong>${escapeHtml(ef.title)}</strong><br>${escapeHtml(ef.shortTerm || '')}</div>
    `;

    const hasOverlappingPatch = activePatchCoords.some(
      pt => Math.hypot(pt[0] - ef.coords[0], pt[1] - ef.coords[1]) < 0.08
    );
    if (hasOverlappingPatch) return;

    const cartoType = inferCartoTypeFromPatch(ef);
    const showLabel = idx === 0 || zoom >= 6;
    const shortTitle = ef.title && ef.title.length > 26 ? `${ef.title.slice(0, 25)}…` : ef.title;

    const icon = createCartoLeafletIcon(cartoType, {
      label: showLabel ? `${shortTitle} (${formatYear(ef.year)})` : '',
      size: idx === 0 ? 34 : 28
    });

    L.marker(ef.coords, {
      icon,
      zIndexOffset: idx === 0 ? 660 : 560
    }).addTo(altGroup).bindPopup(popupHtml);
  });

  /* Địa danh phụ của giai đoạn (chỉ hiện khi người dùng bật ô tùy chọn) */
  if (showCities && br.showBaseVietnam !== false) {
    let citiesToShow = [];
    if (Array.isArray(br.eraCities) && br.eraCities.length > 0) {
      citiesToShow = br.eraCities;
    } else if (isNguyen) {
      citiesToShow = [...(presets.keyCities || []), ...(stageMeta?.extraCities || [])];
    }

    citiesToShow.forEach(city => {
      if (!Array.isArray(city.coords) || city.coords.length < 2) return;
      candidates.push({
        group: markerGroup,
        coords: city.coords,
        label: city.name,
        kind: city.kind || 'capital',
        priority: city.priority || 2,
        minZoom: city.minZoom || 4,
        popupHtml: `<div class="popup-title">${escapeHtml(city.name)}</div><div class="popup-meta">${escapeHtml(city.desc || '')}</div>`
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
          [-Math.round(estW / 2), 10]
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
      const cls = `city-pin ${item.kind}`;
      const icon = L.divIcon({
        className: '',
        html: `<div class="${cls}"><span class="dot"></span>${escapeHtml(item.label)}</div>`,
        iconSize: null,
        iconAnchor: [-chosenOffset[0], -chosenOffset[1]]
      });
      L.marker(item.coords, { icon }).addTo(item.group).bindPopup(item.popupHtml);
    }
  });
}

Object.assign(window, { toggleEraCities });