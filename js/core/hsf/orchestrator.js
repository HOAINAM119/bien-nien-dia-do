/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — HSF CORE: ORCHESTRATOR.JS
   Central Orchestrator — Thực thi sơ đồ vòng lặp chuẩn (Phần X, XI, XII & XVI):
   World State -> Analyze Conditions -> Specialized Agents -> Agent Proposals
   -> Causal & Logic Engine -> Consistency Validation
   -> [No: Resolve Conflicts / Recalculate (tối đa 3 vòng)]
   -> [Yes: Commit World State -> Event & Memory Update -> Next Cycle]
   ============================================================================ */

import {
  AGENT_ROLES,
  createStructuredEvent,
  resolveProposalConflicts,
  buildSimulationInquiryOutput
} from './protocol.js';

import {
  evaluateDialecticalTensions,
  validateSimulationCycle,
  inferStructureIdByYear
} from './consistency-guard.js';

/* Tần suất gợi ý theo mô hình Thời gian Lai (Chương 16) */
export const HYBRID_TICK_CADENCE = Object.freeze({
  combat:     'day',     // Chiến đấu: theo ngày / phiên tác chiến
  politics:   'week',    // Chính trị: theo tuần (7 ngày)
  economy:    'month',   // Kinh tế: theo tháng (30 ngày)
  society:    'quarter', // Xã hội: theo quý (90 ngày)
  demography: 'year',    // Nhân khẩu: theo năm
  culture:    'year',    // Văn hóa: năm / thế hệ
  structural: 'decade'   // Biến đổi cấu trúc: thập kỷ
});

/* Khởi tạo cấu trúc WorldState chuẩn hóa theo Chương 14 & Phần IV–V */
export function createInitialWorldState({
  worldId = 'WORLD_001',
  name = 'Chính thể đang mô phỏng',
  year = 1832,
  month = 1,
  day = 1,
  stateStructureId = null,
  population = 1200000,
  economy = {},
  politics = {},
  society = {},
  culture = {},
  psychology = {},
  environment = {},
  military = {}
} = {}) {
  return {
    world_id: worldId,
    name,
    timestamp: year,
    calendar: { year, month, day },
    stateStructureId: stateStructureId || inferStructureIdByYear(year),
    economy: {
      reserves: 65,
      foodMonths: 10,
      productivity: 55,
      tradeOpenness: 45,
      taxBurden: 42,
      inequality: 48,
      ...economy
    },
    politics: {
      centralAuthority: 64,
      adminLag: 38,
      reformPace: 35,
      territoryStretch: 36,
      /* Tính chính danh phân mảnh theo từng nhóm xã hội (Điều 37) */
      legitimacyByGroup: {
        court: 72,
        elites: 66,
        military: 70,
        merchants: 54,
        peasantry: 60
      },
      ...politics
    },
    society: {
      population,
      livelihood: 60,
      cohesion: 62,
      polarization: 36,
      populationPressure: 42,
      ...society
    },
    culture: {
      traditionRigidity: 58,
      literacyOrCraft: 44,
      religiousHarmony: 68,
      identityStrength: 66,
      ...culture
    },
    psychology: {
      /* 6 nhóm cảm xúc tập thể / lãnh đạo (Chương 13) */
      emotions: {
        positive: 54,     // Hy vọng, hài lòng
        negative: 34,     // Sợ hãi, tức giận, buồn bã
        social: 52,       // Tự hào, cảm thông / xấu hổ
        attachment: 60,   // Tin tưởng, gắn bó
        cognitive: 46,    // Tò mò / nghi ngờ
        existential: 28   // Tuyệt vọng / mất ý nghĩa
      },
      emotionalMemories: [], // Ký ức cảm xúc dài hạn (Điều 51)
      rulerFearOfLoss: 40,
      ...psychology
    },
    environment: {
      month,
      monsoonPhase: month >= 5 && month <= 9 ? 'southwest' : 'northeast',
      harvestIndex: 68,
      ecologicalStress: 30,
      disasterRisk: 24,
      ...environment
    },
    military: {
      activeTroops: Math.round(population * 0.025),
      logistics: 58,
      morale: 64,
      warExhaustion: 18,
      ...military
    },
    pathDependence: [],  // Ghi nhận các bước ngoặt & chi phí chuyển đổi (Điều 30)
    eventHistory: [],    // Chuỗi EVENT_* có liên kết nhân quả (Điều 61–62)
    tensionSnapshot: {}  // 7 trục mâu thuẫn biện chứng (Điều 22)
  };
}

/* Đọc/ghi theo đường dẫn chấm (VD: "economy.foodMonths") trên bản sao trạng thái */
function cloneState(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getByPath(obj, path) {
  return path.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
}

function setByPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function applyDeltasToClone(baseState, deltas = {}, hints = {}) {
  const next = cloneState(baseState);

  Object.entries(deltas).forEach(([path, delta]) => {
    if (!Number.isFinite(delta)) return;
    if (path === 'politics.legitimacyAvg' && next.politics?.legitimacyByGroup) {
      Object.keys(next.politics.legitimacyByGroup).forEach(grp => {
        next.politics.legitimacyByGroup[grp] = clampRange(next.politics.legitimacyByGroup[grp] + delta, 0, 100);
      });
      return;
    }

    const cur = getByPath(next, path);
    if (!Number.isFinite(cur)) return;

    let updated = cur + delta;
    if (path === 'economy.foodMonths') {
      updated = Math.round(updated * 10) / 10;
    } else if (path === 'society.population' || path === 'military.activeTroops') {
      updated = Math.max(0, Math.round(updated));
    } else {
      updated = clampRange(Math.round(updated * 10) / 10, 0, 100);
    }
    setByPath(next, path, updated);
  });

  /* Áp gợi ý hiệu chỉnh từ Consistency Agent trong vòng Recalculate */
  Object.entries(hints).forEach(([path, forcedVal]) => {
    setByPath(next, path, forcedVal);
  });

  next.tensionSnapshot = evaluateDialecticalTensions(next);
  return next;
}

function clampRange(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/* ============================================================================
   LỚP CENTRAL ORCHESTRATOR — ĐĂNG KÝ AGENT & CHẠY VÒNG MÔ PHỎNG CÓ KIỂM ĐỊNH
   ============================================================================ */
export class HSFOrchestrator {
  constructor(initialState = null) {
    this.worldState = initialState || createInitialWorldState();
    this.agents = new Map();       // agentRole -> { role, domains, cadence, evaluate(ctx) }
    this.messageLog = [];          // Lưu lịch sử gói MSG_*
    this.modelVersion = 'hsf-1.0.0';
    this.maxRecalcRounds = 3;
  }

  registerAgent(agentImpl) {
    if (!agentImpl?.role || typeof agentImpl.evaluate !== 'function') {
      throw new Error('Agent đăng ký vào HSFOrchestrator phải có { role, evaluate(ctx) }.');
    }
    this.agents.set(agentImpl.role, agentImpl);
    return this;
  }

  setWorldState(nextState) {
    this.worldState = nextState;
    this.worldState.tensionSnapshot = evaluateDialecticalTensions(this.worldState);
    return this;
  }

  /* Quyết định danh sách Agent nào cần chạy theo nhịp Thời gian Lai (Chương 16) */
  selectAgentsForCadence(cadence = 'all') {
    const all = Array.from(this.agents.values());
    if (cadence === 'all' || cadence === 'intervention') return all;

    const order = ['day', 'week', 'month', 'quarter', 'year', 'decade'];
    const curRank = order.indexOf(cadence);
    if (curRank === -1) return all;

    return all.filter(a => {
      const agentCadence = a.cadence || 'month';
      const r = order.indexOf(agentCadence);
      return r === -1 || r <= curRank;
    });
  }

  /* Chạy trọn 1 chu kỳ mô phỏng theo đúng sơ đồ Phần XI */
  async runCycle({
    scenario = null,      // Biến cố/can thiệp người dùng hoặc lịch sử (VD: { prompt, tags, region, year })
    cadence = 'all',
    narrativeDraft = '',
    commit = true
  } = {}) {
    const startTime = this.worldState.timestamp;
    const activeAgents = this.selectAgentsForCadence(cadence);
    const tensions = evaluateDialecticalTensions(this.worldState);

    let round = 0;
    let feedbackHints = {};
    let priorIssues = [];
    let finalProposals = [];
    let finalResolved = null;
    let finalValidation = null;
    let candidateState = null;
    let cycleMessages = [];

    /* Vòng lặp Validation -> Recalculate (giới hạn 3 nhịp tránh lặp vô hạn) */
    while (round < this.maxRecalcRounds) {
      round += 1;
      const proposals = [];
      const inboxMessages = [];

      /* Pha 1: Gọi các Specialized Agents thu thập đề xuất (Agent Proposals) */
      for (const agent of activeAgents) {
        const res = await agent.evaluate({
          worldState: this.worldState,
          tensions,
          scenario,
          round,
          priorIssues,
          feedbackHints,
          inboxMessages
        });
        if (!res) continue;
        const list = Array.isArray(res) ? res : [res];
        list.forEach(p => {
          proposals.push(p);
          if (Array.isArray(p.cross_domain_messages)) {
            p.cross_domain_messages.forEach(m => inboxMessages.push(m));
          }
        });
      }

      /* Pha 2: Giải quyết xung đột 7 bậc (Causal & Logic + Conflict Resolution) */
      const resolved = resolveProposalConflicts(proposals, this.worldState);

      /* Pha 3: Dự phóng trạng thái kế tiếp trên bản sao (chưa Commit) */
      candidateState = applyDeltasToClone(this.worldState, resolved.mergedDeltas, feedbackHints);
      if (scenario?.year && Number(scenario.year) >= this.worldState.timestamp) {
        candidateState.timestamp = Number(scenario.year);
      }

      /* Pha 4: Consistency Validation (6 tiêu chí Chương 22) */
      const validation = await validateSimulationCycle({
        worldState: this.worldState,
        resolved,
        proposedNextState: candidateState,
        narrativeText: narrativeDraft
      });

      finalProposals = proposals;
      finalResolved = resolved;
      finalValidation = validation;
      cycleMessages = inboxMessages;

      if (validation.valid) break;

      /* Nếu không hợp lệ -> Gom gợi ý sửa và quay lại vòng Recalculate */
      priorIssues = validation.issues;
      validation.issues.forEach(iss => {
        if (iss.recalcHint && typeof iss.recalcHint === 'object') {
          feedbackHints = { ...feedbackHints, ...iss.recalcHint };
        }
      });
    }

    /* Pha 5: Commit World State + Event & Memory Update (nếu hợp lệ hoặc đã kẹp giới hạn) */
    const eventRecord = createStructuredEvent({
      eventType: scenario?.type || 'simulation_cycle',
      timestamp: candidateState.timestamp,
      location: scenario?.region || 'REGION_CORE',
      participants: activeAgents.map(a => a.role),
      causes: finalResolved.layers.material_conditions.map(x => x.text),
      actions: finalResolved.layers.decisions.map(x => x.text),
      outcomes: finalResolved.layers.actual_outcomes.map(x => x.text),
      economicImpact: { reservesDelta: finalResolved.mergedDeltas['economy.reserves'] || 0 },
      politicalImpact: { conflicts: finalResolved.conflictNotes.length },
      psychologicalImpact: { emotions: candidateState.psychology?.emotions || {} },
      evidence: finalResolved.evidence,
      confidence: finalResolved.overallConfidence,
      linkedEvents: this.worldState.eventHistory.slice(-2).map(e => e.event_id)
    });

    if (commit) {
      candidateState.eventHistory.push(eventRecord);
      if (candidateState.eventHistory.length > 120) {
        candidateState.eventHistory = candidateState.eventHistory.slice(-120);
      }

      /* Ghi nhận bước ngoặt Path Dependence (Điều 30) nếu có xung đột lớn hoặc thay đổi mạnh */
      if (finalResolved.conflictNotes.length > 0 || scenario?.isTurningPoint) {
        candidateState.pathDependence.push({
          year: candidateState.timestamp,
          eventId: eventRecord.event_id,
          decision: scenario?.prompt || eventRecord.actions[0] || 'Bước ngoặt cấu trúc',
          switchingCost: 'cao',
          note: finalResolved.conflictNotes[0]?.resolution || 'Tạo ràng buộc cấu trúc cho các chu kỳ sau.'
        });
      }

      this.worldState = candidateState;
      this.messageLog.push(...cycleMessages);
      if (this.messageLog.length > 300) {
        this.messageLog = this.messageLog.slice(-300);
      }
    }

    /* Xuất kết quả theo đúng chuẩn Simulation Inquiry (Phần XIII) */
    const inquiryOutput = buildSimulationInquiryOutput({
      worldId: this.worldState.world_id,
      simulationTime: candidateState.timestamp,
      subject: scenario?.prompt || this.worldState.name,
      currentState: {
        timestamp: candidateState.timestamp,
        structure: finalValidation?.structureUsed?.name || candidateState.stateStructureId,
        economy: candidateState.economy,
        politics: candidateState.politics,
        society: candidateState.society,
        military: candidateState.military,
        tensions: candidateState.tensionSnapshot
      },
      historicalDevelopment: candidateState.eventHistory.slice(-5).map(e => `${e.timestamp}: ${e.outcomes[0] || e.actions[0] || e.event_id}`),
      causalExplanation: [
        ...finalResolved.layers.material_conditions.map(x => `[Vật chất] ${x.text}`),
        ...finalResolved.layers.decisions.map(x => `[Quyết định] ${x.text}`),
        ...finalResolved.layers.execution_capacity.map(x => `[Thực thi] ${x.text}`),
        ...finalResolved.layers.actual_outcomes.map(x => `[Kết quả] ${x.text}`)
      ],
      possibleOutcomes: finalResolved.conflictNotes.map(c => c.resolution || c.detail),
      uncertainties: finalResolved.uncertainties,
      conflictResolution: finalResolved.conflictNotes,
      simulationStatus: finalValidation?.valid ? 'active' : 'constrained_commit'
    });

    return {
      committed: commit,
      roundsUsed: round,
      startTime,
      endTime: candidateState.timestamp,
      proposals: finalProposals,
      messages: cycleMessages,
      resolved: finalResolved,
      validation: finalValidation,
      eventRecord,
      inquiryOutput,
      worldState: this.worldState
    };
  }
}

export { AGENT_ROLES };