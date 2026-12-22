/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — BỘ QUẢN LÝ GÓI (MICRO-KERNEL PACK MANAGER)
   Hỗ trợ: Gói Giai đoạn (era), Gói Nguồn (source), Gói Tài nguyên (asset),
           Gói Tính năng (feature), Gói Hệ thống/API (system)
   ============================================================================ */

import {
  getAllPacks,
  savePackRecord,
  deletePackRecord,
  saveSourcesBulk,
  deleteSourcesByPack,
  getAllSources
} from './db.js';

const VALID_PACK_TYPES = ['era', 'source', 'asset', 'feature', 'system'];
const BUILTIN_ERA_URL = './packs/eras/vietnam-eras.json';
const BUILTIN_SOURCE_URL = './packs/sources/vn-core-references.json';
const BUILTIN_METHODOLOGY_URL = './packs/methodologies/causal-4layers.json';

let builtInSourcePackCache = null;
let builtInMethodologyPackCache = null;

let builtInEraPackCache = null;

function notifyPacksChanged(detail = {}) {
  window.dispatchEvent(new CustomEvent('packs:changed', { detail }));
}

export async function loadBuiltInEraPack() {
  if (builtInEraPackCache) return builtInEraPackCache;
  const res = await fetch(BUILTIN_ERA_URL);
  if (!res.ok) throw new Error(`Không thể nạp gói giai đoạn lõi (${res.status})`);
  builtInEraPackCache = await res.json();
  return builtInEraPackCache;
}
export async function loadBuiltInSourcePack() {
  if (builtInSourcePackCache) return builtInSourcePackCache;
  const res = await fetch(BUILTIN_SOURCE_URL);
  if (!res.ok) throw new Error(`Không thể nạp kho nguồn lõi (${res.status})`);
  builtInSourcePackCache = await res.json();
  return builtInSourcePackCache;
}

export async function loadBuiltInMethodologyPack() {
  if (builtInMethodologyPackCache) return builtInMethodologyPackCache;
  const res = await fetch(BUILTIN_METHODOLOGY_URL);
  if (!res.ok) throw new Error(`Không thể nạp lõi phương pháp 4 tầng (${res.status})`);
  builtInMethodologyPackCache = await res.json();
  return builtInMethodologyPackCache;
}
export async function getInstalledPacks() {
  const rows = await getAllPacks();
  return Array.isArray(rows) ? rows : [];
}

export async function getAvailableEras() {
  const eras = [];
  try {
    const corePack = await loadBuiltInEraPack();
    if (Array.isArray(corePack.eras)) {
      for (const era of corePack.eras) {
        eras.push({ ...era, _packId: corePack.packId, _builtIn: true });
      }
    }
  } catch (err) {
    console.warn('[PackManager] Lỗi nạp gói giai đoạn lõi:', err);
  }

  const installed = await getInstalledPacks();
  for (const pack of installed) {
    if (!pack.enabled || pack.type !== 'era') continue;
    const list = pack.payload?.eras || [];
    for (const era of list) {
      eras.push({ ...era, _packId: pack.packId, _builtIn: false });
    }
  }
  return eras;
}

export function validatePackJson(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Tệp gói không đúng định dạng JSON đối tượng.');
  }
  if (!data.packId || typeof data.packId !== 'string') {
    throw new Error('Gói thiếu trường bắt buộc "packId".');
  }
  if (!VALID_PACK_TYPES.includes(data.type)) {
    throw new Error(`Loại gói không hợp lệ: "${data.type}". Chấp nhận: ${VALID_PACK_TYPES.join(', ')}`);
  }
  if (!data.name) {
    throw new Error('Gói thiếu trường "name".');
  }
  return true;
}

export async function installPackFromJson(rawData) {
  validatePackJson(rawData);

  const jsonText = JSON.stringify(rawData);
  const sizeBytes = new Blob([jsonText]).size;

  const record = {
    packId: rawData.packId.trim(),
    type: rawData.type,
    name: String(rawData.name).trim(),
    version: String(rawData.version || '1.0.0'),
    author: String(rawData.author || 'Người dùng'),
    description: String(rawData.description || ''),
    enabled: true,
    sizeBytes,
    installedAt: Date.now(),
    payload: rawData
  };

  await savePackRecord(record);

  let indexedSources = 0;
  if (Array.isArray(rawData.sources) && rawData.sources.length > 0) {
    await deleteSourcesByPack(record.packId);
    const normalized = rawData.sources
      .filter((s) => s && (s.id || s.title))
      .map((s, idx) => ({
        id: s.id || `${record.packId}_src_${idx + 1}`,
        packId: record.packId,
        title: String(s.title || 'Tư liệu không tiêu đề'),
        author: String(s.author || 'Khuyết danh'),
        category: String(s.category || 'Sử liệu gốc'),
        yearStart: Number.isFinite(s.yearStart) ? s.yearStart : -9999,
        yearEnd: Number.isFinite(s.yearEnd) ? s.yearEnd : 9999,
        regions: Array.isArray(s.regions) ? s.regions : [],
        tags: Array.isArray(s.tags) ? s.tags : [],
        layer: [1, 2, 3, 4].includes(Number(s.layer)) ? Number(s.layer) : null,
     sourceType: String(s.sourceType || 'scholarship'),
     eraIds: Array.isArray(s.eraIds) ? s.eraIds : [],
     crossCheck: String(s.crossCheck || '').slice(0, 400),
        excerpt: String(s.excerpt || '').slice(0, 1200)
      }));
    indexedSources = await saveSourcesBulk(normalized);
  }

  notifyPacksChanged({ action: 'install', packId: record.packId, indexedSources });
  return { record, indexedSources };
}

export async function importPackFile(file) {
  if (!file) throw new Error('Chưa chọn tệp gói (.json).');
  const text = await file.text();
  const parsed = JSON.parse(text);
  return installPackFromJson(parsed);
}

export async function togglePackEnabled(packId, enabled) {
  const packs = await getInstalledPacks();
  const target = packs.find((p) => p.packId === packId);
  if (!target) throw new Error(`Không tìm thấy gói "${packId}".`);
  target.enabled = Boolean(enabled);
  await savePackRecord(target);
  notifyPacksChanged({ action: 'toggle', packId, enabled: target.enabled });
  return target;
}

export async function uninstallPack(packId) {
  await deleteSourcesByPack(packId);
  await deletePackRecord(packId);
  notifyPacksChanged({ action: 'uninstall', packId });
  return true;
}

export async function getStorageTelemetry() {
  const [packs, sources] = await Promise.all([getInstalledPacks(), getAllSources()]);
  const totalPackBytes = packs.reduce((acc, p) => acc + (p.sizeBytes || 0), 0);
  return {
    packCount: packs.length,
    enabledPackCount: packs.filter((p) => p.enabled).length,
    sourceCardCount: sources.length,
    totalPackKB: Math.round((totalPackBytes / 1024) * 10) / 10
  };
}