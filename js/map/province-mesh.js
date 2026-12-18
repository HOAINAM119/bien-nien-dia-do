/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — MAP: PROVINCE-MESH.JS (LAI 2 TẦNG + TỰ ĐẶT TÊN)
   Tầng 1: Toàn thế giới Admin-0 (world-nations.geojson)
   Tầng 2 (LOD Override): 63 tỉnh Việt Nam sắc nét (vn-provinces.geojson)
   - Chuẩn hóa tên tiếng Việt 63 tỉnh (Unicode \p{Ll}\p{Lu} + Từ điển chuẩn)
   - Tự đặt tên tỉnh/quốc gia theo mốc năm hoặc toàn nhánh (branch.unitNameOverrides)
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import { getTerritoryContext } from './base-map.js';

const VN_PROVINCES_URL = './packs/maps/vn-provinces.geojson';
const WORLD_NATIONS_URL = './packs/maps/world-nations.geojson';

/* Danh sách mã ISO3 đã có lớp tỉnh chi tiết (ẩn khối thô ở lớp thế giới) */
const DETAILED_ISO_OVERRIDES = new Set(['VNM']);

let cachedVnGeo = null;
let cachedWorldGeo = null;
let neighborGraph = null;
let canvasRenderer = null;
let legendControl = null;
let labelGroup = null;
let selectedUnitId = null;
let showWorldLayer = true;

/* Từ điển chuẩn hóa chính xác tên 63 tỉnh thành Việt Nam (hết sạch lỗi tách chữ GADM) */
const VN_CANONICAL_NAMES = {
  hanoi: 'Hà Nội', haiphong: 'Hải Phòng', bacninh: 'Bắc Ninh', hanam: 'Hà Nam',
  haiduong: 'Hải Dương', hungyen: 'Hưng Yên', namdinh: 'Nam Định', ninhbinh: 'Ninh Bình',
  thaibinh: 'Thái Bình', vinhphuc: 'Vĩnh Phúc', phutho: 'Phú Thọ', bacgiang: 'Bắc Giang',
  quangninh: 'Quảng Ninh', langson: 'Lạng Sơn', caobang: 'Cao Bằng',
  backan: 'Bắc Kạn', baccan: 'Bắc Kạn', thainguyen: 'Thái Nguyên',
  hagiang: 'Hà Giang', tuyenquang: 'Tuyên Quang', laocai: 'Lào Cai', yenbai: 'Yên Bái',
  hoabinh: 'Hòa Bình', sonla: 'Sơn La', dienbien: 'Điện Biên', laichau: 'Lai Châu',
  thanhhoa: 'Thanh Hóa', nghean: 'Nghệ An', hatinh: 'Hà Tĩnh',
  quangbinh: 'Quảng Bình', quangtri: 'Quảng Trị', thuathienhue: 'Thừa Thiên Huế',
  danang: 'Đà Nẵng', quangnam: 'Quảng Nam', quangngai: 'Quảng Ngãi', binhdinh: 'Bình Định',
  phuyen: 'Phú Yên', khanhhoa: 'Khánh Hòa', ninhthuan: 'Ninh Thuận', binhthuan: 'Bình Thuận',
  kontum: 'Kon Tum', gialai: 'Gia Lai',
  daklak: 'Đắk Lắk', daclak: 'Đắk Lắk', daknong: 'Đắk Nông', dacnong: 'Đắk Nông',
  lamdong: 'Lâm Đồng',
  hochiminh: 'TP. Hồ Chí Minh', dongnai: 'Đồng Nai', binhduong: 'Bình Dương',
  binhphuoc: 'Bình Phước', tayninh: 'Tây Ninh', bariavungtau: 'Bà Rịa – Vũng Tàu',
  longan: 'Long An', tiengiang: 'Tiền Giang', bentre: 'Bến Tre', travinh: 'Trà Vinh',
  vinhlong: 'Vĩnh Long', dongthap: 'Đồng Tháp', angiang: 'An Giang', kiengiang: 'Kiên Giang',
  cantho: 'Cần Thơ', haugiang: 'Hậu Giang', soctrang: 'Sóc Trăng', baclieu: 'Bạc Liêu',
  camau: 'Cà Mau'
};

/* Phân vùng 63 tỉnh thành Việt Nam vào 11 tiểu vùng địa - lịch sử */
const PROVINCE_TO_MACRO = {
  hanoi: 'red_delta', haiphong: 'red_delta', bacninh: 'red_delta', hanam: 'red_delta',
  haiduong: 'red_delta', hungyen: 'red_delta', namdinh: 'red_delta', ninhbinh: 'red_delta',
  thaibinh: 'red_delta', vinhphuc: 'red_delta', phutho: 'red_delta', bacgiang: 'red_delta',
  quangninh: 'dong_bac', langson: 'dong_bac', caobang: 'dong_bac',
  backan: 'dong_bac', baccan: 'dong_bac', thainguyen: 'dong_bac',
  hagiang: 'viet_bac', tuyenquang: 'viet_bac', laocai: 'viet_bac', yenbai: 'viet_bac',
  hoabinh: 'tay_bac', sonla: 'tay_bac', dienbien: 'tay_bac', laichau: 'tay_bac',
  thanhhoa: 'thanh_nghe', nghean: 'thanh_nghe', hatinh: 'thanh_nghe',
  quangbinh: 'binh_tri_thien', quangtri: 'binh_tri_thien', thuathienhue: 'binh_tri_thien',
  danang: 'quang_nam_dinh', quangnam: 'quang_nam_dinh', quangngai: 'quang_nam_dinh', binhdinh: 'quang_nam_dinh',
  phuyen: 'nam_trung_bo', khanhhoa: 'nam_trung_bo', ninhthuan: 'nam_trung_bo', binhthuan: 'nam_trung_bo',
  kontum: 'tay_nguyen', gialai: 'tay_nguyen',
  daklak: 'tay_nguyen', daclak: 'tay_nguyen', daknong: 'tay_nguyen', dacnong: 'tay_nguyen',
  lamdong: 'tay_nguyen',
  hochiminh: 'dong_nam_bo', dongnai: 'dong_nam_bo', binhduong: 'dong_nam_bo',
  binhphuoc: 'dong_nam_bo', tayninh: 'dong_nam_bo', bariavungtau: 'dong_nam_bo',
  longan: 'tay_nam_bo', tiengiang: 'tay_nam_bo', bentre: 'tay_nam_bo', travinh: 'tay_nam_bo',
  vinhlong: 'tay_nam_bo', dongthap: 'tay_nam_bo', angiang: 'tay_nam_bo', kiengiang: 'tay_nam_bo',
  cantho: 'tay_nam_bo', haugiang: 'tay_nam_bo', soctrang: 'tay_nam_bo', baclieu: 'tay_nam_bo', camau: 'tay_nam_bo'
};

const MACRO_LABELS = {
  red_delta: 'Châu thổ Sông Hồng',
  dong_bac: 'Đông Bắc',
  viet_bac: 'Việt Bắc',
  tay_bac: 'Tây Bắc',
  thanh_nghe: 'Thanh – Nghệ – Tĩnh',
  binh_tri_thien: 'Thuận Hóa (Bình–Trị–Thiên)',
  quang_nam_dinh: 'Quảng Nam – Đồ Bàn',
  nam_trung_bo: 'Duyên hải Nam Trung Bộ',
  tay_nguyen: 'Cao nguyên Trường Sơn',
  dong_nam_bo: 'Đông Nam Bộ – Gia Định',
  tay_nam_bo: 'Châu thổ Cửu Long'
};

/* Bảng màu mực cổ cho vùng lõi Việt Nam */
const POLITY_PALETTE = {
  van_lang:      { name: 'Văn Lang',          short: 'VĂN LANG',   color: '#5C8A61', border: '#2E4F33' },
  au_viet:       { name: 'Âu Việt',           short: 'ÂU VIỆT',    color: '#7E9E6E', border: '#3F5A34' },
  au_lac:        { name: 'Âu Lạc',            short: 'ÂU LẠC',     color: '#4F7D5B', border: '#25442E' },
  sa_huynh:      { name: 'Văn hóa Sa Huỳnh',  short: 'SA HUỲNH',   color: '#C78A4A', border: '#75481B' },
  phu_nam:       { name: 'Tiền Phù Nam / Óc Eo', short: 'PHÙ NAM', color: '#6E9A8B', border: '#32564A' },
  highland:      { name: 'Cư dân Cao nguyên', short: 'CAO NGUYÊN', color: '#A3957D', border: '#574C3C' },
  giao_chau:     { name: 'Giao Châu / An Nam',short: 'GIAO CHÂU',  color: '#B57B4C', border: '#6A3F1D' },
  dai_viet:      { name: 'Đại Việt',          short: 'ĐẠI VIỆT',   color: '#4A799B', border: '#1E3F59' },
  champa:        { name: 'Champa',            short: 'CHAMPA',     color: '#CC7E42', border: '#783E14' },
  chan_lap:      { name: 'Chân Lạp',          short: 'CHÂN LẠP',   color: '#789668', border: '#3B5230' },
  dang_ngoai:    { name: 'Đàng Ngoài',        short: 'ĐÀNG NGOÀI', color: '#5B7F9E', border: '#233F59' },
  dang_trong:    { name: 'Đàng Trong',        short: 'ĐÀNG TRONG', color: '#B8644B', border: '#6B2A1A' },
  tay_son:       { name: 'Nhà Tây Sơn',       short: 'TÂY SƠN',    color: '#C44D3D', border: '#6E1E14' },
  gia_dinh_ng:   { name: 'Gia Định (Nguyễn)', short: 'GIA ĐỊNH',   color: '#5D8C6B', border: '#2A4D35' },
  dai_nam_bac:   { name: 'Đại Nam (Bắc Thành)',  short: 'BẮC THÀNH', color: '#B8934F', border: '#694F1F' },
  dai_nam_trung: { name: 'Đại Nam (Kinh Kỳ)',    short: 'KINH KỲ',   color: '#B85446', border: '#6B2219' },
  dai_nam_nam:   { name: 'Đại Nam (Gia Định)',   short: 'GIA ĐỊNH',  color: '#638C6B', border: '#2D4D34' },
  dai_nam:       { name: 'Đế quốc Đại Nam',   short: 'ĐẠI NAM',    color: '#B85446', border: '#6B2219' }
};

/* Tông màu dịu cho các châu lục thế giới */
const WORLD_CONTINENT_COLORS = {
  'Asia':          { color: '#C9B796', border: '#7A6B52' },
  'Europe':        { color: '#A9B6C4', border: '#556475' },
  'Africa':        { color: '#C8B08A', border: '#7D6542' },
  'North America': { color: '#AEBCAA', border: '#5A6B56' },
  'South America': { color: '#B4BF9E', border: '#5F6E4A' },
  'Oceania':       { color: '#B2C0C2', border: '#5D6E70' }
};

function resolveWorldHistoricalIdentity(iso3, modernName, continent, year) {
  if (iso3 === 'CHN') {
    const color = '#C99B6B', border = '#7A4F26';
    if (year < -221) return { id: 'chn_zhou', name: 'Trung Nguyên (Chu – Chiến Quốc)', color, border };
    if (year <= -206) return { id: 'chn_qin', name: 'Đế chế Nhà Tần', color, border };
    if (year <= 220) return { id: 'chn_han', name: 'Đế chế Nhà Hán', color, border };
    if (year <= 589) return { id: 'chn_div', name: 'Tam Quốc – Nam Bắc Triều', color, border };
    if (year <= 907) return { id: 'chn_tang', name: 'Đế chế Tùy – Đường', color, border };
    if (year <= 1279) return { id: 'chn_song', name: 'Tống – Liêu – Kim', color, border };
    if (year <= 1368) return { id: 'chn_yuan', name: 'Đế chế Đại Nguyên', color, border };
    if (year <= 1644) return { id: 'chn_ming', name: 'Đế chế Đại Minh', color, border };
    if (year <= 1911) return { id: 'chn_qing', name: 'Đế chế Đại Thanh', color, border };
    return { id: 'chn_mod', name: 'Trung Quốc', color, border };
  }
  if (iso3 === 'KHM') {
    const color = '#8CA37E', border = '#465C3A';
    if (year < 627) return { id: 'khm_funan', name: 'Vương quốc Phù Nam', color, border };
    if (year <= 802) return { id: 'khm_chenla', name: 'Vương quốc Chân Lạp', color, border };
    if (year <= 1431) return { id: 'khm_angkor', name: 'Đế chế Khmer (Angkor)', color, border };
    if (year <= 1863) return { id: 'khm_post', name: 'Chân Lạp (Hậu Angkor)', color, border };
    return { id: 'khm_mod', name: 'Campuchia', color, border };
  }
  if (iso3 === 'LAO') {
    const color = '#A69D7C', border = '#5C543B';
    if (year < 1353) return { id: 'lao_muang', name: 'Liên minh các Mường cổ', color, border };
    if (year <= 1707) return { id: 'lao_lanxang', name: 'Vương quốc Lan Xang', color, border };
    if (year <= 1893) return { id: 'lao_three', name: 'Vạn Tượng – Luang Prabang', color, border };
    return { id: 'lao_mod', name: 'Lào', color, border };
  }
  if (iso3 === 'THA') {
    const color = '#B8A67D', border = '#695B3B';
    if (year < 1238) return { id: 'tha_dvaravati', name: 'Dvaravati – Lavo', color, border };
    if (year <= 1350) return { id: 'tha_sukhothai', name: 'Sukhothai', color, border };
    if (year <= 1767) return { id: 'tha_ayutthaya', name: 'Vương quốc Ayutthaya (Xiêm)', color, border };
    if (year <= 1939) return { id: 'tha_siam', name: 'Vương quốc Xiêm (Rattanakosin)', color, border };
    return { id: 'tha_mod', name: 'Thái Lan', color, border };
  }
  if (iso3 === 'MMR') {
    const color = '#B39982', border = '#634E3C';
    if (year < 849) return { id: 'mmr_pyu', name: 'Thành bang Pyu – Mon', color, border };
    if (year <= 1287) return { id: 'mmr_pagan', name: 'Vương quốc Pagan', color, border };
    if (year <= 1752) return { id: 'mmr_toungoo', name: 'Ava – Toungoo (Miến Điện)', color, border };
    if (year <= 1885) return { id: 'mmr_konbaung', name: 'Triều Konbaung (Miến Điện)', color, border };
    return { id: 'mmr_mod', name: 'Myanmar', color, border };
  }
  if (iso3 === 'JPN') {
    const color = '#C49A9A', border = '#734A4A';
    if (year < 300) return { id: 'jpn_yayoi', name: 'Quần đảo Nhật Bản (Jomon–Yayoi)', color, border };
    if (year <= 1185) return { id: 'jpn_yamato', name: 'Yamato – Heian (Nhật Bản)', color, border };
    if (year <= 1868) return { id: 'jpn_shogun', name: 'Mạc phủ Nhật Bản', color, border };
    return { id: 'jpn_mod', name: 'Nhật Bản', color, border };
  }
  if (iso3 === 'KOR' || iso3 === 'PRK') {
    const color = '#9EB3BE', border = '#4E636E';
    if (year < 918) return { id: 'kor_3k', name: 'Tam Quốc Triều Tiên / Silla', color, border };
    if (year <= 1392) return { id: 'kor_goryeo', name: 'Vương quốc Cao Ly', color, border };
    if (year <= 1897) return { id: 'kor_joseon', name: 'Triều Tiên (Joseon)', color, border };
    return { id: `kor_${iso3}`, name: modernName, color, border };
  }
  if (iso3 === 'IDN' || iso3 === 'MYS') {
    const color = '#99B09E', border = '#4C6351';
    if (year < 650) return { id: 'sea_arch', name: 'Cảng thị Nam Đảo cổ', color, border };
    if (year <= 1293) return { id: 'sea_srivijaya', name: 'Srivijaya – Hải đảo Nam Hải', color, border };
    if (year <= 1527) return { id: 'sea_majapahit', name: 'Majapahit – Malacca', color, border };
    return { id: `sea_${iso3}`, name: modernName, color, border };
  }
  if (iso3 === 'IND') {
    const color = '#C9A87C', border = '#785B35';
    if (year < 320) return { id: 'ind_anc', name: 'Tiểu lục địa Ấn Độ cổ đại', color, border };
    if (year <= 1526) return { id: 'ind_mid', name: 'Các vương quốc Ấn Độ', color, border };
    if (year <= 1857) return { id: 'ind_mughal', name: 'Đế chế Mughal & Ấn Độ', color, border };
    return { id: 'ind_mod', name: 'Ấn Độ', color, border };
  }

  const fallback = WORLD_CONTINENT_COLORS[continent] || { color: '#C2B8A3', border: '#6E6556' };
  return { id: `world_${iso3}`, name: modernName, color: fallback.color, border: fallback.border };
}

/* Tách CamelCase chuẩn Unicode (\p{Ll} chữ thường, \p{Lu} chữ hoa có dấu đầy đủ) */
function splitCamelUnicode(str) {
  return String(str || '')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/\s*-\s*/g, ' – ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKey(str) {
  return splitCamelUnicode(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\b(tinh|thanh pho|tp|city|province)\b/g, '')
    .replace(/(city|province)$/g, '')
    .replace(/[^a-z]/g, '');
}

function getIso3(props = {}) {
  const candidates = [props.ADM0_A3, props.ISO_A3, props.SOV_A3, props.WB_A3];
  for (const c of candidates) {
    if (c && c !== '-99' && String(c).length === 3) return String(c).toUpperCase();
  }
  return normalizeKey(props.NAME || props.ADMIN || 'unk').slice(0, 6).toUpperCase();
}

function getFeatureDisplayName(feat, idx, isVn = false) {
  const p = feat.properties || {};
  const raw = p.NAME_1 || p.ten_tinh || p.NAME || p.ADMIN || p.name || `Đơn vị ${idx + 1}`;
  const cleaned = splitCamelUnicode(raw);
  if (isVn) {
    const key = normalizeKey(cleaned);
    if (VN_CANONICAL_NAMES[key]) return VN_CANONICAL_NAMES[key];
  }
  return cleaned;
}

function getFeatureCentroidAndBox(feat) {
  const geom = feat.geometry;
  if (!geom) return { centroid: [16, 106], box: [16, 16, 106, 106] };

  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  let bestRing = [];

  const scanRing = (ring) => {
    if (!Array.isArray(ring)) return;
    if (ring.length > bestRing.length) bestRing = ring;
    for (let i = 0; i < ring.length; i++) {
      const [lng, lat] = ring[i];
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  };

  if (geom.type === 'Polygon') scanRing(geom.coordinates[0]);
  else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(poly => scanRing(poly[0]));

  if (!bestRing.length) return { centroid: [16, 106], box: [minLat, maxLat, minLng, maxLng] };
  let sumLng = 0, sumLat = 0;
  for (let i = 0; i < bestRing.length; i++) {
    sumLng += bestRing[i][0];
    sumLat += bestRing[i][1];
  }
  return {
    centroid: [sumLat / bestRing.length, sumLng / bestRing.length],
    box: [minLat, maxLat, minLng, maxLng]
  };
}

function detectMacroZone(feat, displayName) {
  const key = normalizeKey(displayName);
  if (PROVINCE_TO_MACRO[key]) return PROVINCE_TO_MACRO[key];
  const [lat, lng] = feat._centroid || [16, 106];
  if (lat >= 20.0) return lng < 104.8 ? 'tay_bac' : (lng > 106.4 ? 'dong_bac' : 'red_delta');
  if (lat >= 18.0) return 'thanh_nghe';
  if (lat >= 16.0) return 'binh_tri_thien';
  if (lat >= 13.6) return lng < 108.3 ? 'tay_nguyen' : 'quang_nam_dinh';
  if (lat >= 11.3) return lng < 108.4 ? 'tay_nguyen' : 'nam_trung_bo';
  return lng >= 106.5 ? 'dong_nam_bo' : 'tay_nam_bo';
}

function getHistoricalPolityId(macro, year) {
  if (year < -257) {
    if (['red_delta', 'viet_bac', 'tay_bac', 'thanh_nghe'].includes(macro)) return 'van_lang';
    if (macro === 'dong_bac') return 'au_viet';
    if (['binh_tri_thien', 'quang_nam_dinh', 'nam_trung_bo'].includes(macro)) return 'sa_huynh';
    if (macro === 'tay_nguyen') return 'highland';
    return 'phu_nam';
  }
  if (year <= -179) {
    if (['red_delta', 'dong_bac', 'viet_bac', 'tay_bac', 'thanh_nghe'].includes(macro)) return 'au_lac';
    if (['binh_tri_thien', 'quang_nam_dinh', 'nam_trung_bo'].includes(macro)) return 'sa_huynh';
    if (macro === 'tay_nguyen') return 'highland';
    return 'phu_nam';
  }
  if (year <= 938) {
    if (['red_delta', 'dong_bac', 'viet_bac', 'tay_bac', 'thanh_nghe'].includes(macro)) return 'giao_chau';
    if (['binh_tri_thien', 'quang_nam_dinh', 'nam_trung_bo'].includes(macro)) return year < 192 ? 'sa_huynh' : 'champa';
    if (macro === 'tay_nguyen') return 'highland';
    return year < 627 ? 'phu_nam' : 'chan_lap';
  }
  if (year <= 1626) {
    if (['red_delta', 'dong_bac', 'viet_bac', 'tay_bac', 'thanh_nghe'].includes(macro)) return 'dai_viet';
    if (macro === 'binh_tri_thien') return year >= 1306 ? 'dai_viet' : 'champa';
    if (macro === 'quang_nam_dinh') return year >= 1471 ? 'dai_viet' : 'champa';
    if (macro === 'nam_trung_bo') return 'champa';
    if (macro === 'tay_nguyen') return 'highland';
    return 'chan_lap';
  }
  if (year <= 1776) {
    if (['red_delta', 'dong_bac', 'viet_bac', 'tay_bac', 'thanh_nghe'].includes(macro)) return 'dang_ngoai';
    if (['binh_tri_thien', 'quang_nam_dinh'].includes(macro)) return 'dang_trong';
    if (macro === 'nam_trung_bo') return year >= 1653 ? 'dang_trong' : 'champa';
    if (macro === 'dong_nam_bo') return year >= 1698 ? 'dang_trong' : 'chan_lap';
    if (macro === 'tay_nam_bo') return year >= 1757 ? 'dang_trong' : 'chan_lap';
    return 'highland';
  }
  if (year <= 1801) {
    if (['dong_nam_bo', 'tay_nam_bo'].includes(macro) && year >= 1788) return 'gia_dinh_ng';
    return 'tay_son';
  }
  if (year <= 1831) {
    if (['red_delta', 'dong_bac', 'viet_bac', 'tay_bac'].includes(macro)) return 'dai_nam_bac';
    if (['dong_nam_bo', 'tay_nam_bo'].includes(macro)) return 'dai_nam_nam';
    return 'dai_nam_trung';
  }
  return 'dai_nam';
}

/* Tra cứu tên hiển thị hiện tại của tỉnh/quốc gia (ưu tiên tên tự đặt theo năm hoặc toàn nhánh) */
export function resolveUnitDisplayName(feat, branch, year) {
  const baseName = feat._displayName || '';
  const list = Array.isArray(branch?.unitNameOverrides) ? branch.unitNameOverrides : [];
  const active = list
    .filter(item => item && item.unitId === feat._unitId && (item.year === null || item.year === undefined || Number(item.year) <= year))
    .sort((a, b) => {
      const ya = (a.year === null || a.year === undefined) ? -999999 : Number(a.year);
      const yb = (b.year === null || b.year === undefined) ? -999999 : Number(b.year);
      return yb - ya;
    })[0];

  if (active && active.name) {
    return {
      name: active.name,
      baseName,
      isCustom: true,
      customYear: active.year ?? null
    };
  }
  return { name: baseName, baseName, isCustom: false, customYear: null };
}

function buildUnifiedNeighborGraph(vnFeatures, worldFeatures) {
  const items = [];
  vnFeatures.forEach(f => items.push({ id: f._unitId, box: f._box }));
  worldFeatures.forEach(f => items.push({ id: f._unitId, box: f._box }));

  const graph = {};
  const pad = 0.06;
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    const [aMinLat, aMaxLat, aMinLng, aMaxLng] = a.box;
    graph[a.id] = [];
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const b = items[j];
      const [bMinLat, bMaxLat, bMinLng, bMaxLng] = b.box;
      if (!(aMaxLat + pad < bMinLat || aMinLat - pad > bMaxLat || aMaxLng + pad < bMinLng || aMinLng - pad > bMaxLng)) {
        graph[a.id].push(b.id);
      }
    }
  }
  return graph;
}

function injectProvinceMeshStyles() {
  if (document.getElementById('province-mesh-styles')) return;
  const style = document.createElement('style');
  style.id = 'province-mesh-styles';
  style.textContent = `
    .polity-map-label {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 11px; font-weight: 700; letter-spacing: 1.4px;
      text-transform: uppercase; color: #261C14;
      text-shadow: 0 0 3px rgba(255,252,242,0.95), 0 0 6px rgba(255,252,242,0.85);
      white-space: nowrap; pointer-events: none; opacity: 0.88;
      transform: translate(-50%, -50%);
    }
    .polity-map-label.world-label {
      font-size: 10px; letter-spacing: 1.8px; color: #4A3E30; opacity: 0.68;
    }
    .custom-unit-label {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 10.5px; font-weight: 700; color: #5E1D14;
      background: rgba(255, 251, 240, 0.82);
      border: 1px solid rgba(138, 92, 46, 0.45);
      border-radius: 3px; padding: 1px 5px;
      white-space: nowrap; pointer-events: none;
      box-shadow: 0 1px 3px rgba(43,33,24,0.16);
      transform: translate(-50%, -50%);
    }
    .mesh-legend-box {
      background: rgba(255, 253, 247, 0.94); border: 1px solid #C5AF82;
      border-radius: 6px; padding: 8px 10px; font-size: 11px; color: #2B2118;
      box-shadow: 0 2px 10px rgba(43,33,24,0.14); min-width: 178px;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    .mesh-legend-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      border-bottom: 1px solid #E2D5B8; padding-bottom: 4px; margin-bottom: 5px;
    }
    .mesh-legend-title {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-weight: 700; font-size: 12.5px;
    }
    .mesh-scope-btn {
      font-size: 10px; padding: 2px 6px; border-radius: 4px; cursor: pointer;
      border: 1px solid #B59E72; background: #F5ECD7; color: #3D2E1E; font-weight: 600;
    }
    .mesh-scope-btn:hover { background: #EAD9B7; }
    .mesh-legend-row { display: flex; align-items: center; gap: 7px; margin: 3.5px 0; }
    .mesh-legend-swatch {
      width: 13px; height: 10px; border-radius: 2px;
      border: 1px solid rgba(43,33,24,0.45); flex-shrink: 0;
    }
    .mesh-legend-river { width: 14px; height: 2.5px; background: #2B6487; border-radius: 2px; }
    .unit-rename-panel {
      margin-top: 7px; padding-top: 6px; border-top: 1px dashed #D6C49E;
    }
    .unit-rename-input {
      width: 100%; box-sizing: border-box; padding: 4px 7px; font-size: 12px;
      border: 1px solid #B59E72; border-radius: 4px; background: #FFFDF7;
      color: #2B2118; margin-bottom: 5px;
    }
    .unit-rename-actions {
      display: flex; gap: 5px; flex-wrap: wrap;
    }
  `;
  document.head.appendChild(style);
}

export async function preloadSubregionMesh() {
  if (cachedVnGeo && cachedWorldGeo) return { vn: cachedVnGeo, world: cachedWorldGeo };

  const [vnRes, worldRes] = await Promise.allSettled([
    cachedVnGeo ? Promise.resolve(cachedVnGeo) : fetch(VN_PROVINCES_URL).then(r => (r.ok ? r.json() : null)),
    cachedWorldGeo ? Promise.resolve(cachedWorldGeo) : fetch(WORLD_NATIONS_URL).then(r => (r.ok ? r.json() : null))
  ]);

  if (!cachedVnGeo && vnRes.status === 'fulfilled' && vnRes.value) {
    const geo = vnRes.value;
    (geo.features || []).forEach((feat, idx) => {
      const displayName = getFeatureDisplayName(feat, idx, true);
      const key = normalizeKey(displayName) || `prov_${idx}`;
      const { centroid, box } = getFeatureCentroidAndBox(feat);
      feat._tier = 'vn';
      feat._unitId = key;
      feat._displayName = displayName;
      feat._centroid = centroid;
      feat._box = box;
      feat._macro = detectMacroZone(feat, displayName);
    });
    cachedVnGeo = geo;
  }

  if (!cachedWorldGeo && worldRes.status === 'fulfilled' && worldRes.value) {
    const rawWorld = worldRes.value;
    const filtered = (rawWorld.features || []).filter(feat => {
      const iso = getIso3(feat.properties);
      return iso !== 'ATA' && !DETAILED_ISO_OVERRIDES.has(iso);
    });
    filtered.forEach((feat, idx) => {
      const props = feat.properties || {};
      const iso = getIso3(props);
      const { centroid, box } = getFeatureCentroidAndBox(feat);
      feat._tier = 'world';
      feat._iso3 = iso;
      feat._unitId = `nation_${iso}`;
      feat._displayName = props.NAME || props.ADMIN || `Quốc gia ${idx + 1}`;
      feat._continent = props.CONTINENT || 'Asia';
      feat._centroid = centroid;
      feat._box = box;
    });
    cachedWorldGeo = { type: 'FeatureCollection', features: filtered };
  }

  neighborGraph = buildUnifiedNeighborGraph(
    cachedVnGeo?.features || [],
    cachedWorldGeo?.features || []
  );

  return { vn: cachedVnGeo, world: cachedWorldGeo };
}

function findOverride(branch, year, ids) {
  const overrides = Array.isArray(branch?.territoryOverrides) ? branch.territoryOverrides : [];
  return [...overrides]
    .filter(ov => ov && ids.includes(ov.regionId) && Number(ov.year) <= year)
    .sort((a, b) => Number(b.year) - Number(a.year))[0] || null;
}

export function resolveUnitOwner(feat, branch, year) {
  if (feat._tier === 'vn') {
    const baseId = getHistoricalPolityId(feat._macro, year);
    const base = POLITY_PALETTE[baseId] || { name: 'Chưa xác lập', short: '', color: '#8F8472', border: '#4A4338' };
    const ov = findOverride(branch, year, [feat._unitId, feat._macro]);
    if (ov) {
      return {
        ownerId: ov.ownerId || baseId,
        ownerName: ov.ownerName || base.name,
        shortName: (ov.ownerName || base.short).toUpperCase(),
        color: ov.color || base.color,
        border: ov.border || '#6E1E14',
        overriddenAt: ov.year
      };
    }
    return {
      ownerId: baseId,
      ownerName: base.name,
      shortName: base.short || base.name.toUpperCase(),
      color: base.color,
      border: base.border,
      overriddenAt: null
    };
  }

  const worldBase = resolveWorldHistoricalIdentity(feat._iso3, feat._displayName, feat._continent, year);
  const ov = findOverride(branch, year, [feat._unitId, feat._iso3]);
  if (ov) {
    return {
      ownerId: ov.ownerId || worldBase.id,
      ownerName: ov.ownerName || worldBase.name,
      shortName: (ov.ownerName || worldBase.name).toUpperCase(),
      color: ov.color || worldBase.color,
      border: ov.border || '#6E1E14',
      overriddenAt: ov.year
    };
  }
  return {
    ownerId: worldBase.id,
    ownerName: worldBase.name,
    shortName: worldBase.name.toUpperCase(),
    color: worldBase.color,
    border: worldBase.border,
    overriddenAt: null
  };
}

function buildRenameBoxHtml(unitId, currentName, isCustom, year) {
  const safeId = escapeHtml(unitId);
  const safeVal = escapeHtml(currentName);
  return `
    <div id="rename-panel-${safeId}" class="unit-rename-panel" style="display:none;">
      <input type="text" id="rename-input-${safeId}" class="unit-rename-input"
        value="${safeVal}" placeholder="VD: Thăng Long, Phú Xuân, Gia Định..."
        onkeydown="if(event.key==='Enter'){saveUnitCustomName('${safeId}','fromYear');}">
      <div class="unit-rename-actions">
        <button type="button" class="mini-btn" onclick="saveUnitCustomName('${safeId}','fromYear')">
          Lưu từ ${escapeHtml(formatYear(year))}
        </button>
        <button type="button" class="mini-btn" onclick="saveUnitCustomName('${safeId}','all')">
          Lưu cả nhánh
        </button>
        ${isCustom ? `<button type="button" class="mini-btn" onclick="resetUnitCustomName('${safeId}')">↺ Tên gốc</button>` : ''}
      </div>
    </div>
  `;
}

function ensureCanvasRenderer(paneName) {
  if (!canvasRenderer) {
    canvasRenderer = L.canvas({ padding: 0.5, pane: paneName });
  }
  return canvasRenderer;
}

function ensureLegendControl(map) {
  if (legendControl || !map) return;
  legendControl = L.control({ position: 'bottomright' });
  legendControl._container = L.DomUtil.create('div', 'mesh-legend-box');
  L.DomEvent.disableClickPropagation(legendControl._container);
  legendControl.onAdd = () => legendControl._container;
  legendControl.addTo(map);
}

function updateLegend(coreOwnersMap, worldCount, year) {
  if (!legendControl?._container) return;
  const rows = Array.from(coreOwnersMap.values()).map(o =>
    `<div class="mesh-legend-row"><span class="mesh-legend-swatch" style="background:${escapeHtml(o.color)}"></span><span>${escapeHtml(o.ownerName)}</span></div>`
  ).join('');
  const worldRow = cachedWorldGeo
    ? `<div class="mesh-legend-row"><span class="mesh-legend-swatch" style="background:#C9B796"></span><span>Thế giới (${showWorldLayer ? `${worldCount} thực thể` : 'đang ẩn'})</span></div>`
    : `<div style="font-size:10px;color:#8F2D24;margin-top:3px;">Chưa có packs/maps/world-nations.geojson</div>`;

  legendControl._container.innerHTML = `
    <div class="mesh-legend-head">
      <div class="mesh-legend-title">Chính thể • ${escapeHtml(formatYear(year))}</div>
      ${cachedWorldGeo ? `<button type="button" class="mesh-scope-btn" onclick="toggleWorldMapScope()">${showWorldLayer ? 'Toàn cầu' : 'Chỉ VN'}</button>` : ''}
    </div>
    ${rows}
    ${worldRow}
    <div class="mesh-legend-row"><span class="mesh-legend-river"></span><span>Hệ thống sông ngòi</span></div>
    <div style="font-size:10px;color:#6E5D48;margin-top:3px;">Bấm từng tỉnh để đổi biên hoặc đặt tên</div>
  `;
}

export async function renderProvinceMesh({ branch, year, meshGroup, state } = {}) {
  const ctx = getTerritoryContext();
  if (!ctx?.map || !meshGroup || !branch || branch.showBaseVietnam === false) return;

  if (state) state.handled = true;

  const legacyLegend = document.querySelector('.map-legend, #map-legend');
  if (legacyLegend) legacyLegend.style.display = 'none';

  await preloadSubregionMesh();
  if (!cachedVnGeo && !cachedWorldGeo) return;

  meshGroup.clearLayers();
  if (!labelGroup) labelGroup = L.layerGroup().addTo(ctx.map);
  labelGroup.clearLayers();
  ensureLegendControl(ctx.map);

  const renderer = ensureCanvasRenderer(ctx.territoryPane);
  const coreOwnersMap = new Map();
  const vnCentroids = new Map();
  const keyWorldLabels = new Set(['CHN', 'KHM', 'LAO', 'THA', 'MMR', 'JPN', 'IND']);
  const z = ctx.map.getZoom();

  /* 1. Vẽ lớp Thế giới Admin-0 */
  if (showWorldLayer && cachedWorldGeo) {
    const worldLayer = L.geoJSON(cachedWorldGeo, {
      pane: ctx.territoryPane,
      renderer,
      style: (feat) => {
        const owner = resolveUnitOwner(feat, branch, year);
        const isSelected = feat._unitId === selectedUnitId;
        const isNeighborRegion = keyWorldLabels.has(feat._iso3);
        return {
          color: isSelected ? '#2B2118' : owner.border,
          weight: isSelected ? 1.8 : (isNeighborRegion ? 0.85 : 0.55),
          opacity: isSelected ? 0.95 : 0.45,
          fillColor: owner.color,
          fillOpacity: isSelected ? 0.58 : (owner.overriddenAt ? 0.52 : (isNeighborRegion ? 0.36 : 0.24)),
          lineJoin: 'round'
        };
      },
      onEachFeature: (feat, layer) => {
        const owner = resolveUnitOwner(feat, branch, year);
        const nameInfo = resolveUnitDisplayName(feat, branch, year);
        const headline = nameInfo.isCustom ? nameInfo.name : owner.ownerName;
        const neighbors = neighborGraph?.[feat._unitId] || [];
        const ovNote = owner.overriddenAt
          ? `<br><em>Đã đổi biên từ ${escapeHtml(formatYear(owner.overriddenAt))}</em>`
          : '';
        const nameNote = nameInfo.isCustom
          ? `<br><em>Đặt tên riêng${nameInfo.customYear !== null ? ` từ ${escapeHtml(formatYear(nameInfo.customYear))}` : ' (cả nhánh)'}</em>`
          : '';

        layer.bindPopup(`
          <div class="popup-title">${escapeHtml(headline)}</div>
          <div class="popup-meta">
            Đơn vị địa lý: <strong>${escapeHtml(nameInfo.baseName)}</strong> (${escapeHtml(feat._iso3)})<br>
            Châu lục: ${escapeHtml(feat._continent)} • Tiếp giáp: ${neighbors.length} đơn vị${ovNote}${nameNote}
          </div>
          <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
            <button type="button" class="mini-btn" onclick="transferSubregionOwner('${escapeHtml(feat._unitId)}')">
              ⇄ Đổi chủ quyền
            </button>
            <button type="button" class="mini-btn" onclick="toggleUnitRenameBox('${escapeHtml(feat._unitId)}')">
              ✎ Đặt tên
            </button>
          </div>
          ${buildRenameBoxHtml(feat._unitId, headline, nameInfo.isCustom, year)}
        `);

        layer.on('mouseover', () => layer.setStyle({ weight: 1.4, opacity: 0.85, fillOpacity: 0.52 }));
        layer.on('mouseout', () => worldLayer.resetStyle(layer));
        layer.on('click', () => { selectedUnitId = feat._unitId; });

        if ((keyWorldLabels.has(feat._iso3) && z <= 6) || nameInfo.isCustom) {
          L.marker(feat._centroid, {
            interactive: false,
            icon: L.divIcon({
              className: '',
              html: nameInfo.isCustom
                ? `<div class="custom-unit-label">${escapeHtml(nameInfo.name)}</div>`
                : `<div class="polity-map-label world-label">${escapeHtml(owner.ownerName)}</div>`,
              iconSize: null
            })
          }).addTo(labelGroup);
        }
      }
    });
    worldLayer.addTo(meshGroup);
  }

  /* 2. Vẽ lớp đè chi tiết 63 tỉnh Việt Nam */
  if (cachedVnGeo) {
    const vnLayer = L.geoJSON(cachedVnGeo, {
      pane: ctx.territoryPane,
      renderer,
      style: (feat) => {
        const owner = resolveUnitOwner(feat, branch, year);
        coreOwnersMap.set(owner.ownerId, owner);

        if (!vnCentroids.has(owner.ownerId)) {
          vnCentroids.set(owner.ownerId, { label: owner.shortName, sumLat: 0, sumLng: 0, count: 0 });
        }
        const acc = vnCentroids.get(owner.ownerId);
        acc.sumLat += feat._centroid[0];
        acc.sumLng += feat._centroid[1];
        acc.count += 1;

        const isSelected = feat._unitId === selectedUnitId;
        return {
          color: isSelected ? '#2B2118' : owner.border,
          weight: isSelected ? 1.8 : 0.6,
          opacity: isSelected ? 0.95 : 0.45,
          fillColor: owner.color,
          fillOpacity: isSelected ? 0.68 : 0.52,
          lineJoin: 'round'
        };
      },
      onEachFeature: (feat, layer) => {
        const owner = resolveUnitOwner(feat, branch, year);
        const nameInfo = resolveUnitDisplayName(feat, branch, year);
        const neighbors = neighborGraph?.[feat._unitId] || [];
        const macroTitle = MACRO_LABELS[feat._macro] || feat._macro;
        const ovNote = owner.overriddenAt
          ? `<br><em>Đã đổi biên từ ${escapeHtml(formatYear(owner.overriddenAt))}</em>`
          : '';
        const customSub = nameInfo.isCustom
          ? `<div style="font-size:10.5px;color:#6E5D48;margin-top:-2px;margin-bottom:4px;">Địa danh gốc: ${escapeHtml(nameInfo.baseName)}${nameInfo.customYear !== null ? ` • Đặt tên từ ${escapeHtml(formatYear(nameInfo.customYear))}` : ' • Cả nhánh'}</div>`
          : '';

        layer.bindPopup(`
          <div class="popup-title">${escapeHtml(nameInfo.name)}</div>
          ${customSub}
          <div class="popup-meta">
            Vùng địa – sử: <strong>${escapeHtml(macroTitle)}</strong><br>
            Chủ quyền (${escapeHtml(formatYear(year))}): <strong>${escapeHtml(owner.ownerName)}</strong>${ovNote}<br>
            Tiếp giáp đồ thị: ${neighbors.length} đơn vị
          </div>
          <div style="display:flex;gap:5px;margin-top:6px;flex-wrap:wrap;">
            <button type="button" class="mini-btn" onclick="transferSubregionOwner('${escapeHtml(feat._unitId)}')">
              ⇄ Đổi biên tỉnh
            </button>
            <button type="button" class="mini-btn" onclick="transferSubregionOwner('${escapeHtml(feat._macro)}')">
              ⇄ Cả tiểu vùng
            </button>
            <button type="button" class="mini-btn" onclick="toggleUnitRenameBox('${escapeHtml(feat._unitId)}')">
              ✎ Đặt tên
            </button>
          </div>
          ${buildRenameBoxHtml(feat._unitId, nameInfo.name, nameInfo.isCustom, year)}
        `);

        layer.on('mouseover', () => layer.setStyle({ weight: 1.4, opacity: 0.9, fillOpacity: 0.66 }));
        layer.on('mouseout', () => vnLayer.resetStyle(layer));
        layer.on('click', () => { selectedUnitId = feat._unitId; });

        /* Nếu tỉnh đã được người dùng tự đặt tên lịch sử, hiện nhãn địa danh ngay trên bản đồ */
        if (nameInfo.isCustom && z >= 5) {
          L.marker(feat._centroid, {
            interactive: false,
            icon: L.divIcon({
              className: '',
              html: `<div class="custom-unit-label">${escapeHtml(nameInfo.name)}</div>`,
              iconSize: null
            })
          }).addTo(labelGroup);
        }
      }
    });
    vnLayer.addTo(meshGroup);
  }

  updateLegend(coreOwnersMap, cachedWorldGeo?.features?.length || 0, year);

  /* Nhãn chính thể vùng lõi VN */
  if (z >= 4 && z <= 7) {
    vnCentroids.forEach((p) => {
      if (p.count < 2) return;
      L.marker([p.sumLat / p.count, p.sumLng / p.count], {
        interactive: false,
        icon: L.divIcon({
          className: '',
          html: `<div class="polity-map-label">${escapeHtml(p.label)}</div>`,
          iconSize: null
        })
      }).addTo(labelGroup);
    });
  }
}

export function toggleUnitRenameBox(unitId) {
  const panel = document.getElementById(`rename-panel-${unitId}`);
  if (!panel) return;
  const opening = panel.style.display === 'none';
  panel.style.display = opening ? 'block' : 'none';
  if (opening) {
    const input = document.getElementById(`rename-input-${unitId}`);
    if (input) {
      input.focus();
      input.select();
    }
  }
}

export function saveUnitCustomName(unitId, scope = 'fromYear') {
  const br = store.get('activeBranch');
  const input = document.getElementById(`rename-input-${unitId}`);
  if (!br || !unitId || !input) return;

  const newName = input.value.trim();
  if (!newName) {
    resetUnitCustomName(unitId);
    return;
  }

  if (!Array.isArray(br.unitNameOverrides)) br.unitNameOverrides = [];

  if (scope === 'all') {
    br.unitNameOverrides = br.unitNameOverrides.filter(item => item.unitId !== unitId);
    br.unitNameOverrides.push({ unitId, name: newName, year: null });
  } else {
    const curYear = Number(br.currentYear);
    br.unitNameOverrides = br.unitNameOverrides.filter(
      item => !(item.unitId === unitId && Number(item.year) === curYear)
    );
    br.unitNameOverrides.push({ unitId, name: newName, year: curYear });
  }

  const ctx = getTerritoryContext();
  ctx?.map?.closePopup?.();

  store.emit('year:changed');
  store.emit('branch:save');
  store.emit('ui:toast', scope === 'all'
    ? `Đã đổi tên thành "${newName}" cho toàn nhánh.`
    : `Đã đặt tên "${newName}" từ ${formatYear(br.currentYear)}.`);
}

export function resetUnitCustomName(unitId) {
  const br = store.get('activeBranch');
  if (!br || !unitId || !Array.isArray(br.unitNameOverrides)) return;

  br.unitNameOverrides = br.unitNameOverrides.filter(item => item.unitId !== unitId);

  const ctx = getTerritoryContext();
  ctx?.map?.closePopup?.();

  store.emit('year:changed');
  store.emit('branch:save');
  store.emit('ui:toast', 'Đã khôi phục tên địa danh gốc.');
}

export function toggleWorldMapScope() {
  showWorldLayer = !showWorldLayer;
  store.emit('year:changed');
}

export function transferSubregionOwner(unitOrMacroId) {
  const br = store.get('activeBranch');
  if (!br || !unitOrMacroId) return;
  if (!Array.isArray(br.territoryOverrides)) br.territoryOverrides = [];

  const polityName = br.polity || br.name || 'Chính thể nhánh';
  const color = br.eraId === 'van-lang-au-lac' ? '#5C8A61' : '#4A799B';

  br.territoryOverrides.push({
    year: br.currentYear,
    regionId: unitOrMacroId,
    ownerId: br.eraId || br.id || 'branch-owner',
    ownerName: polityName,
    color,
    border: '#2B2118'
  });

  store.emit('year:changed');
  store.emit('branch:save');
  store.emit('ui:toast', `Đã ghi nhận đổi biên (${unitOrMacroId}) từ ${formatYear(br.currentYear)}.`);
}

export function getProvinceNeighborGraph() {
  return neighborGraph || {};
}

export function initProvinceMesh() {
  injectProvinceMeshStyles();

  store.on('map:renderProvinceMesh', (payload) => {
    renderProvinceMesh(payload);
  });

  const ctx = getTerritoryContext();
  if (ctx?.map) {
    ctx.map.on('zoomend', () => {
      if (!labelGroup) return;
      const z = ctx.map.getZoom();
      labelGroup.eachLayer(l => {
        const el = l.getElement?.();
        if (!el) return;
        if (el.querySelector?.('.custom-unit-label')) {
          el.style.display = z >= 5 ? '' : 'none';
        } else if (el.querySelector?.('.world-label')) {
          el.style.display = z <= 6 ? '' : 'none';
        } else {
          el.style.display = (z >= 4 && z <= 7) ? '' : 'none';
        }
      });
    });
  }

  Object.assign(window, {
    transferSubregionOwner,
    toggleWorldMapScope,
    toggleUnitRenameBox,
    saveUnitCustomName,
    resetUnitCustomName
  });
}