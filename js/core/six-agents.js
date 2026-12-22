/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — CORE: SIX-AGENTS.JS (CHẶNG 4C.1)
   Động cơ 6 Tác nhân Phân hệ (Blackboard Architecture — Tầng A Offline 0 ms)
   Gắn chặt Khung 4 Tầng & Đồ thị Lân cận Toàn cầu (neighborGraph)
   ============================================================================ */

import { formatYear } from './utils.js';
import { getProvinceNeighborGraph } from '../map/province-mesh.js';

export const AGENT_META = [
  {
    id: 'environment',
    name: 'Môi trường & Thủy văn',
    short: 'Môi trường',
    layer: 'T1',
    layerLabel: 'Tầng 1 • Địa lý – Tự nhiên',
    color: '#4F7D5B',
    desc: 'Địa hình, gió mùa, phù sa, đê điều và sức tải sinh thái.'
  },
  {
    id: 'society',
    name: 'Xã hội & Dân sinh',
    short: 'Xã hội',
    layer: 'T2',
    layerLabel: 'Tầng 2 • Cấu trúc Xã hội',
    color: '#A67C46',
    desc: 'Suất đinh, sưu dịch, lưu dân và độ ổn định nông thôn.'
  },
  {
    id: 'culture',
    name: 'Văn hóa & Chính danh',
    short: 'Văn hóa',
    layer: 'T2',
    layerLabel: 'Tầng 2 • Tâm thức dài hạn',
    color: '#7D5B8C',
    desc: 'Đồng thuận tập quán, tự trị làng xã và tính chính danh triều đại.'
  },
  {
    id: 'economy',
    name: 'Kinh tế & Tài khóa',
    short: 'Kinh tế',
    layer: 'T3',
    layerLabel: 'Tầng 3 • Vật chất – Tài chính',
    color: '#B58938',
    desc: 'Ngân khố, kho lương, thuế điền thổ và mạng lưới thương cảng.'
  },
  {
    id: 'politics',
    name: 'Chính trị & Hành chính',
    short: 'Chính trị',
    layer: 'T3-4',
    layerLabel: 'Tầng 3–4 • Thể chế & Điều hành',
    color: '#3D6B8A',
    desc: 'Kiểm soát trung ương, độ trễ hành chính và cân bằng phe phái.'
  },
  {
    id: 'military',
    name: 'Quân sự & Hậu cần',
    short: 'Quân sự',
    layer: 'T4',
    layerLabel: 'Tầng 4 • Quốc phòng – Tiếp vận',
    color: '#9C3D32',
    desc: 'Binh lực, khí tài, cửa ải và chuỗi tiếp vận theo đồ thị tiếp giáp.'
  }
];

function clamp(val, min = 0, max = 100) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 50;
  return Math.max(min, Math.min(max, n));
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

/* Đọc chỉ số 3 thanh cũ của nhánh (tương thích ngược IndexedDB) để gieo nền 6 trục */
function seedVectorFromBranch(branch) {
  const s = branch?.stats || branch?.metrics || branch?.currentStats || {};
  const ecoSeed = Number(s.treasury ?? s.economy ?? s.resources ?? (branch?.eraId === 'van-lang-au-lac' ? 62 : 70));
  const polSeed = Number(s.stability ?? s.politics ?? (branch?.eraId === 'van-lang-au-lac' ? 60 : 74));
  const milSeed = Number(s.logistics ?? s.military ?? (branch?.eraId === 'van-lang-au-lac' ? 58 : 56));

  const isAncient = branch?.eraId === 'van-lang-au-lac' || (branch?.startYear ?? 1832) < 0;

  return {
    environment: clamp(isAncient ? 74 : 64),
    economy: clamp(ecoSeed),
    society: clamp(isAncient ? 68 : Math.round((ecoSeed * 0.45 + polSeed * 0.55))),
    culture: clamp(isAncient ? 76 : 70),
    politics: clamp(polSeed),
    military: clamp(milSeed)
  };
}

export function ensureBranchAgentState(branch) {
  if (!branch) return null;
  if (!branch.agentState || !branch.agentState.baseVector) {
    branch.agentState = {
      version: 1,
      anchorYear: Number(branch.startYear ?? branch.currentYear ?? 1832),
      baseVector: seedVectorFromBranch(branch),
      modifiers: [] // Mảng { year, deltas: { economy: -4, ... }, reason }
    };
  }
  if (!Array.isArray(branch.agentState.modifiers)) {
    branch.agentState.modifiers = [];
  }
  return branch.agentState;
}

/* Đo áp lực biên cương & tiếp vận trực tiếp từ đồ thị lân cận 63 tỉnh + Toàn cầu */
export function computeBorderMetrics(branch, year) {
  const graph = getProvinceNeighborGraph();
  const overrides = Array.isArray(branch?.territoryOverrides)
    ? branch.territoryOverrides.filter(ov => ov && Number(ov.year) <= year)
    : [];

  const uniqueRegions = new Set(overrides.map(ov => ov.regionId));
  let exposedEdges = 0;

  uniqueRegions.forEach(regId => {
    const neighbors = graph[regId] || [];
    neighbors.forEach(nb => {
      if (!uniqueRegions.has(nb)) exposedEdges += 1;
    });
  });

  const graphNodes = Object.keys(graph).length;
  const expansionCount = uniqueRegions.size;
  /* Mở rộng càng nhiều vùng mà chưa củng cố thì áp lực hậu cần & hành chính càng tăng */
  const overextension = Math.min(24, expansionCount * 2.2 + Math.min(10, exposedEdges * 0.35));

  return {
    graphNodes,
    expansionCount,
    exposedEdges,
    overextension: round1(overextension)
  };
}

/* Chu kỳ khí hậu - thủy văn xác định theo năm (gió mùa, hạn hán, lũ lụt dài hạn) */
function climateCycleForce(year) {
  const wave1 = Math.sin(year * 0.43) * 2.6;
  const wave2 = Math.cos(year * 0.17) * 1.8;
  /* Mô phỏng các nhịp khô hạn/lũ lớn chu kỳ ~19 năm */
  const shock = Math.sin(year * 0.33) < -0.92 ? -4.5 : 0;
  return wave1 + wave2 + shock;
}

/* Mô phỏng 1 bước phản hồi chéo giữa 6 tác nhân (Blackboard Tier A) */
function runFeedbackStep(vec, year, dt, borderMetrics) {
  const next = { ...vec };
  const scale = Math.min(1.6, dt / 3.5);

  /* 1. Môi trường (Tầng 1): dao động theo chu kỳ thủy văn + bị hao mòn nhẹ nếu dân sinh/kinh tế khai thác gắt */
  const envTarget = 66 + climateCycleForce(year) - Math.max(0, vec.economy - 82) * 0.15;
  next.environment = clamp(vec.environment + (envTarget - vec.environment) * 0.24 * scale);

  /* 2. Kinh tế (Tầng 3): chịu tác động mạnh từ Môi trường, hiệu quả Chính trị và gánh nặng nuôi Quân sự */
  const envBoost = (next.environment - 55) * 0.14;
  const polEfficiency = (vec.politics - 55) * 0.10;
  const milDrain = Math.max(0, vec.military - vec.economy + 8) * 0.18;
  const borderCost = borderMetrics.overextension * 0.12;
  next.economy = clamp(vec.economy + (envBoost + polEfficiency - milDrain - borderCost) * scale);

  /* 3. Xã hội (Tầng 2 dưới): phản ánh sức chịu đựng của dân sinh trước Kinh tế, sưu dịch Quân sự và đệm Văn hóa */
  const foodSecurity = (next.economy - 52) * 0.15;
  const conscriptionDrag = Math.max(0, vec.military - 62) * 0.14;
  const culturalBuffer = (vec.culture - 55) * 0.08;
  const envDisaster = next.environment < 45 ? -(45 - next.environment) * 0.16 : 0;
  next.society = clamp(vec.society + (foodSecurity + culturalBuffer - conscriptionDrag + envDisaster) * scale);

  /* 4. Văn hóa (Tầng 2 tâm thức - quán tính rất cao kiểu longue durée của Braudel) */
  const legitimacyPull = ((next.society + vec.politics) / 2 - vec.culture) * 0.06;
  next.culture = clamp(vec.culture + legitimacyPull * scale);

  /* 5. Chính trị (Tầng 3-4): được đỡ bởi Văn hóa & Kinh tế, bị kéo tụt bởi bất ổn Xã hội & giãn biên */
  const socPressure = (next.society - 55) * 0.16;
  const culAnchor = (next.culture - 55) * 0.11;
  const ecoSupport = (next.economy - 55) * 0.09;
  const adminLag = borderMetrics.overextension * 0.15;
  next.politics = clamp(vec.politics + (socPressure + culAnchor + ecoSupport - adminLag) * scale);

  /* 6. Quân sự (Tầng 4): bị chặn bởi trần Kinh tế & điều phối Chính trị, thêm lực cản địa lý Môi trường */
  const supplyCeiling = (next.economy * 0.6 + next.politics * 0.4) - vec.military;
  const terrainDrag = next.environment < 48 ? -1.2 : 0;
  const expansionBoost = borderMetrics.expansionCount > 0 ? Math.min(2.5, borderMetrics.expansionCount * 0.4) : 0;
  next.military = clamp(vec.military + (supplyCeiling * 0.14 + terrainDrag + expansionBoost) * scale);

  return next;
}

/* Phát hiện các Cờ Căng thẳng Hệ thống (Tension Flags) từ vector 6 chiều */
function detectTensionFlags(vec, borderMetrics) {
  const flags = [];

  if (vec.military > vec.economy + 14 || vec.economy < 38) {
    flags.push({
      id: 'fiscal_strain',
      severity: vec.economy < 34 ? 'critical' : 'warn',
      title: 'Căng thẳng Tài khóa – Hậu cần',
      detail: 'Chi phí duy trì binh lực hoặc hạ tầng vượt ngưỡng kho lương/ngân khố.'
    });
  }
  if (vec.society < 44) {
    flags.push({
      id: 'social_unrest',
      severity: vec.society < 34 ? 'critical' : 'warn',
      title: 'Áp lực Sưu dịch & Lưu dân',
      detail: 'Sức dân suy giảm mạnh, dễ nảy sinh bỏ ruộng hoặc bất ổn địa phương.'
    });
  }
  if (vec.culture < 46 && vec.politics < 50) {
    flags.push({
      id: 'legitimacy_crack',
      severity: 'critical',
      title: 'Rạn nứt Chính danh',
      detail: 'Khoảng cách giữa thể chế trung ương và đồng thuận làng xã đang nới rộng.'
    });
  }
  if (vec.environment < 46) {
    flags.push({
      id: 'climate_shock',
      severity: 'warn',
      title: 'Biến động Thủy văn – Mùa vụ',
      detail: 'Chu kỳ hạn hán hoặc lũ lụt đang kéo giảm năng suất nông nghiệp và tốc độ tiếp vận.'
    });
  }
  if (borderMetrics.overextension >= 8) {
    flags.push({
      id: 'border_stretch',
      severity: borderMetrics.overextension >= 15 ? 'critical' : 'warn',
      title: 'Quá tải Độ giãn Biên cương',
      detail: `Đang mở rộng ${borderMetrics.expansionCount} vùng (${borderMetrics.exposedEdges} mặt tiếp giáp), làm tăng độ trễ hành chính.`
    });
  }

  return flags;
}

/* Tạo 6 nhận định nhân quả ngắn (mỗi tác nhân 1 dòng chẩn đoán trực diện) */
function buildAgentReports(vec, deltas, borderMetrics) {
  const sign = (v) => (v > 0.2 ? `+${round1(v)}` : v < -0.2 ? `${round1(v)}` : '0');

  return {
    environment: {
      delta: round1(deltas.environment),
      pressure: vec.environment < 48 ? 'Kéo giảm Kinh tế & Hậu cần' : 'Thuận lợi cho mùa vụ & thủy vận',
      summary: vec.environment < 48
        ? `Thủy văn và thời tiết bất lợi (${sign(deltas.environment)}), gia tăng áp lực đê điều và kho lương.`
        : `Điều kiện sinh thái – thủy văn tương đối ổn định (${sign(deltas.environment)}), nâng đỡ sản xuất nông nghiệp.`
    },
    economy: {
      delta: round1(deltas.economy),
      pressure: vec.military > vec.economy + 10 ? 'Bị Quân sự hút cạn' : 'Nuôi dưỡng Xã hội & Quốc phòng',
      summary: vec.military > vec.economy + 10
        ? `Chi phí quân sự vượt trần vật lực (${sign(deltas.economy)}), ngân khố đang chịu sức ép lớn.`
        : `Nền vật lực ở mức ${Math.round(vec.economy)}/100 (${sign(deltas.economy)}), bám sát sức tải mùa vụ và thuế khóa.`
    },
    society: {
      delta: round1(deltas.society),
      pressure: vec.society < 48 ? 'Tạo lực cản lên Chính trị' : 'Giữ ổn định nguồn đinh & sản xuất',
      summary: vec.society < 48
        ? `Sức dân mỏi mệt (${sign(deltas.society)}), nguy cơ lưu dân và phản ứng ngầm tại cơ sở tăng cao.`
        : `Đời sống cư dân ở mức ${Math.round(vec.society)}/100 (${sign(deltas.society)}), được đệm bởi cấu trúc cộng đồng.`
    },
    culture: {
      delta: round1(deltas.culture),
      pressure: 'Đệm dài hạn (Longue durée) cho Chính trị & Xã hội',
      summary: `Đồng thuận tập quán và chính danh biến đổi chậm (${sign(deltas.culture)}), đóng vai trò neo tâm thức cho triều đại.`
    },
    politics: {
      delta: round1(deltas.politics),
      pressure: borderMetrics.overextension >= 8 ? 'Độ trễ hành chính tăng do giãn biên' : 'Điều phối Kinh tế & Quân sự',
      summary: borderMetrics.overextension >= 8
        ? `Mở rộng ${borderMetrics.expansionCount} vùng mới đang làm tăng độ trễ điều hành từ trung ương (${sign(deltas.politics)}).`
        : `Năng lực kiểm soát thể chế đạt ${Math.round(vec.politics)}/100 (${sign(deltas.politics)}), phụ thuộc sát vào dân sinh.`
    },
    military: {
      delta: round1(deltas.military),
      pressure: `Tiếp giáp ${borderMetrics.exposedEdges} cạnh biên • Trần hậu cần theo Kinh tế`,
      summary: `Khả năng triển khai và giữ biên đạt ${Math.round(vec.military)}/100 (${sign(deltas.military)}), bị giới hạn trực tiếp bởi chuỗi tiếp vận.`
    }
  };
}

/* Hàm lõi: Tính trạng thái 6 Tác nhân cho bất kỳ năm nào trên nhánh */
export function evaluateSixAgents(branch, targetYear) {
  if (!branch) return null;
  const state = ensureBranchAgentState(branch);
  const year = Number(targetYear ?? branch.currentYear ?? state.anchorYear);
  const anchor = Number(state.anchorYear);
  const borderMetrics = computeBorderMetrics(branch, year);

  let vec = { ...state.baseVector };
  let prevVec = { ...vec };

  const span = year - anchor;
  if (span !== 0) {
    const absSpan = Math.abs(span);
    const dir = span > 0 ? 1 : -1;
    /* Giới hạn tối đa 60 bước lặp để trượt khung 500 năm vẫn dưới 1 ms */
    const steps = Math.min(60, absSpan);
    const dt = absSpan / steps;

    for (let i = 1; i <= steps; i++) {
      const simYear = Math.round(anchor + dir * dt * i);
      prevVec = { ...vec };
      vec = runFeedbackStep(vec, simYear, dt, borderMetrics);

      /* Cộng dồn các tác động can thiệp đã chốt từ AI hoặc người dùng */
      state.modifiers.forEach(mod => {
        const modY = Number(mod.year);
        const prevY = Math.round(anchor + dir * dt * (i - 1));
        const crossed = dir > 0 ? (modY > prevY && modY <= simYear) : (modY < prevY && modY >= simYear);
        if (crossed && mod.deltas) {
          AGENT_META.forEach(a => {
            if (Number.isFinite(Number(mod.deltas[a.id]))) {
              vec[a.id] = clamp(vec[a.id] + Number(mod.deltas[a.id]));
            }
          });
        }
      });
    }
  } else {
    /* Ngay tại năm gốc vẫn áp các modifier đúng năm đó */
    state.modifiers.filter(m => Number(m.year) === year).forEach(mod => {
      AGENT_META.forEach(a => {
        if (Number.isFinite(Number(mod.deltas?.[a.id]))) {
          vec[a.id] = clamp(vec[a.id] + Number(mod.deltas[a.id]));
        }
      });
    });
  }

  const deltas = {};
  AGENT_META.forEach(a => {
    vec[a.id] = round1(vec[a.id]);
    deltas[a.id] = round1(vec[a.id] - prevVec[a.id]);
  });

  const tensions = detectTensionFlags(vec, borderMetrics);
  const reports = buildAgentReports(vec, deltas, borderMetrics);

  return {
    year,
    vector: vec,
    deltas,
    tensions,
    reports,
    borderMetrics
  };
}

/* Ghi nhận biến động 6 chiều từ sự kiện/can thiệp (Code giữ quyền chặn biên độ) */
export function recordAgentModifier(branch, year, rawDeltas = {}, reason = '') {
  const state = ensureBranchAgentState(branch);
  if (!state) return null;

  const bounded = {};
  AGENT_META.forEach(a => {
    const d = Number(rawDeltas[a.id]);
    if (Number.isFinite(d) && d !== 0) {
      /* Chặn biên độ phi thực tế: mỗi sự kiện đơn lẻ tối đa +-18 điểm trên 1 trục */
      bounded[a.id] = Math.max(-18, Math.min(18, Math.round(d)));
    }
  });

  if (Object.keys(bounded).length === 0) return null;
  state.modifiers.push({ year: Number(year), deltas: bounded, reason: String(reason || '').slice(0, 140) });
  return bounded;
}

/* Xuất khối ngữ cảnh Blackboard chuẩn hóa cho Chặng 4C.2 (Cầu nối JSON & API) */
export function buildSixAgentsPromptBlock(branch, targetYear) {
  const snap = evaluateSixAgents(branch, targetYear);
  if (!snap) return '';

  const lines = AGENT_META.map(a => {
    const val = Math.round(snap.vector[a.id]);
    const r = snap.reports[a.id];
    return `- [${a.layer}] ${a.name}: ${val}/100 (biến thiên ${r.delta >= 0 ? '+' : ''}${r.delta}) — ${r.pressure}`;
  }).join('\n');

  const tensionLines = snap.tensions.length
    ? snap.tensions.map(t => `- [${t.severity.toUpperCase()}] ${t.title}: ${t.detail}`).join('\n')
    : '- Không có cờ căng thẳng cấu trúc vượt ngưỡng.';

  return [
    `=== HỘI ĐỒNG 6 TÁC NHÂN PHÂN HỆ (${formatYear(snap.year)}) ===`,
    lines,
    `CỜ CĂNG THẲNG HỆ THỐNG:`,
    tensionLines,
    `ĐỒ THỊ BIÊN CƯƠNG: Đang theo dõi ${snap.borderMetrics.graphNodes} đơn vị địa lý, ${snap.borderMetrics.expansionCount} vùng đổi biên, độ giãn hậu cần ${snap.borderMetrics.overextension}.`,
    `YÊU CẦU TỔNG HỢP: Phân tích nhân quả đa tầng phải phản ánh lực kéo chéo giữa 6 phân hệ trên, không bỏ qua trần vật lực và độ trễ hành chính.`
  ].join('\n');
}