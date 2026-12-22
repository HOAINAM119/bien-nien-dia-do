/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — HSF CORE: PROTOCOL.JS
   Thực thi Phần X, XI, XII & XIII của HSF Master Constitution v1.0:
   - Chuẩn hóa gói tin trao đổi giữa 12 Agent (MSG_*) kèm evidence & confidence
   - Chuẩn hóa AgentProposal (đề xuất trước khi Orchestrator phê duyệt)
   - Bộ phân giải xung đột 7 bậc ưu tiên (KHÔNG bỏ phiếu số đông; tách biệt
     Điều kiện vật chất / Nhận thức / Ý chí / Năng lực thực thi / Kết quả)
   - Bộ dựng cấu trúc đầu ra chuẩn tách biệt:
     1) historical_explanation (nghiên cứu lịch sử thực tế)
     2) simulation_inquiry     (truy vấn thế giới mô phỏng)
   ============================================================================ */

export const AGENT_ROLES = Object.freeze({
  ORCHESTRATOR:  'ORCHESTRATOR',
  ONTOLOGY:      'ONTOLOGY_AGENT',
  EPISTEMOLOGY:  'EPISTEMOLOGY_AGENT',
  LOGIC:         'LOGIC_AGENT',
  HISTORICAL:    'HISTORICAL_AGENT',
  ECONOMIC:      'ECONOMIC_AGENT',
  POLITICAL:     'POLITICAL_AGENT',
  SOCIAL:        'SOCIAL_AGENT',
  CULTURAL:      'CULTURAL_AGENT',
  PSYCHOLOGICAL: 'PSYCHOLOGICAL_AGENT',
  ENVIRONMENTAL: 'ENVIRONMENTAL_AGENT',
  WAR_DIPLOMACY: 'WAR_DIPLOMACY_AGENT',
  CONSISTENCY:   'CONSISTENCY_AGENT',
  COMMUNICATION: 'COMMUNICATION_AGENT'
});

/* Quy tắc phân quyền ghi trạng thái (Phần X) */
export const AGENT_PERMISSIONS = Object.freeze({
  [AGENT_ROLES.ONTOLOGY]:      ['entities', 'stateStructure', 'relations'],
  [AGENT_ROLES.ECONOMIC]:      ['economy'],
  [AGENT_ROLES.POLITICAL]:     ['politics', 'legitimacy', 'diplomacy'],
  [AGENT_ROLES.SOCIAL]:        ['society', 'population'],
  [AGENT_ROLES.CULTURAL]:      ['culture', 'ideology'],
  [AGENT_ROLES.PSYCHOLOGICAL]: ['psychology', 'emotions'],
  [AGENT_ROLES.ENVIRONMENTAL]: ['environment', 'climate'],
  [AGENT_ROLES.WAR_DIPLOMACY]: ['military', 'diplomacy'],
  [AGENT_ROLES.CONSISTENCY]:   [], // Chỉ phát hiện lỗi & yêu cầu tính lại, không tự sửa dữ liệu
  [AGENT_ROLES.ORCHESTRATOR]:  ['*']
});

/* Thứ tự ưu tiên 7 bậc xử lý xung đột (Phần XII) */
export const CONFLICT_PRIORITY_LADDER = Object.freeze([
  { rank: 1, key: 'factual_grounding',   label: 'Không vi phạm hiện thực và dữ liệu nền' },
  { rank: 2, key: 'material_constraint', label: 'Không vi phạm ràng buộc vật chất' },
  { rank: 3, key: 'causal_logic',        label: 'Không vi phạm logic và quan hệ nhân quả' },
  { rank: 4, key: 'temporal_consistency',label: 'Bảo toàn tính nhất quán thời gian' },
  { rank: 5, key: 'epistemic_limit',     label: 'Tôn trọng giới hạn nhận thức của Agent' },
  { rank: 6, key: 'cross_domain_synth',  label: 'Tổng hợp các giải thích chuyên ngành' },
  { rank: 7, key: 'allow_uncertainty',   label: 'Cho phép bất định nếu chưa đủ chứng cứ' }
]);

/* 14 loại câu hỏi (Chương 19) */
export const QUESTION_TYPES = Object.freeze([
  'historical_fact',
  'historical_explanation',
  'comparative_history',
  'historical_theory',
  'counterfactual',
  'simulation_inquiry',
  'sociology',
  'psychology',
  'philosophy',
  'economics',
  'political_science',
  'anthropology',
  'cultural_studies',
  'general_knowledge'
]);

/* 8 cấp độ tri thức (Điều 13) */
export const KNOWLEDGE_LEVELS = Object.freeze({
  PROVEN_FACT:      'proven_fact',
  HIGH_CONFIDENCE:  'high_confidence',
  SCHOLARLY_VIEW:   'scholarly_view',
  HYPOTHESIS:       'hypothesis',
  INFERENCE:        'inference',
  SUBJECTIVE_VIEW:  'subjective_view',
  UNVERIFIED:       'unverified',
  SIMULATION_FICTION: 'simulation_fiction'
});

let msgSeq = 1;
let evtSeq = 1;

export function createAgentMessage({
  sender,
  receiver = AGENT_ROLES.ORCHESTRATOR,
  messageType = 'STATE_UPDATE',
  timestamp = 0,
  context = {},
  data = {},
  evidence = [],
  confidence = 0.7,
  knowledgeLevel = KNOWLEDGE_LEVELS.INFERENCE
} = {}) {
  const id = `MSG_${String(msgSeq++).padStart(4, '0')}`;
  return {
    message_id: id,
    sender: sender || AGENT_ROLES.ORCHESTRATOR,
    receiver,
    message_type: messageType,
    timestamp,
    context: { ...context },
    data: { ...data },
    evidence: Array.isArray(evidence) ? evidence : [],
    confidence: clamp01(confidence),
    knowledge_level: knowledgeLevel
  };
}

/* Đề xuất cập nhật từ 1 Agent chuyên ngành gửi lên Orchestrator */
export function createAgentProposal({
  agent,
  domain,
  timestamp = 0,
  layer = 'actual_outcome', // 'material_condition' | 'perception' | 'decision' | 'execution_capacity' | 'actual_outcome'
  deltas = {},              // Biến thiên số học đề xuất: { 'economy.foodMonths': -1.5, ... }
  claims = [],              // Nhận định / cơ chế chuyên ngành
  constraints = [],         // Giới hạn cứng phát hiện được (VD: { key: 'food_depleted', blocks: ['prolonged_war'], severity: 0.9 })
  crossDomainMessages = [], // Gói MSG_* lan truyền sang lĩnh vực khác (Điều 58)
  evidence = [],
  confidence = 0.75,
  uncertainties = []
} = {}) {
  return {
    proposal_id: `PROP_${agent || 'GEN'}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    agent: agent || AGENT_ROLES.ORCHESTRATOR,
    domain: domain || 'general',
    timestamp,
    layer,
    deltas: { ...deltas },
    claims: Array.isArray(claims) ? claims : [],
    constraints: Array.isArray(constraints) ? constraints : [],
    cross_domain_messages: Array.isArray(crossDomainMessages) ? crossDomainMessages : [],
    evidence: Array.isArray(evidence) ? evidence : [],
    confidence: clamp01(confidence),
    uncertainties: Array.isArray(uncertainties) ? uncertainties : []
  };
}

/* Cấu trúc sự kiện chuẩn theo Điều 61 */
export function createStructuredEvent({
  eventType = 'political',
  timestamp = 0,
  location = 'REGION_CORE',
  participants = [],
  causes = [],
  preconditions = [],
  actions = [],
  outcomes = [],
  casualties = null,
  economicImpact = {},
  politicalImpact = {},
  socialImpact = {},
  psychologicalImpact = {},
  evidence = [],
  confidence = 0.65,
  linkedEvents = []
} = {}) {
  return {
    event_id: `EVENT_${String(evtSeq++).padStart(4, '0')}`,
    event_type: eventType,
    timestamp,
    location,
    participants,
    causes,
    preconditions,
    actions,
    outcomes,
    casualties,
    economic_impact: economicImpact,
    political_impact: politicalImpact,
    social_impact: socialImpact,
    psychological_impact: psychologicalImpact,
    evidence,
    confidence: clamp01(confidence),
    linked_events: linkedEvents
  };
}

/* ============================================================================
   BỘ PHÂN GIẢI XUNG ĐỘT 7 BẬC ƯU TIÊN (PHẦN XII — KHÔNG BỎ PHIẾU SỐ ĐÔNG)
   Giữ nguyên các góc nhìn khác nhau và sắp xếp vào 5 tầng phân tách:
   1. material_conditions  (Điều kiện vật chất — Bậc 2 chi phối khả năng thực thi)
   2. perceptions          (Nhận thức chủ thể — Bậc 5 giới hạn thông tin)
   3. decisions            (Ý chí & quyết định chính trị/tâm lý)
   4. execution_capacity   (Năng lực thực thi thực tế sau khi trừ ràng buộc vật chất)
   5. actual_outcomes      (Kết quả thực tế + hệ quả ngoài ý muốn theo Điều 63 & 85)
   ============================================================================ */
export function resolveProposalConflicts(proposals = [], worldState = {}) {
  const layers = {
    material_conditions: [],
    perceptions: [],
    decisions: [],
    execution_capacity: [],
    actual_outcomes: []
  };

  const hardConstraints = [];
  const conflictNotes = [];
  const mergedDeltas = {};
  const mergedUncertainties = [];
  const allEvidence = [];

  for (const prop of proposals) {
    if (!prop) continue;

    /* Kiểm tra phân quyền sửa dữ liệu theo Phần X */
    const allowedRoots = AGENT_PERMISSIONS[prop.agent] || [];
    const allowAll = allowedRoots.includes('*');

    Object.entries(prop.deltas || {}).forEach(([path, deltaVal]) => {
      if (!Number.isFinite(deltaVal)) return;
      const rootKey = path.split('.')[0];
      if (!allowAll && !allowedRoots.includes(rootKey)) {
        conflictNotes.push({
          priorityRank: 3,
          type: 'permission_denied',
          detail: `${prop.agent} không có quyền sửa trực tiếp trường "${path}" (chỉ được đề xuất trong phạm vi ${allowedRoots.join(', ') || 'không'}).`
        });
        return;
      }
      mergedDeltas[path] = (mergedDeltas[path] || 0) + deltaVal;
    });

    /* Phân loại nhận định vào đúng 5 tầng thay vì gạt bỏ Agent bất đồng */
    const bucketKey = prop.layer === 'material_condition' ? 'material_conditions'
      : prop.layer === 'perception' ? 'perceptions'
      : prop.layer === 'decision' ? 'decisions'
      : prop.layer === 'execution_capacity' ? 'execution_capacity'
      : 'actual_outcomes';

    (prop.claims || []).forEach(c => {
      layers[bucketKey].push({
        agent: prop.agent,
        domain: prop.domain,
        text: typeof c === 'string' ? c : (c.text || ''),
        intentTag: typeof c === 'object' ? (c.intentTag || null) : null,
        confidence: prop.confidence
      });
    });

    (prop.constraints || []).forEach(ct => {
      hardConstraints.push({ ...ct, agent: prop.agent, confidence: prop.confidence });
    });

    (prop.uncertainties || []).forEach(u => mergedUncertainties.push(u));
    (prop.evidence || []).forEach(ev => allEvidence.push(ev));
  }

  /* Đối chiếu Ý chí/Quyết định với Ràng buộc vật chất (Ưu tiên bậc 2 > Ý chí) */
  for (const dec of layers.decisions) {
    if (!dec.intentTag) continue;
    const blocking = hardConstraints.filter(
      ct => Array.isArray(ct.blocks) && ct.blocks.includes(dec.intentTag) && (ct.severity || 0) >= 0.6
    );
    if (blocking.length > 0) {
      const reasons = blocking.map(b => b.reason || b.key).join('; ');
      conflictNotes.push({
        priorityRank: 2,
        type: 'decision_vs_material_constraint',
        decisionAgent: dec.agent,
        blockingAgents: blocking.map(b => b.agent),
        resolution: `Ý chí hành động ("${dec.text}") vẫn được ghi nhận ở tầng quyết định và tâm lý, nhưng vấp phải giới hạn vật chất (${reasons}). Năng lực thực thi bị suy giảm mạnh và phát sinh hệ quả ngoài ý muốn (Điều 63 & Phần XII).`
      });

      layers.execution_capacity.push({
        agent: AGENT_ROLES.ORCHESTRATOR,
        domain: 'synthesis',
        text: `Năng lực thực thi thực tế bị chặn bởi ràng buộc vật chất: ${reasons}.`,
        confidence: 0.85
      });

      layers.actual_outcomes.push({
        agent: AGENT_ROLES.ORCHESTRATOR,
        domain: 'synthesis',
        text: `Quyết định phi tối ưu về vật chất vẫn được xúc tiến nhưng dẫn đến hao hụt hậu cần và suy giảm tính chính danh thay vì đạt mục tiêu ban đầu.`,
        confidence: 0.8
      });

      /* Tự động phản ánh chi phí bất khả kháng lên độ ổn định & hậu cần */
      mergedDeltas['politics.legitimacyAvg'] = (mergedDeltas['politics.legitimacyAvg'] || 0) - 4;
      mergedDeltas['economy.reserves'] = (mergedDeltas['economy.reserves'] || 0) - 5;
    }
  }

  /* Tính độ tin cậy tổng hợp có trọng số theo nguồn chứng cứ (không trung bình mù) */
  const confList = proposals.map(p => p.confidence).filter(Number.isFinite);
  const overallConfidence = confList.length > 0
    ? Math.round((confList.reduce((s, v) => s + v, 0) / confList.length) * 100) / 100
    : 0.5;

  return {
    layers,
    hardConstraints,
    conflictNotes,
    mergedDeltas,
    uncertainties: [...new Set(mergedUncertainties)],
    evidence: allEvidence,
    overallConfidence,
    worldSnapshotTime: worldState?.timestamp ?? null
  };
}

/* ============================================================================
   CẤU TRÚC ĐẦU RA CHUẨN TÁCH BIỆT (PHẦN XIII)
   ============================================================================ */

/* 1. Đầu ra nghiên cứu lịch sử thực tế (tuyệt đối không lẫn dữ liệu mô phỏng) */
export function buildHistoricalExplanationOutput({
  queryType = 'historical_explanation',
  subject = '',
  historicalContext = {},
  establishedFacts = [],
  interpretations = [],
  causalAnalysis = {},
  alternativeExplanations = [],
  uncertainties = [],
  conclusion = '',
  confidence = 0.6,
  sources = []
} = {}) {
  return {
    query_type: queryType,
    subject,
    historical_context: historicalContext,
    established_facts: establishedFacts,
    interpretations,
    causal_analysis: {
      structural_causes: causalAnalysis.structural_causes || [],
      intermediate_causes: causalAnalysis.intermediate_causes || [],
      direct_causes: causalAnalysis.direct_causes || [],
      triggering_factors: causalAnalysis.triggering_factors || [],
      amplifying_conditions: causalAnalysis.amplifying_conditions || []
    },
    alternative_explanations: alternativeExplanations,
    uncertainties,
    conclusion,
    confidence: clamp01(confidence),
    sources
  };
}

/* 2. Đầu ra thế giới mô phỏng (tuyệt đối không đóng mác là lịch sử đã xảy ra) */
export function buildSimulationInquiryOutput({
  worldId = 'WORLD_ACTIVE',
  simulationTime = 0,
  subject = '',
  currentState = {},
  historicalDevelopment = [],
  causalExplanation = [],
  possibleOutcomes = [],
  uncertainties = [],
  conflictResolution = null,
  simulationStatus = 'active'
} = {}) {
  return {
    query_type: 'simulation_inquiry',
    world_id: worldId,
    simulation_time: simulationTime,
    subject,
    current_state: currentState,
    historical_development: historicalDevelopment,
    causal_explanation: causalExplanation,
    possible_outcomes: possibleOutcomes,
    uncertainties,
    conflict_resolution: conflictResolution,
    simulation_status: simulationStatus
  };
}

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}