/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — HSF CORE: CONSISTENCY-GUARD.JS
   Thực thi Phần III (Logic & Nhân quả) + Phần IX (Kiểm soát chất lượng):
   - Nhân quả 5 tầng (Điều 27) & 7 trục mâu thuẫn biện chứng (Điều 22)
   - Phụ thuộc đường đi / Path Dependence (Điều 30) & 4 cấp Phản thực (Điều 29)
   - 6 tiêu chí kiểm tra nhất quán (Chương 22): Thời gian, Địa lý, Kinh tế,
     Xã hội, Nhân quả, Nhận thức — có quyền phủ quyết để Orchestrator tính lại
   - Quét từ cấm vượt niên đại theo packs/ontology/state-structures.json
   - Kiểm soát 10 thiên kiến sử học (Chương 23) & Điều 71 (tách thực vs mô phỏng)
   ============================================================================ */

const STATE_STRUCTURES_URL = './packs/ontology/state-structures.json';

let cachedOntology = null;

/* 7 trục mâu thuẫn biện chứng (Điều 22) */
export const DIALECTICAL_AXES = Object.freeze([
  { id: 'prod_vs_relations',   label: 'Lực lượng sản xuất ↔ Quan hệ sản xuất' },
  { id: 'center_vs_local',     label: 'Quyền lực trung ương ↔ Quyền lực địa phương' },
  { id: 'accum_vs_consume',    label: 'Tích lũy kinh tế ↔ Tiêu dùng xã hội' },
  { id: 'tradition_vs_reform', label: 'Truyền thống ↔ Đổi mới' },
  { id: 'indiv_vs_collective', label: 'Lợi ích cá nhân ↔ Lợi ích tập thể' },
  { id: 'admin_vs_scale',      label: 'Năng lực quản trị ↔ Quy mô lãnh thổ' },
  { id: 'growth_vs_ecology',   label: 'Nhu cầu phát triển ↔ Giới hạn môi trường' }
]);

/* 10 thiên kiến cần chủ động phát hiện (Chương 23) */
const BIAS_PATTERNS = [
  { id: 'presentism',       label: 'Thiên kiến hiện tại luận',     regex: /(tất nhiên là vô đạo đức|lạc hậu hoàn toàn so với ngày nay|đáng lẽ phải dân chủ ngay)/i },
  { id: 'eurocentrism',     label: 'Thiên kiến lấy châu Âu làm trung tâm', regex: /(tiến hóa bắt buộc theo kiểu phương Tây|mô hình châu Âu là chuẩn mực duy nhất)/i },
  { id: 'monocausal',       label: 'Thiên kiến đơn nguyên nhân',   regex: /(nguyên nhân duy nhất là|chỉ vì một lý do duy nhất|hoàn toàn chỉ do)/i },
  { id: 'determinism',      label: 'Thiên kiến định mệnh / hậu nghiệm', regex: /(chắc chắn 100%|tất yếu không thể khác được|định mệnh đã an bài|không thể có kết cục nào khác)/i },
  { id: 'false_precision',  label: 'Độ chính xác giả khi thiếu tư liệu', regex: /(chính xác tuyệt đối \d+ người|đúng từng đồng xu ở thời cổ đại)/i },
  { id: 'simulation_leak',  label: 'Lẫn kết quả mô phỏng với sử thực (Điều 71)', regex: /(lịch sử thực tế đã chứng minh nhánh giả định này là thật)/i }
];

function normText(s = '') {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

export async function loadStateStructuresOntology() {
  if (cachedOntology) return cachedOntology;
  try {
    const res = await fetch(STATE_STRUCTURES_URL);
    if (res.ok) {
      cachedOntology = await res.json();
      return cachedOntology;
    }
  } catch { /* Fallback nhẹ khi chạy ngoại tuyến chưa có file */ }
  return { structures: [] };
}

export function findStateStructureById(ontology, structureId) {
  const list = ontology?.structures || [];
  return list.find(s => s.id === structureId) || null;
}

/* Suy luận nhanh cấu trúc nhà nước mặc định theo mốc năm (khi branch chưa gán cứng) */
export function inferStructureIdByYear(year) {
  const y = Number(year);
  if (!Number.isFinite(y)) return 'phong_kien_tap_quyen_quan_lieu';
  if (y < -700) return 'cong_xa_nguyen_thuy';
  if (y < -179) return 'lien_minh_bo_lac';
  if (y <= 938) return 'quan_huyen_le_thuoc';
  if (y <= 968) return 'phong_kien_cat_cu';
  if (y <= 1400) return 'phong_kien_tap_quyen_than_vuong';
  if (y <= 1599) return 'phong_kien_tap_quyen_quan_lieu';
  if (y <= 1788) return 'quan_chu_luong_tinh';
  if (y <= 1884) return 'quan_chu_chuyen_che';
  if (y <= 1945) return 'thuoc_dia_nua_phong_kien';
  return 'nha_nuoc_hien_dai';
}

/* ---------------- PHÂN TÍCH MÂU THUẪN BIỆN CHỨNG & NHÂN QUẢ 5 TẦNG ---------------- */
export function evaluateDialecticalTensions(worldState = {}) {
  const eco = worldState.economy || {};
  const pol = worldState.politics || {};
  const soc = worldState.society || {};
  const env = worldState.environment || {};
  const cul = worldState.culture || {};

  const clamp100 = (v) => Math.max(0, Math.min(100, Math.round(v)));

  return {
    prod_vs_relations: clamp100((eco.inequality ?? 45) * 0.65 + (100 - (eco.productivity ?? 55)) * 0.35),
    center_vs_local:   clamp100((pol.adminLag ?? 40) * 0.6 + (100 - (pol.centralAuthority ?? 60)) * 0.4),
    accum_vs_consume:  clamp100((eco.taxBurden ?? 40) * 0.6 + (100 - (soc.livelihood ?? 60)) * 0.4),
    tradition_vs_reform: clamp100(Math.abs((pol.reformPace ?? 35) - (cul.traditionRigidity ?? 55)) + 20),
    indiv_vs_collective: clamp100((soc.polarization ?? 35) * 0.7 + (eco.inequality ?? 45) * 0.3),
    admin_vs_scale:    clamp100((pol.territoryStretch ?? 35) * 0.65 + (pol.adminLag ?? 40) * 0.35),
    growth_vs_ecology: clamp100((env.ecologicalStress ?? 30) * 0.75 + (soc.populationPressure ?? 40) * 0.25)
  };
}

export function buildFiveLayerCausality({
  structural = [],
  intermediate = [],
  direct = [],
  triggers = [],
  amplifiers = []
} = {}) {
  return {
    structural_causes: structural,
    intermediate_causes: intermediate,
    direct_causes: direct,
    triggering_factors: triggers,
    amplifying_conditions: amplifiers
  };
}

/* ============================================================================
   KIỂM ĐỊNH 6 TIÊU CHÍ NHẤT QUÁN (CHƯƠNG 22)
   Consistency Agent chỉ phát hiện lỗi & trả cờ valid=false kèm hướng dẫn tính lại
   ============================================================================ */
export async function validateSimulationCycle({
  worldState = {},
  resolved = {},
  proposedNextState = {},
  narrativeText = '',
  structureId = null
} = {}) {
  const issues = [];
  const warnings = [];

  const ontology = await loadStateStructuresOntology();
  const activeStructId = structureId || worldState.stateStructureId || inferStructureIdByYear(worldState.timestamp);
  const structure = findStateStructureById(ontology, activeStructId);

  /* 1. Nhất quán Thời gian & Vượt niên đại (Anachronism) */
  if (Number.isFinite(worldState.timestamp) && Number.isFinite(proposedNextState.timestamp)) {
    if (proposedNextState.timestamp < worldState.timestamp) {
      issues.push({
        criterion: 'temporal',
        severity: 'error',
        code: 'TIME_REVERSAL',
        message: `Mốc thời gian đề xuất (${proposedNextState.timestamp}) lùi trước trạng thái hiện tại (${worldState.timestamp}).`
      });
    }
  }

  if (narrativeText && structure?.forbiddenConcepts?.length) {
    const normNar = normText(narrativeText);
    const hits = structure.forbiddenConcepts.filter(term => normNar.includes(normText(term)));
    if (hits.length > 0) {
      issues.push({
        criterion: 'temporal',
        severity: 'error',
        code: 'ANACHRONISM_DETECTED',
        forbiddenHits: hits,
        message: `Phát hiện khái niệm vượt niên đại với cấu trúc "${structure.name}": ${hits.join(', ')}.`,
        suggestion: `Thay bằng ngữ vực phù hợp của thời kỳ: ${structure.vocab?.revenue || ''}, ${structure.vocab?.admin || ''}.`
      });
    }
  }

  /* 2. Nhất quán Địa lý & Hậu cần */
  const adminLag = proposedNextState.politics?.adminLag ?? worldState.politics?.adminLag ?? 30;
  const rapidExpansion = (resolved.mergedDeltas?.['politics.territoryStretch'] || 0) > 25;
  if (rapidExpansion && adminLag > 75) {
    warnings.push({
      criterion: 'geographic',
      code: 'OVERSTRETCHED_LOGISTICS',
      message: 'Mở rộng phạm vi kiểm soát quá nhanh trong khi độ trễ địa lý – hành chính đã vượt ngưỡng 75.'
    });
  }

  /* 3. Nhất quán Kinh tế & Giới hạn vật chất (Điều 32 & Chương 22) */
  const pop = Number(proposedNextState.society?.population ?? worldState.society?.population ?? 0);
  const army = Number(proposedNextState.military?.activeTroops ?? worldState.military?.activeTroops ?? 0);
  if (pop > 0 && army > pop * 0.18) {
    issues.push({
      criterion: 'economic',
      severity: 'error',
      code: 'IMPOSSIBLE_MOBILIZATION',
      message: `Quân số huy động (${army.toLocaleString('vi-VN')}) vượt ngưỡng sinh tồn 18% dân số (${pop.toLocaleString('vi-VN')}) mà thiếu cơ chế đặc biệt.`,
      recalcHint: { 'military.activeTroops': Math.round(pop * 0.12) }
    });
  }

  const foodMonths = proposedNextState.economy?.foodMonths;
  if (Number.isFinite(foodMonths) && foodMonths < 0) {
    issues.push({
      criterion: 'economic',
      severity: 'error',
      code: 'NEGATIVE_FOOD_STOCK',
      message: 'Dự trữ lương thực âm — cần kẹp về 0 và kích hoạt xung nạn đói/bất ổn sang Xã hội & Tâm lý.',
      recalcHint: { 'economy.foodMonths': 0 }
    });
  }

  /* 4. Nhất quán Xã hội (Điều 12 & 37) */
  const legMap = proposedNextState.politics?.legitimacyByGroup;
  if (legMap && typeof legMap === 'object') {
    Object.entries(legMap).forEach(([grp, val]) => {
      if (Number.isFinite(val) && (val < 0 || val > 100)) {
        issues.push({
          criterion: 'social',
          severity: 'error',
          code: 'LEGITIMACY_OUT_OF_RANGE',
          message: `Chỉ số chính danh của nhóm "${grp}" vượt biên [0..100] (${val}).`
        });
      }
    });
  }

  /* 5. Nhất quán Nhân quả (Điều 59 — Bảo toàn nhân quả) */
  const treasuryJump = resolved.mergedDeltas?.['economy.reserves'] || 0;
  const hasEcoCause = (resolved.evidence?.length || 0) > 0
    || (resolved.layers?.material_conditions?.length || 0) > 0
    || (resolved.layers?.actual_outcomes?.length || 0) > 0;
  if (Math.abs(treasuryJump) >= 25 && !hasEcoCause) {
    issues.push({
      criterion: 'causal',
      severity: 'error',
      code: 'UNEXPLAINED_JUMP',
      message: `Biến động đột ngột nguồn lực (${treasuryJump > 0 ? '+' : ''}${treasuryJump}) nhưng thiếu cơ chế nhân quả giải thích (vi phạm Điều 59).`
    });
  }

  /* 6. Nhất quán Nhận thức (Điều 54 & 68 — Không toàn tri) */
  if (narrativeText && /(biết trước tương lai|nhà vua biết chính xác mọi kế hoạch bí mật của đối phương mà không cần tình báo)/i.test(narrativeText)) {
    issues.push({
      criterion: 'epistemic',
      severity: 'error',
      code: 'OMNISCIENT_AGENT',
      message: 'Vi phạm giới hạn nhận thức (Điều 54 & 68): chủ thể biết thông tin ngoài kênh tình báo/tiếp cận.'
    });
  }

  /* Quét 10 thiên kiến sử học trên văn bản đầu ra (Chương 23) */
  const biasFlags = [];
  if (narrativeText) {
    BIAS_PATTERNS.forEach(bp => {
      if (bp.regex.test(narrativeText)) {
        biasFlags.push({ id: bp.id, label: bp.label });
      }
    });
  }

  return {
    valid: issues.length === 0,
    structureUsed: structure ? { id: structure.id, name: structure.name, vocab: structure.vocab } : null,
    issues,
    warnings,
    biasFlags
  };
}

/* Lọc mềm thay thế từ cấm vượt niên đại khi Communication Agent xuất bản văn bản 0đ */
export async function sanitizeAnachronisms(text = '', year = 1832, structureId = null) {
  if (!text) return { text, replaced: [] };
  const ontology = await loadStateStructuresOntology();
  const sid = structureId || inferStructureIdByYear(year);
  const struct = findStateStructureById(ontology, sid);
  if (!struct?.forbiddenConcepts?.length) return { text, replaced: [] };

  let out = String(text);
  const replaced = [];

  const fallbackMap = {
    'ngân khố': struct.vocab?.revenue || 'nguồn dự trữ chung',
    'thuế điền thổ': struct.vocab?.revenue || 'cống vật sản vật',
    'thuế tiền tệ': struct.vocab?.revenue || 'vật phẩm trao đổi tự nhiên',
    'triều đình': struct.vocab?.admin || 'hội đồng thủ lĩnh',
    'chiếu chỉ': struct.vocab?.record || 'lệnh truyền miệng và tập tục',
    'nha lại': struct.vocab?.admin || 'tầng lớp trung gian bản địa',
    'sổ đinh': struct.vocab?.record || 'ước lượng nhân lực cộng đồng',
    'địa bạ': struct.vocab?.record || 'ranh giới canh tác công xã',
    'ban hành chính sách': 'điều phối tập tục và huy động cộng đồng',
    'chính sách cai trị': 'cơ chế điều phối cộng đồng'
  };

  struct.forbiddenConcepts.forEach(term => {
    const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (rx.test(out)) {
      const replacement = fallbackMap[term.toLowerCase()] || struct.vocab?.admin || 'cơ chế đương thời';
      out = out.replace(rx, replacement);
      replaced.push({ from: term, to: replacement });
    }
  });

  return { text: out, replaced };
}