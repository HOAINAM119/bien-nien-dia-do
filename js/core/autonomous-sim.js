/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — CORE: AUTONOMOUS-SIM.JS (CHẶNG 6D)
   Động cơ Tự Mô phỏng Đa Tác nhân Nội bộ (0đ • Không phụ thuộc API trả phí):
   - Tự phân loại Hội thoại Quan sát (inquiry) vs. Biến cố Can thiệp (intervention)
   - Chạy Hội đồng 6 Tác nhân qua 4 nhịp thời gian liên tiếp kèm phản hồi chéo
   - Tự tính chỉ số định lượng thực tế (tháng dự trữ thóc, ngày truyền tin, bán kính hậu cần)
   - Tự cập nhật bản đồ: Đổi biên qua neighborGraph, Dời Kinh đô 4 cấp, Dựng Thành/Cảng,
     Cắm biểu tượng Hai thanh kiếm giao đấu / Thiên tai / Khởi nghĩa
   ============================================================================ */

import { store } from './store.js';
import { clamp, formatYear, generateId } from './utils.js';
import { evaluateSixAgents } from './six-agents.js';
import { verifyScenarioAgainstCanon } from './fact-checker.js';
import {
  getProvinceNeighborGraph,
  getAllMeshFeatures,
  resolveUnitOwner,
  resolveUnitDisplayName,
  transferSubregionOwner,
  pickContrastingFactionColor
} from '../map/province-mesh.js';
import { relocateCapital, establishStrategicSite } from '../map/strategic-layer.js';
import { composeSimulationNarrative } from './chronicle-writer.js';

function norm(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

/* Bảng ánh xạ địa danh cổ – tiểu vùng – láng giềng sang unitId / macro / iso3 trên bản đồ */
const TOPONYM_ALIASES = [
  { keys: ['thang long', 'dong do', 'dong kinh', 'co loa', 'dai la', 'ha noi', 'bac thanh'], unitId: 'hanoi', coords: [21.035, 105.84] },
  { keys: ['phong chau', 'phu tho'], unitId: 'phutho', coords: [21.32, 105.38] },
  { keys: ['hoa lu', 'ninh binh'], unitId: 'ninhbinh', coords: [20.285, 105.908] },
  { keys: ['tay do', 'thanh hoa', 'lam son'], unitId: 'thanhhoa', coords: [20.078, 105.605] },
  { keys: ['nghe an', 'phuong hoang trung do', 'vinh'], unitId: 'nghean', coords: [18.675, 105.675] },
  { keys: ['phu xuan', 'hue', 'thuan hoa', 'thua thien', 'thuan an'], unitId: 'thuathienhue', coords: [16.469, 107.578] },
  { keys: ['da nang', 'cua han', 'son tra'], unitId: 'danang', coords: [16.07, 108.22] },
  { keys: ['hoi an', 'quang nam', 'tra kieu'], unitId: 'quangnam', coords: [15.88, 108.338] },
  { keys: ['do ban', 'quy nhon', 'binh dinh', 'hoang de', 'tay son'], unitId: 'binhdinh', coords: [13.91, 109.09] },
  { keys: ['gia dinh', 'sai gon', 'ho chi minh', 'ben nghe'], unitId: 'hochiminh', coords: [10.78, 106.70] },
  { keys: ['oc eo', 'an giang', 'chau doc'], unitId: 'angiang', coords: [10.45, 105.18] },
  { keys: ['van don', 'quang ninh', 'bach dang'], unitId: 'quangninh', coords: [20.92, 107.47] },
  { keys: ['pho hien', 'hung yen'], unitId: 'hungyen', coords: [20.646, 106.051] },
  { keys: ['chi lang', 'lang son'], unitId: 'langson', coords: [21.85, 106.76] },
  { keys: ['bac ky', 'bac bo', 'dong bang song hong', 'song hong', 'dang ngoai'], macro: 'red_delta', coords: [20.85, 105.95] },
  { keys: ['trung ky', 'trung bo', 'dang trong'], macro: 'binh_tri_thien', coords: [16.6, 107.3] },
  { keys: ['chiem thanh', 'champa', 'nam trung bo'], macro: 'quang_nam_dinh', coords: [14.5, 108.9] },
  { keys: ['nam ky', 'nam bo', 'cuu long', 'dong bang song cuu long'], macro: 'tay_nam_bo', coords: [10.1, 105.7] },
  { keys: ['tay nguyen', 'truong son'], macro: 'tay_nguyen', coords: [13.5, 108.1] },
  { keys: ['chan lap', 'campuchia', 'khmer', 'angkor', 'phnom penh'], iso3: 'KHM', coords: [12.5, 104.9] },
  { keys: ['lan xang', 'lao', 'van tuong', 'ai lao'], iso3: 'LAO', coords: [18.0, 102.6] },
  { keys: ['xiem', 'thai lan', 'ayutthaya', 'bang coc'], iso3: 'THA', coords: [14.4, 100.6] },
  { keys: ['trung hoa', 'trung quoc', 'nha thanh', 'nha minh', 'nha tong', 'phuong bac', 'quang tay', 'quang dong', 'van nam'], iso3: 'CHN', coords: [23.2, 108.4] }
];

/* ---------------- 1. PHÂN LOẠI Ý ĐỊNH HỘI THOẠI (INQUIRY VS INTERVENTION) ---------------- */
export function classifyUserPrompt(rawPrompt = '', branch = null) {
  const text = String(rawPrompt || '').trim();
  const n = norm(text);

  /* Trích năm nếu người dùng ghi rõ trong câu (VD: "Năm 1840", "350 TCN") */
  let extractedYear = null;
  const tcnMatch = text.match(/(\d{1,4})\s*(?:tcn|trước công nguyên)/i);
  if (tcnMatch) {
    extractedYear = -Math.abs(parseInt(tcnMatch[1], 10));
  } else {
    const yearMatch = text.match(/(?:năm|mốc|vào)\s*(-?\d{3,4})/i) || text.match(/\b(1\d{3}|20\d{2})\b/);
    if (yearMatch) extractedYear = parseInt(yearMatch[1], 10);
  }

  /* Phát hiện từ khóa hành động / biến cố làm thay đổi thực tế lịch sử */
  const actionPattern = /(gia su|neu |hay thu|tien hanh|phat dong|tan cong|danh chiem|xam luoc|phong toa|mo cang|mo cua|doi do|doi kinh do|lap thanh|xay thanh|xay dung|xay phao dai|lap cang|cai cach|ban hanh|tang cho|vien tro|vo de|han han|lu lut|dich benh|khoi nghia|noi day|bao loan|ky hoa uoc|lien minh|khai pha|sap nhap|chia cat|dong tau|nhap khau|mua sam|tuyen quan)/;
  const questionPattern = /(\?|ra sao|the nao|nhu the nao|tinh hinh|hien trang|boi canh|doi song|cho biet|ke ve|mo ta|nhan xet|danh gia|co on khong|dang gap|vi sao|tai sao|quan sat|phan tich hien tai|luc bay gio)/;

  const hasAction = actionPattern.test(n);
  const hasQuestion = questionPattern.test(n);

  /* Nếu là câu hỏi quan sát thuần túy (hoặc có dấu ? mà không kèm mệnh lệnh can thiệp rõ rệt) -> inquiry */
  const isInquiry = hasQuestion && !hasAction;

  /* Xác định trọng tâm câu hỏi cho chế độ inquiry */
  let inquiryFocus = 'overview';
  if (/(xa hoi|dan chung|nong dan|doi song|lang xa|dan sinh|giai tang|luu dan|an sinh)/.test(n)) inquiryFocus = 'society';
  else if (/(kinh te|ngan kho|thue|thuong mai|buon ban|nong nghiep|gao|tien te|vat luc|cang)/.test(n)) inquiryFocus = 'economy';
  else if (/(quan su|quan doi|chien tranh|bien gioi|phong thu|thanh tri|hau can|thuy quan|vu khi)/.test(n)) inquiryFocus = 'military';
  else if (/(chinh tri|trieu dinh|quan lai|hanh chinh|vua|the che|luat phap|noi tri|kinh do)/.test(n)) inquiryFocus = 'politics';
  else if (/(van hoa|tu tuong|giao duc|khoa cu|ton giao|nho giao|phat giao|tap quan|chu nom)/.test(n)) inquiryFocus = 'culture';
  else if (/(moi truong|tu nhien|khi hau|dia ly|song ngoi|de dieu|mua vu|sinh thai|thien tai)/.test(n)) inquiryFocus = 'environment';

  /* Xác định nhóm biến cố cho chế độ intervention */
  const domains = [];
  if (/(doi do|doi kinh do|dinh do|chuyen kinh do|chuyen thu do)/.test(n)) domains.push('capital_relocate');
  if (/(lap thanh|xay thanh|noi thanh|xay phao dai|don bien|bien tran|luy|cu diem)/.test(n)) domains.push('fortification');
  if (/(danh chiem|mo rong|nam tien|bac tien|sap nhap|thu phuc|khai pha)/.test(n)) domains.push('expansion');
  if (/(chien tranh|tan cong|giao tranh|xam luoc|phong toa|danh |tran |no sung|vien chinh)/.test(n)) domains.push('warfare');
  if (/(mo cang|thuong cang|thuong mai|ngoai thuong|tau hoi nuoc|dong tau|hai quan|thuy su|thuyen buon)/.test(n)) domains.push('maritime_trade');
  if (/(sung|vu khi|hoa khi|cong nghe|ky thuat|may moc|co khi|tau chien|tang |dien bao|duong sat)/.test(n)) domains.push('tech_transfer');
  if (/(han han|vo de|lu lut|bao |thien tai|mat mua|nan doi|dich benh)/.test(n)) domains.push('disaster');
  if (/(khoi nghia|noi day|bao loan|phan khang|noi chien|cat cu)/.test(n)) domains.push('revolt');
  if (/(cai cach|chia tinh|ban hanh|luat|khoa cu|hanh chinh|giam thue|khuyen nong|dien dia)/.test(n)) domains.push('admin_reform');
  if (/(ngoai giao|su than|hoa uoc|lien minh|trieu cong|ky ket)/.test(n)) domains.push('diplomacy');
  if (/(nong nghiep|de dieu|thuy loi|khai hoang|don dien)/.test(n)) domains.push('agrarian');
  if (domains.length === 0) domains.push('admin_reform');

  /* Xác định cấp độ thành nếu người dùng yêu cầu dựng thành */
  let requestedFortTier = 'medium_citadel';
  if (/(phao dai|bien tran|don bien|cua ai|luy|tien don)/.test(n)) requestedFortTier = 'fortress';
  else if (/(thanh lon|dai thanh|tong tran|dai ban doanh|kinh thanh)/.test(n)) requestedFortTier = 'major_citadel';
  else if (/(cang|thuong cang|ben cang|cua bien)/.test(n) && !/(thanh|luy)/.test(n)) requestedFortTier = 'port';

  return {
    mode: isInquiry ? 'inquiry' : 'intervention',
    inquiryFocus,
    domains,
    requestedFortTier,
    year: extractedYear ?? Number(branch?.currentYear ?? 1832)
  };
}

/* ---------------- 2. NHẬN DIỆN ĐỊA BÀN / TỈNH THÀNH TRÊN LƯỚI BẢN ĐỒ ---------------- */
function resolveTargetRegions(promptText, branch, year) {
  const n = norm(promptText);
  const { vn, world, index } = getAllMeshFeatures();
  const matchedUnits = [];
  const seen = new Set();

  const addUnit = (feat) => {
    if (!feat || seen.has(feat._unitId)) return;
    seen.add(feat._unitId);
    const disp = resolveUnitDisplayName(feat, branch, year);
    matchedUnits.push({
      unitId: feat._unitId,
      name: disp.name || feat._displayName,
      coords: feat._centroid,
      tier: feat._tier,
      macro: feat._macro || null,
      iso3: feat._iso3 || 'VNM',
      feat
    });
  };

  /* Ưu tiên khớp tên tùy chỉnh của người dùng (VD: "Định An") & tên chuẩn 63 tỉnh VN */
  for (const f of vn) {
    const disp = resolveUnitDisplayName(f, branch, year);
    const cands = [disp.name, f._displayName].filter(Boolean);
    if (cands.some(c => {
      const nc = norm(c);
      return nc.length >= 4 && n.includes(nc);
    })) {
      addUnit(f);
    }
  }

  /* Khớp tên tùy chỉnh hoặc tên tỉnh nổi bật ở lớp thế giới */
  if (matchedUnits.length === 0) {
    for (const f of world) {
      const disp = resolveUnitDisplayName(f, branch, year);
      if (disp.isCustom) {
        const nc = norm(disp.name);
        if (nc.length >= 3 && n.includes(nc)) addUnit(f);
      }
    }
  }

  /* Khớp từ điển địa danh lịch sử cổ – tiểu vùng */
  let fallbackCoords = null;
  for (const alias of TOPONYM_ALIASES) {
    if (!alias.keys.some(k => n.includes(k))) continue;
    fallbackCoords = fallbackCoords || alias.coords;
    if (alias.unitId && index.has(alias.unitId)) {
      addUnit(index.get(alias.unitId));
    } else if (alias.macro) {
      const inMacro = vn.filter(f => f._macro === alias.macro);
      inMacro.slice(0, 3).forEach(addUnit);
    } else if (alias.iso3) {
      const inCountry = world.filter(f => f._iso3 === alias.iso3);
      /* Ưu tiên các tỉnh tiếp giáp Việt Nam (vĩ độ gần VN nhất) */
      inCountry
        .sort((a, b) => Math.hypot(a._centroid[0] - 18, a._centroid[1] - 106) - Math.hypot(b._centroid[0] - 18, b._centroid[1] - 106))
        .slice(0, 2)
        .forEach(addUnit);
    }
  }

  /* Mặc định lấy tỉnh kinh đô hiện tại nếu câu lệnh không chỉ đích danh tỉnh nào */
  if (matchedUnits.length === 0 && vn.length > 0) {
    const capNameNorm = norm(branch?.capital || '');
    const capFeat = vn.find(f => capNameNorm && norm(f._displayName).includes(capNameNorm))
      || index.get(year < 1687 ? 'hanoi' : 'thuathienhue')
      || vn[0];
    if (capFeat) addUnit(capFeat);
  }

  const primary = matchedUnits[0] || null;
  const focusCoords = primary?.coords || fallbackCoords || [16.47, 107.58];

  return {
    units: matchedUnits,
    primary,
    names: matchedUnits.map(u => u.name),
    focusCoords
  };
}

/* ---------------- 3. MÔ PHỎNG HỘI ĐỒNG 6 TÁC NHÂN 4 NHỊP (ẨN BÊN DƯỚI) ---------------- */
const DOMAIN_SHOCKS = {
  warfare:          { environment: -2, economy: -9, society: -8, culture: -1, politics: -2, military: +7 },
  expansion:        { environment: -1, economy: -6, society: -4, culture: +1, politics: +4, military: +8 },
  maritime_trade:   { environment: -1, economy: +10, society: +3, culture: +5, politics: +2, military: +3 },
  tech_transfer:    { environment: -1, economy: +4, society: +1, culture: +4, politics: +2, military: +9 },
  admin_reform:     { environment: +1, economy: +6, society: +4, culture: +3, politics: +8, military: +2 },
  capital_relocate: { environment: +1, economy: -5, society: -3, culture: +4, politics: +9, military: +3 },
  fortification:    { environment: -1, economy: -4, society: -2, culture: 0,  politics: +3, military: +7 },
  disaster:         { environment: -14, economy: -11, society: -12, culture: -2, politics: -6, military: -4 },
  revolt:           { environment: -2, economy: -8, society: -11, culture: -3, politics: -10, military: -5 },
  diplomacy:        { environment: 0,  economy: +4, society: +2, culture: +3, politics: +6, military: +1 },
  agrarian:         { environment: +7, economy: +8, society: +8, culture: +1, politics: +4, military: +1 }
};

function runMultiTickSimulation(beforeSnap, domains, verification) {
  const frictionMul = verification.frictionLevel === 'extreme'
    ? 0.42
    : (verification.frictionLevel === 'high' ? 0.68 : 0.92);

  /* Tổng hợp xung lực ban đầu từ các nhóm biến cố */
  const shock = { environment: 0, economy: 0, society: 0, culture: 0, politics: 0, military: 0 };
  domains.forEach(d => {
    const s = DOMAIN_SHOCKS[d];
    if (!s) return;
    Object.keys(shock).forEach(k => { shock[k] += s[k]; });
  });

  /* Áp giới hạn xung lực & khấu trừ lực cản sử học đối với tác động dương */
  Object.keys(shock).forEach(k => {
    const capped = clamp(shock[k], -18, 16);
    shock[k] = capped > 0 ? capped * frictionMul : capped * (verification.frictionLevel === 'extreme' ? 1.25 : 1.0);
  });

  /* Nếu bị cờ vượt niên đại công nghệ nặng -> tăng chi phí bảo dưỡng & giảm đột biến ngân khố */
  const hasSevereAnachronism = (verification.anachronismFlags || []).some(f => f.severity === 'critical');
  if (hasSevereAnachronism) {
    shock.economy -= 6;
    shock.politics -= 3;
  }

  const ticks = [];
  let cur = { ...beforeSnap.vector };
  ticks.push({ label: 'Khởi điểm', yearOffset: 0, vector: { ...cur } });

  /* Nhịp 1 (1–2 năm): Hấp thụ trực tiếp, chi phí triển khai đi trước lợi ích */
  const t1 = { ...cur };
  Object.keys(t1).forEach(k => {
    const val = shock[k];
    t1[k] = clamp(t1[k] + (val >= 0 ? val * 0.35 : val * 0.85), 8, 98);
  });
  ticks.push({ label: '1–2 năm', yearOffset: 2, vector: t1 });

  /* Nhịp 2 (3–7 năm): Phản hồi chéo 6 phân hệ */
  const t2 = { ...t1 };
  Object.keys(t2).forEach(k => {
    const val = shock[k];
    t2[k] = clamp(t2[k] + (val >= 0 ? val * 0.55 : val * 0.25), 8, 98);
  });
  if (t2.environment < 48) { t2.economy = clamp(t2.economy - 4, 8, 98); t2.society = clamp(t2.society - 5, 8, 98); }
  if (t2.economy < 45) { t2.military = clamp(t2.military - 4, 8, 98); t2.politics = clamp(t2.politics - 3, 8, 98); }
  if (t2.military > t2.economy + 18) { t2.economy = clamp(t2.economy - 3, 8, 98); t2.society = clamp(t2.society - 3, 8, 98); }
  if (t2.politics > 65 && t2.economy > 60) { t2.society = clamp(t2.society + 2, 8, 98); }
  ticks.push({ label: '3–7 năm', yearOffset: 6, vector: t2 });

  /* Nhịp 3 (10–15 năm): Điểm cân bằng mới (suy giảm nhẹ các đột biến nhất thời) */
  const t3 = { ...t2 };
  Object.keys(t3).forEach(k => {
    const val = shock[k];
    const settle = val >= 0 ? val * 0.12 : -val * 0.15;
    t3[k] = clamp(Math.round(t3[k] + settle), 8, 98);
  });
  ticks.push({ label: '10–15 năm', yearOffset: 14, vector: t3 });

  const agentDeltas = {};
  Object.keys(t3).forEach(k => {
    agentDeltas[k] = Math.round(t3[k] - beforeSnap.vector[k]);
  });

  /* Quy đổi sang 3 chỉ số vĩ mô của thanh Hiện trạng */
  const macroDeltas = {
    economy: clamp(Math.round(agentDeltas.economy * 0.75 + agentDeltas.environment * 0.25), -18, 16),
    stability: clamp(Math.round(agentDeltas.society * 0.55 + agentDeltas.politics * 0.45), -18, 16),
    logistics: clamp(Math.round(agentDeltas.military * 0.55 + agentDeltas.economy * 0.3 + agentDeltas.environment * 0.15), -18, 16)
  };

  /* Tính lại danh sách căng thẳng hậu biến cố */
  const postTensions = [];
  if (t3.environment < 45) {
    postTensions.push({
      severity: 'critical',
      title: 'Khủng hoảng sinh thái & mùa vụ',
      detail: 'Năng lực sản xuất nông nghiệp và hạ tầng trị thủy tụt dưới ngưỡng an toàn, đe dọa trực tiếp giá lương thực.'
    });
  }
  if (t3.military - t3.economy >= 16) {
    postTensions.push({
      severity: 'warning',
      title: 'Quá tải chi tiêu quân sự',
      detail: 'Quy mô quân bị vượt xa sức tải của ngân khố, dễ dẫn đến tăng thuế và hao mòn kho lương.'
    });
  }
  if (t3.society < 48) {
    postTensions.push({
      severity: 'critical',
      title: 'Rạn nứt ổn định dân sinh',
      detail: 'Sức chịu đựng của cộng đồng nông thôn suy giảm mạnh, làm tăng nguy cơ lưu dân và bất ổn cục bộ.'
    });
  }
  if (t3.politics < 48) {
    postTensions.push({
      severity: 'warning',
      title: 'Phân tán hiệu lực hành chính',
      detail: 'Sức kiểm soát từ kinh đô suy yếu, các trấn xa dễ nảy sinh tình trạng trì hoãn hoặc tự quyết.'
    });
  }

  return {
    ticks,
    finalVector: t3,
    agentDeltas,
    macroDeltas,
    postTensions
  };
}

/* Quy đổi trạng thái 6 tác nhân sang các chỉ số định lượng thực tế cho văn xuôi lịch sử */
function deriveQuantitativeMetrics(vector, year) {
  const eraTechBonus = year >= 1835 ? 1.25 : (year >= 1600 ? 1.05 : 0.88);
  const fiscalReserveMonths = Math.max(2, Math.round((vector.economy / 100) * 14 + (vector.environment / 100) * 4));
  const supplyLagDays = Math.max(4, Math.round((26 - (vector.politics * 0.14 + vector.economy * 0.06)) / eraTechBonus));
  const supplyRadiusKm = Math.round((180 + vector.military * 3.4 + vector.economy * 2.1) * eraTechBonus);
  const agrarianStabilityPct = clamp(Math.round(vector.environment * 0.62 + vector.society * 0.38), 32, 98);
  const stateOverheadPct = clamp(Math.round(58 - vector.economy * 0.28 + vector.military * 0.22), 24, 78);
  const agrarianSharePct = year >= 1850 ? 84 : (year >= 1600 ? 88 : 92);

  return {
    fiscalReserveMonths,
    supplyLagDays,
    supplyRadiusKm,
    agrarianStabilityPct,
    stateOverheadPct,
    agrarianSharePct
  };
}

/* ---------------- 4. TỰ ĐỘNG THỰC THI THAY ĐỔI BẢN ĐỒ & HÀNH CHÍNH ---------------- */
function applyMapAndAdminEffects({ branch, year, prompt, classification, targetInfo, simResult }) {
  const { domains, requestedFortTier } = classification;
  const actions = {
    relocatedCapital: null,
    newSites: [],
    flippedUnits: [],
    battleFronts: [],
    patchesAdded: []
  };

  const primary = targetInfo.primary;
  if (!branch || !primary) return actions;

  if (!Array.isArray(branch.mapPatches)) branch.mapPatches = [];
  const polityName = branch.polity || branch.name || 'Chính thể nhánh';
  const ownerId = branch.eraId || branch.id || 'branch-owner';

  /* A. Dời Kinh đô -> Đổi biểu tượng Hoàng thành 4 cấp lập tức */
  if (domains.includes('capital_relocate')) {
    const newCapName = primary.name;
    const entry = relocateCapital({
      branch,
      unitId: primary.unitId,
      name: newCapName,
      coords: primary.coords,
      year,
      silent: true
    });
    if (entry) actions.relocatedCapital = entry;
  }

  /* B. Lập Thành trì 3 cấp hoặc Mở Thương cảng mới */
  if (domains.includes('fortification') || domains.includes('maritime_trade')) {
    const siteType = domains.includes('fortification') ? requestedFortTier : 'port';
    const prefix = siteType === 'port'
      ? 'Thương cảng'
      : (siteType === 'fortress' ? 'Đồn biên trấn' : (siteType === 'major_citadel' ? 'Đại thành' : 'Thành'));
    const roleLabel = siteType === 'port'
      ? 'Thương cảng'
      : (siteType === 'fortress' ? 'Pháo đài biên trấn' : (siteType === 'major_citadel' ? 'Thành trì lớn' : 'Thành trì vừa'));

    const site = establishStrategicSite({
      branch,
      type: siteType,
      unitId: primary.unitId,
      name: `${prefix} ${primary.name}`,
      coords: primary.coords,
      year,
      note: `Thiết lập từ biến cố năm ${formatYear(year)}: ${prompt.slice(0, 120)}`,
      silent: true
    });
    if (site) actions.newSites.push({ ...site, roleLabel });
  }

  /* C. Chiến sự / Mở rộng biên giới -> Tự lan truyền qua neighborGraph & cắm Hai thanh kiếm */
  if (domains.includes('warfare') || domains.includes('expansion')) {
    const graph = getProvinceNeighborGraph();
    const { index } = getAllMeshFeatures();
    const offensivePower = simResult.finalVector.military * 0.65 + simResult.finalVector.economy * 0.35;
    const canFlip = domains.includes('expansion') || offensivePower >= 58;

    const candidateIds = [primary.unitId, ...(graph[primary.unitId] || []).slice(0, 3)];
    const pickedColor = pickContrastingFactionColor(candidateIds, branch, year);
    const maxFlips = offensivePower >= 74 ? 3 : (offensivePower >= 60 ? 2 : 1);

    for (const uid of candidateIds) {
      const feat = index.get(uid);
      if (!feat) continue;
      const curOwner = resolveUnitOwner(feat, branch, year);
      const disp = resolveUnitDisplayName(feat, branch, year);

      /* Đặt biểu tượng Hai thanh kiếm giao đấu tại mặt trận chính (tối đa 2 điểm cho thoáng bản đồ) */
      if (actions.battleFronts.length < 2) {
        const patch = {
          id: generateId('patch'),
          kind: 'blockade',
          cartoType: 'battle',
          name: `Chiến sự ${disp.name}`,
          yearStart: year,
          yearEnd: year + 4,
          coords: feat._centroid,
          color: '#8F2D24',
          source: 'intervention',
          reason: prompt.slice(0, 140)
        };
        branch.mapPatches.push(patch);
        actions.battleFronts.push({ unitId: uid, name: disp.name, coords: feat._centroid });
        actions.patchesAdded.push(patch);
      }

      /* Đổi chủ quyền nếu tỉnh đang thuộc phe khác và đủ lực tiến công */
      if (canFlip && actions.flippedUnits.length < maxFlips && curOwner.ownerId !== ownerId) {
        transferSubregionOwner(uid, {
          ownerId,
          ownerName: polityName,
          color: pickedColor.color,
          border: pickedColor.border,
          year,
          silent: true
        });
        actions.flippedUnits.push({ unitId: uid, name: disp.name, prevOwner: curOwner.ownerName });
      }
    }
  } else if (domains.includes('disaster') || domains.includes('revolt')) {
    const cType = domains.includes('disaster') ? 'disaster' : 'revolt';
    const patch = {
      id: generateId('patch'),
      kind: 'zone',
      cartoType: cType,
      name: `${cType === 'disaster' ? 'Thiên tai' : 'Bất ổn'} ${primary.name}`,
      yearStart: year,
      yearEnd: year + 5,
      coords: primary.coords,
      color: cType === 'disaster' ? '#A84316' : '#9E241C',
      source: 'intervention',
      reason: prompt.slice(0, 140)
    };
    branch.mapPatches.push(patch);
    actions.patchesAdded.push(patch);
  } else if (!domains.includes('capital_relocate') && !domains.includes('fortification') && !domains.includes('maritime_trade')) {
    const cType = domains.includes('diplomacy') ? 'diplomacy' : 'reform';
    const patch = {
      id: generateId('patch'),
      kind: 'marker',
      cartoType: cType,
      name: `${cType === 'diplomacy' ? 'Ngoại giao' : 'Cải cách'} ${primary.name}`,
      yearStart: year,
      yearEnd: year + 10,
      coords: primary.coords,
      color: cType === 'diplomacy' ? '#5E3B6E' : '#3E5C45',
      source: 'intervention',
      reason: prompt.slice(0, 140)
    };
    branch.mapPatches.push(patch);
    actions.patchesAdded.push(patch);
  }

  branch.showMapPatches = true;
  return actions;
}

/* ---------------- 5. ĐIỂM GỌI CHÍNH: CHẠY MÔ PHỎNG / HỎI ĐÁP TỰ CHỦ 1.6 ---------------- */
export async function runAutonomousSimulation({
  prompt = '',
  branch = null,
  enableOnlineWiki = true,
  applyChanges = true
} = {}) {
  const br = branch || store.get('activeBranch');
  if (!br) throw new Error('Chưa có nhánh thời gian đang hoạt động.');

  const cleanPrompt = String(prompt || '').trim();
  const classification = classifyUserPrompt(cleanPrompt, br);
  const year = classification.year;

  /* 1. Chạy Kiểm chứng Sử học 0đ (Kho chính sử cục bộ + Wikipedia/Wikisource VI) */
  const verification = await verifyScenarioAgainstCanon({
    prompt: cleanPrompt,
    year,
    branch: br,
    enableOnlineWiki
  });

  /* 2. Đọc hiện trạng Hội đồng 6 Tác nhân & Địa bàn mục tiêu */
  const beforeAgents = evaluateSixAgents(br, year);
  const targetInfo = resolveTargetRegions(cleanPrompt, br, year);
  const metrics = deriveQuantitativeMetrics(beforeAgents.vector, year);

  const era = verification.era;
  const polityName = br.polity || era?.polity || br.name || 'Chính thể hiện hành';
  const capitalName = br.capital || era?.capital || targetInfo.primary?.name || 'kinh đô';

  /* Gom các điểm chiến sự và cứ điểm hiện có để mô tả chính xác nếu là câu hỏi quan sát */
  const activeBattles = (br.mapPatches || []).filter(p =>
    p && (p.cartoType === 'battle' || p.kind === 'blockade')
    && year >= (p.yearStart ?? -99999) && year <= (p.yearEnd ?? 99999)
  );
  const activeSites = [
    ...(br.capitalHistory || []).filter(c => Number(c.year) <= year),
    ...(br.strategicSites || []).filter(s => Number(s.start) <= year && (s.end == null || year <= Number(s.end)))
  ];

  /* NHÁNH A: YÊU CẦU QUAN SÁT / PHÂN TÍCH HIỆN TRẠNG (KHÔNG SỬA BẢN ĐỒ) */
  if (classification.mode === 'inquiry') {
    const essay = composeSimulationNarrative({
      mode: 'inquiry',
      prompt: cleanPrompt,
      year,
      branch: br,
      inquiryFocus: classification.inquiryFocus,
      era,
      capitalName,
      polityName,
      beforeAgents,
      metrics,
      verification,
      activeBattles,
      activeSites,
      targetRegionNames: targetInfo.names
    });

    return {
      mode: 'inquiry',
      year,
      prompt: cleanPrompt,
      classification,
      verification,
      narrative: essay.text,
      paragraphs: essay.paragraphs,
      wordCount: essay.wordCount,
      sourceNotes: essay.sourceNotes,
      mapActions: null,
      macroDeltas: null,
      agentDeltas: null,
      focusCoords: targetInfo.focusCoords
    };
  }

  /* NHÁNH B: BIẾN CỐ CAN THIỆP -> CHẠY 4 NHỊP 6 TÁC NHÂN + TỰ ĐỔI BẢN ĐỒ + VIẾT SỬ 1.000–2.000 TỪ */
  const simResult = runMultiTickSimulation(beforeAgents, classification.domains, verification);
  const afterMetrics = deriveQuantitativeMetrics(simResult.finalVector, year + 8);
  const afterAgents = {
    ...beforeAgents,
    vector: simResult.finalVector,
    tensions: simResult.postTensions
  };

  let mapActions = { relocatedCapital: null, newSites: [], flippedUnits: [], battleFronts: [], patchesAdded: [] };
  if (applyChanges) {
    mapActions = applyMapAndAdminEffects({
      branch: br,
      year,
      prompt: cleanPrompt,
      classification,
      targetInfo,
      simResult
    });

    /* Lưu tác động chỉ số vĩ mô & biến cố cho đường Sparkline + Bản đồ */
    if (!Array.isArray(br.altMapEffects)) br.altMapEffects = [];
    const shortTitle = cleanPrompt.length > 58 ? `${cleanPrompt.slice(0, 56)}…` : cleanPrompt;
    br.altMapEffects.push({
      id: generateId('ef'),
      year,
      title: shortTitle,
      coords: targetInfo.focusCoords,
      deltas: simResult.macroDeltas,
      shortTerm: `Biến chuyển đa chiều quanh ${targetInfo.names[0] || capitalName} (Độ khả thi sử học ${verification.plausibilityScore}/100).`,
      cartoType: classification.domains.includes('warfare') ? 'battle' : undefined
    });

    /* Lưu vào Sổ Phân kỳ Cứng để lượt hội thoại tiếp theo nhớ mạch lịch sử */
    if (!Array.isArray(br.canonLedger)) br.canonLedger = [];
    br.canonLedger.push({
      id: generateId('canon'),
      year,
      layer: classification.domains.includes('disaster') ? 1 : (classification.domains.includes('warfare') ? 4 : 3),
      fact: shortTitle,
      effect: `Dự trữ tài chính ~${afterMetrics.fiscalReserveMonths} tháng; độ trễ điều phối ~${afterMetrics.supplyLagDays} ngày.`,
      createdAt: new Date().toISOString()
    });
  }

  const essay = composeSimulationNarrative({
    mode: 'intervention',
    prompt: cleanPrompt,
    year,
    branch: br,
    era,
    domains: classification.domains,
    capitalName: mapActions.relocatedCapital?.name || capitalName,
    polityName,
    targetRegionNames: targetInfo.names,
    regionLabel: targetInfo.names.length > 0 ? targetInfo.names.slice(0, 3).join(', ') : capitalName,
    beforeAgents,
    afterAgents,
    ticks: simResult.ticks,
    metrics,
    afterMetrics,
    verification,
    mapActions
  });

  /* Ghi thẳng bài Biên niên sử 1.000–2.000 từ vào Biên niên Sự kiện của nhánh */
  if (applyChanges) {
    if (!Array.isArray(br.chronicleEvents)) br.chronicleEvents = [];
    const eventTitle = cleanPrompt.length > 72 ? `${cleanPrompt.slice(0, 70)}…` : cleanPrompt;
    br.chronicleEvents.push({
      id: generateId('ev'),
      year,
      title: eventTitle,
      category: classification.domains[0] || 'analysis',
      isAlt: true,
      coords: targetInfo.focusCoords,
      summary: essay.paragraphs[0] || '',
      description: essay.text,
      wordCount: essay.wordCount,
      sources: essay.sourceNotes
    });
  }

  return {
    mode: 'intervention',
    year,
    prompt: cleanPrompt,
    classification,
    verification,
    narrative: essay.text,
    paragraphs: essay.paragraphs,
    wordCount: essay.wordCount,
    sourceNotes: essay.sourceNotes,
    mapActions,
    macroDeltas: simResult.macroDeltas,
    agentDeltas: simResult.agentDeltas,
    focusCoords: targetInfo.focusCoords
  };
}