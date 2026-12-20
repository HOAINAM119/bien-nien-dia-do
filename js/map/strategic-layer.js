/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.6 — MAP: STRATEGIC-LAYER.JS (CHẶNG 6B.3)
   Lớp điểm chiến lược động phân 4 cấp thành theo tầm quan trọng:
   - palace (Kinh đô đa lầu gác) > major_citadel (Thành trì lớn / Cố đô)
   - medium_citadel (Thành trì vừa / Lầu gác) > fortress (Pháo đài / Biên trấn)
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
import { getTerritoryContext } from './base-map.js';
import { createCartoLeafletIcon, normalizeCartoType } from './carto-icons.js';

let strategicGroup = null;
let lastRenderedKey = '';

const ROLE_LABELS = {
  palace:         'Kinh đô (Cấp 4)',
  major_citadel:  'Thành trì lớn / Đại trấn (Cấp 3)',
  medium_citadel: 'Thành trì vừa / Nội thành (Cấp 2)',
  fortress:       'Pháo đài / Biên trấn (Cấp 1)',
  port:           'Thương cảng / Cửa biển'
};

const HISTORICAL_SITES = [
  /* === CẤP 4: KINH ĐÔ VIỆT NAM QUA CÁC TRIỀU ĐẠI === */
  {
    id: 'phong_chau', name: 'Phong Châu', type: 'palace', isCoreCapital: true,
    coords: [21.32, 105.38], start: -2879, end: -258,
    polity: 'Văn Lang', note: 'Trung tâm tụ cư hợp lưu ba sông Hồng – Đà – Lô của các vua Hùng.'
  },
  {
    id: 'co_loa', name: 'Cổ Loa', type: 'palace', isCoreCapital: true,
    coords: [21.113, 105.873], start: -257, end: -179,
    polity: 'Âu Lạc', note: 'Tòa thành xoáy trôn ốc ba vòng vừa là kinh đô vừa là quân cảng sông Hoàng.'
  },
  {
    id: 'co_loa_ngo', name: 'Cổ Loa', type: 'palace', isCoreCapital: true,
    coords: [21.113, 105.873], start: 939, end: 967,
    polity: 'Nhà Ngô', note: 'Kinh đô phục hưng nền tự chủ sau chiến thắng Bạch Đằng 938.'
  },
  {
    id: 'hoa_lu', name: 'Hoa Lư', type: 'palace', isCoreCapital: true,
    coords: [20.285, 105.908], start: 968, end: 1009,
    polity: 'Đại Cồ Việt', note: 'Kinh đô phòng thủ hiểm yếu giữa vùng núi đá vôi Ninh Bình thời Đinh – Tiền Lê.'
  },
  {
    id: 'thang_long', name: 'Thăng Long', type: 'palace', isCoreCapital: true,
    coords: [21.035, 105.84], start: 1010, end: 1788,
    polity: 'Đại Việt / Đàng Ngoài', note: 'Kinh đô trung tâm châu thổ Bắc Bộ từ chiếu dời đô Lý Thái Tổ (1010).'
  },
  {
    id: 'tay_do', name: 'Tây Đô', type: 'palace', isCoreCapital: true,
    coords: [20.078, 105.605], start: 1397, end: 1407,
    polity: 'Đại Ngu (Nhà Hồ)', note: 'Thành đá đồ sộ tại Thanh Hóa, trung tâm cải cách và phòng thủ thời nhà Hồ.'
  },
  {
    id: 'phu_xuan', name: 'Phú Xuân (Huế)', type: 'palace', isCoreCapital: true,
    coords: [16.469, 107.578], start: 1687, end: 1945,
    polity: 'Đàng Trong / Tây Sơn / Đại Nam', note: 'Kinh đô ven sông Hương, nối trực tiếp ra cửa biển Thuận An.'
  },

  /* === CẤP 3: THÀNH TRÌ LỚN / ĐẠI TRẤN === */
  {
    id: 'bac_thanh', name: 'Thành Hà Nội (Bắc Thành)', type: 'major_citadel',
    coords: [21.035, 105.84], start: 1789, end: 1945,
    polity: 'Bắc Thành / Đại Nam', note: 'Đại trấn cai quản toàn bộ vùng châu thổ và biên ải Bắc Kỳ.'
  },
  {
    id: 'gia_dinh', name: 'Thành Gia Định', type: 'major_citadel',
    coords: [10.78, 106.70], start: 1698, end: 1945,
    polity: 'Đàng Trong / Đại Nam', note: 'Thành Bát Quái / Phụng Thành — trung tâm hành chính, kho lương toàn Nam Kỳ.'
  },
  {
    id: 'hoang_de', name: 'Thành Hoàng Đế', type: 'major_citadel',
    coords: [13.91, 109.09], start: 1776, end: 1802,
    polity: 'Nhà Tây Sơn', note: 'Cố đô cũ Đồ Bàn được Nguyễn Nhạc tu bổ thành đại bản doanh Tây Sơn.'
  },
  {
    id: 'tra_kieu', name: 'Simhapura (Trà Kiệu)', type: 'major_citadel',
    coords: [15.815, 108.234], start: 192, end: 999,
    polity: 'Champa', note: 'Kinh thành cổ đầu tiên của vương quốc Champa bên lưu vực sông Thu Bồn.'
  },
  {
    id: 'do_ban', name: 'Đồ Bàn (Vijaya)', type: 'major_citadel',
    coords: [13.91, 109.09], start: 1000, end: 1471,
    polity: 'Champa', note: 'Kinh thành kiên cố bậc nhất của Champa tại vùng Bình Định trước năm 1471.'
  },

  /* === CẤP 2: THÀNH TRÌ VỪA / PHỦ LỴ === */
  {
    id: 'luy_lau', name: 'Thành Luy Lâu', type: 'medium_citadel',
    coords: [21.028, 106.058], start: -111, end: 544,
    polity: 'Giao Chỉ / Giao Châu', note: 'Trị sở hành chính và trung tâm văn hóa cổ vùng châu thổ sông Hồng.'
  },
  {
    id: 'dai_la', name: 'Thành Đại La', type: 'medium_citadel',
    coords: [21.033, 105.834], start: 622, end: 938,
    polity: 'An Nam Đô hộ phủ', note: 'Thành trì trung tâm ven sông Tô Lịch – sông Hồng trước khi định đô Thăng Long.'
  },
  {
    id: 'nghe_an_cit', name: 'Thành Nghệ An (Vinh)', type: 'medium_citadel',
    coords: [18.675, 105.675], start: 1428, end: 1945,
    polity: 'Đại Việt / Đại Nam', note: 'Trấn thành trọng yếu nối liền đồng bằng Bắc Bộ với dải đất miền Trung.'
  },

  /* === CẤP 1: PHÁO ĐÀI / BIÊN TRẤN / CỬA ẢI === */
  {
    id: 'ai_chi_lang', name: 'Ải Chi Lăng', type: 'fortress',
    coords: [21.662, 106.565], start: 980, end: 1945,
    polity: 'Đại Việt / Đại Nam', note: 'Cửa ải hiểm yếu trấn giữ trục đường thiên lý biên giới Đông Bắc.'
  },
  {
    id: 'luy_thay', name: 'Lũy Thầy (Đồng Hới)', type: 'fortress',
    coords: [17.47, 106.62], start: 1630, end: 1775,
    polity: 'Đàng Trong', note: 'Hệ thống chiến lũy phòng thủ kiên cố chắn ngang eo đất Quảng Bình.'
  },
  {
    id: 'thuan_an', name: 'Trấn Hải Đài (Thuận An)', type: 'fortress',
    coords: [16.565, 107.638], start: 1786, end: 1945,
    polity: 'Tây Sơn / Đại Nam', note: 'Pháo đài án ngữ cửa biển Thuận An, bảo vệ trực tiếp thủy đạo vào Kinh đô Huế.'
  },

  /* === THƯƠNG CẢNG & CỬA BIỂN TRỌNG YẾU === */
  {
    id: 'oc_eo', name: 'Cảng thị Óc Eo', type: 'port',
    coords: [10.25, 105.15], start: -500, end: 627,
    polity: 'Vương quốc Phù Nam', note: 'Hải cảng trung chuyển hàng hải lớn bậc nhất Đông Nam Á cổ đại.'
  },
  {
    id: 'van_don', name: 'Thương cảng Vân Đồn', type: 'port',
    coords: [20.92, 107.47], start: 1149, end: 1650,
    polity: 'Đại Việt', note: 'Cửa ngõ ngoại thương biển Đông Bắc lập từ thời Lý Anh Tông.'
  },
  {
    id: 'pho_hien', name: 'Phố Hiến', type: 'port',
    coords: [20.646, 106.051], start: 1600, end: 1790,
    polity: 'Đàng Ngoài', note: 'Cảng sông ngoại thương sầm uất bậc nhất Đàng Ngoài.'
  },
  {
    id: 'hoi_an', name: 'Cảng thị Hội An', type: 'port',
    coords: [15.88, 108.338], start: 1580, end: 1825,
    polity: 'Đàng Trong / Đại Nam', note: 'Trung tâm giao thương quốc tế nối Nhật Bản, Hoa Nam và phương Tây.'
  },
  {
    id: 'da_nang', name: 'Cửa biển Đà Nẵng', type: 'port',
    coords: [16.07, 108.22], start: 1780, end: 1945,
    polity: 'Đại Nam', note: 'Vịnh nước sâu chiến lược án ngữ đường biển vào Kinh đô Phú Xuân.'
  },

  /* === KINH ĐÔ LÁNG GIỀNG === */
  {
    id: 'chang_an', name: 'Trường An', type: 'palace', isNeighbor: true,
    coords: [34.265, 108.95], start: -221, end: 907,
    polity: 'Trung Hoa (Tần – Hán – Đường)', note: 'Kinh đô phương Bắc thời cổ – trung đại.'
  },
  {
    id: 'beijing', name: 'Bắc Kinh', type: 'palace', isNeighbor: true,
    coords: [39.904, 116.407], start: 1271, end: 1945,
    polity: 'Nguyên – Minh – Thanh', note: 'Kinh đô các đế chế phương Bắc từ thế kỷ XIII.'
  },
  {
    id: 'angkor', name: 'Angkor', type: 'palace', isNeighbor: true,
    coords: [13.441, 103.859], start: 802, end: 1431,
    polity: 'Đế chế Khmer', note: 'Kinh đô trung tâm thủy lợi và kiến trúc đá vĩ đại của Khmer.'
  },
  {
    id: 'phnom_penh', name: 'Phnôm Pênh', type: 'palace', isNeighbor: true,
    coords: [11.556, 104.928], start: 1432, end: 1945,
    polity: 'Chân Lạp / Campuchia', note: 'Trung tâm chính trị ngã tư sông Mê Kông thời hậu Angkor.'
  },
  {
    id: 'vientiane', name: 'Vạn Tượng', type: 'palace', isNeighbor: true,
    coords: [17.975, 102.633], start: 1560, end: 1945,
    polity: 'Lan Xang / Lào', note: 'Kinh đô vùng trung lưu Mê Kông từ thời vua Setthathirath.'
  },
  {
    id: 'ayutthaya', name: 'Ayutthaya', type: 'palace', isNeighbor: true,
    coords: [14.353, 100.568], start: 1351, end: 1767,
    polity: 'Vương quốc Xiêm', note: 'Kinh đô hải thương cực thịnh của Xiêm trước năm 1767.'
  },
  {
    id: 'bangkok', name: 'Băng Cốc', type: 'palace', isNeighbor: true,
    coords: [13.756, 100.501], start: 1782, end: 1945,
    polity: 'Vương quốc Xiêm (Rattanakosin)', note: 'Kinh đô triều Chakri tại cửa sông Chao Phraya.'
  }
];

/* ---------------- HÀM HÀNH CHÍNH ĐỘNG (DỜI ĐÔ / LẬP THÀNH 3 CẤP / MỞ CẢNG) ---------------- */
export function relocateCapital({
  branch = null,
  unitId = null,
  name = '',
  coords = null,
  year = null,
  silent = false
} = {}) {
  const br = branch || store.get('activeBranch');
  if (!br || !Array.isArray(coords) || coords.length < 2) return null;

  const targetYear = Number(year ?? br.currentYear ?? 1832);
  const cleanName = String(name || 'Kinh đô mới').trim();
  if (!Array.isArray(br.capitalHistory)) br.capitalHistory = [];

  br.capitalHistory = br.capitalHistory.filter(c => Number(c.year) !== targetYear);

  const entry = {
    id: generateId('cap'),
    year: targetYear,
    unitId: unitId || null,
    name: cleanName,
    coords: [Number(coords[0].toFixed(4)), Number(coords[1].toFixed(4))],
    polity: br.polity || br.name || 'Chính thể nhánh',
    note: `Kinh đô mới được định đô từ năm ${formatYear(targetYear)}.`
  };

  br.capitalHistory.push(entry);
  br.capitalHistory.sort((a, b) => Number(a.year) - Number(b.year));
  br.capital = cleanName;

  if (!Array.isArray(br.canonLedger)) br.canonLedger = [];
  br.canonLedger.push({
    id: generateId('canon'),
    year: targetYear,
    layer: 3,
    fact: `Dời kinh đô chính thể về ${cleanName} từ ${formatYear(targetYear)}.`,
    effect: 'Hoàng thành đa lầu gác và trục điều phối chuyển về kinh đô mới; cố đô cũ giữ vai trò thành trì lớn.',
    createdAt: new Date().toISOString()
  });

  if (!silent) {
    renderStrategicLayer(true);
    store.emit('year:changed');
    store.emit('branch:save');
    store.emit('ui:toast', `Đã dời Kinh đô về "${cleanName}" từ ${formatYear(targetYear)}!`);
  }
  return entry;
}

export function establishStrategicSite({
  branch = null,
  type = 'medium_citadel',
  unitId = null,
  name = '',
  coords = null,
  year = null,
  note = '',
  silent = false
} = {}) {
  const br = branch || store.get('activeBranch');
  if (!br || !Array.isArray(coords) || coords.length < 2) return null;

  const targetYear = Number(year ?? br.currentYear ?? 1832);
  const cleanType = normalizeCartoType(type);
  if (cleanType === 'palace') {
    return relocateCapital({ branch: br, unitId, name, coords, year: targetYear, silent });
  }

  const allowedTypes = new Set(['major_citadel', 'medium_citadel', 'fortress', 'port']);
  const finalType = allowedTypes.has(cleanType) ? cleanType : 'medium_citadel';

  const defaultPrefix = finalType === 'port'
    ? 'Thương cảng'
    : (finalType === 'fortress' ? 'Pháo đài' : (finalType === 'major_citadel' ? 'Đại thành' : 'Thành'));
  const cleanName = String(name || `${defaultPrefix} mới`).trim();
  if (!Array.isArray(br.strategicSites)) br.strategicSites = [];

  const defaultNotes = {
    major_citadel:  `Thành trì lớn / đại trấn hành chính thiết lập từ ${formatYear(targetYear)}.`,
    medium_citadel: `Nội thành / thành trì vừa thiết lập từ ${formatYear(targetYear)}.`,
    fortress:       `Pháo đài / đồn biên trấn phòng thủ thiết lập từ ${formatYear(targetYear)}.`,
    port:           `Thương cảng / cửa biển mới mở từ ${formatYear(targetYear)}.`
  };

  const entry = {
    id: generateId('site'),
    type: finalType,
    unitId: unitId || null,
    name: cleanName,
    coords: [Number(coords[0].toFixed(4)), Number(coords[1].toFixed(4))],
    start: targetYear,
    end: null,
    polity: br.polity || br.name || 'Chính thể nhánh',
    note: note || defaultNotes[finalType],
    isCustom: true
  };

  br.strategicSites.push(entry);

  if (!silent) {
    renderStrategicLayer(true);
    store.emit('branch:save');
    store.emit('ui:toast', `Đã dựng ${ROLE_LABELS[finalType] || 'điểm hành chính'}: "${cleanName}"!`);
  }
  return entry;
}

export function removeStrategicSite(siteId) {
  const br = store.get('activeBranch');
  if (!br || !siteId) return;

  let removedName = '';
  if (Array.isArray(br.strategicSites)) {
    const idx = br.strategicSites.findIndex(s => s.id === siteId);
    if (idx !== -1) {
      removedName = br.strategicSites[idx].name;
      br.strategicSites.splice(idx, 1);
    }
  }
  if (!removedName && Array.isArray(br.capitalHistory)) {
    const idx = br.capitalHistory.findIndex(c => c.id === siteId);
    if (idx !== -1) {
      removedName = br.capitalHistory[idx].name;
      br.capitalHistory.splice(idx, 1);
    }
  }

  const ctx = getTerritoryContext();
  ctx?.map?.closePopup?.();

  renderStrategicLayer(true);
  store.emit('branch:save');
  if (removedName) store.emit('ui:toast', `Đã gỡ điểm hành chính "${removedName}".`);
}

function getActiveCustomCapital(branch, year) {
  const hist = Array.isArray(branch?.capitalHistory) ? branch.capitalHistory : [];
  return [...hist]
    .filter(c => c && Number(c.year) <= year)
    .sort((a, b) => Number(b.year) - Number(a.year))[0] || null;
}

function collectSitesForYear(branch, year) {
  const activeCustomCap = getActiveCustomCapital(branch, year);
  const list = [];

  /* 1. Các điểm lịch sử mặc định (nếu dời đô sang nơi khác, cố đô cũ tự hạ từ palace xuống major_citadel) */
  HISTORICAL_SITES.forEach(s => {
    if (year < s.start || year > s.end) return;
    if (activeCustomCap && s.isCoreCapital) {
      const sameSpot = Math.hypot(s.coords[0] - activeCustomCap.coords[0], s.coords[1] - activeCustomCap.coords[1]) < 0.25;
      if (sameSpot) return;
      list.push({
        ...s,
        type: 'major_citadel',
        name: `${s.name} (Cố đô)`,
        note: `${s.note} (Đã chuyển kinh đô về ${activeCustomCap.name} từ ${formatYear(activeCustomCap.year)}).`
      });
      return;
    }
    list.push({ ...s });
  });

  /* 2. Lịch sử kinh đô tùy chỉnh (Kinh đô mới = palace đa lầu gác; cố đô cũ = major_citadel) */
  const capHist = (Array.isArray(branch?.capitalHistory) ? branch.capitalHistory : [])
    .filter(c => c && Number(c.year) <= year)
    .sort((a, b) => Number(a.year) - Number(b.year));

  capHist.forEach((cap) => {
    const isCurrent = activeCustomCap && cap.id === activeCustomCap.id;
    list.push({
      id: cap.id,
      name: isCurrent ? cap.name : `${cap.name} (Cố đô)`,
      type: isCurrent ? 'palace' : 'major_citadel',
      coords: cap.coords,
      polity: cap.polity || branch.polity || branch.name,
      note: isCurrent
        ? cap.note
        : `Từng là kinh đô từ ${formatYear(cap.year)} trước khi dời về ${activeCustomCap?.name}.`,
      isCustom: true,
      alwaysVisibleMidZoom: true
    });
  });

  /* 3. Các Thành trì 3 cấp & Thương cảng do người dùng hoặc AI thiết lập */
  const customSites = (Array.isArray(branch?.strategicSites) ? branch.strategicSites : [])
    .filter(s => s && Number(s.start) <= year && (s.end === null || s.end === undefined || year <= Number(s.end)));

  customSites.forEach(s => {
    list.push({
      ...s,
      type: normalizeCartoType(s.type),
      isCustom: true,
      alwaysVisibleMidZoom: true
    });
  });

  /* 4. Đô thị riêng trong gói giai đoạn */
  const existingCoords = list.map(s => s.coords);
  if (Array.isArray(branch?.eraCities)) {
    branch.eraCities.forEach((c, idx) => {
      if (!Array.isArray(c?.coords) || c.coords.length < 2) return;
      const dup = existingCoords.some(
        pt => Math.hypot(pt[0] - c.coords[0], pt[1] - c.coords[1]) < 0.25
      );
      if (dup) return;
      const isCap = !activeCustomCap && (c.isCapital || (branch.capital && String(c.name || '').toLowerCase().includes(branch.capital.toLowerCase())));
      list.push({
        id: `era_city_${idx}`,
        name: c.name || 'Thành thị',
        type: isCap ? 'palace' : (c.isPort ? 'port' : 'medium_citadel'),
        coords: c.coords,
        polity: branch.polity || branch.name || 'Chính thể nhánh',
        note: c.desc || c.role || 'Điểm dân cư – chiến lược thuộc giai đoạn đang mở.'
      });
    });
  }

  return list;
}

/* Tính kích thước hiển thị theo thứ bậc tầm quan trọng & độ phóng zoom */
function getTieredIconSize(type, zoom, isNeighbor) {
  if (isNeighbor) {
    if (type === 'palace') return zoom >= 6 ? 32 : 26;
    return 22;
  }
  switch (type) {
    case 'palace':         return zoom >= 7 ? 46 : (zoom >= 5 ? 40 : 34);
    case 'major_citadel':  return zoom >= 7 ? 35 : 30;
    case 'medium_citadel': return zoom >= 7 ? 28 : 24;
    case 'port':           return zoom >= 7 ? 26 : 22;
    case 'fortress':
    default:               return zoom >= 7 ? 22 : 19;
  }
}

function getTieredZIndex(type, isCustom) {
  if (type === 'palace') return 520;
  if (type === 'major_citadel') return 420;
  if (type === 'medium_citadel') return isCustom ? 360 : 320;
  if (type === 'port') return 290;
  return isCustom ? 270 : 230; // fortress
}

export function renderStrategicLayer(force = false) {
  const ctx = getTerritoryContext();
  const br = store.get('activeBranch');
  if (!ctx?.map || !br) return;

  if (!strategicGroup) {
    strategicGroup = L.layerGroup().addTo(ctx.map);
  }

  const year = Number(br.currentYear ?? 1832);
  const z = ctx.map.getZoom();
  const zoomBucket = z < 4 ? 'far' : (z < 5 ? 'z4' : (z < 6 ? 'z5' : (z < 7 ? 'z6' : 'z7')));
  const customSig = `${br.capitalHistory?.length || 0}_${br.strategicSites?.length || 0}`;
  const renderKey = `${br.id || 'br'}_${year}_${zoomBucket}_${customSig}`;
  if (!force && renderKey === lastRenderedKey) return;
  lastRenderedKey = renderKey;

  strategicGroup.clearLayers();
  if (z < 4) return;

  const sites = collectSitesForYear(br, year);
  sites.forEach(site => {
    const type = normalizeCartoType(site.type);

    /* Phân cấp độ phóng: Zoom 4 chỉ Kinh đô; Zoom 5 mở thêm Thành lớn & điểm tự dựng; Zoom >= 6 mở toàn bộ */
    if (z === 4 && type !== 'palace') return;
    if (z === 5 && type !== 'palace' && type !== 'major_citadel' && !site.alwaysVisibleMidZoom) return;

    const iconSize = getTieredIconSize(type, z, Boolean(site.isNeighbor));
    const showLabel = type === 'palace'
      ? (z >= 5)
      : (type === 'major_citadel' || site.alwaysVisibleMidZoom ? (z >= 5) : (z >= 7));

    const marker = L.marker(site.coords, {
      icon: createCartoLeafletIcon(type, {
        label: showLabel ? site.name : '',
        size: iconSize,
        isNeighbor: Boolean(site.isNeighbor)
      }),
      zIndexOffset: getTieredZIndex(type, Boolean(site.isCustom))
    });

    const roleText = ROLE_LABELS[type] || 'Cứ điểm hành chính';
    const removeBtn = site.isCustom
      ? `<div style="margin-top:6px;"><button type="button" class="mini-btn danger" onclick="removeStrategicSite('${escapeHtml(site.id)}')">✕ Gỡ điểm hành chính này</button></div>`
      : '';

    marker.bindPopup(`
      <div class="popup-title">${escapeHtml(site.name)}</div>
      <div class="popup-meta">
        Cấp bậc: <strong>${escapeHtml(roleText)}</strong> • ${escapeHtml(site.polity)}<br>
        Mốc đang xem: ${escapeHtml(formatYear(year))}<br>
        <span style="display:inline-block;margin-top:4px;">${escapeHtml(site.note)}</span>
      </div>
      ${removeBtn}
    `);

    marker.addTo(strategicGroup);
  });
}

export function initStrategicLayer() {
  const ctx = getTerritoryContext();
  if (ctx?.map) {
    ctx.map.on('zoomend', () => renderStrategicLayer(false));
  }
  store.on('year:changed', () => renderStrategicLayer(true));
  store.on('branch:loaded', () => renderStrategicLayer(true));
  store.on('branch:changed', () => renderStrategicLayer(true));
  renderStrategicLayer(true);

  Object.assign(window, {
    relocateCapital,
    establishStrategicSite,
    removeStrategicSite
  });
}