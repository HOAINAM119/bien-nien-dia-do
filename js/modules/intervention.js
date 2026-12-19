/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — MODULES: INTERVENTION.JS (CHẶNG 4C.2)
   Bảng Can Thiệp Nhân Quả 3 chế độ + Khung 4 Tầng + Hội đồng 6 Tác nhân Phân hệ
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
import {
  buildAntiDriftPromptPack,
  recordCanonFromAIResult
} from '../core/memory-compressor.js';
import {
  AGENT_META,
  recordAgentModifier,
  evaluateSixAgents
} from '../core/six-agents.js';
import { getPhaseForYear } from './timeline.js';
import { updateBranchIndicatorUI } from './branches.js';
import {
  AI_MODES,
  AI_PROVIDERS,
  getAISettings,
  saveAISettings,
  clearAllAPIKeys,
  hasActiveProviderKey,
  buildBridgePackage,
  parseBridgeResponse,
  runDirectAISimulation
} from '../ai/ai-gateway.js';

const FALLBACK_STATS_CFG = {
  panelTitle: 'Hiện trạng Đại Nam',
  labels: {
    economy: 'Ngân khố & Vật lực',
    stability: 'Ổn định Nội trị',
    logistics: 'Hậu cần & Hàng hải'
  }
};

const LAYER_SHORT_NAMES = {
  1: 'Tầng 1 • Tự nhiên/Môi trường',
  2: 'Tầng 2 • Xã hội/Tâm thức',
  3: 'Tầng 3 • Thể chế/Cliodynamics',
  4: 'Tầng 4 • Mạng lưới Nhân quả'
};

const AGENT_META_MAP = Object.fromEntries(AGENT_META.map(a => [a.id, a]));

let isRunningRequest = false;
let focusedAuditEffectId = null;

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);
const fmtSigned = (n) => (n > 0 ? `+${n}` : `${n}`);

export function initIntervention() {
  injectIntervention4LayerStyles();
  injectAIModeToolbar();
  injectAuditTriggers();
  mountAIModals();
  refreshAIModeUI();

  store.on('branch:loaded', () => {
    renderChatHistory();
    refreshAIModeUI();
  });

  const inputEl = document.getElementById('intervention-input');
  if (inputEl) {
    inputEl.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key === 'Enter') runIntervention();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeMemoryContextModal();
    closeAISettingsModal();
    closeAIJsonImportModal();
    closeAuditTrailModal();
  });
}

function injectIntervention4LayerStyles() {
  if (document.getElementById('intervention-4layer-styles')) return;
  const style = document.createElement('style');
  style.id = 'intervention-4layer-styles';
  style.textContent = `
    .layer-fb-box {
      margin-top: 8px; padding: 7px 9px; border-radius: 6px;
      background: rgba(154, 119, 56, 0.08); border: 1px solid rgba(154, 119, 56, 0.3);
      font-size: 11.5px; line-height: 1.45;
    }
    .layer-fb-item { margin-bottom: 4px; }
    .layer-fb-item:last-child { margin-bottom: 0; }
    .layer-pill {
      display: inline-block; font-size: 10px; font-weight: 700; padding: 1px 6px;
      border-radius: 4px; margin-right: 4px; background: var(--bg-panel, #F3ECDC);
      border: 1px solid var(--gold-border, #C5AF82); color: var(--ink-dark, #2B2118);
    }
    .layer-pill.l1 { border-color: #4E6B52; color: #36523A; }
    .layer-pill.l2 { border-color: #6B3A5C; color: #5B2E4E; }
    .layer-pill.l3 { border-color: #9A7738; color: #755823; }
    .layer-pill.l4 { border-color: #2A4D69; color: #203D54; }
    .agent-council-box {
      margin-top: 8px; padding: 7px 9px; border-radius: 6px;
      background: rgba(42, 77, 105, 0.06); border: 1px solid rgba(42, 77, 105, 0.28);
      font-size: 11.5px; line-height: 1.42;
    }
    .agent-council-head {
      font-weight: 700; font-size: 11px; color: var(--prussian, #2A4D69);
      margin-bottom: 5px; display: flex; justify-content: space-between; align-items: center;
    }
    .agent-council-chips {
      display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 5px;
    }
    .agent-delta-chip {
      font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 4px;
      background: #FFFDF7; border: 1px solid var(--gold-border, #C5AF82);
    }
    .agent-delta-chip.pos { color: #265E38; border-color: #6CA37C; }
    .agent-delta-chip.neg { color: #8F2D24; border-color: #C97A73; }
    .agent-rep-line { margin-top: 3px; font-size: 11px; color: #3A2E22; }
    .cited-src-row { margin-top: 5px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: 10.5px; }
    .cited-src-chip {
      background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 4px; padding: 1px 5px; font-family: monospace; color: var(--prussian, #2A4D69);
    }
    .mem-section {
      background: var(--bg-panel, #F3ECDC); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 8px; padding: 10px 12px; margin-bottom: 10px;
    }
    .mem-section-head {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      font-weight: 700; font-size: 12.5px; color: var(--ink-dark, #2B2118); margin-bottom: 7px;
    }
    .mem-row {
      background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 6px; padding: 7px 9px; margin-bottom: 6px; font-size: 12px;
      display: flex; justify-content: space-between; gap: 8px; align-items: flex-start;
    }
    .mem-row:last-child { margin-bottom: 0; }
    .mem-src-check { font-size: 11px; color: var(--crimson, #8F2D24); margin-top: 3px; }
    .mem-add-grid { display: grid; grid-template-columns: 90px 135px 1fr; gap: 6px; margin-top: 8px; }
    .mem-agent-grid {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
    }
    .mem-agent-card {
      background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 6px; padding: 6px 8px; font-size: 11.5px;
    }
  `;
  document.head.appendChild(style);
}

/* ---------------- DỰNG THANH 3 CHẾ ĐỘ AI & NÚT TRUY VẾT ---------------- */
function injectAIModeToolbar() {
  const chatHeader = document.querySelector('#chat-panel .chat-header');
  if (!chatHeader || document.getElementById('ai-mode-bar')) return;

  const bar = document.createElement('div');
  bar.id = 'ai-mode-bar';
  bar.className = 'ai-mode-bar';
  bar.innerHTML = `
    <div class="ai-mode-pills" role="group" aria-label="Chế độ động cơ phân tích">
      <button type="button" class="ai-mode-pill" data-ai-mode="local" onclick="setQuickAIMode('local')" title="Phân tích nhanh không cần mạng">Cục bộ</button>
      <button type="button" class="ai-mode-pill" data-ai-mode="bridge" onclick="setQuickAIMode('bridge')" title="Sao chép gói 4 tầng + 6 Tác nhân & dán JSON từ Gemini/Claude">Cầu nối JSON</button>
      <button type="button" class="ai-mode-pill" data-ai-mode="api" onclick="setQuickAIMode('api')" title="Gọi trực tiếp API AI">API trực tiếp</button>
    </div>
    <div class="ai-mode-tools">
      <button type="button" class="mini-btn" onclick="openMemoryContextModal()" title="Xem Ký ức 3 tầng, Hội đồng 6 Tác nhân & Phiếu nguồn 4 tầng sẽ nạp">🧠 4 Tầng</button>
      <button type="button" class="mini-btn" onclick="openAIJsonImportModal()" title="Dán kết quả JSON từ AI vào nhánh hiện tại">📥 Nhập JSON</button>
      <button type="button" class="mini-btn" id="btn-ai-settings" onclick="openAISettingsModal()" title="Cấu hình nhà cung cấp & API Key cục bộ">⚙ API</button>
    </div>
    <div class="ai-mode-status" id="ai-mode-status">Động cơ: Cục bộ (4 Tầng + 6 Tác nhân)</div>
  `;
  chatHeader.insertAdjacentElement('afterend', bar);
}

function injectAuditTriggers() {
  const titleRight = document.querySelector('.stats-title-right');
  if (titleRight && !document.getElementById('btn-open-audit-trail')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-open-audit-trail';
    btn.className = 'stats-edit-btn';
    btn.title = 'Mở Sổ Truy Vết Chỉ Số & Hội Đồng 6 Tác Nhân';
    btn.textContent = '🔍';
    btn.onclick = () => openAuditTrailModal();
    titleRight.insertBefore(btn, titleRight.firstChild);
  }

  ['delta-economy', 'delta-stability', 'delta-logistics'].forEach(id => {
    const el = document.getElementById(id);
    if (!el || el.dataset.auditBound) return;
    el.dataset.auditBound = '1';
    el.title = 'Nhấn để xem Sổ truy vết nguyên nhân biến thiên chỉ số';
    el.addEventListener('click', () => openAuditTrailModal());
  });
}

function refreshAIModeUI() {
  const settings = getAISettings();
  const br = getActiveBranch();
  const canonCount = br?.canonLedger?.length || 0;

  document.querySelectorAll('.ai-mode-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.aiMode === settings.mode);
  });

  const statusEl = document.getElementById('ai-mode-status');
  const runBtn = document.querySelector('#chat-panel .chat-actions .btn-primary');
  const providerMeta = AI_PROVIDERS[settings.provider];

  if (statusEl) {
    const canonSuffix = canonCount > 0 ? ` • ${canonCount} mốc phân kỳ` : '';
    if (settings.mode === 'local') {
      statusEl.textContent = `Cục bộ: 4 Tầng + Hội đồng 6 Tác nhân${canonSuffix}`;
      statusEl.classList.remove('warn');
    } else if (settings.mode === 'bridge') {
      statusEl.textContent = `Cầu nối JSON 1.5.1 (6 Tác nhân + 4 Tầng${canonSuffix})`;
      statusEl.classList.remove('warn');
    } else {
      const ready = hasActiveProviderKey(settings);
      const modelName = settings.providers[settings.provider]?.model || '';
      statusEl.textContent = ready
        ? `API trực tiếp: ${providerMeta?.label || settings.provider} (${modelName}) • 6 Tác nhân${canonSuffix}`
        : `API trực tiếp: Chưa có khóa ${providerMeta?.label || ''} — bấm "⚙ API" để nhập`;
      statusEl.classList.toggle('warn', !ready);
    }
  }

  if (runBtn && !isRunningRequest) {
    if (settings.mode === 'api') runBtn.textContent = 'Gửi API Phân Tích';
    else if (settings.mode === 'bridge') runBtn.textContent = 'Tạo Gói Cầu Nối';
    else runBtn.textContent = 'Chạy Mô Phỏng';
  }
}

export function setQuickAIMode(mode) {
  const next = saveAISettings({ mode });
  refreshAIModeUI();
  if (mode === 'api' && !hasActiveProviderKey(next)) {
    openAISettingsModal();
  } else {
    toast(`Đã chuyển Bảng Can Thiệp sang chế độ: ${AI_MODES[next.mode]?.label || mode}.`);
  }
}

/* ---------------- LỊCH SỬ HỘI THOẠI ---------------- */
export function renderChatHistory() {
  const br = getActiveBranch();
  const box = document.getElementById('chat-messages');
  if (!br || !box) return;

  box.innerHTML = '';
  (br.chatHistory || []).forEach(msg => {
    const div = document.createElement('div');
    div.className = `msg ${msg.role}`;
    if (msg.isHtml) {
      div.innerHTML = (msg.title ? `<div class="msg-title">${msg.title}</div>` : '') + msg.content;
    } else {
      div.innerHTML = (msg.title ? `<div class="msg-title" style="color:var(--prussian)">${escapeHtml(msg.title)}</div>` : '') + escapeHtml(msg.content);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

export function fillPrompt(text) {
  const input = document.getElementById('intervention-input');
  if (!input) return;
  input.value = text;
  input.focus();
}

/* ---------------- BỘ QUY TẮC CỤC BỘ (OFFLINE) + 4 TẦNG + 6 TÁC NHÂN ---------------- */
function makeLocalDiamondPolygon([lat, lng], dLat = 0.55, dLng = 0.65) {
  return [
    [+(lat + dLat).toFixed(4), +(lng - dLng * 0.35).toFixed(4)],
    [+(lat + dLat * 0.25).toFixed(4), +(lng + dLng).toFixed(4)],
    [+(lat - dLat).toFixed(4), +(lng + dLng * 0.3).toFixed(4)],
    [+(lat - dLat * 0.3).toFixed(4), +(lng - dLng).toFixed(4)]
  ];
}

function buildLocalPatches(scenarioType, coords, regionName, targetYear, analysis, eventId) {
  const [lat, lng] = coords;
  const hueCoords = [16.56, 107.63];
  const daNangCoords = [16.0544, 108.2022];
  const giaDinhCoords = [10.65, 106.55];
  const nearHue = Math.hypot(lat - hueCoords[0], lng - hueCoords[1]) < 0.45;
  const hubTarget = nearHue ? daNangCoords : hueCoords;

  if (scenarioType === 'tech') {
    return [
      {
        id: generateId('patch'),
        kind: 'marker',
        name: `Căn cứ khí tài ${regionName}`,
        iconLabel: '⚓',
        yearStart: targetYear,
        yearEnd: targetYear + 25,
        coords,
        color: '#2A4D69',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Tuyến tuần duyên cơ động (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 25,
        coords: [coords, [+(lat + 0.1).toFixed(4), +(lng + 0.85).toFixed(4)], hubTarget],
        color: '#2A4D69',
        dashArray: '8 5',
        source: 'intervention',
        reason: 'Tăng cường cơ động phòng thủ duyên hải và liên lạc với Kinh kỳ.',
        eventId
      }
    ];
  }

  if (scenarioType === 'war') {
    return [
      {
        id: generateId('patch'),
        kind: 'blockade',
        name: `Vành đai phong tỏa ${regionName}`,
        iconLabel: '⚔',
        yearStart: targetYear,
        yearEnd: targetYear + 8,
        coords,
        radius: 76000,
        color: '#8F2D24',
        dashArray: '7 5',
        source: 'intervention',
        reason: analysis.reality,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Hành lang tiếp vận khẩn cấp (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 8,
        coords: [coords, [+(lat + (hubTarget[0] - lat) * 0.5).toFixed(4), +(Math.min(lng, hubTarget[1]) - 0.55).toFixed(4)], hubTarget],
        color: '#8F2D24',
        dashArray: '5 5',
        source: 'intervention',
        reason: 'Tuyến vận lương đường bộ ứng phó nguy cơ cắt đứt đường biển.',
        eventId
      }
    ];
  }

  if (scenarioType === 'port') {
    return [
      {
        id: generateId('patch'),
        kind: 'marker',
        name: `Thương cảng mở cửa ${regionName}`,
        iconLabel: '⛵',
        yearStart: targetYear,
        yearEnd: targetYear + 30,
        coords,
        color: '#2D6A4F',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Hải trình ngoại thương ${regionName}`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 30,
        coords: [coords, [+(lat - 0.15).toFixed(4), +(lng + 1.35).toFixed(4)], [+(lat - 0.55).toFixed(4), +(lng + 2.75).toFixed(4)]],
        color: '#2D6A4F',
        dashArray: '9 5',
        source: 'intervention',
        reason: 'Kết nối thương thuyền quốc tế và xưởng đóng tàu thí điểm.',
        eventId
      }
    ];
  }

  if (scenarioType === 'disaster') {
    const isNearSouth = Math.hypot(lat - giaDinhCoords[0], lng - giaDinhCoords[1]) < 1.2;
    const reliefFrom = isNearSouth ? hueCoords : giaDinhCoords;
    return [
      {
        id: generateId('patch'),
        kind: 'zone',
        name: `Vùng thiên tai ${regionName}`,
        iconLabel: '◈',
        yearStart: targetYear,
        yearEnd: targetYear + 4,
        coords: makeLocalDiamondPolygon(coords, 0.58, 0.68),
        color: '#B5651D',
        fillOpacity: 0.25,
        dashArray: '5 4',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Tuyến điều chuyển lúa gạo cứu tế (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 4,
        coords: [reliefFrom, [15.5, 109.2], coords],
        color: '#9A7738',
        dashArray: '6 5',
        source: 'intervention',
        reason: analysis.reality,
        eventId
      }
    ];
  }

  return [
    {
      id: generateId('patch'),
      kind: 'zone',
      name: `Vùng thí điểm cải cách ${regionName}`,
      iconLabel: '✦',
      yearStart: targetYear,
      yearEnd: targetYear + 15,
      coords,
      radius: 56000,
      color: '#9A7738',
      fillOpacity: 0.18,
      source: 'intervention',
      reason: analysis.longTerm,
      eventId
    }
  ];
}

function evaluateLocalIntervention(rawText, targetYear, antiDriftPack = null) {
  const lower = rawText.toLowerCase();
  let coords = [16.4637, 107.5909];
  let regionName = 'Kinh Kỳ - Trung Bộ';

  if (lower.includes('thuận an') || lower.includes('phú xuân') || lower.includes('huế')) {
    coords = [16.56, 107.63];
    regionName = 'Cửa biển Thuận An - Kinh đô Phú Xuân';
  } else if (lower.includes('bắc') || lower.includes('hà nội') || lower.includes('thăng long') || lower.includes('sông hồng') || lower.includes('cổ loa')) {
    coords = [20.75, 106.05];
    regionName = 'Đồng bằng Bắc Bộ';
  } else if (lower.includes('đà nẵng') || lower.includes('hội an') || lower.includes('quy nhơn')) {
    coords = [16.0544, 108.2022];
    regionName = 'Duyên hải Trung Bộ';
  } else if (lower.includes('nam') || lower.includes('gia định') || lower.includes('sài gòn') || lower.includes('cửu long')) {
    coords = [10.65, 106.55];
    regionName = 'Gia Định & Nam Bộ';
  }

  const matchedCards = antiDriftPack?.sources?.cards || [];
  const citedSources = matchedCards.slice(0, 4).map(c => c.id);
  const citationSummary = matchedCards.length > 0
    ? `Đối chiếu cục bộ: ${matchedCards.slice(0, 3).map(c => `[${c.id}] ${c.title}`).join('; ')}`
    : 'Mô hình 6 Tác nhân & 4 Tầng cục bộ Biên Niên Địa Đồ 1.5.1';

  let scenarioType = 'general';
  let analysis;
  let layerFeedback = [];
  let agentReports = [];

  if (lower.includes('tặng') || lower.includes('viện trợ') || lower.includes('súng') || lower.includes('vũ khí') || lower.includes('hơi nước') || lower.includes('công nghệ')) {
    scenarioType = 'tech';
    analysis = {
      title: `Tiếp nhận Khí tài & Hiện đại hóa Quân sự (${formatYear(targetYear)})`,
      reality: 'Sở hữu đột biến khí tài nhưng vấp phải nút thắt vật chất: thiếu nguồn nhiên liệu/than đá, xưởng sửa chữa, đạn dược chuẩn hóa và đội ngũ thợ máy vận hành.',
      shortTerm: 'Năng lực phòng thủ duyên hải tăng vọt; ngân khố phát sinh chi phí bảo dưỡng định kỳ và đào tạo nhân lực kỹ thuật.',
      longTerm: 'Nếu lập xưởng cơ khí nội địa tự chủ phụ tùng sẽ tạo bước ngoặt tự cường; ngược lại sau 5–10 năm khí tài xuống cấp nhanh do đứt chuỗi linh kiện.',
      deltas: { economy: -4, stability: +4, logistics: +18 },
      impactText: 'Hậu cần & Hàng hải +18 • Ổn định nội trị +4 • Ngân khố -4',
      illustration: 'harbor',
      caption: 'Biên chế tàu và khí tài mới tại cửa biển',
      audit: {
        reason: 'Khí tài cơ giới nâng năng lực cơ động biển (+18) và uy tín phòng thủ (+4), nhưng chi phí bảo trì và nhập nhiên liệu bào mòn ngân khố (-4).',
        sourceType: 'Giả định tác giả',
        citation: citationSummary,
        confidence: 0.70
      }
    };
    layerFeedback = [
      { layer: 1, change: 'Phụ thuộc mỏ than, gỗ đóng tàu và luồng lạch cửa biển.', feedback: 'Giới hạn bán kính hoạt động của đội tàu.' },
      { layer: 2, change: 'Hình thành nhóm thợ rèn – thợ máy mới cạnh tâm thức dè dặt với kỹ thuật ngoại lai.', feedback: 'Đòi hỏi chính sách đãi ngộ thợ thủ công.' },
      { layer: 3, change: 'Tăng chi ngân khố bằng bạc nén để mua linh kiện/vũ khí.', feedback: 'Gây áp lực lên cân đối tài khóa ngắn hạn.' },
      { layer: 4, change: 'Rút ngắn thời gian cơ động giữa các nút cửa biển trọng yếu.', feedback: 'Giảm nguy cơ bị phong tỏa tuyến tào vận.' }
    ];
    agentReports = [
      { id: 'environment', delta: -1, assessment: 'Tăng khai thác gỗ đóng tàu và nhiên liệu than đá địa phương.', crossEffect: 'Giới hạn nguồn nguyên liệu tại chỗ' },
      { id: 'economy',     delta: -4, assessment: 'Chi phí bảo dưỡng và mua linh kiện tạo áp lực ngân khố.', crossEffect: 'Đòi hỏi mở rộng nguồn thu bạc' },
      { id: 'society',     delta: 1,  assessment: 'Phát sinh lớp thợ cơ khí mới tại các xưởng công.', crossEffect: 'Giảm phụ thuộc lao động phổ thông' },
      { id: 'culture',     delta: -1, assessment: 'Phe bảo thủ dè dặt trước kỹ thuật ngoại lai.', crossEffect: 'Tạo ma sát chậm trong phổ biến kỹ thuật' },
      { id: 'politics',    delta: 3,  assessment: 'Uy thế triều đình được củng cố tại các cửa biển trọng yếu.', crossEffect: 'Tăng năng lực điều phối phòng thủ' },
      { id: 'military',    delta: 12, assessment: 'Hỏa lực và năng lực cơ động duyên hải tăng mạnh.', crossEffect: 'Kéo chi phí duy trì lên Kinh tế' }
    ];
  } else if (lower.includes('tấn công') || lower.includes('chiến tranh') || lower.includes('phong tỏa') || lower.includes('xâm lược') || lower.includes('nổ súng') || lower.includes('pháp')) {
    scenarioType = 'war';
    analysis = {
      title: `Khủng hoảng Quân sự & Phong tỏa Duyên hải (${formatYear(targetYear)})`,
      reality: 'Áp lực hỏa lực trực diện lên cửa biển kết hợp nguy cơ cắt đứt hành lang tiếp vận lúa gạo Bắc – Nam.',
      shortTerm: 'Triều đình buộc phải điều động quân tinh nhuệ về phòng thủ trọng điểm, ngân khố quân phí tăng đột biến.',
      longTerm: 'Nếu chiến sự kéo dài mà không khai thông tiếp vận hoặc cải tổ khí tài, áp lực sưu dịch sẽ làm rạn nứt nội trị.',
      deltas: { economy: -10, stability: -12, logistics: -16 },
      impactText: 'Hậu cần & Hàng hải -16 • Ổn định nội trị -12 • Ngân khố -10',
      illustration: 'crisis',
      caption: 'Sơ đồ phòng thủ cửa biển và tuyến tiếp vận khẩn cấp',
      audit: {
        reason: 'Phong tỏa cửa biển làm nghẽn tào vận (-16), dốc ngân khố quân phí (-10) và gây hoang mang dân sinh (-12).',
        sourceType: 'Địa lý / Thực chứng',
        citation: citationSummary,
        confidence: 0.78
      }
    };
    layerFeedback = [
      { layer: 1, change: 'Địa hình hẹp miền Trung và mùa gió cản trở tiếp viện đường bộ.', feedback: 'Tăng lệ thuộc vào kho lương dự trữ tại chỗ.' },
      { layer: 2, change: 'Binh dịch và tải lương gấp rút làm kiệt sức làng xã nông thôn.', feedback: 'Tăng nguy cơ đào ngũ và lưu dân.' },
      { layer: 3, change: 'Thâm hụt ngân khố chiến tranh mạnh theo chu kỳ áp lực tài khóa.', feedback: 'Thu hẹp nguồn lực bảo dưỡng đê điều & hạ tầng.' },
      { layer: 4, change: 'Đứt gãy nút thương cảng và độ trễ trạm dịch làm chậm điều binh.', feedback: 'Buộc chỉ huy địa phương tự quyết cục bộ.' }
    ];
    agentReports = [
      { id: 'environment', delta: -2, assessment: 'Chiến sự làm gián đoạn hộ đê và canh tác vùng ven biển.', crossEffect: 'Giảm sản lượng vụ tiếp theo' },
      { id: 'economy',     delta: -9, assessment: 'Quân phí đột biến và tắc nghẽn tào vận bào mòn ngân khố.', crossEffect: 'Thu hẹp ngân sách dân sinh' },
      { id: 'society',     delta: -8, assessment: 'Trưng binh và tải lương gấp rút làm kiệt sức nông thôn.', crossEffect: 'Gia tăng lưu dân và bất ổn' },
      { id: 'culture',     delta: -2, assessment: 'Tâm lý bất an lan rộng trước biến cố biên cương.', crossEffect: 'Thử thách tính chính danh triều đình' },
      { id: 'politics',    delta: -7, assessment: 'Độ trễ chỉ huy giữa trung ương và tiền tuyến gia tăng.', crossEffect: 'Dễ phát sinh chia rẽ chủ chiến – chủ hòa' },
      { id: 'military',    delta: -10, assessment: 'Tuyến tiếp vận biển bị uy hiếp, tổn hao binh lực.', crossEffect: 'Tăng áp lực lên kho lương địa phương' }
    ];
  } else if (lower.includes('cảng') || lower.includes('thương') || lower.includes('tàu') || lower.includes('mở cửa')) {
    scenarioType = 'port';
    analysis = {
      title: `Thử nghiệm Mở Cảng & Ngoại Thương (${formatYear(targetYear)})`,
      reality: 'Hiệu quả thương cảng phụ thuộc vào khả năng nối với vùng sản xuất nội địa và lực cản từ phe bảo thủ lo ngại ngoại thương.',
      shortTerm: 'Lưu lượng thương thuyền tăng tại cửa biển mục tiêu; nguồn thu thương chính bằng bạc cải thiện dần.',
      longTerm: 'Mở rộng kênh tiếp nhận kỹ thuật và hàng hải, nhưng làm phân hóa lợi ích giữa tầng lớp thương nhân đô thị với quan lại truyền thống.',
      deltas: { economy: +8, stability: -6, logistics: +15 },
      impactText: 'Hậu cần & Hàng hải +15 • Ngân khố +8 • Ổn định nội trị -6',
      illustration: 'harbor',
      caption: 'Ký họa thương cảng và hải trình ngoại thương thí điểm',
      audit: {
        reason: 'Thuế thương cảng tăng thu (+8) và mở rộng mạng lưới hàng hải (+15), nhưng tạo xung đột lợi ích phe phái trong triều (-6).',
        sourceType: 'Giả định tác giả',
        citation: citationSummary,
        confidence: 0.72
      }
    };
    layerFeedback = [
      { layer: 1, change: 'Luồng lạch cửa biển và chế độ gió mùa chi phối nhịp cập bến.', feedback: 'Thương mại bùng phát theo mùa gió rõ rệt.' },
      { layer: 2, change: 'Tầng lớp thương nhân, thợ cảng năng động lên nhưng gây tâm lý lo ngại ở nông thôn truyền thống.', feedback: 'Tăng ma sát văn hóa giữa cảng thị và nội địa.' },
      { layer: 3, change: 'Bổ sung nguồn bạc ngoại thương giảm áp lực đúc tiền kém chất lượng.', feedback: 'Cải thiện năng lực mua sắm thiết bị kỹ thuật.' },
      { layer: 4, change: 'Nối trực tiếp thương cảng vào mạng lưới Biển Đông.', feedback: 'Tăng tốc truyền tin và giao thương xuyên vùng.' }
    ];
    agentReports = [
      { id: 'environment', delta: 0,  assessment: 'Nhịp cập bến vẫn chịu chi phối bởi gió mùa và sa bồi cửa sông.', crossEffect: 'Cần nạo vét luồng định kỳ' },
      { id: 'economy',     delta: 8,  assessment: 'Thuế thương chính bằng bạc cải thiện cán cân ngân khố.', crossEffect: 'Tạo dư địa tài khóa cho hạ tầng' },
      { id: 'society',     delta: 2,  assessment: 'Thị dân, thợ cảng và thương nhân mở rộng sinh kế.', crossEffect: 'Tăng chênh lệch cảng thị – nông thôn' },
      { id: 'culture',     delta: -3, assessment: 'Ma sát tâm thức giữa mở cửa giao thương và truyền thống trọng nông.', crossEffect: 'Làm chậm sự đồng thuận cải cách' },
      { id: 'politics',    delta: -3, assessment: 'Tranh luận gay gắt giữa phe cải cách và bảo thủ trong triều.', crossEffect: 'Đòi hỏi cơ chế kiểm soát thương cảng chặt' },
      { id: 'military',    delta: 6,  assessment: 'Tiếp cận dễ hơn với hàng hải, bản đồ biển và vật tư chiến lược.', crossEffect: 'Cần phòng bị an ninh cửa biển' }
    ];
  } else if (lower.includes('hạn hán') || lower.includes('vỡ đê') || lower.includes('thiên tai') || lower.includes('lũ') || lower.includes('mất mùa')) {
    scenarioType = 'disaster';
    analysis = {
      title: `Khủng hoảng Thiên tai & Lương thực (${formatYear(targetYear)})`,
      reality: 'Vận chuyển cứu tế Bắc – Nam phụ thuộc mùa gió gây độ trễ lớn; mất mùa làm hụt ngay nguồn thuế điền thổ.',
      shortTerm: 'Triều đình buộc phải mở kho phát chẩn và miễn giảm thuế tại vùng thiệt hại.',
      longTerm: 'Nếu không sớm tu bổ đê điều và hồi phục sản xuất, dòng lưu dân sẽ lan rộng trong 2–4 năm tiếp theo.',
      deltas: { economy: -12, stability: -11, logistics: -5 },
      impactText: 'Ngân khố -12 • Ổn định xã hội -11 • Hậu cần -5',
      illustration: 'crisis',
      caption: 'Sơ đồ vùng thiên tai & tuyến điều chuyển lúa gạo cứu tế',
      audit: {
        reason: 'Mất mùa diện rộng và chi phí cứu tế làm cạn kho (-12), bất ổn nông thôn (-11) và quá tải tuyến vận lương (-5).',
        sourceType: 'Địa lý / Thực chứng',
        citation: citationSummary,
        confidence: 0.80
      }
    };
    layerFeedback = [
      { layer: 1, change: 'Ngập lụt/hạn hán phá vỡ cân bằng canh tác châu thổ.', feedback: 'Sụt sản lượng lương thực ít nhất 1–2 vụ.' },
      { layer: 2, change: 'Nông dân bỏ làng thành lưu dân; tâm thức bất an trước thiên tai.', feedback: 'Giảm lòng tin vào quan lại địa phương.' },
      { layer: 3, change: 'Hụt thu thuế điền thổ đồng thời tăng chi phát chẩn và hộ đê.', feedback: 'Đẩy ngân khố vào vùng thâm hụt.' },
      { layer: 4, change: 'Tuyến vận tải lúa gạo cứu tế bị dồn ứ tại các cửa biển.', feedback: 'Lan truyền biến động giá gạo sang các trấn lân cận.' }
    ];
    agentReports = [
      { id: 'environment', delta: -12, assessment: 'Thiên tai phá vỡ đê điều và mùa vụ trọng điểm.', crossEffect: 'Đánh thẳng vào Kinh tế & Xã hội' },
      { id: 'economy',     delta: -10, assessment: 'Hụt thu thuế điền thổ đồng thời tăng mạnh chi phát chẩn.', crossEffect: 'Cạn kho dự trữ lương thực' },
      { id: 'society',     delta: -9,  assessment: 'Nông dân thiếu đói, nguy cơ lưu dân tăng vọt.', crossEffect: 'Gây áp lực trực diện lên trị an' },
      { id: 'culture',     delta: -3,  assessment: 'Tâm thức thiên tai – thiên mệnh làm suy giảm lòng tin.', crossEffect: 'Đòi hỏi nghi lễ & cứu tế kịp thời' },
      { id: 'politics',    delta: -5,  assessment: 'Quan lại địa phương chịu áp lực ứng cứu khẩn cấp.', crossEffect: 'Tăng nguy cơ bất mãn cơ sở' },
      { id: 'military',    delta: -4,  assessment: 'Tuyến tào vận phải dồn cho cứu tế, giảm dự trữ quân lương.', crossEffect: 'Thu hẹp khả năng điều binh xa' }
    ];
  } else {
    analysis = {
      title: `Biến cố Can thiệp tại ${regionName} (${formatYear(targetYear)})`,
      reality: 'Mọi cải cách chính sách đều gặp sức ì tự trị làng xã, giới hạn nhân lực hành chính và chi phí hậu cần trong 2–3 năm đầu.',
      shortTerm: `Khu vực ${regionName} ghi nhận dịch chuyển nguồn lực rõ rệt từ trung ương.`,
      longTerm: 'Tạo tiền lệ cải cách cục bộ, làm thay đổi tương quan phát triển giữa vùng thí điểm với phần còn lại.',
      deltas: { economy: +4, stability: -3, logistics: +6 },
      impactText: 'Kinh tế +4 • Hậu cần +6 • Ma sát chuyển đổi -3',
      illustration: 'mapScroll',
      caption: `Bản đồ ghi nhận biến chuyển mới tại ${regionName}`,
      audit: {
        reason: 'Nguồn lực tập trung cải thiện vùng thí điểm (+4 kinh tế, +6 hậu cần) nhưng tạo ma sát hành chính ban đầu (-3 nội trị).',
        sourceType: 'Giả định tác giả',
        citation: citationSummary,
        confidence: 0.64
      }
    };
    layerFeedback = [
      { layer: 1, change: 'Chịu giới hạn điều kiện tự nhiên và khoảng cách địa lý tại địa bàn.', feedback: 'Quyết định tốc độ triển khai thực tế.' },
      { layer: 2, change: 'Tính tự trị làng xã tạo độ trễ tiếp nhận chính sách mới.', feedback: 'Cần thời gian thuyết phục hoặc điều chỉnh cục bộ.' },
      { layer: 3, change: 'Tái phân bổ nguồn lực ngân khố sang khu vực thí điểm.', feedback: 'Tạo tiền lệ cải cách thể chế cho các năm sau.' },
      { layer: 4, change: 'Kết nối chặt hơn giữa địa bàn thí điểm với trung tâm quyền lực.', feedback: 'Lan tỏa hiệu ứng sang các nút giao thông lân cận.' }
    ];
    agentReports = [
      { id: 'environment', delta: 0,  assessment: 'Tác động tự nhiên duy trì trong giới hạn địa bàn thí điểm.', crossEffect: 'Phụ thuộc điều kiện mùa vụ địa phương' },
      { id: 'economy',     delta: 4,  assessment: 'Tập trung nguồn lực tạo cú hích kinh tế cục bộ.', crossEffect: 'Cần theo dõi hiệu quả thu ngân sách' },
      { id: 'society',     delta: -1, assessment: 'Thay đổi hành chính tạo ma sát ngắn hạn với nếp cũ.', crossEffect: 'Cần điều tiết sưu dịch hợp lý' },
      { id: 'culture',     delta: -1, assessment: 'Làng xã tiếp nhận thận trọng các quy định mới.', crossEffect: 'Tạo độ trễ thực thi tự nhiên' },
      { id: 'politics',    delta: 2,  assessment: 'Trung ương thử nghiệm cơ chế điều hành mới tại địa bàn.', crossEffect: 'Làm tiền lệ nhân rộng nếu thành công' },
      { id: 'military',    delta: 3,  assessment: 'Cải thiện kết nối hậu cần và liên lạc vùng trọng điểm.', crossEffect: 'Hỗ trợ ổn định khu vực' }
    ];
  }

  const agentDeltas = {};
  agentReports.forEach(r => { agentDeltas[r.id] = r.delta; });

  const eventId = generateId('alt');
  const mapPatches = buildLocalPatches(scenarioType, coords, regionName, targetYear, analysis, eventId);

  return {
    schemaVersion: '1.5.1',
    event: {
      year: targetYear,
      title: analysis.title,
      region: regionName,
      category: 'Phản thực',
      coords,
      illustration: analysis.illustration,
      caption: analysis.caption,
      summary: analysis.longTerm,
      impact: analysis.impactText
    },
    analysis: {
      reality: analysis.reality,
      shortTerm: analysis.shortTerm,
      longTerm: analysis.longTerm
    },
    agentReports,
    agentDeltas,
    layerFeedback,
    canonUpdates: [{
      year: targetYear,
      layer: scenarioType === 'disaster' ? 1 : (scenarioType === 'port' ? 4 : 3),
      fact: analysis.title,
      effect: analysis.impactText
    }],
    citedSources,
    deltas: analysis.deltas,
    audit: analysis.audit,
    mapPatches,
    article: null
  };
}

function renderLayerFeedbackHtml(layerFeedback = [], citedSources = []) {
  const fbList = Array.isArray(layerFeedback) ? layerFeedback : [];
  const srcList = Array.isArray(citedSources) ? citedSources : [];
  if (fbList.length === 0 && srcList.length === 0) return '';

  const fbItems = fbList.map(fb => {
    const lNum = [1, 2, 3, 4].includes(Number(fb.layer)) ? Number(fb.layer) : 4;
    const lbl = LAYER_SHORT_NAMES[lNum] || `Tầng ${lNum}`;
    const arrow = fb.feedback ? ` <span style="color:var(--ink-muted);">→ ${escapeHtml(fb.feedback)}</span>` : '';
    return `<div class="layer-fb-item"><span class="layer-pill l${lNum}">${escapeHtml(lbl)}</span> ${escapeHtml(fb.change)}${arrow}</div>`;
  }).join('');

  const srcHtml = srcList.length > 0
    ? `<div class="cited-src-row"><strong>Nguồn đối chiếu:</strong> ${srcList.map(id => `<span class="cited-src-chip">${escapeHtml(id)}</span>`).join('')}</div>`
    : '';

  return `<div class="layer-fb-box">${fbItems}${srcHtml}</div>`;
}

function renderAgentReportsHtml(agentReports = [], appliedDeltas = null) {
  const reports = Array.isArray(agentReports) ? agentReports : [];
  const deltaMap = appliedDeltas && typeof appliedDeltas === 'object' ? appliedDeltas : {};
  const hasDeltas = Object.keys(deltaMap).length > 0;
  if (reports.length === 0 && !hasDeltas) return '';

  const chipsHtml = AGENT_META.map(meta => {
    const rep = reports.find(r => r.id === meta.id);
    const val = deltaMap[meta.id] ?? rep?.delta;
    if (val === undefined || val === null) return '';
    const cls = val > 0 ? 'pos' : (val < 0 ? 'neg' : '');
    return `<span class="agent-delta-chip ${cls}">${escapeHtml(meta.short)} ${fmtSigned(val)}</span>`;
  }).filter(Boolean).join('');

  const linesHtml = reports.slice(0, 6).map(r => {
    const meta = AGENT_META_MAP[r.id];
    const name = meta ? `${meta.short} (${meta.layer})` : r.id;
    const cross = r.crossEffect ? ` <span style="color:var(--ink-muted);">⇄ ${escapeHtml(r.crossEffect)}</span>` : '';
    return r.assessment
      ? `<div class="agent-rep-line"><strong>${escapeHtml(name)}:</strong> ${escapeHtml(r.assessment)}${cross}</div>`
      : '';
  }).filter(Boolean).join('');

  return `
    <div class="agent-council-box">
      <div class="agent-council-head">
        <span>◈ Hội đồng 6 Tác nhân (Code đã chốt biên độ ±18)</span>
      </div>
      ${chipsHtml ? `<div class="agent-council-chips">${chipsHtml}</div>` : ''}
      ${linesHtml}
    </div>
  `;
}

/* ---------------- GHI KẾT QUẢ CHUẨN HÓA VÀO NHÁNH, CANON & 6 TÁC NHÂN ---------------- */
async function commitSimulationResult(br, rawPromptText, normalized, sourceBadge = 'Cục bộ') {
  const {
    event,
    analysis,
    deltas,
    audit,
    mapPatches,
    article,
    agentReports = [],
    agentDeltas = {},
    layerFeedback = [],
    canonUpdates = [],
    citedSources = []
  } = normalized;

  const eventId = generateId('alt');
  const effectId = generateId('ef');
  let articleId = null;

  if (article && article.content) {
    articleId = generateId('art');
    await dbAPI.saveArticle({
      id: articleId,
      branchId: br.id,
      branchName: br.name,
      year: event.year,
      title: article.title || event.title,
      content: article.content,
      citation: article.citation || audit.citation,
      sourceType: article.sourceType || audit.sourceType,
      confidence: article.confidence ?? audit.confidence
    });
  }

  /* 1. Code chốt số liệu 6 Tác nhân vào branch.agentState.modifiers (chặn trần ±18) */
  const appliedAgentDeltas = recordAgentModifier(br, event.year, agentDeltas, event.title) || {};

  /* 2. Tự động ghi vòng phản hồi cấu trúc vào Sổ Phân kỳ Cứng */
  const addedCanon = recordCanonFromAIResult(
    br,
    {
      year: event.year,
      title: event.title,
      impact: event.impact,
      summary: event.summary,
      layerFeedback,
      canonUpdates
    },
    event.year
  );

  br.isCounterfactual = true;
  br.isAlt = true;
  updateBranchIndicatorUI();
  refreshAIModeUI();

  if (event.year > br.currentYear) {
    br.currentYear = event.year;
  }

  const patchCount = Array.isArray(mapPatches) ? mapPatches.length : 0;
  const agentHtml = renderAgentReportsHtml(agentReports, appliedAgentDeltas);
  const layerHtml = renderLayerFeedbackHtml(layerFeedback, citedSources);
  const canonNote = addedCanon.length > 0 ? ` • ghi <strong>+${addedCanon.length} mốc Sổ Phân kỳ</strong>` : '';

  const htmlReply = `
    <ul>
      <li><strong>Kiểm định thực tế (Lực cản):</strong> ${escapeHtml(analysis.reality)}</li>
      <li><strong>Ngắn hạn:</strong> ${escapeHtml(analysis.shortTerm)}</li>
      <li><strong>Trung & Dài hạn:</strong> ${escapeHtml(analysis.longTerm)}</li>
    </ul>
    ${agentHtml}
    ${layerHtml}
    <div style="font-size:11.5px; color: var(--prussian); margin-top:6px; line-height:1.45;">
      ✓ [${escapeHtml(sourceBadge)}] Đã lưu vào nhánh "<strong>${escapeHtml(br.name)}</strong>", chấm mốc <strong>★ ${escapeHtml(formatYear(event.year))}</strong>${patchCount > 0 ? `, tạo <strong>${patchCount} bản vá động</strong>` : ''}${articleId ? ', lưu <strong>bài phân tích sâu</strong>' : ''}${canonNote}.
      <br>
      <button type="button" class="mini-btn" style="margin-top:5px;" onclick="openAuditTrailModal('${escapeHtml(effectId)}')">
        🔍 Xem truy vết chỉ số (${escapeHtml(audit.sourceType)} • ${Math.round((audit.confidence || 0.7) * 100)}%)
      </button>
    </div>
  `;

  br.chatHistory.push({
    role: 'system',
    title: event.title,
    content: htmlReply,
    isHtml: true
  });

  br.altMapEffects.push({
    id: effectId,
    eventId,
    articleId,
    year: event.year,
    title: event.title,
    shortTerm: analysis.shortTerm,
    coords: event.coords,
    radius: 62000,
    deltas,
    agentReports,
    appliedAgentDeltas,
    audit,
    layerFeedback,
    citedSources
  });

  if (patchCount > 0) {
    if (!Array.isArray(br.mapPatches)) br.mapPatches = [];
    mapPatches.forEach(p => {
      br.mapPatches.push({ ...p, eventId });
    });
  }

  const promptPrefix = rawPromptText
    ? `<strong>Biến cố khởi phát:</strong> "${escapeHtml(rawPromptText)}"<br><br>`
    : '';

  br.chronicleEvents.push({
    id: eventId,
    articleId,
    year: event.year,
    region: event.region,
    category: event.category || 'Phản thực',
    title: event.title,
    coords: event.coords,
    illustration: event.illustration || 'mapScroll',
    imageData: null,
    caption: event.caption,
    summary: `${promptPrefix}<strong>Phân tích khách quan:</strong> ${escapeHtml(analysis.reality)} ${escapeHtml(event.summary)}`,
    summaryIsHtml: true,
    impact: event.impact,
    isAlt: true
  });

  renderChatHistory();
  store.emit('patches:changed');
  store.emit('chronicle:updated');
  store.emit('year:request', { year: br.currentYear, silent: true });
  store.emit('year:changed');
  store.emit('map:flyTo', { coords: event.coords, zoom: 7, duration: 1.0 });
  document.getElementById('chronicle-badge')?.classList.add('show');
  store.emit('branch:save');
}

/* ---------------- CHẠY MÔ PHỎNG THEO CHẾ ĐỘ ĐANG CHỌN ---------------- */
export async function runIntervention() {
  if (isRunningRequest) return;
  store.emit('timeline:stopPlay');

  const inputEl = document.getElementById('intervention-input');
  const rawText = inputEl?.value.trim();
  const br = getActiveBranch();
  if (!rawText || !br) return;

  const settings = getAISettings();
  const yearMatch = rawText.match(/\b(-?\d{2,4})\b/);
  const parsedYear = yearMatch ? parseInt(yearMatch[1], 10) : (br.currentYear + 2);
  const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parsedYear));

  if (settings.mode === 'bridge') {
    const pkg = await buildBridgePackage({
      branch: br,
      year: targetYear,
      phase: getPhaseForYear(br, targetYear),
      promptText: rawText,
      statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
    });
    const meta = pkg.antiDriftMeta;
    const metaNote = meta
      ? ` (6 Tác nhân, ${meta.sourceCount}/${meta.poolTotal} nguồn, ${meta.canonCount} mốc phân kỳ)`
      : '';
    try {
      await navigator.clipboard.writeText(pkg.combinedPrompt);
      toast(`Đã sao chép gói Hội đồng 6 Tác nhân${metaNote}! Dán sang Gemini/Claude rồi nhập JSON trả về.`);
    } catch (_) {
      toast('Không tự sao chép được — hãy bấm nút "Sao chép sang Gemini" bên cạnh.');
    }
    openAIJsonImportModal();
    return;
  }

  if (settings.mode === 'local') {
    br.chatHistory.push({
      role: 'user',
      title: 'Biến cố can thiệp của bạn',
      content: rawText,
      isHtml: false
    });
    inputEl.value = '';
    const antiDriftPack = await buildAntiDriftPromptPack({
      branch: br,
      year: targetYear,
      promptText: rawText
    });
    const localNormalized = evaluateLocalIntervention(rawText, targetYear, antiDriftPack);
    await commitSimulationResult(
      br,
      rawText,
      localNormalized,
      `Cục bộ • 6 Tác nhân • ${antiDriftPack.sources.stats.selectedCount} nguồn`
    );
    return;
  }

  if (!hasActiveProviderKey(settings)) {
    toast('Chưa có API Key cho nhà cung cấp đang chọn — hãy nhập khóa trước nhé.');
    openAISettingsModal();
    return;
  }

  br.chatHistory.push({
    role: 'user',
    title: 'Biến cố gửi tới AI trực tiếp',
    content: rawText,
    isHtml: false
  });
  inputEl.value = '';
  renderChatHistory();

  isRunningRequest = true;
  const runBtn = document.querySelector('#chat-panel .chat-actions .btn-primary');
  if (runBtn) {
    runBtn.disabled = true;
    runBtn.textContent = 'Đang phân tích...';
  }

  try {
    const response = await runDirectAISimulation(
      {
        branch: br,
        year: targetYear,
        phase: getPhaseForYear(br, targetYear),
        promptText: rawText,
        statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
      },
      { minYear: br.timelineRange.min, maxYear: br.timelineRange.max }
    );

    const srcCount = response.antiDriftMeta?.sourceCount;
    const badge = `${response.providerLabel} • ${response.model}${srcCount ? ` • ${srcCount} nguồn` : ''}`;
    await commitSimulationResult(br, rawText, response.result, badge);
    toast(`Đã hoàn tất phân tích Hội đồng 6 Tác nhân từ ${response.providerLabel}!`);
  } catch (err) {
    console.error('[Intervention] Lỗi gọi API AI:', err);
    br.chatHistory.push({
      role: 'system',
      title: 'Lỗi kết nối API AI',
      content: `<div style="color:var(--crimson);">${escapeHtml(err.message || 'Không thể kết nối tới máy chủ AI.')}</div>`,
      isHtml: true
    });
    renderChatHistory();
    store.emit('branch:save');
    toast(err.message || 'Lỗi khi gọi API AI.');
  } finally {
    isRunningRequest = false;
    if (runBtn) runBtn.disabled = false;
    refreshAIModeUI();
  }
}

export async function copyGeminiBridge() {
  const br = getActiveBranch();
  if (!br) return;
  const draft = document.getElementById('intervention-input')?.value.trim() || '';
  const yearMatch = draft.match(/\b(-?\d{2,4})\b/);
  const targetYear = yearMatch
    ? Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parseInt(yearMatch[1], 10)))
    : br.currentYear;

  const pkg = await buildBridgePackage({
    branch: br,
    year: targetYear,
    phase: getPhaseForYear(br, targetYear),
    promptText: draft,
    statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
  });

  const meta = pkg.antiDriftMeta;
  const metaNote = meta
    ? ` (6 Tác nhân, ${meta.sourceCount}/${meta.poolTotal} nguồn, ${meta.canonCount} mốc phân kỳ)`
    : '';

  navigator.clipboard.writeText(pkg.combinedPrompt).then(() => {
    toast(`Đã sao chép gói hợp đồng 1.5.1${metaNote} — dán sang Gemini/Claude/ChatGPT rồi bấm "📥 Nhập JSON".`);
  }).catch(() => {
    toast('Trình duyệt chặn tự sao chép. Hãy kiểm tra quyền Clipboard.');
  });
}

/* ---------------- 4 HỘP THOẠI AI, AUDIT & KÝ ỨC 4 TẦNG ---------------- */
function mountAIModals() {
  const root = document.getElementById('modals-root') || document.body;

  if (!document.getElementById('ai-settings-modal-backdrop')) {
    const m1 = document.createElement('div');
    m1.id = 'ai-settings-modal-backdrop';
    m1.className = 'modal-backdrop';
    m1.innerHTML = `
      <div class="modal-card ai-modal-card" role="dialog" aria-modal="true" aria-labelledby="ai-set-title">
        <div class="ai-modal-head">
          <h3 id="ai-set-title">Cấu Hình Động Cơ AI & Khóa API Cục Bộ</h3>
          <button type="button" class="ai-modal-close" onclick="closeAISettingsModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body">
          <div class="ai-security-note">
            Khóa API chỉ lưu trong <code>localStorage</code> của trình duyệt trên máy bạn — tuyệt đối không ghi vào tệp sao lưu <code>.json</code> khi xuất chia sẻ.
          </div>

          <label class="ai-field">
            <span>Chế độ vận hành Bảng Can Thiệp</span>
            <select id="ai-set-mode">
              <option value="local">Cục bộ (Offline — 4 Tầng + Hội đồng 6 Tác nhân)</option>
              <option value="bridge">Cầu nối JSON (Sao chép gói 6 Tác nhân sang Gemini/Claude & dán JSON về)</option>
              <option value="api">API trực tiếp (Gọi thẳng mô hình AI bằng API Key)</option>
            </select>
          </label>

          <label class="ai-field">
            <span>Nhà cung cấp API trực tiếp</span>
            <select id="ai-set-provider" onchange="onAIProviderSelectChange(this.value)">
              <option value="gemini">Google Gemini (gemini-2.5-flash)</option>
              <option value="claude">Anthropic Claude (claude-3-5-sonnet-latest)</option>
              <option value="openai">OpenAI / Tương thích OpenRouter, DeepSeek, Ollama</option>
            </select>
          </label>

          <label class="ai-field">
            <span>API Key (<strong id="ai-set-provider-lbl">Google Gemini</strong>)</span>
            <input type="password" id="ai-set-apikey" autocomplete="off" placeholder="AIzaSy..." />
          </label>

          <div class="ai-field-grid">
            <label class="ai-field">
              <span>Tên mô hình (Model)</span>
              <input type="text" id="ai-set-model" placeholder="gemini-2.5-flash" />
            </label>
            <label class="ai-field">
              <span>Endpoint URL</span>
              <input type="text" id="ai-set-endpoint" />
            </label>
          </div>

          <div class="ai-modal-actions">
            <button type="button" class="mini-btn danger" onclick="clearAISettingsKeys()">Xóa toàn bộ API Key</button>
            <div class="ai-modal-right">
              <button type="button" class="mini-btn" onclick="closeAISettingsModal()">Hủy</button>
              <button type="button" class="btn-primary" onclick="saveAISettingsFromModal()">Lưu cấu hình</button>
            </div>
          </div>
        </div>
      </div>
    `;
    m1.addEventListener('click', (e) => { if (e.target === m1) closeAISettingsModal(); });
    root.appendChild(m1);
  }

  if (!document.getElementById('ai-json-modal-backdrop')) {
    const m2 = document.createElement('div');
    m2.id = 'ai-json-modal-backdrop';
    m2.className = 'modal-backdrop';
    m2.innerHTML = `
      <div class="modal-card ai-modal-card ai-json-card" role="dialog" aria-modal="true" aria-labelledby="ai-json-title">
        <div class="ai-modal-head">
          <h3 id="ai-json-title">Nhập Phản Hồi JSON Từ AI (Hợp Đồng 6 Tác Nhân 1.5.1)</h3>
          <button type="button" class="ai-modal-close" onclick="closeAIJsonImportModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body">
          <p class="ai-hint">
            Dán toàn bộ đoạn JSON mà Gemini, Claude hoặc ChatGPT trả về (hỗ trợ tự tách khối <code>\`\`\`json ... \`\`\`</code> và tương thích ngược bản cũ).
            Code sẽ kiểm định biên độ <code>agentReports</code> (±18), cập nhật HUD 6 Tác nhân, ghi Sổ Phân kỳ Cứng và vẽ bản vá bản đồ.
          </p>
          <textarea id="ai-json-textarea" class="ai-json-textarea" placeholder='{"schemaVersion":"1.5.1","event":{...},"agentReports":{...},"layerFeedback":[...],"canonUpdates":[...],"citedSources":[...],"deltas":{...},"audit":{...}}'></textarea>
          <div class="ai-modal-actions">
            <button type="button" class="mini-btn" onclick="fillSampleAIJson()">Điền mẫu JSON 6 Tác nhân</button>
            <div class="ai-modal-right">
              <button type="button" class="mini-btn" onclick="closeAIJsonImportModal()">Hủy</button>
              <button type="button" class="btn-primary" onclick="applyAIJsonFromModal()">Kiểm định & Ghi vào nhánh</button>
            </div>
          </div>
        </div>
      </div>
    `;
    m2.addEventListener('click', (e) => { if (e.target === m2) closeAIJsonImportModal(); });
    root.appendChild(m2);
  }

  if (!document.getElementById('audit-trail-modal-backdrop')) {
    const m3 = document.createElement('div');
    m3.id = 'audit-trail-modal-backdrop';
    m3.className = 'modal-backdrop';
    m3.innerHTML = `
      <div class="modal-card ai-modal-card audit-card" role="dialog" aria-modal="true" aria-labelledby="audit-title">
        <div class="ai-modal-head">
          <div>
            <h3 id="audit-title">Sổ Truy Vết Chỉ Số & Hội Đồng 6 Tác Nhân</h3>
            <div class="audit-sub" id="audit-subtitle">Truy vết nguồn gốc từng biến thiên chỉ số trên nhánh hiện tại</div>
          </div>
          <button type="button" class="ai-modal-close" onclick="closeAuditTrailModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body audit-body" id="audit-trail-body"></div>
      </div>
    `;
    m3.addEventListener('click', (e) => { if (e.target === m3) closeAuditTrailModal(); });
    root.appendChild(m3);
  }

  if (!document.getElementById('memory-context-modal-backdrop')) {
    const m4 = document.createElement('div');
    m4.id = 'memory-context-modal-backdrop';
    m4.className = 'modal-backdrop';
    m4.innerHTML = `
      <div class="modal-card modal-wide" role="dialog" aria-modal="true" aria-labelledby="mem-ctx-title">
        <div class="modal-head">
          <h3 id="mem-ctx-title">Ký Ức 3 Tầng, Hội Đồng 6 Tác Nhân & Kho Nguồn</h3>
          <button type="button" class="panel-close" onclick="closeMemoryContextModal()">✕</button>
        </div>
        <div class="modal-body modal-scroll" id="memory-context-body"></div>
        <div class="modal-foot">
          <button type="button" class="btn-outline" onclick="copyGeminiBridge()">📋 Sao chép gói 6 Tác nhân</button>
          <button type="button" class="btn-primary" onclick="closeMemoryContextModal()">Đóng</button>
        </div>
      </div>
    `;
    m4.addEventListener('click', (e) => { if (e.target === m4) closeMemoryContextModal(); });
    root.appendChild(m4);
  }
}

/* --- Điều khiển Hộp thoại Giám Sát Ký Ức, 6 Tác nhân & Kho Nguồn --- */
export async function openMemoryContextModal() {
  document.getElementById('memory-context-modal-backdrop')?.classList.add('open');
  await renderMemoryContextModal();
}

export function closeMemoryContextModal() {
  document.getElementById('memory-context-modal-backdrop')?.classList.remove('open');
}

async function renderMemoryContextModal() {
  const br = getActiveBranch();
  const body = document.getElementById('memory-context-body');
  if (!br || !body) return;

  const draft = document.getElementById('intervention-input')?.value.trim() || '';
  const pack = await buildAntiDriftPromptPack({
    branch: br,
    year: br.currentYear,
    promptText: draft
  });

  const snap = pack.sixAgents || evaluateSixAgents(br, br.currentYear);
  const agentCardsHtml = snap
    ? AGENT_META.map(a => {
        const val = Math.round(snap.vector[a.id]);
        const d = snap.reports[a.id]?.delta || 0;
        const dStr = d > 0.2 ? `+${d}` : (d < -0.2 ? `${d}` : '0');
        return `
          <div class="mem-agent-card">
            <div style="display:flex;justify-content:space-between;font-weight:700;">
              <span>${escapeHtml(a.short)} (${a.layer})</span>
              <span style="color:${a.color}">${val}/100 (${dStr})</span>
            </div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(snap.reports[a.id]?.pressure || '')}</div>
          </div>
        `;
      }).join('')
    : '';

  const tensionsNote = snap?.tensions?.length
    ? `<div style="margin-top:6px;font-size:11px;color:var(--crimson,#8F2D24);">⚑ ${snap.tensions.map(t => `${escapeHtml(t.title)}`).join(' • ')}</div>`
    : `<div style="margin-top:6px;font-size:11px;color:#2E6B40;">✓ Không có cờ căng thẳng cấu trúc vượt ngưỡng.</div>`;

  const canonList = Array.isArray(br.canonLedger) ? br.canonLedger : [];
  const canonRows = canonList.length > 0
    ? canonList.map(item => `
        <div class="mem-row">
          <div>
            <strong>${escapeHtml(formatYear(item.year))}</strong>
            ${item.layer ? `<span class="layer-pill l${item.layer}">Tầng ${item.layer}</span>` : ''}
            <span>${escapeHtml(item.fact)}</span>
            ${item.effect ? `<div style="font-size:11px; color:var(--ink-muted); margin-top:2px;">↳ ${escapeHtml(item.effect)}</div>` : ''}
          </div>
          <button type="button" class="mini-btn danger" onclick="deleteCanonEntry('${escapeHtml(item.id)}')">Xóa</button>
        </div>
      `).join('')
    : '<div style="font-size:12px; color:var(--ink-muted);">Chưa có mốc bất biến nào trong Sổ Phân kỳ.</div>';

  const sourceRows = pack.sources.cards.map(c => {
    const aMeta = AGENT_META_MAP[c.agentId];
    return `
      <div class="mem-row">
        <div>
          <div>
            <span class="layer-pill l${c.layer}">${escapeHtml(LAYER_SHORT_NAMES[c.layer] || `Tầng ${c.layer}`)}</span>
            ${aMeta ? `<span class="layer-pill">${escapeHtml(aMeta.short)}</span>` : ''}
            <strong>${escapeHtml(c.title)}</strong>
            <span class="cited-src-chip">${escapeHtml(c.id)}</span>
          </div>
          <div style="font-size:11.5px; margin-top:3px;">${escapeHtml(c.excerpt)}</div>
          ${c.crossCheck ? `<div class="mem-src-check">⚑ Neo phản biện: ${escapeHtml(c.crossCheck)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  body.innerHTML = `
    <div class="mem-section">
      <div class="mem-section-head">
        <span>1. Trạng thái Hội đồng 6 Tác nhân đang bơm vào AI (${escapeHtml(formatYear(br.currentYear))})</span>
        <span style="font-size:11px; font-weight:500; color:var(--ink-muted);">${snap?.borderMetrics?.graphNodes || 0} nút địa lý • ${pack.memory.stats.customNameCount} địa danh riêng</span>
      </div>
      <div class="mem-agent-grid">${agentCardsHtml}</div>
      ${tensionsNote}
    </div>

    <div class="mem-section">
      <div class="mem-section-head">
        <span>2. Sổ Phân kỳ Cứng (Canon Ledger — ${canonList.length} mốc bất biến)</span>
        <span style="font-size:11px; font-weight:500; color:var(--ink-muted);">Tầng 1 chống AI trượt về lịch sử thật</span>
      </div>
      ${canonRows}
      <div class="mem-add-grid">
        <input type="number" id="canon-add-year" value="${br.currentYear}" placeholder="Năm" />
        <select id="canon-add-layer">
          <option value="1">Tầng 1 • Tự nhiên</option>
          <option value="2">Tầng 2 • Tâm thức</option>
          <option value="3" selected>Tầng 3 • Thể chế</option>
          <option value="4">Tầng 4 • Mạng lưới</option>
        </select>
        <input type="text" id="canon-add-fact" placeholder="Ghi sự thật bất biến mới (VD: Đã đào xong kênh mới nối cảng...)" />
      </div>
      <div style="display:flex; justify-content:flex-end; margin-top:6px;">
        <button type="button" class="mini-btn" onclick="addManualCanonEntry()">+ Ghi vào Sổ Phân kỳ</button>
      </div>
    </div>

    <div class="mem-section">
      <div class="mem-section-head">
        <span>3. Phiếu Nguồn Đối Chiếu (${pack.sources.stats.selectedCount}/${pack.sources.stats.poolTotal} phiếu • ${pack.sources.stats.coveredAgentCount}/6 phân hệ • ~${pack.sources.stats.approxWords} từ)</span>
        <span style="font-size:11px; font-weight:500; color:var(--ink-muted);">Mốc năm ${escapeHtml(formatYear(br.currentYear))}</span>
      </div>
      ${sourceRows || '<div style="font-size:12px; color:var(--ink-muted);">Không có phiếu nguồn khớp niên đại.</div>'}
    </div>

    <div class="mem-section">
      <div class="mem-section-head">
        <span>4. Nguyên văn Khối Ngữ cảnh gửi AI</span>
        <span style="font-size:11px; font-weight:500; color:var(--ink-muted);">Nén trung hạn: ${pack.memory.stats.compressedCount} • Gần: ${pack.memory.stats.recentCount}</span>
      </div>
      <details>
        <summary style="cursor:pointer; font-size:12px; color:var(--prussian); font-weight:600;">Xem nguyên văn gói ngữ cảnh 6 Tác nhân + 4 Tầng sẽ đính kèm</summary>
        <pre style="white-space:pre-wrap; font-size:11px; max-height:220px; overflow:auto; background:#FFFDF7; padding:8px; border-radius:6px; border:1px solid var(--gold-border,#C5AF82); margin-top:6px;">${escapeHtml(pack.fullContextBlock)}</pre>
      </details>
    </div>
  `;
}

export async function addManualCanonEntry() {
  const br = getActiveBranch();
  if (!br) return;
  const year = parseInt(document.getElementById('canon-add-year')?.value, 10);
  const layer = parseInt(document.getElementById('canon-add-layer')?.value, 10);
  const fact = document.getElementById('canon-add-fact')?.value.trim();
  if (!fact) {
    toast('Hãy nhập nội dung sự thật phân kỳ trước khi ghi.');
    return;
  }
  if (!Array.isArray(br.canonLedger)) br.canonLedger = [];
  br.canonLedger.push({
    id: generateId('canon'),
    year: Number.isNaN(year) ? br.currentYear : year,
    layer: [1, 2, 3, 4].includes(layer) ? layer : 3,
    fact,
    effect: 'Quy tắc cố định do người nghiên cứu khóa tay.',
    createdAt: new Date().toISOString()
  });
  store.emit('branch:save');
  refreshAIModeUI();
  await renderMemoryContextModal();
  toast('Đã ghi mốc mới vào Sổ Phân kỳ Cứng.');
}

export async function deleteCanonEntry(canonId) {
  const br = getActiveBranch();
  if (!br || !Array.isArray(br.canonLedger)) return;
  br.canonLedger = br.canonLedger.filter(c => c.id !== canonId);
  store.emit('branch:save');
  refreshAIModeUI();
  await renderMemoryContextModal();
  toast('Đã gỡ mốc khỏi Sổ Phân kỳ Cứng.');
}

/* --- Điều khiển Hộp thoại Cài đặt AI --- */
export function openAISettingsModal() {
  const settings = getAISettings();
  const modeSel = document.getElementById('ai-set-mode');
  const provSel = document.getElementById('ai-set-provider');
  if (modeSel) modeSel.value = settings.mode;
  if (provSel) provSel.value = settings.provider;
  onAIProviderSelectChange(settings.provider);
  document.getElementById('ai-settings-modal-backdrop')?.classList.add('open');
}

export function closeAISettingsModal() {
  document.getElementById('ai-settings-modal-backdrop')?.classList.remove('open');
}

export function onAIProviderSelectChange(providerId) {
  const settings = getAISettings();
  const meta = AI_PROVIDERS[providerId] || AI_PROVIDERS.gemini;
  const cfg = settings.providers[providerId] || meta;

  const lbl = document.getElementById('ai-set-provider-lbl');
  const keyInp = document.getElementById('ai-set-apikey');
  const modInp = document.getElementById('ai-set-model');
  const endInp = document.getElementById('ai-set-endpoint');

  if (lbl) lbl.textContent = meta.label;
  if (keyInp) {
    keyInp.value = cfg.apiKey || '';
    keyInp.placeholder = meta.keyPlaceholder || '';
  }
  if (modInp) modInp.value = cfg.model || meta.model;
  if (endInp) endInp.value = cfg.endpoint || meta.endpoint;
}

export function saveAISettingsFromModal() {
  const mode = document.getElementById('ai-set-mode')?.value || 'local';
  const provider = document.getElementById('ai-set-provider')?.value || 'gemini';
  const apiKey = document.getElementById('ai-set-apikey')?.value || '';
  const model = document.getElementById('ai-set-model')?.value || '';
  const endpoint = document.getElementById('ai-set-endpoint')?.value || '';

  saveAISettings({
    mode,
    provider,
    providers: {
      [provider]: { apiKey, model, endpoint }
    }
  });

  closeAISettingsModal();
  refreshAIModeUI();
  toast('Đã lưu cấu hình động cơ AI cục bộ trên trình duyệt.');
}

export function clearAISettingsKeys() {
  if (!confirm('Xóa toàn bộ API Key đã lưu trên trình duyệt này?')) return;
  clearAllAPIKeys();
  const prov = document.getElementById('ai-set-provider')?.value || 'gemini';
  onAIProviderSelectChange(prov);
  refreshAIModeUI();
  toast('Đã xóa sạch toàn bộ API Key khỏi trình duyệt.');
}

/* --- Điều khiển Hộp thoại Nhập JSON AI --- */
export function openAIJsonImportModal() {
  document.getElementById('ai-json-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('ai-json-textarea')?.focus(), 50);
}

export function closeAIJsonImportModal() {
  document.getElementById('ai-json-modal-backdrop')?.classList.remove('open');
}

export function fillSampleAIJson() {
  const br = getActiveBranch();
  const y = br?.currentYear ?? 1842;
  const sample = {
    schemaVersion: '1.5.1',
    event: {
      year: y,
      title: `Cải tổ Thủy sư & Xưởng cơ khí Đà Nẵng (${formatYear(y)})`,
      region: 'Đà Nẵng – Quảng Nam',
      category: 'Phản thực',
      coords: [16.0544, 108.2022],
      illustration: 'harbor',
      caption: 'Xưởng sửa chữa tàu bọc đồng và trạm tiếp than thí điểm tại Đà Nẵng',
      summary: 'Triều đình tập trung thợ rèn các tỉnh lập xưởng cơ khí đóng vỏ tàu và luyện gang, từng bước giảm lệ thuộc linh kiện ngoại nhập.',
      impact: 'Hậu cần +14 • Ngân khố -6 • Nội trị +3'
    },
    analysis: {
      reality: 'Nguồn than đá khai thác thủ công ở Quảng Nam chưa ổn định nhiệt lượng, vận chuyển theo sông Thu Bồn ra cửa biển chịu ảnh hưởng mùa lũ.',
      shortTerm: 'Chi phí đầu tư thiết bị làm ngân khố giảm nhẹ bằng bạc nén, nhưng đội tàu tuần duyên cải thiện khả năng cơ động ven biển.',
      longTerm: 'Hình thành tầng lớp thợ cơ khí bản địa đầu tiên, nâng năng lực bảo vệ hành lang tào vận Bắc – Nam sau 10 năm.'
    },
    agentReports: {
      environment: { delta: -2, assessment: 'Khai thác mỏ than Nông Sơn tăng tải lên vận tải sông Thu Bồn.', crossEffect: 'Phụ thuộc mực nước mùa lũ' },
      economy:     { delta: -5, assessment: 'Chi bạc thương chính nhập thiết bị đúc gang làm giảm ngân khố ngắn hạn.', crossEffect: 'Tạo sức ép mở rộng thu thuế cảng' },
      society:     { delta: 2,  assessment: 'Hình thành lớp thợ rèn – thợ cơ khí chuyên nghiệp tách khỏi sưu dịch thường.', crossEffect: 'Nâng thu nhập thợ thủ công miền Trung' },
      culture:     { delta: -1, assessment: 'Một bộ phận sĩ phu bảo thủ còn dè dặt với kỹ thuật đóng tàu phương Tây.', crossEffect: 'Cần thời gian tạo đồng thuận rộng' },
      politics:    { delta: 3,  assessment: 'Trung ương trực tiếp kiểm soát đầu mối kỹ thuật chiến lược gần kinh đô.', crossEffect: 'Tăng uy tín điều hành triều đình' },
      military:    { delta: 9,  assessment: 'Đà Nẵng trở thành nút bảo trì thủy sư chủ động cho tuyến duyên hải.', crossEffect: 'Giảm rủi ro phong tỏa hành lang tào vận' }
    },
    layerFeedback: [
      { layer: 1, change: 'Khai thác mỏ than Nông Sơn và tuyến vận tải sông Thu Bồn được mở rộng.', feedback: 'Đảm bảo nhiên liệu cục bộ nhưng tăng tải lên đường thủy địa phương.' },
      { layer: 2, change: 'Thợ thủ công các làng rèn được tuyển dụng với đãi ngộ tách khỏi sưu dịch thường.', feedback: 'Tạo tâm lý đồng thuận trong nhóm thợ nhưng gây bàn tán ở tầng lớp sĩ phu bảo thủ.' },
      { layer: 3, change: 'Ngân khố trích bạc thương chính để nhập thiết bị đúc gang.', feedback: 'Tăng sức ép mở rộng nguồn thu thuế thương cảng.' },
      { layer: 4, change: 'Đà Nẵng trở thành nút bảo trì hải quân nối trực tiếp kinh đô Phú Xuân.', feedback: 'Giảm rủi ro phong tỏa cửa biển miền Trung.' }
    ],
    canonUpdates: [
      {
        year: y,
        layer: 3,
        fact: 'Xưởng cơ khí – trạm tiếp than Đà Nẵng chính thức vận hành bằng nguồn than Quảng Nam.',
        effect: 'Duy trì khả năng tự sửa chữa tàu bọc đồng và giảm phụ thuộc phụ tùng ngoại nhập.'
      }
    ],
    citedSources: ['src_vn_monsoon_01', 'src_vn_currency_silver_11', 'src_vn_ports_network_13'],
    deltas: { economy: -6, stability: 3, logistics: 14 },
    audit: {
      reason: 'Đầu tư xưởng cơ khí tiêu tốn ngân khố (-6) nhưng nâng năng lực vận tải – tuần duyên (+14) và củng cố phòng thủ (+3).',
      sourceType: 'Suy luận AI',
      citation: 'Đối chiếu phiếu [src_vn_currency_silver_11] và [src_vn_ports_network_13]',
      confidence: 0.82
    },
    mapPatches: [
      {
        kind: 'marker',
        name: 'Xưởng cơ khí & Trạm tiếp than Đà Nẵng',
        iconLabel: '⚓',
        yearStart: y,
        yearEnd: y + 25,
        coords: [16.0544, 108.2022],
        color: '#2A4D69',
        reason: 'Trung tâm bảo trì đội tàu và kho than dự trữ miền Trung.'
      }
    ],
    article: {
      title: `Luận chứng 6 Tác nhân cho công nghiệp đóng tàu năm ${formatYear(y)}`,
      content: 'Việc tiếp nhận kỹ thuật đóng tàu và cơ khí không chỉ là bài toán mua sắm khí tài mà phụ thuộc trực tiếp vào chuỗi cung ứng nhiên liệu (than đá, gỗ lim), cân đối bạc nén trong ngân khố và tổ chức tầng lớp thợ chuyên nghiệp tách khỏi sưu dịch nông vụ.'
    }
  };
  const ta = document.getElementById('ai-json-textarea');
  if (ta) ta.value = JSON.stringify(sample, null, 2);
}

export async function applyAIJsonFromModal() {
  const br = getActiveBranch();
  const ta = document.getElementById('ai-json-textarea');
  if (!br || !ta) return;

  const raw = ta.value.trim();
  if (!raw) {
    toast('Bạn hãy dán nội dung JSON phản hồi trước khi ghi vào nhánh.');
    return;
  }

  let normalized;
  try {
    normalized = parseBridgeResponse(raw, {
      year: br.currentYear,
      minYear: br.timelineRange.min,
      maxYear: br.timelineRange.max,
      providerLabel: 'Cầu nối JSON AI'
    });
  } catch (err) {
    toast(err.message || 'JSON không đúng cấu trúc hợp đồng 1.5.1.');
    return;
  }

  const promptDraft = document.getElementById('intervention-input')?.value.trim() || '';
  if (promptDraft) {
    br.chatHistory.push({
      role: 'user',
      title: 'Biến cố can thiệp của bạn',
      content: promptDraft,
      isHtml: false
    });
    const inp = document.getElementById('intervention-input');
    if (inp) inp.value = '';
  }

  await commitSimulationResult(br, promptDraft, normalized, 'Cầu nối JSON • 6 Tác nhân');
  ta.value = '';
  closeAIJsonImportModal();
  toast(`Đã kiểm định và ghi kịch bản 6 Tác nhân "${normalized.event.title}" vào nhánh!`);
}

/* --- Điều khiển Sổ Truy Vết Chỉ Số (Audit Trail) & Bài Phân Tích --- */
export async function openAuditTrailModal(effectId = null) {
  focusedAuditEffectId = effectId;
  document.getElementById('audit-trail-modal-backdrop')?.classList.add('open');
  await renderAuditTrailContent();
}

export function closeAuditTrailModal() {
  focusedAuditEffectId = null;
  document.getElementById('audit-trail-modal-backdrop')?.classList.remove('open');
}

async function renderAuditTrailContent() {
  const br = getActiveBranch();
  const body = document.getElementById('audit-trail-body');
  const sub = document.getElementById('audit-subtitle');
  if (!br || !body) return;

  const cfg = br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG;
  const effects = [...(br.altMapEffects || [])].sort((a, b) => a.year - b.year);

  if (sub) {
    sub.textContent = `Nhánh "${br.name}" • Mốc đang xem: ${formatYear(br.currentYear)} (${effects.length} bản ghi biến thiên • ${br.canonLedger?.length || 0} mốc Sổ Phân kỳ)`;
  }

  if (effects.length === 0) {
    body.innerHTML = `
      <div class="audit-empty">
        Nhánh <strong>${escapeHtml(br.name)}</strong> hiện chưa có biến cố can thiệp cộng/trừ chỉ số nào — các chỉ số và 6 Tác nhân đang vận hành theo đường nền giai đoạn lịch sử.
      </div>
    `;
    return;
  }

  let totalEco = 0;
  let totalSta = 0;
  let totalLog = 0;
  effects.forEach(ef => {
    if (ef.year <= br.currentYear && ef.deltas) {
      totalEco += Number(ef.deltas.economy) || 0;
      totalSta += Number(ef.deltas.stability) || 0;
      totalLog += Number(ef.deltas.logistics) || 0;
    }
  });

  const articles = await Promise.all(
    effects.map(ef => (ef.articleId ? dbAPI.getArticle(ef.articleId).catch(() => null) : Promise.resolve(null)))
  );

  const cardsHtml = effects.map((ef, idx) => {
    const isActiveAtYear = ef.year <= br.currentYear;
    const isFocused = focusedAuditEffectId && ef.id === focusedAuditEffectId;
    const d = ef.deltas || { economy: 0, stability: 0, logistics: 0 };
    const audit = ef.audit || {
      reason: ef.shortTerm || 'Biến thiên ghi nhận từ kịch bản can thiệp.',
      sourceType: 'Giả định tác giả',
      citation: 'Hồ sơ can thiệp nhánh',
      confidence: 0.65
    };
    const confPct = Math.round((Number(audit.confidence) || 0.65) * 100);
    const art = articles[idx];
    const agentHtml = renderAgentReportsHtml(ef.agentReports, ef.appliedAgentDeltas);
    const layerHtml = renderLayerFeedbackHtml(ef.layerFeedback, ef.citedSources);

    return `
      <div class="audit-card-item ${isActiveAtYear ? 'active' : 'future'} ${isFocused ? 'focused' : ''}">
        <div class="audit-item-top">
          <div>
            <span class="audit-year-tag">Năm ${escapeHtml(formatYear(ef.year))}</span>
            <strong class="audit-item-title">${escapeHtml(ef.title || 'Biến cố can thiệp')}</strong>
          </div>
          <span class="audit-status-pill ${isActiveAtYear ? 'on' : 'off'}">
            ${isActiveAtYear ? 'Đang cộng dồn' : 'Chưa tới mốc năm'}
          </span>
        </div>

        <div class="audit-deltas-row">
          <span>${escapeHtml(cfg.labels.economy)}: <strong>${fmtSigned(Number(d.economy) || 0)}</strong></span>
          <span>${escapeHtml(cfg.labels.stability)}: <strong>${fmtSigned(Number(d.stability) || 0)}</strong></span>
          <span>${escapeHtml(cfg.labels.logistics)}: <strong>${fmtSigned(Number(d.logistics) || 0)}</strong></span>
        </div>

        <div class="audit-reason"><strong>Lý do biến thiên:</strong> ${escapeHtml(audit.reason)}</div>
        ${agentHtml}
        ${layerHtml}

        <div class="audit-meta-footer">
          <span class="audit-source-badge">${escapeHtml(audit.sourceType || 'Suy luận AI')}</span>
          <span>Độ tin cậy: <strong>${confPct}%</strong></span>
          <span class="audit-citation">Nguồn: ${escapeHtml(audit.citation || '—')}</span>
        </div>

        ${art ? `
          <details class="audit-article-box" ${isFocused ? 'open' : ''}>
            <summary>📄 Đọc bài phân tích chuyên sâu lưu trong kho IDB: "${escapeHtml(art.title)}"</summary>
            <div class="audit-article-content">${escapeHtml(art.content)}</div>
          </details>
        ` : ''}
      </div>
    `;
  }).join('');

  body.innerHTML = `
    <div class="audit-summary-bar">
      <div>Tổng cộng dồn tại năm <strong>${escapeHtml(formatYear(br.currentYear))}</strong>:</div>
      <div class="audit-summary-pills">
        <span>${escapeHtml(cfg.labels.economy)}: <strong>${fmtSigned(totalEco)}</strong></span>
        <span>${escapeHtml(cfg.labels.stability)}: <strong>${fmtSigned(totalSta)}</strong></span>
        <span>${escapeHtml(cfg.labels.logistics)}: <strong>${fmtSigned(totalLog)}</strong></span>
      </div>
    </div>
    <div class="audit-list">${cardsHtml}</div>
  `;
}

Object.assign(window, {
  fillPrompt, runIntervention, copyGeminiBridge,
  setQuickAIMode, openAISettingsModal, closeAISettingsModal,
  onAIProviderSelectChange, saveAISettingsFromModal, clearAISettingsKeys,
  openAIJsonImportModal, closeAIJsonImportModal, fillSampleAIJson, applyAIJsonFromModal,
  openAuditTrailModal, closeAuditTrailModal,
  openMemoryContextModal, closeMemoryContextModal, addManualCanonEntry, deleteCanonEntry
});