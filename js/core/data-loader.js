/* ================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — CORE: DATA-LOADER.JS
   Nạp lười (Lazy-load) presets.json & các tệp .geojson chuẩn GIS
   Tự động lưu đệm (cache) trong RAM để không tải lặp lại
================================================================ */

import { deepClone } from './utils.js';

let presetsCache = null;
let riversCache = null;
const stageGeoCache = new Map();

export async function loadPresets() {
  if (presetsCache) return presetsCache;
  const res = await fetch('./data/presets.json');
  if (!res.ok) throw new Error(`Không tải được data/presets.json (${res.status})`);
  presetsCache = await res.json();
  return presetsCache;
}

export async function loadRiversGeoJSON() {
  if (riversCache) return riversCache;
  const res = await fetch('./data/rivers.geojson');
  if (!res.ok) throw new Error(`Không tải được data/rivers.geojson (${res.status})`);
  riversCache = await res.json();
  return riversCache;
}

export function getStageMetaForYear(year, presets = presetsCache) {
  if (!presets || !Array.isArray(presets.stageLayers)) return null;
  const layers = presets.stageLayers;
  if (year < layers[0].minYear) return layers[0];
  return layers.find(s => year >= s.minYear && year <= s.maxYear) || layers[layers.length - 1];
}

export async function loadStageGeoJSON(year) {
  const presets = await loadPresets();
  const stageMeta = getStageMetaForYear(year, presets);
  if (!stageMeta) return null;

  const url = stageMeta.geojsonUrl;
  if (!stageGeoCache.has(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Không tải được ${url} (${res.status})`);
    stageGeoCache.set(url, await res.json());
  }

  return {
    meta: stageMeta,
    geojson: stageGeoCache.get(url)
  };
}

/* Chuyển đổi tọa độ GeoJSON [lng, lat] -> Leaflet [lat, lng] khi cần vẽ/tính toán */
export function geoRingToLatLngs(ring) {
  return ring.map(([lng, lat]) => [lat, lng]);
}

/* Tạo khung dữ liệu chuẩn cho một nhánh mới (tương thích 1.4.4 + trường cha-con 1.5b) */
export async function createDefaultBranchData({
  id = 'branch-root',
  name = 'Lịch sử gốc',
  isAlt = false,
  desc = 'Tiến trình lịch sử nền tảng Đại Nam (1802–1865)',
  parentBranchId = null,
  forkYear = null,
  forkReason = ''
} = {}) {
  const presets = await loadPresets();
  return {
    id,
    name,
    isAlt,
    desc,
    parentBranchId,
    forkYear,
    forkReason,
    createdAt: new Date().toISOString(),
    currentYear: presets.timeline.defaultYear,
    timelineRange: {
      min: presets.timeline.min,
      max: presets.timeline.max,
      label: presets.timeline.label
    },
    isCounterfactual: isAlt,
    activeBaseLayer: 'relief',
    showBaseVietnam: true,
    showBaseRivers: true,
    smartLabels: true,
    statsConfig: deepClone(presets.statsConfig),
    statKeyframes: [],
    phases: deepClone(presets.defaultPhases),
    worldStats: { economy: 70, stability: 76, logistics: 54 },
    chronicleEvents: deepClone(presets.defaultChronicleEvents),
    historicalCharacters: deepClone(presets.defaultCharacters),
    chatHistory: [
      {
        role: 'system',
        title: `Sẵn sàng mô phỏng — Nhánh "${name}"`,
        content: 'Bản 1.5a đã tách hoàn toàn dữ liệu sang <strong>GeoJSON chuẩn GIS</strong> và kho <strong>IndexedDB v3</strong> đa bảng, sẵn sàng mở rộng quy mô lớn.',
        isHtml: true
      }
    ],
    altMapEffects: [],
    mapPatches: [],
    customLandmasses: [],
    customTerritories: [],
    customRoutes: []
  };
}