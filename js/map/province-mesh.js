/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — MAP: PROVINCE-MESH.JS (V3 HIGHER)
   Bản đồ GIS Lai 2 tầng độ nét cao:
   - Tầng 1: Ranh giới cấp tỉnh toàn cầu Admin-1 (packs/maps/world-admin1.geojson)
   - Tầng 2: Lớp đè chi tiết 63 tỉnh Việt Nam (packs/maps/vn-provinces.geojson)
   - Chống chồng chữ nhãn quốc gia lên Kinh đô / Thành lớn (Phong Châu, Thăng Long...)
   - Quét viền phát sáng & hành quân V3 Higher khi đổi chủ tỉnh / vùng
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import { getTerritoryContext } from './base-map.js';
import { relocateCapital, establishStrategicSite, getActiveStrategicAnchors } from './strategic-layer.js';

const VN_PROVINCES_URL = './packs/maps/vn-provinces.geojson';
const WORLD_ADMIN1_URL = './packs/maps/world-admin1.geojson';
const WORLD_NATIONS_FALLBACK_URL = './packs/maps/world-nations.geojson';

const DETAILED_ISO_OVERRIDES = new Set(['VNM']);

let cachedVnGeo = null;
let cachedWorldGeo = null;
let worldLayerMode = 'none';
let neighborGraph = null;
let unitFeatureIndex = new Map();
let canvasRenderer = null;
let legendControl = null;
let labelGroup = null;
let selectedUnitId = null;
let showWorldLayer = true;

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

const POLITY_PALETTE = {
  van_lang:      { name: 'Văn Lang',              short: 'VĂN LANG',   color: '#D9A73E', border: '#6E4F12', tone: 'bold' },
  au_viet:       { name: 'Âu Việt',               short: 'ÂU VIỆT',    color: '#C7584B', border: '#6B2118', tone: 'bold' },
  au_lac:        { name: 'Âu Lạc',                short: 'ÂU LẠC',     color: '#D4A138', border: '#6B4C10', tone: 'bold' },
  sa_huynh:      { name: 'Văn hóa Sa Huỳnh',      short: 'SA HUỲNH',   color: '#C86043', border: '#6E2916', tone: 'bold' },
  phu_nam:       { name: 'Tiền Phù Nam / Óc Eo',  short: 'PHÙ NAM',    color: '#3F8578', border: '#1B4B42', tone: 'bold' },
  highland:      { name: 'Cư dân Cao nguyên',     short: 'CAO NGUYÊN', color: '#B4A992', border: '#5F5645', tone: 'soft' },
  giao_chau:     { name: 'Giao Châu / An Nam',    short: 'GIAO CHÂU',  color: '#B87444', border: '#5E3416', tone: 'bold' },
  dai_viet:      { name: 'Đại Việt',              short: 'ĐẠI VIỆT',   color: '#DBAA42', border: '#735312', tone: 'bold' },
  champa:        { name: 'Champa',                short: 'CHAMPA',     color: '#C95A42', border: '#6E2314', tone: 'bold' },
  chan_lap:      { name: 'Chân Lạp',              short: 'CHÂN LẠP',   color: '#468273', border: '#1E4A3F', tone: 'bold' },
  dang_ngoai:    { name: 'Đàng Ngoài',            short: 'ĐÀNG NGOÀI', color: '#396E99', border: '#183854', tone: 'bold' },
  dang_trong:    { name: 'Đàng Trong',            short: 'ĐÀNG TRONG', color: '#D48A3B', border: '#6E4112', tone: 'bold' },
  tay_son:       { name: 'Nhà Tây Sơn',           short: 'TÂY SƠN',    color: '#C74238', border: '#691812', tone: 'bold' },
  gia_dinh_ng:   { name: 'Gia Định (Nguyễn)',     short: 'GIA ĐỊNH',   color: '#3D8263', border: '#194732', tone: 'bold' },
  dai_nam_bac:   { name: 'Đại Nam (Bắc Thành)',   short: 'BẮC THÀNH',  color: '#D6A445', border: '#6E4E14', tone: 'bold' },
  dai_nam_trung: { name: 'Đại Nam (Kinh Kỳ)',     short: 'KINH KỲ',    color: '#C25144', border: '#661E16', tone: 'bold' },
  dai_nam_nam:   { name: 'Đại Nam (Gia Định)',    short: 'GIA ĐỊNH',   color: '#48856B', border: '#1D4A37', tone: 'bold' },
  dai_nam:       { name: 'Đế quốc Đại Nam',       short: 'ĐẠI NAM',    color: '#C45345', border: '#692017', tone: 'bold' }
};

const FACTION_CONTRAST_POOL = [
  { color: '#2F6B9A', border: '#143754' },
  { color: '#C94E3E', border: '#6B1F16' },
  { color: '#D6A238', border: '#6E4E10' },
  { color: '#3B856E', border: '#184738' },
  { color: '#8C5280', border: '#4A2242' },
  { color: '#C97B3A', border: '#693B14' },
  { color: '#4E7D44', border: '#24451D' },
  { color: '#5E68A6', border: '#2B3261' }
];

const WORLD_CONTINENT_COLORS = {
  'Asia':          { color: '#C4BEA8', border: '#78715C' },
  'Europe':        { color: '#B4BEC7', border: '#636E78' },
  'Africa':        { color: '#C7BDA8', border: '#7A705C' },
  'North America': { color: '#B7C2B4', border: '#647061' },
  'South America': { color: '#BCC4AF', border: '#68735A' },
  'Oceania':       { color: '#B4C2C4', border: '#617073' }
};

function resolveWorldHistoricalIdentity(iso3, modernName, continent, year) {
  if (iso3 === 'CHN') {
    const color = '#8FA38B', border = '#465943';
    if (year < -221) return { id: 'chn_zhou', name: 'Trung Nguyên (Chu – Chiến Quốc)', color, border, tier: 'neighbor' };
    if (year <= -206) return { id: 'chn_qin', name: 'Đế chế Nhà Tần', color, border, tier: 'neighbor' };
    if (year <= 220) return { id: 'chn_han', name: 'Đế chế Nhà Hán', color, border, tier: 'neighbor' };
    if (year <= 589) return { id: 'chn_div', name: 'Tam Quốc – Nam Bắc Triều', color, border, tier: 'neighbor' };
    if (year <= 907) return { id: 'chn_tang', name: 'Đế chế Tùy – Đường', color, border, tier: 'neighbor' };
    if (year <= 1279) return { id: 'chn_song', name: 'Tống – Liêu – Kim', color, border, tier: 'neighbor' };
    if (year <= 1368) return { id: 'chn_yuan', name: 'Đế chế Đại Nguyên', color, border, tier: 'neighbor' };
    if (year <= 1644) return { id: 'chn_ming', name: 'Đế chế Đại Minh', color, border, tier: 'neighbor' };
    if (year <= 1911) return { id: 'chn_qing', name: 'Đế chế Đại Thanh', color, border, tier: 'neighbor' };
    return { id: 'chn_mod', name: 'Trung Quốc', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'LAO') {
    const color = '#9C8CA3', border = '#514457';
    if (year < 1353) return { id: 'lao_muang', name: 'Liên minh các Mường cổ', color, border, tier: 'neighbor' };
    if (year <= 1707) return { id: 'lao_lanxang', name: 'Vương quốc Lan Xang', color, border, tier: 'neighbor' };
    if (year <= 1893) return { id: 'lao_three', name: 'Vạn Tượng – Luang Prabang', color, border, tier: 'neighbor' };
    return { id: 'lao_mod', name: 'Lào', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'KHM') {
    const color = '#6D9E92', border = '#2F594F';
    if (year < 627) return { id: 'khm_funan', name: 'Vương quốc Phù Nam', color, border, tier: 'neighbor' };
    if (year <= 802) return { id: 'khm_chenla', name: 'Vương quốc Chân Lạp', color, border, tier: 'neighbor' };
    if (year <= 1431) return { id: 'khm_angkor', name: 'Đế chế Khmer (Angkor)', color, border, tier: 'neighbor' };
    if (year <= 1863) return { id: 'khm_post', name: 'Chân Lạp (Hậu Angkor)', color, border, tier: 'neighbor' };
    return { id: 'khm_mod', name: 'Campuchia', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'THA') {
    const color = '#7C96B3', border = '#384F69';
    if (year < 1238) return { id: 'tha_dvaravati', name: 'Dvaravati – Lavo', color, border, tier: 'neighbor' };
    if (year <= 1350) return { id: 'tha_sukhothai', name: 'Sukhothai', color, border, tier: 'neighbor' };
    if (year <= 1767) return { id: 'tha_ayutthaya', name: 'Vương quốc Ayutthaya (Xiêm)', color, border, tier: 'neighbor' };
    if (year <= 1939) return { id: 'tha_siam', name: 'Vương quốc Xiêm (Rattanakosin)', color, border, tier: 'neighbor' };
    return { id: 'tha_mod', name: 'Thái Lan', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'MMR') {
    const color = '#B89B7A', border = '#634E36';
    if (year < 849) return { id: 'mmr_pyu', name: 'Thành bang Pyu – Mon', color, border, tier: 'neighbor' };
    if (year <= 1287) return { id: 'mmr_pagan', name: 'Vương quốc Pagan', color, border, tier: 'neighbor' };
    if (year <= 1752) return { id: 'mmr_toungoo', name: 'Ava – Toungoo (Miến Điện)', color, border, tier: 'neighbor' };
    if (year <= 1885) return { id: 'mmr_konbaung', name: 'Triều Konbaung (Miến Điện)', color, border, tier: 'neighbor' };
    return { id: 'mmr_mod', name: 'Myanmar', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'JPN') {
    const color = '#C48E96', border = '#6E4047';
    if (year < 300) return { id: 'jpn_yayoi', name: 'Quần đảo Nhật Bản (Jomon–Yayoi)', color, border, tier: 'neighbor' };
    if (year <= 1185) return { id: 'jpn_yamato', name: 'Yamato – Heian (Nhật Bản)', color, border, tier: 'neighbor' };
    if (year <= 1868) return { id: 'jpn_shogun', name: 'Mạc phủ Nhật Bản', color, border, tier: 'neighbor' };
    return { id: 'jpn_mod', name: 'Nhật Bản', color, border, tier: 'neighbor' };
  }
  if (iso3 === 'KOR' || iso3 === 'PRK') {
    const color = '#8CAAB8', border = '#435E6B';
    if (year < 918) return { id: 'kor_3k', name: 'Tam Quốc Triều Tiên / Silla', color, border, tier: 'neighbor' };
    if (year <= 1392) return { id: 'kor_goryeo', name: 'Vương quốc Cao Ly', color, border, tier: 'neighbor' };
    if (year <= 1897) return { id: 'kor_joseon', name: 'Triều Tiên (Joseon)', color, border, tier: 'neighbor' };
    return { id: `kor_${iso3}`, name: modernName, color, border, tier: 'neighbor' };
  }
  if (iso3 === 'IDN' || iso3 === 'MYS') {
    const color = '#A69D76', border = '#575034';
    if (year < 650) return { id: 'sea_arch', name: 'Cảng thị Nam Đảo cổ', color, border, tier: 'neighbor' };
    if (year <= 1293) return { id: 'sea_srivijaya', name: 'Srivijaya – Hải đảo Nam Hải', color, border, tier: 'neighbor' };
    if (year <= 1527) return { id: 'sea_majapahit', name: 'Majapahit – Malacca', color, border, tier: 'neighbor' };
    return { id: `sea_${iso3}`, name: modernName, color, border, tier: 'neighbor' };
  }
  if (iso3 === 'IND') {
    const color = '#C4A67A', border = '#6E5634';
    if (year < 320) return { id: 'ind_anc', name: 'Tiểu lục địa Ấn Độ cổ đại', color, border, tier: 'neighbor' };
    if (year <= 1526) return { id: 'ind_mid', name: 'Các vương quốc Ấn Độ', color, border, tier: 'neighbor' };
    if (year <= 1857) return { id: 'ind_mughal', name: 'Đế chế Mughal & Ấn Độ', color, border, tier: 'neighbor' };
    return { id: 'ind_mod', name: 'Ấn Độ', color, border, tier: 'neighbor' };
  }

  const fallback = WORLD_CONTINENT_COLORS[continent] || { color: '#C2BAA6', border: '#6E6757' };
  return { id: `world_${iso3}`, name: modernName, color: fallback.color, border: fallback.border, tier: 'distant' };
}

function hexToHsl(hex) {
  const clean = String(hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { h: 0, s: 0, l: 50 };
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function colorVisualDistance(hexA, hexB) {
  const a = hexToHsl(hexA);
  const b = hexToHsl(hexB);
  const rawHue = Math.abs(a.h - b.h);
  const hueDiff = Math.min(rawHue, 360 - rawHue);
  const lightDiff = Math.abs(a.l - b.l);
  return hueDiff * 1.15 + lightDiff * 0.9;
}

export function pickContrastingFactionColor(unitIds = [], branch = null, year = null) {
  const ids = Array.isArray(unitIds) ? unitIds : [unitIds];
  const br = branch || store.get('activeBranch');
  const y = Number(year ?? br?.currentYear ?? 1832);
  const neighborColors = [];

  if (neighborGraph && br) {
    const selfSet = new Set(ids);
    const seenNb = new Set();
    ids.forEach(id => {
      (neighborGraph[id] || []).forEach(nbId => {
        if (selfSet.has(nbId) || seenNb.has(nbId)) return;
        seenNb.add(nbId);
        const nbFeat = unitFeatureIndex.get(nbId);
        if (nbFeat) {
          const owner = resolveUnitOwner(nbFeat, br, y);
          if (owner?.color) neighborColors.push(owner.color);
        }
      });
    });
  }

  if (neighborColors.length === 0) return FACTION_CONTRAST_POOL[0];

  let best = FACTION_CONTRAST_POOL[0];
  let bestMinDist = -1;

  for (const cand of FACTION_CONTRAST_POOL) {
    let minDist = Infinity;
    for (const nbCol of neighborColors) {
      const d = colorVisualDistance(cand.color, nbCol);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = cand;
    }
  }
  return best;
}

function getProp(props = {}, ...keys) {
  for (const k of keys) {
    if (props[k] !== undefined && props[k] !== null && props[k] !== '') return props[k];
    const up = k.toUpperCase();
    if (props[up] !== undefined && props[up] !== null && props[up] !== '') return props[up];
    const lo = k.toLowerCase();
    if (props[lo] !== undefined && props[lo] !== null && props[lo] !== '') return props[lo];
  }
  return '';
}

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
  const candidates = [
    getProp(props, 'adm0_a3'),
    getProp(props, 'iso_a3'),
    getProp(props, 'sov_a3'),
    getProp(props, 'gu_a3'),
    getProp(props, 'wb_a3')
  ];
  for (const c of candidates) {
    if (c && c !== '-99' && String(c).length === 3) return String(c).toUpperCase();
  }
  return normalizeKey(getProp(props, 'admin', 'name') || 'unk').slice(0, 6).toUpperCase();
}

function inferContinent(props, centroid) {
  const explicit = getProp(props, 'continent');
  if (explicit) return String(explicit);
  const [lat, lng] = centroid || [16, 106];
  if (lng < -30) return lat >= 12 ? 'North America' : 'South America';
  if (lng >= -25 && lng <= 55 && lat < 35) return 'Africa';
  if (lng >= -25 && lng <= 45 && lat >= 35) return 'Europe';
  if (lng >= 110 && lat < -10) return 'Oceania';
  return 'Asia';
}

function getFeatureDisplayName(feat, idx, isVn = false) {
  const p = feat.properties || {};
  const raw = isVn
    ? (getProp(p, 'NAME_1', 'ten_tinh', 'name') || `Tỉnh ${idx + 1}`)
    : (getProp(p, 'name', 'name_en', 'gn_name', 'admin') || `Đơn vị ${idx + 1}`);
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
    return { name: active.name, baseName, isCustom: true, customYear: active.year ?? null };
  }
  return { name: baseName, baseName, isCustom: false, customYear: null };
}

function buildUnifiedNeighborGraph(vnFeatures, worldFeatures) {
  const items = [];
  vnFeatures.forEach(f => items.push({ id: f._unitId, box: f._box }));
  worldFeatures.forEach(f => items.push({ id: f._unitId, box: f._box }));

  const graph = {};
  const graphSets = {};
  const grid = new Map();
  const largeItems = [];
  const pad = 0.06;
  const cellSize = 1.5;

  items.forEach((item, idx) => {
    graph[item.id] = [];
    graphSets[item.id] = new Set();

    const [minLat, maxLat, minLng, maxLng] = item.box;
    const r0 = Math.floor((minLat - pad) / cellSize);
    const r1 = Math.floor((maxLat + pad) / cellSize);
    const c0 = Math.floor((minLng - pad) / cellSize);
    const c1 = Math.floor((maxLng + pad) / cellSize);

    if ((r1 - r0 + 1) * (c1 - c0 + 1) > 220) {
      largeItems.push(idx);
      return;
    }
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${r}_${c}`;
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  });

  const linkIfTouch = (i, j) => {
    const a = items[i];
    const b = items[j];
    if (a.id === b.id || graphSets[a.id].has(b.id)) return;
    const [aMinLat, aMaxLat, aMinLng, aMaxLng] = a.box;
    const [bMinLat, bMaxLat, bMinLng, bMaxLng] = b.box;
    if (!(aMaxLat + pad < bMinLat || aMinLat - pad > bMaxLat || aMaxLng + pad < bMinLng || aMinLng - pad > bMaxLng)) {
      graphSets[a.id].add(b.id);
      graphSets[b.id].add(a.id);
      graph[a.id].push(b.id);
      graph[b.id].push(a.id);
    }
  };

  grid.forEach(bucket => {
    const len = bucket.length;
    for (let x = 0; x < len; x++) {
      for (let y = x + 1; y < len; y++) {
        linkIfTouch(bucket[x], bucket[y]);
      }
    }
  });

  for (const li of largeItems) {
    for (let j = 0; j < items.length; j++) {
      if (li !== j) linkIfTouch(li, j);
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
      text-transform: uppercase; color: #241911;
      text-shadow: 0 0 3px rgba(255,252,242,0.96), 0 0 6px rgba(255,252,242,0.88);
      white-space: nowrap; pointer-events: none; opacity: 0.9;
      transform: translate(-50%, -50%);
    }
    .polity-map-label.world-label {
      font-size: 10px; letter-spacing: 1.7px; color: #44382B; opacity: 0.72;
    }
    .custom-unit-label {
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 10.5px; font-weight: 700; color: #5E1D14;
      background: rgba(255, 251, 240, 0.86);
      border: 1px solid rgba(138, 92, 46, 0.5);
      border-radius: 3px; padding: 1px 5px;
      white-space: nowrap; pointer-events: none;
      box-shadow: 0 1px 3px rgba(43,33,24,0.16);
      transform: translate(-50%, -50%);
    }
    .mesh-legend-box {
      background: rgba(255, 253, 247, 0.95); border: 1px solid #C5AF82;
      border-radius: 6px; padding: 8px 10px; font-size: 11px; color: #2B2118;
      box-shadow: 0 2px 10px rgba(43,33,24,0.14); min-width: 190px;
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
    .unit-rename-actions { display: flex; gap: 5px; flex-wrap: wrap; }
  `;
  document.head.appendChild(style);
}

async function fetchFirstAvailableWorldGeo() {
  try {
    const r1 = await fetch(WORLD_ADMIN1_URL);
    if (r1.ok) return { geo: await r1.json(), mode: 'admin1' };
  } catch (_) { /* Chưa có gói Admin-1, tự lùi sang Admin-0 */ }

  try {
    const r0 = await fetch(WORLD_NATIONS_FALLBACK_URL);
    if (r0.ok) return { geo: await r0.json(), mode: 'admin0' };
  } catch (_) { /* Không có lớp thế giới */ }

  return { geo: null, mode: 'none' };
}

export async function preloadSubregionMesh() {
  if (cachedVnGeo && cachedWorldGeo) return { vn: cachedVnGeo, world: cachedWorldGeo, worldLayerMode };

  const [vnRes, worldRes] = await Promise.allSettled([
    cachedVnGeo ? Promise.resolve(cachedVnGeo) : fetch(VN_PROVINCES_URL).then(r => (r.ok ? r.json() : null)),
    cachedWorldGeo ? Promise.resolve({ geo: cachedWorldGeo, mode: worldLayerMode }) : fetchFirstAvailableWorldGeo()
  ]);

  unitFeatureIndex.clear();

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

  if (!cachedWorldGeo && worldRes.status === 'fulfilled' && worldRes.value?.geo) {
    const rawWorld = worldRes.value.geo;
    worldLayerMode = worldRes.value.mode;
    const isAdmin1 = worldLayerMode === 'admin1';
    const seenIds = new Set();

    const filtered = (rawWorld.features || []).filter(feat => {
      const iso = getIso3(feat.properties);
      return iso !== 'ATA' && !DETAILED_ISO_OVERRIDES.has(iso);
    });

    filtered.forEach((feat, idx) => {
      const props = feat.properties || {};
      const iso = getIso3(props);
      const { centroid, box } = getFeatureCentroidAndBox(feat);
      const countryName = String(getProp(props, 'admin', 'sovereignt', 'geonunit', 'name') || iso);
      const provName = isAdmin1
        ? getFeatureDisplayName(feat, idx, false)
        : countryName;

      let rawUid = isAdmin1
        ? (getProp(props, 'adm1_code', 'iso_3166_2') || `a1_${iso}_${idx}`)
        : `nation_${iso}`;
      rawUid = String(rawUid).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (seenIds.has(rawUid)) rawUid = `${rawUid}_${idx}`;
      seenIds.add(rawUid);

      feat._tier = 'world';
      feat._isAdmin1 = isAdmin1;
      feat._iso3 = iso;
      feat._countryName = countryName;
      feat._unitId = rawUid;
      feat._displayName = provName;
      feat._continent = inferContinent(props, centroid);
      feat._centroid = centroid;
      feat._box = box;
    });

    cachedWorldGeo = { type: 'FeatureCollection', features: filtered };
  }

  (cachedVnGeo?.features || []).forEach(f => unitFeatureIndex.set(f._unitId, f));
  (cachedWorldGeo?.features || []).forEach(f => unitFeatureIndex.set(f._unitId, f));

  neighborGraph = buildUnifiedNeighborGraph(
    cachedVnGeo?.features || [],
    cachedWorldGeo?.features || []
  );

  return { vn: cachedVnGeo, world: cachedWorldGeo, worldLayerMode };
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
    const base = POLITY_PALETTE[baseId] || { name: 'Chưa xác lập', short: '', color: '#9C9280', border: '#4A4338', tone: 'soft' };
    const ov = findOverride(branch, year, [feat._unitId, feat._macro]);
    if (ov) {
      return {
        ownerId: ov.ownerId || baseId,
        ownerName: ov.ownerName || base.name,
        shortName: (ov.ownerName || base.short).toUpperCase(),
        color: ov.color || base.color,
        border: ov.border || '#2B2118',
        tone: 'bold',
        overriddenAt: ov.year
      };
    }
    return {
      ownerId: baseId,
      ownerName: base.name,
      shortName: base.short || base.name.toUpperCase(),
      color: base.color,
      border: base.border,
      tone: base.tone || 'bold',
      overriddenAt: null
    };
  }

  const worldBase = resolveWorldHistoricalIdentity(
    feat._iso3,
    feat._countryName || feat._displayName,
    feat._continent,
    year
  );
  const ov = findOverride(branch, year, [feat._unitId, `nation_${feat._iso3}`, feat._iso3]);
  if (ov) {
    return {
      ownerId: ov.ownerId || worldBase.id,
      ownerName: ov.ownerName || worldBase.name,
      shortName: (ov.ownerName || worldBase.name).toUpperCase(),
      color: ov.color || worldBase.color,
      border: ov.border || '#2B2118',
      tone: 'bold',
      tier: 'override',
      overriddenAt: ov.year
    };
  }
  return {
    ownerId: worldBase.id,
    ownerName: worldBase.name,
    shortName: worldBase.name.toUpperCase(),
    color: worldBase.color,
    border: worldBase.border,
    tone: worldBase.tier === 'neighbor' ? 'medium' : 'soft',
    tier: worldBase.tier,
    overriddenAt: null
  };
}

function buildRenameBoxHtml(unitId, currentName, isCustom, year) {
  const safeId = escapeHtml(unitId);
  const safeVal = escapeHtml(currentName);
  return `
    <div id="rename-panel-${safeId}" class="unit-rename-panel" style="display:none;">
      <input type="text" id="rename-input-${safeId}" class="unit-rename-input"
        value="${safeVal}" placeholder="VD: Định An, Thăng Long, Phú Xuân..."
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
    <div id="admin-panel-${safeId}" class="unit-rename-panel" style="display:none;">
      <div id="admin-panel-label-${safeId}" style="font-size:10.5px;font-weight:700;color:#5E1D14;margin-bottom:4px;">Thiết lập điểm hành chính</div>
      <select id="admin-tier-${safeId}" class="unit-rename-input" style="display:none;" onchange="onUnitAdminTierChange('${safeId}')">
        <option value="major_citadel">Cấp 3 • Thành trì lớn (Cung điện 2 tầng)</option>
        <option value="medium_citadel" selected>Cấp 2 • Thành trì vừa (Tòa lầu gác)</option>
        <option value="fortress">Cấp 1 • Pháo đài / Biên trấn (Thành lỗ châu mai)</option>
      </select>
      <input type="text" id="admin-input-${safeId}" class="unit-rename-input" value="${safeVal}" placeholder="Nhập tên Kinh đô / Thành trì / Pháo đài...">
      <input type="hidden" id="admin-type-${safeId}" value="medium_citadel">
      <div class="unit-rename-actions">
        <button type="button" class="mini-btn" onclick="confirmUnitAdminAction('${safeId}')">
          ✓ Xác nhận từ ${escapeHtml(formatYear(year))}
        </button>
      </div>
    </div>
  `;
}

function buildLazyPopupHtml(feat) {
  const br = store.get('activeBranch');
  const year = Number(br?.currentYear ?? 1832);
  const owner = resolveUnitOwner(feat, br, year);
  const nameInfo = resolveUnitDisplayName(feat, br, year);
  const neighbors = neighborGraph?.[feat._unitId] || [];
  const ovNote = owner.overriddenAt
    ? `<br><em>Đã đổi biên từ ${escapeHtml(formatYear(owner.overriddenAt))}</em>`
    : '';
  const safeUid = escapeHtml(feat._unitId);

  const adminActionBar = `
    <div style="display:flex;gap:4px;margin-top:5px;padding-top:5px;border-top:1px dashed #D6C49E;flex-wrap:wrap;">
      <button type="button" class="mini-btn" onclick="openUnitAdminBox('${safeUid}','palace')" title="Dời Kinh đô chính thể về vùng này (đổi biểu tượng Cung điện ngay)">🏛 Dời đô</button>
      <button type="button" class="mini-btn" onclick="openUnitAdminBox('${safeUid}','citadel')" title="Xây dựng Nội thành / Thành trì mới tại vùng này">🏰 Lập Thành</button>
      <button type="button" class="mini-btn" onclick="openUnitAdminBox('${safeUid}','port')" title="Mở Thương cảng / Cửa biển mới tại vùng này">⚓ Lập Cảng</button>
    </div>
  `;

  if (feat._tier === 'vn') {
    const macroTitle = MACRO_LABELS[feat._macro] || feat._macro;
    const customSub = nameInfo.isCustom
      ? `<div style="font-size:10.5px;color:#6E5D48;margin-top:-2px;margin-bottom:4px;">Địa danh gốc: ${escapeHtml(nameInfo.baseName)}${nameInfo.customYear !== null ? ` • Đặt tên từ ${escapeHtml(formatYear(nameInfo.customYear))}` : ' • Cả nhánh'}</div>`
      : '';
    return `
      <div class="popup-title">${escapeHtml(nameInfo.name)}</div>
      ${customSub}
      <div class="popup-meta">
        Vùng địa – sử: <strong>${escapeHtml(macroTitle)}</strong><br>
        Chủ quyền (${escapeHtml(formatYear(year))}): <strong>${escapeHtml(owner.ownerName)}</strong>${ovNote}<br>
        Tiếp giáp đồ thị: ${neighbors.length} đơn vị
      </div>
      <div style="display:flex;gap:5px;margin-top:6px;flex-wrap:wrap;">
        <button type="button" class="mini-btn" onclick="transferSubregionOwner('${safeUid}')">⇄ Đổi biên tỉnh</button>
        <button type="button" class="mini-btn" onclick="transferSubregionOwner('${escapeHtml(feat._macro)}')">⇄ Cả tiểu vùng</button>
        <button type="button" class="mini-btn" onclick="toggleUnitRenameBox('${safeUid}')">✎ Đặt tên</button>
      </div>
      ${adminActionBar}
      ${buildRenameBoxHtml(feat._unitId, nameInfo.name, nameInfo.isCustom, year)}
    `;
  }

  const headline = nameInfo.isCustom
    ? nameInfo.name
    : (feat._isAdmin1 ? `${owner.ownerName} • Vùng hành chính` : owner.ownerName);
  const nameNote = nameInfo.isCustom
    ? `<br><em>Đặt tên riêng${nameInfo.customYear !== null ? ` từ ${escapeHtml(formatYear(nameInfo.customYear))}` : ' (cả nhánh)'}</em>`
    : '';
  const subRegionMeta = feat._isAdmin1
    ? `Khu vực hành chính: <strong>${escapeHtml(nameInfo.baseName)}</strong> (${escapeHtml(feat._countryName)})<br>`
    : `Đơn vị địa lý: <strong>${escapeHtml(nameInfo.baseName)}</strong> (${escapeHtml(feat._iso3)})<br>`;

  return `
    <div class="popup-title">${escapeHtml(headline)}</div>
    <div class="popup-meta">
      ${subRegionMeta}
      Chính thể (${escapeHtml(formatYear(year))}): <strong>${escapeHtml(owner.ownerName)}</strong><br>
      Châu lục: ${escapeHtml(feat._continent)} • Tiếp giáp: ${neighbors.length} đơn vị${ovNote}${nameNote}
    </div>
    <div style="display:flex;gap:5px;margin-top:6px;flex-wrap:wrap;">
      <button type="button" class="mini-btn" onclick="transferSubregionOwner('${safeUid}')">⇄ Đổi biên vùng này</button>
      ${feat._isAdmin1 ? `<button type="button" class="mini-btn" onclick="transferSubregionOwner('${escapeHtml(feat._iso3)}')">⇄ Cả nước (${escapeHtml(feat._iso3)})</button>` : ''}
      <button type="button" class="mini-btn" onclick="toggleUnitRenameBox('${safeUid}')">✎ Đặt tên</button>
    </div>
    ${adminActionBar}
    ${buildRenameBoxHtml(feat._unitId, nameInfo.isCustom ? nameInfo.name : nameInfo.baseName, nameInfo.isCustom, year)}
  `;
}

function ensureCanvasRenderer(paneName) {
  if (!canvasRenderer) {
    canvasRenderer = L.canvas({ padding: 0.5, pane: paneName });
  }
  return canvasRenderer;
}

function ensureLegendControl(map) {
  const slot = document.getElementById('mesh-legend-slot');
  if (slot) {
    legendControl = { _container: slot };
    return;
  }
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

  const modeTag = worldLayerMode === 'admin1' ? 'tỉnh/vùng toàn cầu' : 'quốc gia';
  const worldRow = cachedWorldGeo
    ? `<div class="mesh-legend-row"><span class="mesh-legend-swatch" style="background:#8FA38B"></span><span>Thế giới (${showWorldLayer ? `${worldCount} ${modeTag}` : 'đang ẩn'})</span></div>`
    : `<div style="font-size:10px;color:#8F2D24;margin-top:3px;">Chưa có gói bản đồ thế giới trong packs/maps/</div>`;

  legendControl._container.innerHTML = `
    <div class="mesh-legend-head">
      <div class="mesh-legend-title">Chính thể • ${escapeHtml(formatYear(year))}</div>
      ${cachedWorldGeo ? `<button type="button" class="mesh-scope-btn" onclick="toggleWorldMapScope()">${showWorldLayer ? 'Toàn cầu' : 'Chỉ VN'}</button>` : ''}
    </div>
    ${rows}
    ${worldRow}
    <div class="mesh-legend-row"><span class="mesh-legend-river"></span><span>Hệ thống sông ngòi</span></div>
    <div style="font-size:10px;color:#6E5D48;margin-top:3px;">Bấm bất kỳ vùng hành chính nào để đổi biên / đặt tên</div>
  `;
}

/* Trích danh sách vòng tọa độ [lat, lng] để quét viền phát sáng V3 Higher khi đổi biên */
function extractLatLngRingsFromFeature(feat) {
  const geom = feat?.geometry;
  if (!geom) return [];
  const out = [];
  const pushRing = (rawRing) => {
    if (!Array.isArray(rawRing) || rawRing.length < 3) return;
    const step = rawRing.length > 160 ? Math.ceil(rawRing.length / 120) : 1;
    const ring = [];
    for (let i = 0; i < rawRing.length; i += step) {
      ring.push([rawRing[i][1], rawRing[i][0]]);
    }
    if (ring.length >= 3) out.push(ring);
  };
  if (geom.type === 'Polygon') pushRing(geom.coordinates[0]);
  else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(poly => pushRing(poly[0]));
  return out;
}

/* Tự động đẩy lệch nhãn tên quốc gia khỏi vị trí Kinh đô / Thành lớn (diệt lỗi chồng chữ) */
function findNonCollidingLabelCoords(baseCoords, anchors = [], minLatDist = 0.56, minLngDist = 0.92) {
  const isClear = ([lat, lng]) => anchors.every(a => (
    Math.abs(lat - a[0]) >= minLatDist || Math.abs(lng - a[1]) >= minLngDist
  ));
  if (!anchors.length || isClear(baseCoords)) return baseCoords;

  const offsets = [
    [-0.78, -0.25], [-0.82, 0.55], [0.68, -0.62], [0.68, 0.62],
    [-1.18, 0.15],  [1.05, 0.0],   [-0.38, -1.15], [-0.38, 1.15]
  ];
  let bestPt = baseCoords;
  let bestDist = -1;

  for (const [dLat, dLng] of offsets) {
    const cand = [baseCoords[0] + dLat, baseCoords[1] + dLng];
    if (isClear(cand)) return cand;
    const nearest = anchors.reduce((m, a) => Math.min(m, Math.hypot(cand[0] - a[0], cand[1] - a[1])), Infinity);
    if (nearest > bestDist) {
      bestDist = nearest;
      bestPt = cand;
    }
  }
  return bestPt;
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
  const worldPolityCentroids = new Map();
  const keyWorldLabels = new Set(['CHN', 'KHM', 'LAO', 'THA', 'MMR', 'JPN', 'IND']);
  const z = ctx.map.getZoom();

  /* 1. Vẽ lớp Thế giới Admin-1 */
  if (showWorldLayer && cachedWorldGeo) {
    const worldLayer = L.geoJSON(cachedWorldGeo, {
      pane: ctx.territoryPane,
      renderer,
      style: (feat) => {
        const owner = resolveUnitOwner(feat, branch, year);
        const isSelected = feat._unitId === selectedUnitId;
        const isNeighbor = owner.tier === 'neighbor';
        const isOverride = Boolean(owner.overriddenAt);

        if (keyWorldLabels.has(feat._iso3) && !isOverride) {
          if (!worldPolityCentroids.has(feat._iso3)) {
            worldPolityCentroids.set(feat._iso3, { name: owner.ownerName, sumLat: 0, sumLng: 0, count: 0 });
          }
          const acc = worldPolityCentroids.get(feat._iso3);
          acc.sumLat += feat._centroid[0];
          acc.sumLng += feat._centroid[1];
          acc.count += 1;
        }

        const fillOpacity = isSelected
          ? 0.66
          : isOverride
            ? 0.60
            : isNeighbor
              ? 0.38
              : 0.20;

        const borderWeight = isSelected
          ? 1.8
          : isOverride
            ? 0.9
            : feat._isAdmin1
              ? (isNeighbor ? 0.55 : 0.40)
              : (isNeighbor ? 0.85 : 0.55);

        const borderOpacity = isSelected
          ? 0.95
          : isOverride
            ? 0.72
            : isNeighbor
              ? 0.42
              : 0.30;

        return {
          color: isSelected ? '#241911' : owner.border,
          weight: borderWeight,
          opacity: borderOpacity,
          fillColor: owner.color,
          fillOpacity,
          lineJoin: 'round'
        };
      },
      onEachFeature: (feat, layer) => {
        layer.bindPopup(() => buildLazyPopupHtml(feat));
        layer.on('mouseover', () => layer.setStyle({ weight: 1.35, opacity: 0.85, fillOpacity: 0.55 }));
        layer.on('mouseout', () => worldLayer.resetStyle(layer));
        layer.on('click', () => { selectedUnitId = feat._unitId; });

        const nameInfo = resolveUnitDisplayName(feat, branch, year);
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
    worldLayer.addTo(meshGroup);

    if (z <= 6) {
      worldPolityCentroids.forEach((p) => {
        if (p.count < 1) return;
        L.marker([p.sumLat / p.count, p.sumLng / p.count], {
          interactive: false,
          icon: L.divIcon({
            className: '',
            html: `<div class="polity-map-label world-label">${escapeHtml(p.name)}</div>`,
            iconSize: null
          })
        }).addTo(labelGroup);
      });
    }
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
        const baseFill = owner.tone === 'soft' ? 0.44 : 0.62;
        return {
          color: isSelected ? '#241911' : owner.border,
          weight: isSelected ? 1.9 : 0.68,
          opacity: isSelected ? 0.95 : 0.52,
          fillColor: owner.color,
          fillOpacity: isSelected ? 0.74 : baseFill,
          lineJoin: 'round'
        };
      },
      onEachFeature: (feat, layer) => {
        layer.bindPopup(() => buildLazyPopupHtml(feat));
        layer.on('mouseover', () => layer.setStyle({ weight: 1.45, opacity: 0.9, fillOpacity: 0.72 }));
        layer.on('mouseout', () => vnLayer.resetStyle(layer));
        layer.on('click', () => { selectedUnitId = feat._unitId; });

        const nameInfo = resolveUnitDisplayName(feat, branch, year);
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

  /* Nhãn chính thể vùng lõi VN — tự động né Kinh đô, Thành lớn & Địa danh tự đặt */
  if (z >= 4 && z <= 7) {
    const strategicAnchors = getActiveStrategicAnchors(branch, year);
    const occupiedAnchors = (strategicAnchors.majors || []).map(s => s.coords);

    (cachedVnGeo?.features || []).forEach(f => {
      if (resolveUnitDisplayName(f, branch, year).isCustom) {
        occupiedAnchors.push(f._centroid);
      }
    });

    vnCentroids.forEach((p) => {
      if (p.count < 2) return;
      const rawCoords = [p.sumLat / p.count, p.sumLng / p.count];
      const safeCoords = findNonCollidingLabelCoords(rawCoords, occupiedAnchors, 0.58, 0.95);
      occupiedAnchors.push(safeCoords);

      L.marker(safeCoords, {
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

export function transferSubregionOwner(unitOrMacroId, customOptions = null) {
  const br = store.get('activeBranch');
  if (!br || !unitOrMacroId) return;
  if (!Array.isArray(br.territoryOverrides)) br.territoryOverrides = [];

  const polityName = customOptions?.ownerName || br.polity || br.name || 'Chính thể nhánh';
  const ownerId = customOptions?.ownerId || br.eraId || br.id || 'branch-owner';

  let chosenColor = customOptions?.color;
  let chosenBorder = customOptions?.border;
  if (!chosenColor) {
    const existingSameOwner = br.territoryOverrides.find(ov => ov.ownerId === ownerId && ov.color);
    if (existingSameOwner) {
      chosenColor = existingSameOwner.color;
      chosenBorder = existingSameOwner.border || '#241911';
    } else {
      const picked = pickContrastingFactionColor([unitOrMacroId], br, br.currentYear);
      chosenColor = picked.color;
      chosenBorder = picked.border;
    }
  }

  const targetYear = Number(customOptions?.year ?? br.currentYear);

  br.territoryOverrides.push({
    year: targetYear,
    regionId: unitOrMacroId,
    ownerId,
    ownerName: polityName,
    color: chosenColor,
    border: chosenBorder || '#241911'
  });

  if (!customOptions?.silent) {
    /* Quét viền phát sáng & hành quân V3 Higher */
    const matchedFeats = [];
    const direct = unitFeatureIndex.get(unitOrMacroId);
    if (direct) {
      matchedFeats.push(direct);
    } else {
      unitFeatureIndex.forEach(f => {
        if (f._macro === unitOrMacroId || f._iso3 === unitOrMacroId || `nation_${f._iso3}` === unitOrMacroId) {
          matchedFeats.push(f);
        }
      });
    }

    const flashRings = [];
    let sumLat = 0, sumLng = 0;
    matchedFeats.forEach(f => {
      sumLat += f._centroid[0];
      sumLng += f._centroid[1];
      extractLatLngRingsFromFeature(f).forEach(r => flashRings.push(r));
    });

    if (flashRings.length > 0) {
      store.emit('motion:territoryFlash', {
        rings: flashRings,
        color: chosenColor,
        glowColor: '#F3D27A',
        durationMs: 1850
      });
    }

    if (matchedFeats.length > 0) {
      const dest = [sumLat / matchedFeats.length, sumLng / matchedFeats.length];
      const cap = getActiveStrategicAnchors(br, targetYear).capital;
      if (cap?.coords && Math.hypot(cap.coords[0] - dest[0], cap.coords[1] - dest[1]) > 0.25) {
        store.emit('motion:move', {
          from: cap.coords,
          to: dest,
          type: 'army',
          label: polityName,
          color: chosenColor,
          durationMs: 1550
        });
      } else {
        store.emit('motion:ripple', { coords: dest, color: chosenColor, rings: 2, maxRadiusPx: 46 });
      }
    }

    store.emit('year:changed');
    store.emit('branch:save');
    store.emit('ui:toast', `Đã ghi nhận đổi biên (${unitOrMacroId}) từ ${formatYear(targetYear)}.`);
  }
}

export function getProvinceNeighborGraph() {
  return neighborGraph || {};
}

export function getAllMeshFeatures() {
  return {
    vn: cachedVnGeo?.features || [],
    world: cachedWorldGeo?.features || [],
    index: unitFeatureIndex,
    worldLayerMode
  };
}

export function openUnitAdminBox(unitId, type = 'citadel') {
  const panel = document.getElementById(`admin-panel-${unitId}`);
  const renamePanel = document.getElementById(`rename-panel-${unitId}`);
  if (renamePanel) renamePanel.style.display = 'none';
  if (!panel) return;

  const feat = unitFeatureIndex.get(unitId);
  const br = store.get('activeBranch');
  const baseName = feat ? resolveUnitDisplayName(feat, br, Number(br?.currentYear ?? 1832)).name : '';
  const typeInp = document.getElementById(`admin-type-${unitId}`);
  const tierSel = document.getElementById(`admin-tier-${unitId}`);
  const labelEl = document.getElementById(`admin-panel-label-${unitId}`);
  const inp = document.getElementById(`admin-input-${unitId}`);

  const isCitadelMenu = type === 'citadel';
  if (tierSel) tierSel.style.display = isCitadelMenu ? 'block' : 'none';

  if (typeInp) {
    typeInp.value = isCitadelMenu ? (tierSel?.value || 'medium_citadel') : type;
  }
  if (labelEl) {
    labelEl.textContent = type === 'palace'
      ? '🏛 Dời Kinh đô chính thể về đây (Cấp 4 — Đa lầu gác):'
      : (type === 'port' ? '⚓ Mở Thương cảng mới tại đây:' : '🏰 Chọn cấp bậc & đặt tên thành trì:');
  }
  if (inp) {
    if (type === 'palace') inp.value = baseName;
    else if (type === 'port') inp.value = `Cảng ${baseName}`;
    else onUnitAdminTierChange(unitId, baseName);
  }

  panel.style.display = 'block';
  inp?.focus();
  inp?.select();
}

export function onUnitAdminTierChange(unitId, fallbackBaseName = null) {
  const tierSel = document.getElementById(`admin-tier-${unitId}`);
  const typeInp = document.getElementById(`admin-type-${unitId}`);
  const inp = document.getElementById(`admin-input-${unitId}`);
  if (!tierSel) return;

  const tier = tierSel.value || 'medium_citadel';
  if (typeInp) typeInp.value = tier;

  const feat = unitFeatureIndex.get(unitId);
  const br = store.get('activeBranch');
  const baseName = fallbackBaseName || (feat ? resolveUnitDisplayName(feat, br, Number(br?.currentYear ?? 1832)).name : '');
  if (inp && baseName) {
    if (tier === 'fortress') inp.value = `Đồn biên trấn ${baseName}`;
    else if (tier === 'major_citadel') inp.value = `Đại thành ${baseName}`;
    else inp.value = `Thành ${baseName}`;
  }
}

export function confirmUnitAdminAction(unitId) {
  const feat = unitFeatureIndex.get(unitId);
  const br = store.get('activeBranch');
  if (!feat || !br) return;

  const type = document.getElementById(`admin-type-${unitId}`)?.value || 'medium_citadel';
  const name = document.getElementById(`admin-input-${unitId}`)?.value.trim() || feat._displayName;
  const ctx = getTerritoryContext();
  ctx?.map?.closePopup?.();

  if (type === 'palace') {
    relocateCapital({ branch: br, unitId, name, coords: feat._centroid, year: br.currentYear });
  } else {
    establishStrategicSite({ branch: br, type, unitId, name, coords: feat._centroid, year: br.currentYear });
  }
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
    resetUnitCustomName,
    openUnitAdminBox,
    onUnitAdminTierChange,
    confirmUnitAdminAction
  });
}