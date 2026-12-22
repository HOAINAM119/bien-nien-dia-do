/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — MODULES: INTERVENTION.JS (CHẶNG 6D + 6E)
   Khung Hội Thoại Mô Phỏng kiểu Chat học thuật:
   - Mặc định: Phân tích Tiêu chuẩn 1.6 (Động cơ Tự mô phỏng Đa tác nhân 0đ,
     1.000–2.000 từ & chế độ Hỏi đáp quan sát bối cảnh)
   - Nâng cao: Phân tích Chi tiết qua AI (API trực tiếp >2.000 từ)
   - Toàn bộ 6 Tác nhân, 4 Tầng & đổi biên bản đồ vận hành ngầm, giữ văn phong
     học thuật liền mạch không rập khuôn trong khung hội thoại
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
import {
  classifyUserPrompt,
  runAutonomousSimulation
} from '../core/autonomous-sim.js';
import { getPhaseForYear } from './timeline.js';
import { updateBranchIndicatorUI } from './branches.js';
import {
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
  panelTitle: 'Hiện trạng chính thể',
  labels: {
    economy: 'Ngân khố & Vật lực',
    stability: 'Ổn định Nội trị',
    logistics: 'Hậu cần & Hàng hải'
  }
};

const LAYER_SHORT_NAMES = {
  1: 'Tầng 1 • Tự nhiên/Môi trường',
  2: 'Tầng 2 • Xã hội/Tâm thức',
  3: 'Tầng 3 • Thể chế/Tài khóa',
  4: 'Tầng 4 • Mạng lưới Nhân quả'
};

const AGENT_META_MAP = Object.fromEntries(AGENT_META.map(a => [a.id, a]));

let isRunningRequest = false;
let focusedAuditEffectId = null;

const getActiveBranch = () => store.get('activeBranch');
const toast = (msg) => store.emit('ui:toast', msg);
const fmtSigned = (n) => (n > 0 ? `+${n}` : `${n}`);

export function initIntervention() {
  injectChatV16Styles();
  injectAuditTriggers();
  mountAIModals();

  /* Nếu máy đang lưu chế độ 'bridge' từ bản 1.5.1, tự đưa mặc định về Tiêu chuẩn 1.6 ('local') */
  const curSettings = getAISettings();
  if (curSettings.mode !== 'local' && curSettings.mode !== 'api') {
    saveAISettings({ mode: 'local' });
  }
  refreshAIModeUI();

  store.on('branch:loaded', () => {
    renderChatHistory();
    refreshAIModeUI();
  });

  const inputEl = document.getElementById('intervention-input');
  if (inputEl) {
    inputEl.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' && !e.shiftKey) || (e.ctrlKey && e.key === 'Enter')) {
        e.preventDefault();
        runIntervention();
      }
    });
    inputEl.addEventListener('input', () => autoResizeComposer(inputEl));
  }

  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.composer-split-wrap');
    if (wrap && !wrap.contains(e.target)) closeSimModeMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeSimModeMenu();
    closeMemoryContextModal();
    closeAISettingsModal();
    closeAIJsonImportModal();
    closeAuditTrailModal();
  });
}

function autoResizeComposer(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(130, Math.max(44, el.scrollHeight))}px`;
}

function injectChatV16Styles() {
  if (document.getElementById('intervention-v16-styles')) return;
  const style = document.createElement('style');
  style.id = 'intervention-v16-styles';
  style.textContent = `
    /* Giao diện Khung Hội thoại Học thuật v1.6 */
    #chat-panel .chat-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .chat-mode-chip {
      font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 99px;
      background: rgba(154, 119, 56, 0.14); border: 1px solid rgba(154, 119, 56, 0.45);
      color: #5C431C; white-space: nowrap; flex-shrink: 0;
    }
    .chat-mode-chip.is-ai {
      background: rgba(42, 77, 105, 0.14); border-color: rgba(42, 77, 105, 0.45);
      color: #1E3E59;
    }
    .chat-mode-chip.is-warn {
      background: rgba(143, 45, 36, 0.12); border-color: rgba(143, 45, 36, 0.45);
      color: #8F2D24;
    }

    /* Bong bóng hội thoại đọc bài văn xuôi dài thoáng mắt */
    .essay-prose {
      font-family: 'Lora', Georgia, serif;
      font-size: 13px;
      line-height: 1.72;
      color: #241911;
    }
    .essay-prose p {
      margin: 0 0 11px;
      text-align: justify;
    }
    .essay-prose p:last-child {
      margin-bottom: 0;
    }
    .essay-footnote {
      margin-top: 10px;
      padding-top: 7px;
      border-top: 1px dashed rgba(154, 119, 56, 0.38);
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      color: #6B5B47;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .essay-sources-details summary {
      cursor: pointer;
      color: #2A4D69;
      font-weight: 600;
      font-size: 11px;
    }
    .essay-sources-list {
      margin: 4px 0 0 16px;
      padding: 0;
      font-size: 11px;
      color: #524333;
      line-height: 1.45;
    }
    .chat-thinking-bubble {
      font-style: italic;
      color: #6E5D48;
      font-size: 12.5px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .thinking-dot-pulse {
      width: 8px; height: 8px; border-radius: 50%;
      background: #9A7738;
      animation: simDotPulse 1.1s ease-in-out infinite;
      flex-shrink: 0;
    }
    @keyframes simDotPulse {
      0%, 100% { opacity: 0.3; transform: scale(0.85); }
      50%      { opacity: 1; transform: scale(1.2); }
    }

    /* Khung nhập hội thoại kiểu Gemini (Textarea + nút gửi ➤ & mũi tên ▾) */
    .chat-composer-v16 {
      padding: 10px 12px 12px !important;
      border-top: 1px solid var(--gold-border, #C5AF82);
      background: rgba(250, 246, 236, 0.96);
    }
    .composer-shell {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      background: #FFFDF7;
      border: 1.5px solid #C5AF82;
      border-radius: 10px;
      padding: 6px 7px 6px 10px;
      box-shadow: inset 0 1px 3px rgba(43, 33, 24, 0.06);
      transition: border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .composer-shell:focus-within {
      border-color: #8F2D24;
      box-shadow: 0 0 0 2px rgba(143, 45, 36, 0.12);
    }
    .composer-shell textarea {
      flex: 1;
      border: none !important;
      background: transparent !important;
      outline: none !important;
      box-shadow: none !important;
      resize: none;
      min-height: 44px;
      max-height: 130px;
      padding: 4px 2px !important;
      margin: 0 !important;
      font-family: inherit;
      font-size: 13px;
      line-height: 1.48;
      color: #241911;
    }
    .composer-split-wrap {
      position: relative;
      display: flex;
      align-items: stretch;
      flex-shrink: 0;
      margin-bottom: 2px;
    }
    .composer-send-btn {
      height: 36px;
      padding: 0 12px;
      border: none;
      border-radius: 7px 0 0 7px;
      background: #8F2D24;
      color: #FFFDF7;
      font-size: 15px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s ease;
    }
    .composer-send-btn:hover:not(:disabled) { background: #73211A; }
    .composer-send-btn:disabled { opacity: 0.55; cursor: wait; }
    .composer-mode-caret {
      height: 36px;
      width: 24px;
      border: none;
      border-left: 1px solid rgba(255, 253, 247, 0.28);
      border-radius: 0 7px 7px 0;
      background: #7A241C;
      color: #FFFDF7;
      font-size: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s ease;
    }
    .composer-mode-caret:hover { background: #5E1A14; }
    .composer-mode-menu {
      position: absolute;
      bottom: calc(100% + 8px);
      right: 0;
      width: 282px;
      background: #FFFDF7;
      border: 1px solid #B59E72;
      border-radius: 9px;
      box-shadow: 0 10px 28px rgba(36, 25, 17, 0.22);
      padding: 6px;
      display: none;
      flex-direction: column;
      gap: 4px;
      z-index: 950;
    }
    .composer-mode-menu.open { display: flex; }
    .cmm-item {
      text-align: left;
      border: 1px solid transparent;
      background: transparent;
      border-radius: 7px;
      padding: 8px 9px;
      cursor: pointer;
      transition: background 0.14s, border-color 0.14s;
    }
    .cmm-item:hover { background: #F6EEDB; border-color: #D8C59E; }
    .cmm-item.active {
      background: #F4E9CF;
      border-color: #9A7738;
      box-shadow: inset 3px 0 0 #8F2D24;
    }
    .cmm-title {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      font-size: 12.5px; font-weight: 700; color: #241911; margin-bottom: 2px;
    }
    .cmm-tag {
      font-size: 9.5px; font-weight: 700; padding: 1px 6px; border-radius: 99px;
      background: rgba(154, 119, 56, 0.18); color: #6E4F16;
    }
    .cmm-tag.ai { background: rgba(42, 77, 105, 0.16); color: #1E4463; }
    .cmm-desc { font-size: 11px; color: #5C4B3B; line-height: 1.38; }
    .cmm-divider { height: 1px; background: #E3D6B8; margin: 3px 2px; }
    .cmm-util {
      text-align: left; border: none; background: transparent; border-radius: 6px;
      padding: 6px 9px; font-size: 11.5px; color: #3D2E1E; cursor: pointer;
    }
    .cmm-util:hover { background: #F3EAD4; }

    /* Các lớp phụ trợ cho Modal Ký ức & Sổ Truy Vết (vẫn giữ sạch khi bấm 🔍 ở bảng Hiện trạng) */
    .layer-fb-box {
      margin-top: 8px; padding: 7px 9px; border-radius: 6px;
      background: rgba(154, 119, 56, 0.08); border: 1px solid rgba(154, 119, 56, 0.3);
      font-size: 11.5px; line-height: 1.45;
    }
    .layer-fb-item { margin-bottom: 4px; }
    .layer-fb-item:last-child { margin-bottom: 0; }
    .layer-pill {
      display: inline-block; font-size: 10px; font-weight: 700; padding: 1px 6px;
      border-radius: 4px; margin-right: 4px; background: #F3ECDC;
      border: 1px solid #C5AF82; color: #2B2118;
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
      font-weight: 700; font-size: 11px; color: #2A4D69; margin-bottom: 5px;
    }
    .agent-council-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 5px; }
    .agent-delta-chip {
      font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 4px;
      background: #FFFDF7; border: 1px solid #C5AF82;
    }
    .agent-delta-chip.pos { color: #265E38; border-color: #6CA37C; }
    .agent-delta-chip.neg { color: #8F2D24; border-color: #C97A73; }
    .agent-rep-line { margin-top: 3px; font-size: 11px; color: #3A2E22; }
    .cited-src-row { margin-top: 5px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: 10.5px; }
    .cited-src-chip {
      background: #FFFDF7; border: 1px solid #C5AF82; border-radius: 4px;
      padding: 1px 5px; font-family: monospace; color: #2A4D69;
    }
    .mem-section {
      background: #F3ECDC; border: 1px solid #C5AF82; border-radius: 8px;
      padding: 10px 12px; margin-bottom: 10px;
    }
    .mem-section-head {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      font-weight: 700; font-size: 12.5px; color: #2B2118; margin-bottom: 7px;
    }
    .mem-row {
      background: #FFFDF7; border: 1px solid #C5AF82; border-radius: 6px;
      padding: 7px 9px; margin-bottom: 6px; font-size: 12px;
      display: flex; justify-content: space-between; gap: 8px; align-items: flex-start;
    }
    .mem-row:last-child { margin-bottom: 0; }
    .mem-src-check { font-size: 11px; color: #8F2D24; margin-top: 3px; }
    .mem-add-grid { display: grid; grid-template-columns: 90px 135px 1fr; gap: 6px; margin-top: 8px; }
    .mem-agent-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .mem-agent-card {
      background: #FFFDF7; border: 1px solid #C5AF82; border-radius: 6px;
      padding: 6px 8px; font-size: 11.5px;
    }
  `;
  document.head.appendChild(style);
}

/* ---------------- MENU CHỌN CHẾ ĐỘ NGAY CẠNH NÚT GỬI (➤ ▾) ---------------- */
export function toggleSimModeMenu(ev) {
  if (ev) ev.stopPropagation();
  const menu = document.getElementById('composer-mode-menu');
  if (!menu) return;
  const opening = !menu.classList.contains('open');
  menu.classList.toggle('open', opening);
  if (opening) refreshAIModeUI();
}

export function closeSimModeMenu() {
  document.getElementById('composer-mode-menu')?.classList.remove('open');
}

export function selectSimMode(mode) {
  const normalizedMode = mode === 'api' ? 'api' : 'local';
  const next = saveAISettings({ mode: normalizedMode });
  closeSimModeMenu();
  refreshAIModeUI();

  if (normalizedMode === 'api' && !hasActiveProviderKey(next)) {
    toast('Chế độ Phân tích Chi tiết (Qua AI) cần khóa API — mời bạn cấu hình trước.');
    openAISettingsModal();
  } else {
    toast(normalizedMode === 'api'
      ? 'Đã chọn: Phân tích Chi tiết (Qua AI • >2.000 từ).'
      : 'Đã chọn: Phân tích Tiêu chuẩn (Mặc định 1.6 • 0đ).');
  }
}

export function setQuickAIMode(mode) {
  selectSimMode(mode);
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
  const activeMode = settings.mode === 'api' ? 'api' : 'local';
  const chip = document.getElementById('chat-active-mode-chip');
  const providerMeta = AI_PROVIDERS[settings.provider];

  document.querySelectorAll('.cmm-item[data-sim-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.simMode === activeMode);
  });

  if (chip) {
    chip.classList.remove('is-ai', 'is-warn');
    if (activeMode === 'api') {
      const ready = hasActiveProviderKey(settings);
      chip.textContent = ready
        ? `Chi tiết AI (${providerMeta?.label?.split(' ')[0] || 'API'})`
        : 'AI • Chưa có khóa';
      chip.classList.add(ready ? 'is-ai' : 'is-warn');
    } else {
      chip.textContent = 'Tiêu chuẩn 1.6';
    }
  }
}

/* ---------------- LỊCH SỬ HỘI THOẠI & HIỂN THỊ VĂN PHONG HỌC THUẬT ---------------- */
function formatProseToHtml(paragraphsOrText, { modeLabel = '', wordCount = 0, sourceNotes = [], mapNote = '' } = {}) {
  const paras = Array.isArray(paragraphsOrText)
    ? paragraphsOrText
    : String(paragraphsOrText || '')
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);

  const proseHtml = `<div class="essay-prose">${paras.map(p => `<p>${escapeHtml(p)}</p>`).join('')}</div>`;

  const metaBits = [];
  if (modeLabel) metaBits.push(modeLabel);
  if (wordCount > 0) metaBits.push(`${wordCount.toLocaleString('vi-VN')} từ`);
  if (mapNote) metaBits.push(mapNote);

  const sourcesHtml = Array.isArray(sourceNotes) && sourceNotes.length > 0
    ? `<details class="essay-sources-details">
         <summary>Tư liệu đối chiếu (${sourceNotes.length})</summary>
         <ul class="essay-sources-list">${sourceNotes.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
       </details>`
    : '';

  const footHtml = (metaBits.length > 0 || sourcesHtml)
    ? `<div class="essay-footnote">
         ${metaBits.length > 0 ? `<div>${escapeHtml(metaBits.join(' • '))}</div>` : ''}
         ${sourcesHtml}
       </div>`
    : '';

  return proseHtml + footHtml;
}

function summarizeMapActionsNote(mapActions) {
  if (!mapActions) return '';
  const parts = [];
  if (mapActions.relocatedCapital) parts.push(`đã dời kinh đô về ${mapActions.relocatedCapital.name}`);
  if (mapActions.newSites?.length) parts.push(`lập ${mapActions.newSites.length} cứ điểm hành chính`);
  if (mapActions.flippedUnits?.length) parts.push(`đổi biên ${mapActions.flippedUnits.length} vùng`);
  if (mapActions.battleFronts?.length) parts.push(`mở ${mapActions.battleFronts.length} mặt trận`);
  return parts.length > 0 ? `Bản đồ: ${parts.join(', ')}` : '';
}

export function renderChatHistory() {
  const br = getActiveBranch();
  const box = document.getElementById('chat-messages');
  if (!br || !box) return;

  box.innerHTML = '';
  const history = Array.isArray(br.chatHistory) ? br.chatHistory : [];

  if (history.length === 0) {
    const welcome = document.createElement('div');
    welcome.className = 'msg system';
    welcome.innerHTML = formatProseToHtml([
      `Phòng phân tích đã đồng bộ bối cảnh ${br.polity || br.name || 'nhánh hiện tại'} tại mốc ${formatYear(br.currentYear)}. Bạn có thể đặt câu hỏi quan sát trực tiếp về đời sống xã hội, kinh tế, quân sự đương thời, hoặc mô tả một biến cố để hệ thống tự mô phỏng diễn biến và cập nhật bản đồ.`
    ], { modeLabel: 'Sẵn sàng đối thoại' });
    box.appendChild(welcome);
    return;
  }

  history.forEach(msg => {
    const div = document.createElement('div');
    div.className = `msg ${msg.role}`;
    if (msg.isHtml) {
      div.innerHTML = (msg.title ? `<div class="msg-title">${escapeHtml(msg.title)}</div>` : '') + msg.content;
    } else {
      div.innerHTML = escapeHtml(msg.content);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

function appendThinkingIndicator(labelText) {
  const box = document.getElementById('chat-messages');
  if (!box) return null;
  const div = document.createElement('div');
  div.className = 'msg system';
  div.id = 'chat-thinking-temp';
  div.innerHTML = `<div class="chat-thinking-bubble"><span class="thinking-dot-pulse"></span><span>${escapeHtml(labelText)}</span></div>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

function removeThinkingIndicator() {
  document.getElementById('chat-thinking-temp')?.remove();
}

export function fillPrompt(text) {
  const input = document.getElementById('intervention-input');
  if (!input) return;
  input.value = text;
  autoResizeComposer(input);
  input.focus();
}

/* ---------------- GHI KẾT QUẢ TỪ API AI / JSON VÀO HỆ THỐNG (CHẠY NGẦM SỐ LIỆU) ---------------- */
async function commitAISimulationResult(br, rawPromptText, normalized, sourceBadge = 'Phân tích Chi tiết AI') {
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

  const isInquiryLike =
    String(event?.category || '').toLowerCase() === 'quan sát'
    || (
      classifyUserPrompt(rawPromptText, br).mode === 'inquiry'
      && (!deltas || ((deltas.economy || 0) === 0 && (deltas.stability || 0) === 0 && (deltas.logistics || 0) === 0))
      && (!Array.isArray(mapPatches) || mapPatches.length === 0)
    );

  /* Ưu tiên văn xuôi dài liền mạch từ article.content */
  const rawEssay = String(article?.content || '').trim()
    || [analysis?.reality, analysis?.shortTerm, analysis?.longTerm].filter(Boolean).join('\n\n');
  const wordCount = rawEssay ? rawEssay.split(/\s+/).length : 0;
  const sourceNotes = [];
  if (audit?.citation) sourceNotes.push(audit.citation);
  if (Array.isArray(citedSources) && citedSources.length > 0) {
    sourceNotes.push(`Mã phiếu sử liệu: ${citedSources.join(', ')}`);
  }

  /* Nếu là câu hỏi quan sát: chỉ trả bài phân tích học thuật, không xáo trộn bản đồ hay chỉ số */
  if (isInquiryLike) {
    br.chatHistory.push({
      role: 'system',
      title: '',
      content: formatProseToHtml(rawEssay, {
        modeLabel: `${sourceBadge} • Quan sát ${formatYear(event.year)}`,
        wordCount,
        sourceNotes
      }),
      isHtml: true
    });
    renderChatHistory();
    store.emit('branch:save');
    return;
  }

  /* Nếu là biến cố can thiệp: cập nhật ngầm 6 Tác nhân, Sổ Phân kỳ, Bản đồ 4 cấp & Bài sử ký */
  const eventId = generateId('alt');
  const effectId = generateId('ef');
  let articleId = null;

  if (rawEssay) {
    articleId = generateId('art');
    await dbAPI.saveArticle({
      id: articleId,
      branchId: br.id,
      branchName: br.name,
      year: event.year,
      title: article?.title || event.title,
      content: rawEssay,
      citation: article?.citation || audit?.citation || '',
      sourceType: article?.sourceType || audit?.sourceType || 'Suy luận AI',
      confidence: article?.confidence ?? audit?.confidence ?? 0.8
    });
  }

  const appliedAgentDeltas = recordAgentModifier(br, event.year, agentDeltas, event.title) || {};
  recordCanonFromAIResult(
    br,
    { year: event.year, title: event.title, impact: event.impact, summary: event.summary, layerFeedback, canonUpdates },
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
  const mapNote = patchCount > 0 ? `Bản đồ đã cập nhật ${patchCount} điểm chiến lược` : '';

  br.chatHistory.push({
    role: 'system',
    title: '',
    content: formatProseToHtml(rawEssay, {
      modeLabel: `${sourceBadge} • Mốc ${formatYear(event.year)}`,
      wordCount,
      sourceNotes,
      mapNote
    }),
    isHtml: true
  });

  br.altMapEffects.push({
    id: effectId,
    eventId,
    articleId,
    year: event.year,
    title: event.title,
    shortTerm: analysis?.shortTerm || event.summary || '',
    coords: event.coords,
    deltas,
    agentReports,
    appliedAgentDeltas,
    audit,
    layerFeedback,
    citedSources
  });

  if (patchCount > 0) {
    if (!Array.isArray(br.mapPatches)) br.mapPatches = [];
    mapPatches.forEach(p => br.mapPatches.push({ ...p, eventId }));
    br.showMapPatches = true;
  }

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
    summary: event.summary || rawEssay.slice(0, 320),
    description: rawEssay,
    wordCount,
    impact: event.impact,
    isAlt: true
  });

  renderChatHistory();
  store.emit('patches:changed');
  store.emit('chronicle:updated');
  store.emit('year:request', { year: br.currentYear, silent: true });
  store.emit('year:changed');
  if (Array.isArray(event.coords)) {
    store.emit('map:flyTo', { coords: event.coords, zoom: 7, duration: 1.0 });
  }
  document.getElementById('chronicle-badge')?.classList.add('show');
  store.emit('branch:save');
}

/* ---------------- ĐIỂM GỬI HỘI THOẠI CHÍNH (TIÊU CHUẨN 1.6 VS CHI TIẾT AI) ---------------- */
export async function runIntervention() {
  if (isRunningRequest) return;
  store.emit('timeline:stopPlay');

  const inputEl = document.getElementById('intervention-input');
  const rawText = inputEl?.value.trim();
  const br = getActiveBranch();
  if (!rawText || !br) return;

  const settings = getAISettings();
  const activeMode = settings.mode === 'api' ? 'api' : 'local';

  if (activeMode === 'api' && !hasActiveProviderKey(settings)) {
    toast('Chưa có API Key cho chế độ Phân tích Chi tiết — hãy cấu hình khóa API trước.');
    openAISettingsModal();
    return;
  }

  /* Ghi tin nhắn người dùng gọn sạch như khung chat hội thoại */
  br.chatHistory.push({
    role: 'user',
    title: '',
    content: rawText,
    isHtml: false
  });
  inputEl.value = '';
  autoResizeComposer(inputEl);
  renderChatHistory();

  isRunningRequest = true;
  const sendBtn = document.getElementById('btn-sim-send');
  if (sendBtn) sendBtn.disabled = true;

  try {
    /* CHẾ ĐỘ 1 (MẶC ĐỊNH 1.6): PHÂN TÍCH TIÊU CHUẨN TỰ CHỦ ĐA TÁC NHÂN 0Đ */
    if (activeMode === 'local') {
      appendThinkingIndicator('Đang đối chiếu chính sử, phân tích diễn biến và cập nhật địa đồ...');

      const res = await runAutonomousSimulation({
        prompt: rawText,
        branch: br,
        enableOnlineWiki: true,
        applyChanges: true
      });

      removeThinkingIndicator();

      if (res.mode === 'inquiry') {
        br.chatHistory.push({
          role: 'system',
          title: '',
          content: formatProseToHtml(res.paragraphs, {
            modeLabel: `Phân tích Tiêu chuẩn • Quan sát ${formatYear(res.year)}`,
            wordCount: res.wordCount,
            sourceNotes: res.sourceNotes
          }),
          isHtml: true
        });
        renderChatHistory();
        store.emit('branch:save');
        return;
      }

      /* Ghi ngầm biến thiên 6 Tác nhân, lưu bài 1.000–2.000 từ vào IndexedDB & gắn Audit Trail */
      const shortTitle = rawText.length > 64 ? `${rawText.slice(0, 62)}…` : rawText;
      const appliedAgentDeltas = recordAgentModifier(br, res.year, res.agentDeltas, shortTitle) || {};

      const articleId = generateId('art');
      await dbAPI.saveArticle({
        id: articleId,
        branchId: br.id,
        branchName: br.name,
        year: res.year,
        title: `${shortTitle} (${formatYear(res.year)})`,
        content: res.narrative,
        citation: (res.sourceNotes || []).join('; '),
        sourceType: 'Mô phỏng Đa tác nhân 1.6',
        confidence: (res.verification?.plausibilityScore || 78) / 100
      });

      const lastEf = br.altMapEffects?.[br.altMapEffects.length - 1];
      if (lastEf) {
        lastEf.articleId = articleId;
        lastEf.appliedAgentDeltas = appliedAgentDeltas;
        lastEf.audit = {
          reason: `Tổng hợp 4 nhịp phản hồi của Hội đồng 6 Tác nhân tại mốc ${formatYear(res.year)}.`,
          sourceType: 'Động cơ Tự mô phỏng 1.6',
          citation: (res.sourceNotes || []).join(' • ') || 'Kho Chính sử cục bộ',
          confidence: (res.verification?.plausibilityScore || 78) / 100
        };
      }
      const lastEv = br.chronicleEvents?.[br.chronicleEvents.length - 1];
      if (lastEv) lastEv.articleId = articleId;

      br.isCounterfactual = true;
      br.isAlt = true;
      if (res.year > br.currentYear) br.currentYear = res.year;
      updateBranchIndicatorUI();

      br.chatHistory.push({
        role: 'system',
        title: '',
        content: formatProseToHtml(res.paragraphs, {
          modeLabel: `Phân tích Tiêu chuẩn • Mốc ${formatYear(res.year)}`,
          wordCount: res.wordCount,
          sourceNotes: res.sourceNotes,
          mapNote: summarizeMapActionsNote(res.mapActions)
        }),
        isHtml: true
      });

      renderChatHistory();
      store.emit('patches:changed');
      store.emit('chronicle:updated');
      store.emit('year:request', { year: br.currentYear, silent: true });
      store.emit('year:changed');
      if (Array.isArray(res.focusCoords)) {
        store.emit('map:flyTo', { coords: res.focusCoords, zoom: 7, duration: 1.0 });
      }
      document.getElementById('chronicle-badge')?.classList.add('show');
      store.emit('branch:save');
      return;
    }

    /* CHẾ ĐỘ 2: PHÂN TÍCH CHI TIẾT (QUA API AI >2.000 TỪ) */
    const classification = classifyUserPrompt(rawText, br);
    const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, classification.year));
    const provLabel = AI_PROVIDERS[settings.provider]?.label || settings.provider;
    appendThinkingIndicator(`Đang gửi tới ${provLabel} để phân tích chuyên sâu (>2.000 từ)...`);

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

    removeThinkingIndicator();
    await commitAISimulationResult(br, rawText, response.result, `Phân tích Chi tiết (${response.providerLabel})`);
  } catch (err) {
    removeThinkingIndicator();
    console.error('[Intervention] Lỗi mô phỏng:', err);
    br.chatHistory.push({
      role: 'system',
      title: '',
      content: `<div style="color:var(--crimson, #8F2D24);font-size:12.5px;">Không thể hoàn tất phân tích: ${escapeHtml(err.message || 'Lỗi kết nối hoặc dữ liệu.')}</div>`,
      isHtml: true
    });
    renderChatHistory();
    store.emit('branch:save');
    toast(err.message || 'Không thể hoàn tất mô phỏng.');
  } finally {
    isRunningRequest = false;
    if (sendBtn) sendBtn.disabled = false;
    refreshAIModeUI();
  }
}

export async function copyGeminiBridge() {
  const br = getActiveBranch();
  if (!br) return;
  const draft = document.getElementById('intervention-input')?.value.trim() || '';
  const classification = classifyUserPrompt(draft, br);
  const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, classification.year));

  const pkg = await buildBridgePackage({
    branch: br,
    year: targetYear,
    phase: getPhaseForYear(br, targetYear),
    promptText: draft,
    statsConfig: br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG
  });

  navigator.clipboard.writeText(pkg.combinedPrompt).then(() => {
    toast('Đã sao chép gói ngữ cảnh 1.6 vào bộ nhớ tạm.');
  }).catch(() => {
    toast('Trình duyệt chặn tự sao chép. Hãy kiểm tra quyền Clipboard.');
  });
}

/* ---------------- CÁC HỘP THOẠI CẤU HÌNH API, KÝ ỨC, NHẬP JSON & SỔ TRUY VẾT ---------------- */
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
      <div class="agent-council-head">◈ Hội đồng 6 Tác nhân (Code đã chốt biên độ ±18)</div>
      ${chipsHtml ? `<div class="agent-council-chips">${chipsHtml}</div>` : ''}
      ${linesHtml}
    </div>
  `;
}

function mountAIModals() {
  const root = document.getElementById('modals-root') || document.body;

  if (!document.getElementById('ai-settings-modal-backdrop')) {
    const m1 = document.createElement('div');
    m1.id = 'ai-settings-modal-backdrop';
    m1.className = 'modal-backdrop';
    m1.innerHTML = `
      <div class="modal-card ai-modal-card" role="dialog" aria-modal="true" aria-labelledby="ai-set-title">
        <div class="ai-modal-head">
          <h3 id="ai-set-title">Cấu Hình Chế Độ Phân Tích & Khóa API Cục Bộ</h3>
          <button type="button" class="ai-modal-close" onclick="closeAISettingsModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body">
          <div class="ai-security-note">
            Khóa API chỉ lưu cục bộ trong <code>localStorage</code> trên máy bạn — không ghi vào tệp sao lưu <code>.json</code>.
          </div>

          <label class="ai-field">
            <span>Chế độ mặc định của Khung Hội Thoại</span>
            <select id="ai-set-mode">
              <option value="local">Phân tích Tiêu chuẩn (Mặc định 1.6 • 0đ • 1.000–2.000 từ)</option>
              <option value="api">Phân tích Chi tiết (Qua API AI • >2.000 từ)</option>
            </select>
          </label>

          <label class="ai-field">
            <span>Nhà cung cấp API cho chế độ Phân tích Chi tiết</span>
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
          <h3 id="ai-json-title">Nhập JSON Phân Tích Thủ Công (Dự Phòng)</h3>
          <button type="button" class="ai-modal-close" onclick="closeAIJsonImportModal()" aria-label="Đóng">×</button>
        </div>
        <div class="ai-modal-body">
          <p class="ai-hint">
            Dùng khi bạn muốn nhập trực tiếp gói JSON chuẩn 1.6 từ bên ngoài. Hệ thống sẽ tự kiểm định, lưu bài phân tích và cập nhật bản đồ 4 cấp thành.
          </p>
          <textarea id="ai-json-textarea" class="ai-json-textarea" placeholder='{"schemaVersion":"1.6","event":{...},"article":{...},"mapPatches":[...]}'></textarea>
          <div class="ai-modal-actions">
            <button type="button" class="mini-btn" onclick="copyGeminiBridge()">📋 Chép gói ngữ cảnh</button>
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
          <h3 id="mem-ctx-title">Sổ Phân Kỳ Cứng & Ký Ức Nhánh</h3>
          <button type="button" class="panel-close" onclick="closeMemoryContextModal()">✕</button>
        </div>
        <div class="modal-body modal-scroll" id="memory-context-body"></div>
        <div class="modal-foot">
          <button type="button" class="btn-primary" onclick="closeMemoryContextModal()">Đóng</button>
        </div>
      </div>
    `;
    m4.addEventListener('click', (e) => { if (e.target === m4) closeMemoryContextModal(); });
    root.appendChild(m4);
  }
}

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

  body.innerHTML = `
    <div class="mem-section">
      <div class="mem-section-head">
        <span>1. Trạng thái Hội đồng 6 Tác nhân đang vận hành ngầm (${escapeHtml(formatYear(br.currentYear))})</span>
      </div>
      <div class="mem-agent-grid">${agentCardsHtml}</div>
    </div>

    <div class="mem-section">
      <div class="mem-section-head">
        <span>2. Sổ Phân kỳ Cứng (Canon Ledger — ${canonList.length} mốc bất biến)</span>
      </div>
      ${canonRows}
      <div class="mem-add-grid">
        <input type="number" id="canon-add-year" value="${br.currentYear}" placeholder="Năm" />
        <select id="canon-add-layer">
          <option value="1">Tầng 1 • Tự nhiên</option>
          <option value="2">Tầng 2 • Xã hội</option>
          <option value="3" selected>Tầng 3 • Thể chế</option>
          <option value="4">Tầng 4 • Mạng lưới</option>
        </select>
        <input type="text" id="canon-add-fact" placeholder="Ghi sự thật bất biến mới cho nhánh..." />
      </div>
      <div style="display:flex; justify-content:flex-end; margin-top:6px;">
        <button type="button" class="mini-btn" onclick="addManualCanonEntry()">+ Ghi vào Sổ Phân kỳ</button>
      </div>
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
  await renderMemoryContextModal();
  toast('Đã ghi mốc mới vào Sổ Phân kỳ Cứng.');
}

export async function deleteCanonEntry(canonId) {
  const br = getActiveBranch();
  if (!br || !Array.isArray(br.canonLedger)) return;
  br.canonLedger = br.canonLedger.filter(c => c.id !== canonId);
  store.emit('branch:save');
  await renderMemoryContextModal();
  toast('Đã gỡ mốc khỏi Sổ Phân kỳ Cứng.');
}

export function openAISettingsModal() {
  const settings = getAISettings();
  const modeSel = document.getElementById('ai-set-mode');
  const provSel = document.getElementById('ai-set-provider');
  if (modeSel) modeSel.value = settings.mode === 'api' ? 'api' : 'local';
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
  const mode = document.getElementById('ai-set-mode')?.value === 'api' ? 'api' : 'local';
  const provider = document.getElementById('ai-set-provider')?.value || 'gemini';
  const apiKey = document.getElementById('ai-set-apikey')?.value || '';
  const model = document.getElementById('ai-set-model')?.value || '';
  const endpoint = document.getElementById('ai-set-endpoint')?.value || '';

  saveAISettings({
    mode,
    provider,
    providers: { [provider]: { apiKey, model, endpoint } }
  });

  closeAISettingsModal();
  refreshAIModeUI();
  toast('Đã lưu cấu hình chế độ phân tích & API cục bộ.');
}

export function clearAISettingsKeys() {
  if (!confirm('Xóa toàn bộ API Key đã lưu trên trình duyệt này?')) return;
  clearAllAPIKeys();
  const prov = document.getElementById('ai-set-provider')?.value || 'gemini';
  onAIProviderSelectChange(prov);
  refreshAIModeUI();
  toast('Đã xóa sạch toàn bộ API Key khỏi trình duyệt.');
}

export function openAIJsonImportModal() {
  document.getElementById('ai-json-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('ai-json-textarea')?.focus(), 50);
}

export function closeAIJsonImportModal() {
  document.getElementById('ai-json-modal-backdrop')?.classList.remove('open');
}

export async function applyAIJsonFromModal() {
  const br = getActiveBranch();
  const ta = document.getElementById('ai-json-textarea');
  if (!br || !ta) return;

  const raw = ta.value.trim();
  if (!raw) {
    toast('Bạn hãy dán nội dung JSON trước khi ghi vào nhánh.');
    return;
  }

  let normalized;
  try {
    normalized = parseBridgeResponse(raw, {
      year: br.currentYear,
      minYear: br.timelineRange.min,
      maxYear: br.timelineRange.max,
      providerLabel: 'JSON Thủ Công'
    });
  } catch (err) {
    toast(err.message || 'JSON không đúng cấu trúc hợp đồng 1.6.');
    return;
  }

  const promptDraft = document.getElementById('intervention-input')?.value.trim() || '';
  if (promptDraft) {
    br.chatHistory.push({ role: 'user', title: '', content: promptDraft, isHtml: false });
    const inp = document.getElementById('intervention-input');
    if (inp) { inp.value = ''; autoResizeComposer(inp); }
  }

  await commitAISimulationResult(br, promptDraft, normalized, 'Nhập JSON');
  ta.value = '';
  closeAIJsonImportModal();
  toast(`Đã ghi kịch bản "${normalized.event.title}" vào nhánh!`);
}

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
    body.innerHTML = `<div class="audit-empty">Nhánh <strong>${escapeHtml(br.name)}</strong> hiện chưa có biến cố can thiệp cộng/trừ chỉ số nào.</div>`;
    return;
  }

  let totalEco = 0, totalSta = 0, totalLog = 0;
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
      reason: ef.shortTerm || 'Biến thiên ghi nhận từ mô phỏng.',
      sourceType: 'Động cơ Tự mô phỏng 1.6',
      citation: 'Hồ sơ can thiệp nhánh',
      confidence: 0.75
    };
    const confPct = Math.round((Number(audit.confidence) || 0.75) * 100);
    const art = articles[idx];
    const agentHtml = renderAgentReportsHtml(ef.agentReports, ef.appliedAgentDeltas);
    const layerHtml = renderLayerFeedbackHtml(ef.layerFeedback, ef.citedSources);

    return `
      <div class="audit-card-item ${isActiveAtYear ? 'active' : 'future'} ${isFocused ? 'focused' : ''}">
        <div class="audit-item-top">
          <div>
            <span class="audit-year-tag">Năm ${escapeHtml(formatYear(ef.year))}</span>
            <strong class="audit-item-title">${escapeHtml(ef.title || 'Biến cố mô phỏng')}</strong>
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
        <div class="audit-reason"><strong>Căn cứ biến thiên:</strong> ${escapeHtml(audit.reason)}</div>
        ${agentHtml}
        ${layerHtml}
        <div class="audit-meta-footer">
          <span class="audit-source-badge">${escapeHtml(audit.sourceType || 'Mô phỏng 1.6')}</span>
          <span>Độ khả thi: <strong>${confPct}%</strong></span>
          <span class="audit-citation">Nguồn: ${escapeHtml(audit.citation || '—')}</span>
        </div>
        ${art ? `
          <details class="audit-article-box" ${isFocused ? 'open' : ''}>
            <summary>📄 Đọc toàn văn bài phân tích lưu trong kho IDB: "${escapeHtml(art.title)}"</summary>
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
  toggleSimModeMenu, closeSimModeMenu, selectSimMode, setQuickAIMode,
  openAISettingsModal, closeAISettingsModal,
  onAIProviderSelectChange, saveAISettingsFromModal, clearAISettingsKeys,
  openAIJsonImportModal, closeAIJsonImportModal, applyAIJsonFromModal,
  openAuditTrailModal, closeAuditTrailModal,
  openMemoryContextModal, closeMemoryContextModal, addManualCanonEntry, deleteCanonEntry
});