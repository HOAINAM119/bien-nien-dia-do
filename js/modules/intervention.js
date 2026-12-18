/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5c — MODULES: INTERVENTION.JS
   Bảng Can Thiệp Nhân Quả 3 chế độ (Cục bộ / Cầu nối JSON / API trực tiếp),
   Sổ Truy Vết Chỉ Số (Audit Trail) & Lưu bài phân tích dài vào articles_store
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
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

let isRunningRequest = false;
let focusedAuditEffectId = null;

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);
const fmtSigned = (n) => (n > 0 ? `+${n}` : `${n}`);

export function initIntervention() {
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
      <button type="button" class="ai-mode-pill" data-ai-mode="bridge" onclick="setQuickAIMode('bridge')" title="Sao chép gói dữ kiện & dán JSON từ Gemini/Claude">Cầu nối JSON</button>
      <button type="button" class="ai-mode-pill" data-ai-mode="api" onclick="setQuickAIMode('api')" title="Gọi trực tiếp API AI">API trực tiếp</button>
    </div>
    <div class="ai-mode-tools">
      <button type="button" class="mini-btn" onclick="openAIJsonImportModal()" title="Dán kết quả JSON từ AI vào nhánh hiện tại">📥 Nhập JSON</button>
      <button type="button" class="mini-btn" id="btn-ai-settings" onclick="openAISettingsModal()" title="Cấu hình nhà cung cấp & API Key cục bộ">⚙ API</button>
    </div>
    <div class="ai-mode-status" id="ai-mode-status">Động cơ: Cục bộ (Offline)</div>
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
    btn.title = 'Mở Sổ Truy Vết Chỉ Số & Bài Phân Tích Chuyên Sâu';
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
  document.querySelectorAll('.ai-mode-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.aiMode === settings.mode);
  });

  const statusEl = document.getElementById('ai-mode-status');
  const runBtn = document.querySelector('#chat-panel .chat-actions .btn-primary');
  const providerMeta = AI_PROVIDERS[settings.provider];

  if (statusEl) {
    if (settings.mode === 'local') {
      statusEl.textContent = 'Chế độ: Cục bộ (Quy tắc lực cản Annales, không cần mạng)';
      statusEl.classList.remove('warn');
    } else if (settings.mode === 'bridge') {
      statusEl.textContent = 'Chế độ: Cầu nối JSON (Bấm "Sao chép sang Gemini" rồi "📥 Nhập JSON")';
      statusEl.classList.remove('warn');
    } else {
      const ready = hasActiveProviderKey(settings);
      const modelName = settings.providers[settings.provider]?.model || '';
      statusEl.textContent = ready
        ? `API trực tiếp: ${providerMeta?.label || settings.provider} (${modelName})`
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

/* ---------------- BỘ QUY TẮC CỤC BỘ (OFFLINE) + AUDIT ---------------- */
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
        name: `Tuyến tuần duyên hơi nước (${formatYear(targetYear)})`,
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

function evaluateLocalIntervention(rawText, targetYear) {
  const lower = rawText.toLowerCase();
  let coords = [16.4637, 107.5909];
  let regionName = 'Kinh Kỳ - Trung Bộ';

  if (lower.includes('thuận an') || lower.includes('phú xuân') || lower.includes('huế')) {
    coords = [16.56, 107.63];
    regionName = 'Cửa biển Thuận An - Kinh đô Phú Xuân';
  } else if (lower.includes('bắc') || lower.includes('hà nội') || lower.includes('thăng long') || lower.includes('sông hồng')) {
    coords = [20.75, 106.05];
    regionName = 'Đồng bằng Bắc Kỳ';
  } else if (lower.includes('đà nẵng') || lower.includes('hội an')) {
    coords = [16.0544, 108.2022];
    regionName = 'Cửa biển Đà Nẵng - Quảng Nam';
  } else if (lower.includes('nam') || lower.includes('gia định') || lower.includes('sài gòn') || lower.includes('cửu long')) {
    coords = [10.65, 106.55];
    regionName = 'Gia Định & Nam Kỳ';
  }

  let scenarioType = 'general';
  let analysis;
  if (lower.includes('tặng') || lower.includes('viện trợ') || lower.includes('súng') || lower.includes('vũ khí') || lower.includes('hơi nước') || lower.includes('công nghệ')) {
    scenarioType = 'tech';
    analysis = {
      title: `Tiếp nhận Khí tài & Hiện đại hóa Quân sự (${formatYear(targetYear)})`,
      reality: 'Sở hữu đột biến khí tài hiện đại nhưng vấp phải nút thắt vật chất lớn: thiếu nguồn than đá ổn định, xưởng sửa chữa nồi hơi, đạn dược chuẩn hóa và đội ngũ sĩ quan, thợ máy vận hành.',
      shortTerm: 'Năng lực phòng thủ duyên hải tăng vọt; ngân khố phát sinh chi phí bảo dưỡng định kỳ và đào tạo nhân lực kỹ thuật.',
      longTerm: 'Nếu triều đình lập ngay xưởng cơ khí nội địa để tự chủ phụ tùng, Đại Nam sẽ tạo bước ngoặt tự cường; ngược lại, sau 5–10 năm khí tài sẽ xuống cấp nhanh do đứt nguồn linh kiện.',
      deltas: { economy: -4, stability: +4, logistics: +18 },
      impactText: 'Hậu cần & Hàng hải +18 • Ổn định nội trị +4 • Ngân khố -4 (chi phí vận hành & bảo trì)',
      illustration: 'harbor',
      caption: 'Biên chế tàu hơi nước và khí tài mới tại cửa biển',
      audit: {
        reason: 'Tiếp nhận khí tài cơ giới làm tăng mạnh năng lực cơ động biển (+18) và uy tín triều đình (+4), nhưng chi phí nhập than đá, phụ tùng và đào tạo kỹ thuật bào mòn ngân khố (-4).',
        sourceType: 'Giả định tác giả',
        citation: 'Mô hình lực cản vật chất & hậu cần quân sự Đại Nam (bộ quy tắc cục bộ)',
        confidence: 0.68
      }
    };
  } else if (lower.includes('tấn công') || lower.includes('chiến tranh') || lower.includes('phong tỏa') || lower.includes('xâm lược') || lower.includes('nổ súng') || lower.includes('pháp')) {
    scenarioType = 'war';
    analysis = {
      title: `Khủng hoảng Quân sự & Phong tỏa Duyên hải (${formatYear(targetYear)})`,
      reality: 'Hỏa lực hải quân hiện đại tạo áp lực trực diện lên các pháo đài cửa biển, trong khi tuyến tiếp vận lương thực Bắc - Nam qua đường biển đứng trước nguy cơ bị cắt đứt.',
      shortTerm: 'Triều đình buộc phải điều động quân tinh nhuệ về phòng thủ kinh kỳ, ngân khố chi tiêu quân sự tăng đột biến.',
      longTerm: 'Nếu không sớm cải tổ kỹ thuật quân sự hoặc mở lối thoát ngoại giao linh hoạt, sự bế tắc kéo dài sẽ làm suy kiệt hậu cần và kích hoạt bất ổn nội trị.',
      deltas: { economy: -10, stability: -12, logistics: -16 },
      impactText: 'Hậu cần & Hàng hải -16 • Ổn định nội trị -12 • Ngân khố -10',
      illustration: 'crisis',
      caption: 'Sơ đồ phòng thủ cửa biển và tuyến tiếp vận khẩn cấp',
      audit: {
        reason: 'Phong tỏa cửa biển làm đứt gãy tuyến vận tải lúa gạo Bắc – Nam (-16), buộc triều đình dốc ngân khố quân phí (-10) và gây tâm lý hoang mang ở các tỉnh duyên hải (-12).',
        sourceType: 'Sử liệu gốc',
        citation: 'Đối chiếu cấu trúc phòng thủ duyên hải & tiếp vận đường biển Đại Nam thế kỷ XIX',
        confidence: 0.78
      }
    };
  } else if (lower.includes('cảng') || lower.includes('thương') || lower.includes('tàu') || lower.includes('mở cửa')) {
    scenarioType = 'port';
    analysis = {
      title: `Thử nghiệm Mở Cảng & Đóng Tàu (${formatYear(targetYear)})`,
      reality: 'Ngân khố ban đầu chịu áp lực lớn do phải nhập vật liệu cơ khí và thuê kỹ sư ngoại quốc; giới quan lại bảo thủ phản đối vì lo ngại mất kiểm soát ngoại thương.',
      shortTerm: 'Lưu lượng thương thuyền tăng rõ rệt tại cửa biển mục tiêu; hình thành nhóm thợ thủ công tiếp cận kỹ thuật hơi nước.',
      longTerm: 'Sau 8–12 năm, năng lực vận tải ven biển Bắc - Nam cải thiện mạnh, giảm nguy cơ bị phong tỏa hàng hải nhưng làm tăng sự chênh lệch giàu nghèo vùng cảng thị.',
      deltas: { economy: +8, stability: -6, logistics: +15 },
      impactText: 'Hậu cần & Hàng hải +15 • Ngân khố +8 • Ổn định nội trị -6 (ma sát thể chế)',
      illustration: 'harbor',
      caption: 'Ký họa thương cảng và xưởng đóng tàu thí điểm',
      audit: {
        reason: 'Thuế thương cảng và hoạt động đóng tàu thúc đẩy lưu thông hàng hải (+15) và nguồn thu (+8), nhưng làm gia tăng xung đột với phe bảo thủ và bài ngoại trong triều (-6).',
        sourceType: 'Giả định tác giả',
        citation: 'Mô hình kinh tế cảng thị & lực cản thể chế triều Nguyễn (bộ quy tắc cục bộ)',
        confidence: 0.70
      }
    };
  } else if (lower.includes('hạn hán') || lower.includes('vỡ đê') || lower.includes('thiên tai') || lower.includes('lũ') || lower.includes('mất mùa')) {
    scenarioType = 'disaster';
    analysis = {
      title: `Khủng hoảng Thiên tai & Lương thực (${formatYear(targetYear)})`,
      reality: 'Hệ thống vận chuyển Bắc - Nam phụ thuộc gió mùa khiến việc điều chuyển lúa gạo cứu tế từ Nam Kỳ ra Bắc gặp độ trễ lớn.',
      shortTerm: 'Sản lượng nông nghiệp sụt giảm mạnh; triều đình buộc phải mở kho dự trữ và miễn giảm thuế tại các huyện chịu thiệt hại.',
      longTerm: 'Nếu không kết hợp khai hoang và đắp đê kiên cố ngay sau đó, nguy cơ dân lưu tán và biến động xã hội vùng nông thôn sẽ kéo dài 3–5 năm.',
      deltas: { economy: -12, stability: -11, logistics: -5 },
      impactText: 'Ngân khố -12 • Ổn định xã hội -11 • Áp lực đê điều tăng cao',
      illustration: 'crisis',
      caption: 'Sơ đồ vùng chịu ảnh hưởng thiên tai & cứu tế',
      audit: {
        reason: 'Mất mùa diện rộng và chi phí phát chẩn làm cạn kho lương (-12), kích hoạt biến động dân cư nông thôn (-11) và làm quá tải tuyến vận chuyển cứu tế (-5).',
        sourceType: 'Sử liệu gốc',
        citation: 'Cơ chế thủy lợi đê điều & vận tải lúa gạo Bắc – Nam triều Nguyễn',
        confidence: 0.80
      }
    };
  } else {
    analysis = {
      title: `Biến cố Can thiệp tại ${regionName} (${formatYear(targetYear)})`,
      reality: 'Mọi thay đổi chính sách đều vấp phải giới hạn về nhân lực hành chính, chi phí hậu cần và sức ì của cơ cấu địa phương trong 2–3 năm đầu.',
      shortTerm: `Khu vực ${regionName} ghi nhận sự dịch chuyển rõ rệt về nguồn lực và chú ý của triều đình trung ương.`,
      longTerm: 'Tạo ra tiền lệ cải cách cục bộ, làm phân hóa tốc độ phát triển giữa vùng thí điểm với các địa phương lân cận.',
      deltas: { economy: +4, stability: -3, logistics: +6 },
      impactText: 'Kinh tế +4 • Hậu cần +6 • Ma sát chuyển đổi -3',
      illustration: 'mapScroll',
      caption: `Bản đồ ghi nhận biến chuyển mới tại ${regionName}`,
      audit: {
        reason: 'Tập trung nguồn lực thí điểm cải thiện hiệu suất vùng trọng điểm (+4 kinh tế, +6 hậu cần) nhưng tạo ma sát điều phối hành chính ban đầu (-3 nội trị).',
        sourceType: 'Giả định tác giả',
        citation: 'Mô hình nhân quả cục bộ Biên Niên Địa Đồ 1.5c',
        confidence: 0.62
      }
    };
  }

  const eventId = generateId('alt');
  const mapPatches = buildLocalPatches(scenarioType, coords, regionName, targetYear, analysis, eventId);

  return {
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
    deltas: analysis.deltas,
    audit: analysis.audit,
    mapPatches,
    article: null
  };
}

/* ---------------- GHI KẾT QUẢ CHUẨN HÓA VÀO NHÁNH & IDB V3 ---------------- */
async function commitSimulationResult(br, rawPromptText, normalized, sourceBadge = 'Cục bộ') {
  const { event, analysis, deltas, audit, mapPatches, article } = normalized;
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

  br.isCounterfactual = true;
  br.isAlt = true;
  updateBranchIndicatorUI();

  if (event.year > br.currentYear) {
    br.currentYear = event.year;
  }

  const patchCount = Array.isArray(mapPatches) ? mapPatches.length : 0;
  const htmlReply = `
    <ul>
      <li><strong>Kiểm định thực tế (Lực cản):</strong> ${escapeHtml(analysis.reality)}</li>
      <li><strong>Ngắn hạn:</strong> ${escapeHtml(analysis.shortTerm)}</li>
      <li><strong>Trung & Dài hạn:</strong> ${escapeHtml(analysis.longTerm)}</li>
    </ul>
    <div style="font-size:11.5px; color: var(--prussian); margin-top:6px; line-height:1.45;">
      ✓ [${escapeHtml(sourceBadge)}] Đã lưu vào nhánh "<strong>${escapeHtml(br.name)}</strong>", chấm mốc <strong>★ ${escapeHtml(formatYear(event.year))}</strong>${patchCount > 0 ? `, tạo <strong>${patchCount} bản vá động</strong>` : ''}${articleId ? ' & lưu <strong>bài phân tích sâu</strong>' : ''}.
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
    audit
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
  const yearMatch = rawText.match(/\b(-?\d{3,4})\b/);
  const parsedYear = yearMatch ? parseInt(yearMatch[1], 10) : (br.currentYear + 2);
  const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parsedYear));

  /* Chế độ Cầu nối JSON: sao chép gói ngữ cảnh và mở hộp thoại nhận JSON */
  if (settings.mode === 'bridge') {
    const pkg = buildBridgePackage({
      branch: br,
      year: targetYear,
      phase: getPhaseForYear(br, targetYear),
      promptText: rawText,
      statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
    });
    try {
      await navigator.clipboard.writeText(pkg.combinedPrompt);
      toast('Đã sao chép gói cầu nối AI! Hãy dán sang Gemini/Claude rồi dán JSON phản hồi vào khung này.');
    } catch (_) {
      toast('Không tự sao chép được — hãy dùng nút "Sao chép sang Gemini" bên cạnh.');
    }
    openAIJsonImportModal();
    return;
  }

  /* Chế độ Cục bộ (Offline) */
  if (settings.mode === 'local') {
    br.chatHistory.push({
      role: 'user',
      title: 'Biến cố can thiệp của bạn',
      content: rawText,
      isHtml: false
    });
    inputEl.value = '';
    const localNormalized = evaluateLocalIntervention(rawText, targetYear);
    await commitSimulationResult(br, rawText, localNormalized, 'Cục bộ');
    return;
  }

  /* Chế độ API trực tiếp */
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

    await commitSimulationResult(
      br,
      rawText,
      response.result,
      `${response.providerLabel} • ${response.model}`
    );
    toast(`Đã hoàn tất phân tích nhân quả từ ${response.providerLabel}!`);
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

export function copyGeminiBridge() {
  const br = getActiveBranch();
  if (!br) return;
  const draft = document.getElementById('intervention-input')?.value.trim() || '';
  const yearMatch = draft.match(/\b(-?\d{3,4})\b/);
  const targetYear = yearMatch
    ? Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parseInt(yearMatch[1], 10)))
    : br.currentYear;

  const pkg = buildBridgePackage({
    branch: br,
    year: targetYear,
    phase: getPhaseForYear(br, targetYear),
    promptText: draft,
    statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
  });

  navigator.clipboard.writeText(pkg.combinedPrompt).then(() => {
    toast('Đã sao chép gói hợp đồng JSON 1.5c — dán vào Gemini/Claude/ChatGPT rồi bấm "📥 Nhập JSON" khi có kết quả.');
  }).catch(() => {
    toast('Trình duyệt chặn tự sao chép. Hãy kiểm tra quyền Clipboard.');
  });
}

/* ---------------- 3 HỘP THOẠI MỚI CỦA CHẶNG 1.5c ---------------- */
function mountAIModals() {
  const root = document.getElementById('modals-root') || document.body;

  /* 1. Hộp thoại Cài đặt AI & API Key */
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
              <option value="local">Cục bộ (Offline — bộ quy tắc lực cản cài sẵn)</option>
              <option value="bridge">Cầu nối JSON (Sao chép sang Gemini/Claude & dán JSON về)</option>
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

  /* 2. Hộp thoại Nhập Kết Quả JSON từ AI (Bridge) */
  if (!document.getElementById('ai-json-modal-backdrop')) {
    const m2 = document.createElement('div');
    m2.id = 'ai-json-modal-backdrop';
    m2.className = 'modal-backdrop';
    m2.innerHTML = `
      <div class="modal-card ai-modal-card ai-json-card" role="dialog" aria-modal="true" aria-labelledby="ai-json-title">
        <div class="ai-modal-head">
          <h3 id="ai-json-title">Nhập Phản Hồi JSON Từ AI (Cầu Nối 1.5c)</h3>
          <button type="button" class="ai-modal-close" onclick="closeAIJsonImportModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body">
          <p class="ai-hint">
            Dán toàn bộ đoạn JSON mà Gemini, Claude hoặc ChatGPT trả về (hỗ trợ tự tách khối <code>\`\`\`json ... \`\`\`</code>).
            Hệ thống sẽ tự động ghi sự kiện, cập nhật chỉ số, tạo bản vá bản đồ động và lưu bài phân tích dài.
          </p>
          <textarea id="ai-json-textarea" class="ai-json-textarea" placeholder='{"schemaVersion":"1.5c","event":{...},"analysis":{...},"deltas":{...},"audit":{...},"mapPatches":[...]}'></textarea>
          <div class="ai-modal-actions">
            <button type="button" class="mini-btn" onclick="fillSampleAIJson()">Điền mẫu JSON chuẩn 1.5c</button>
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

  /* 3. Hộp thoại Sổ Truy Vết Chỉ Số (Audit Trail) & Đọc Bài Luận */
  if (!document.getElementById('audit-trail-modal-backdrop')) {
    const m3 = document.createElement('div');
    m3.id = 'audit-trail-modal-backdrop';
    m3.className = 'modal-backdrop';
    m3.innerHTML = `
      <div class="modal-card ai-modal-card audit-card" role="dialog" aria-modal="true" aria-labelledby="audit-title">
        <div class="ai-modal-head">
          <div>
            <h3 id="audit-title">Sổ Truy Vết Chỉ Số & Luận Chứng Nhân Quả</h3>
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
    schemaVersion: '1.5c',
    event: {
      year: y,
      title: `Cải tổ Thủy sư & Xưởng cơ khí Hoàng Sa – Đà Nẵng (${formatYear(y)})`,
      region: 'Đà Nẵng – Quảng Nam',
      category: 'Phản thực',
      coords: [16.0544, 108.2022],
      illustration: 'harbor',
      caption: 'Xưởng sửa chữa tàu đồng và trạm tiếp than thí điểm tại Đà Nẵng',
      summary: 'Triều đình tập trung thợ rèn các tỉnh lập xưởng cơ khí đóng vỏ tàu và luyện gang, từng bước giảm lệ thuộc linh kiện ngoại nhập.',
      impact: 'Hậu cần +14 • Ngân khố -6 • Nội trị +3'
    },
    analysis: {
      reality: 'Nguồn than đá khai thác thủ công ở Quảng Nam chưa đủ nhiệt lượng ổn định, tiến độ đóng mới bị chậm trong 2 năm đầu.',
      shortTerm: 'Chi phí đầu tư thiết bị làm ngân khố giảm nhẹ, nhưng đội tàu tuần duyên hoạt động liên tục suốt mùa gió chướng.',
      longTerm: 'Hình thành tầng lớp thợ cơ khí bản địa đầu tiên, tạo nền tảng tự chủ sửa chữa vũ khí và tàu hơi nước sau 10 năm.'
    },
    deltas: { economy: -6, stability: 3, logistics: 14 },
    audit: {
      reason: 'Đầu tư xưởng cơ khí tiêu tốn ngân khố (-6) nhưng nâng cao rõ rệt khả năng vận tải – tuần duyên (+14) và củng cố phòng thủ (+3).',
      sourceType: 'Suy luận AI',
      citation: 'Đối chiếu ghi chép về xưởng đóng tàu bọc đồng thời Minh Mạng – Thiệu Trị',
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
        reason: 'Trung tâm bảo trì đội tàu hơi nước và kho than dự trữ miền Trung.'
      }
    ],
    article: {
      title: `Luận chứng điều kiện vật chất cho công nghiệp đóng tàu Đại Nam năm ${formatYear(y)}`,
      content: 'Việc tiếp nhận kỹ thuật hơi nước tại Đại Nam thế kỷ XIX không chỉ là bài toán mua sắm tàu chiến, mà phụ thuộc trực tiếp vào chuỗi cung ứng nhiên liệu (than đá, gỗ lim), trình độ luyện kim đúc nòng súng và khả năng đào tạo thợ máy. Khi đặt xưởng thí điểm tại Đà Nẵng, lợi thế cảng nước sâu kín gió giúp kết nối nhanh với Kinh đô Phú Xuân, nhưng bài toán vận chuyển than từ mỏ Nông Sơn ra cửa biển vẫn đòi hỏi đầu tư tuyến đường thủy nội địa đi kèm.'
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
    toast(err.message || 'JSON không đúng cấu trúc hợp đồng 1.5c.');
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

  await commitSimulationResult(br, promptDraft, normalized, 'Cầu nối JSON AI');
  ta.value = '';
  closeAIJsonImportModal();
  toast(`Đã kiểm định và ghi kịch bản "${normalized.event.title}" vào nhánh!`);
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
    sub.textContent = `Nhánh "${br.name}" • Mốc đang xem: ${formatYear(br.currentYear)} (${effects.length} bản ghi biến thiên)`;
  }

  if (effects.length === 0) {
    body.innerHTML = `
      <div class="audit-empty">
        Nhánh <strong>${escapeHtml(br.name)}</strong> hiện chưa có biến cố can thiệp cộng/trừ chỉ số nào — các chỉ số đang vận hành hoàn toàn theo đường nền giai đoạn lịch sử.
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
      reason: ef.shortTerm || 'Biến thiên ghi nhận từ kịch bản can thiệp trước bản 1.5c.',
      sourceType: 'Giả định tác giả',
      citation: 'Hồ sơ can thiệp nhánh',
      confidence: 0.65
    };
    const confPct = Math.round((Number(audit.confidence) || 0.65) * 100);
    const art = articles[idx];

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

        <div class="audit-meta-footer">
          <span class="audit-source-badge">${escapeHtml(audit.sourceType || 'Suy luận AI')}</span>
          <span>Độ tin cậy: <strong>${confPct}%</strong></span>
          <span class="audit-citation">Nguồn: ${escapeHtml(audit.citation || '—')}</span>
        </div>

        ${art ? `
          <details class="audit-article-box" ${isFocused ? 'open' : ''}>
            <summary>📄 Đọc bài phân tích chuyên sâu lưu trong kho IDB v3: "${escapeHtml(art.title)}"</summary>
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
  openAuditTrailModal, closeAuditTrailModal
});