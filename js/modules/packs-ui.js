/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — MODULES: PACKS-UI.JS (CHẶNG 2B)
   1. Trình Khởi tạo Giai đoạn Việt Nam tùy ý (đọc packs/eras/vietnam-eras.json)
   2. Hộp thoại Quản lý Gói Cắm Rút (Nhập JSON, Bật/Tắt, Gỡ gói, Tải gói mẫu)
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear } from '../core/utils.js';
import {
  getAvailableEras,
  getInstalledPacks,
  importPackFile,
  togglePackEnabled,
  uninstallPack,
  getStorageTelemetry,
  loadBuiltInEraPack
} from '../core/pack-manager.js';
import { createBranchFromEra, closeAllHeaderMenus } from './branches.js';

const toast = (msg) => store.emit('ui:toast', msg);

let cachedEras = [];
let selectedEraId = null;
let currentEraTab = 'preset';

const PACK_TYPE_LABELS = {
  era: 'Gói Giai đoạn',
  source: 'Gói Nguồn sử liệu',
  asset: 'Gói Tài nguyên',
  feature: 'Gói Tính năng',
  system: 'Gói Hệ thống / API'
};

/* ---------------- CHUẨN HÓA DỮ LIỆU GIAI ĐOẠN ---------------- */
function normalizeEraItem(raw, index = 0) {
  const yearStart = Number(raw.yearStart ?? raw.startYear ?? raw.range?.[0] ?? 1802);
  const yearEnd = Number(raw.yearEnd ?? raw.endYear ?? raw.range?.[1] ?? 1865);
  const defaultYear = Number(raw.defaultYear ?? raw.focusYear ?? yearStart);
  const stats = raw.initialStats || raw.stats || {};
  const coords = Array.isArray(raw.capitalCoords)
    ? raw.capitalCoords
    : (Array.isArray(raw.mapCenter) ? raw.mapCenter : (Array.isArray(raw.center) ? raw.center : [16.15, 106.8]));

  let constraints = [];
  if (Array.isArray(raw.materialConstraints)) constraints = raw.materialConstraints;
  else if (Array.isArray(raw.constraints)) constraints = raw.constraints;
  else if (typeof raw.materialConstraints === 'string' && raw.materialConstraints.trim()) {
    constraints = [raw.materialConstraints.trim()];
  }

  return {
    id: String(raw.id || raw.eraId || `era_${index + 1}`),
    name: String(raw.name || raw.title || `Giai đoạn ${index + 1}`),
    polity: String(raw.polity || raw.stateName || raw.dynasty || raw.name || 'Chính thể Việt Nam'),
    yearStart,
    yearEnd,
    defaultYear: Math.min(Math.max(defaultYear, yearStart), yearEnd),
    capital: String(raw.capital || raw.capitalName || 'Chưa xác định'),
    coords,
    zoom: Number(raw.mapZoom ?? raw.zoom ?? 6),
    summary: String(raw.summary || raw.description || ''),
    constraints,
    initialStats: {
      economy: Number(stats.economy ?? stats.treasury ?? 65),
      stability: Number(stats.stability ?? 65),
      logistics: Number(stats.logistics ?? 55)
    },
    phases: Array.isArray(raw.phases) ? raw.phases : [],
    cities: Array.isArray(raw.cities) ? raw.cities : (Array.isArray(raw.keyCities) ? raw.keyCities : []),
    _packId: raw._packId || 'core',
    _builtIn: Boolean(raw._builtIn)
  };
}

/* ---------------- DỰNG CSS & 2 HỘP THOẠI VÀO #modals-root ---------------- */
function injectPacksUIStyles() {
  if (document.getElementById('packs-ui-styles')) return;
  const style = document.createElement('style');
  style.id = 'packs-ui-styles';
  style.textContent = `
    .pk-header-group { display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
    .pk-header-btn {
      background: var(--bg-card, #FFFDF7); color: var(--ink-dark, #2B2118);
      border: 1px solid var(--gold-border, #C5AF82); border-radius: 6px;
      padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px; transition: all 0.15s ease;
      font-family: inherit;
    }
    .pk-header-btn:hover { background: var(--bg-panel, #F3ECDC); border-color: var(--gold-accent, #9A7738); }
    .pk-header-btn.accent { border-color: var(--crimson, #8F2D24); color: var(--crimson, #8F2D24); }
    .pk-tabs { display: flex; gap: 6px; margin-bottom: 12px; border-bottom: 1px solid var(--gold-border, #C5AF82); padding-bottom: 8px; }
    .pk-tab-btn {
      background: transparent; border: 1px solid transparent; border-radius: 6px;
      padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer;
      color: var(--ink-muted, #5C4B3B); font-family: inherit;
    }
    .pk-tab-btn.active {
      background: var(--bg-panel, #F3ECDC); color: var(--ink-dark, #2B2118);
      border-color: var(--gold-border, #C5AF82);
    }
    .era-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 10px; max-height: 290px; overflow-y: auto; padding-right: 4px; margin-bottom: 12px;
    }
    .era-card {
      background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 8px; padding: 10px; cursor: pointer; text-align: left;
      transition: all 0.15s ease; display: flex; flex-direction: column; gap: 4px;
    }
    .era-card:hover { border-color: var(--gold-accent, #9A7738); background: #FAF3E3; }
    .era-card.selected {
      border: 2px solid var(--crimson, #8F2D24); background: #FDF6EC;
      box-shadow: 0 2px 8px rgba(143, 45, 36, 0.12);
    }
    .era-card-years { font-size: 11px; font-weight: 700; color: var(--crimson, #8F2D24); letter-spacing: 0.2px; }
    .era-card-name { font-size: 13.5px; font-weight: 700; color: var(--ink-dark, #2B2118); line-height: 1.3; }
    .era-card-polity { font-size: 11.5px; color: var(--ink-muted, #5C4B3B); }
    .era-preview-box {
      background: var(--bg-panel, #F3ECDC); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 8px; padding: 11px 13px; font-size: 12.5px; line-height: 1.5;
    }
    .era-preview-meta { display: flex; flex-wrap: wrap; gap: 10px; margin: 6px 0; font-size: 12px; color: var(--ink-dark, #2B2118); }
    .era-tag {
      display: inline-block; background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 4px; padding: 2px 7px; font-size: 11px;
    }
    .pack-telemetry-bar {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px;
    }
    .pack-stat-card {
      background: var(--bg-panel, #F3ECDC); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 7px; padding: 8px 10px; text-align: center;
    }
    .pack-stat-val { font-size: 16px; font-weight: 700; color: var(--ink-dark, #2B2118); }
    .pack-stat-lbl { font-size: 11px; color: var(--ink-muted, #5C4B3B); }
    .pack-list { display: flex; flex-direction: column; gap: 8px; max-height: 310px; overflow-y: auto; }
    .pack-row {
      background: var(--bg-card, #FFFDF7); border: 1px solid var(--gold-border, #C5AF82);
      border-radius: 8px; padding: 10px 12px; display: flex; justify-content: space-between;
      align-items: flex-start; gap: 10px;
    }
    .pack-row.disabled { opacity: 0.62; }
    .pack-row-title { font-weight: 700; font-size: 13px; color: var(--ink-dark, #2B2118); }
    .pack-row-meta { font-size: 11.5px; color: var(--ink-muted, #5C4B3B); margin-top: 3px; }
    .pack-row-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .pack-badge {
      font-size: 10.5px; font-weight: 700; padding: 2px 6px; border-radius: 4px;
      background: var(--bg-panel, #F3ECDC); border: 1px solid var(--gold-border, #C5AF82);
      color: var(--ink-dark, #2B2118); margin-left: 6px;
    }
    .pack-badge.core { border-color: var(--sage, #4E6B52); color: var(--sage, #4E6B52); }
  `;
  document.head.appendChild(style);
}

function mountPacksModals() {
  const root = document.getElementById('modals-root');
  if (!root || document.getElementById('era-modal-backdrop')) return;

  const wrapper = document.createElement('div');
  wrapper.id = 'packs-modals-mount';
  wrapper.innerHTML = `
    <!-- HỘP THOẠI 8: TRÌNH KHỞI TẠO GIAI ĐOẠN LỊCH SỬ VIỆT NAM -->
    <div class="modal-backdrop" id="era-modal-backdrop">
      <div class="modal-card modal-wide">
        <div class="modal-head">
          <h3>Khởi Tạo Nhánh Theo Giai Đoạn Việt Nam</h3>
          <button class="panel-close" onclick="closeEraWizardModal()">✕</button>
        </div>
        <div class="modal-body modal-scroll">
          <div class="pk-tabs">
            <button type="button" class="pk-tab-btn active" id="era-tab-preset" onclick="switchEraWizardTab('preset')">
              Giai đoạn có sẵn (Gói Lõi & Gói mở rộng)
            </button>
            <button type="button" class="pk-tab-btn" id="era-tab-custom" onclick="switchEraWizardTab('custom')">
              Tự nhập mốc thời gian bất kỳ
            </button>
          </div>

          <!-- TAB 1: CHỌN GIAI ĐOẠN CÓ SẴN -->
          <div id="era-pane-preset">
            <div class="era-grid" id="era-preset-grid"></div>
            <div class="era-preview-box" id="era-preset-preview">
              Chọn một giai đoạn phía trên để xem thể chế, mốc năm và lực cản địa lý (Annales).
            </div>
            <div class="form-row-2" style="margin-top:10px;">
              <div class="form-group">
                <label for="era-preset-branch-name">Tên nhánh mới *</label>
                <input type="text" id="era-preset-branch-name" placeholder="VD: Đại Việt thời Lý — Đẩy mạnh thương cảng Vân Đồn" />
              </div>
              <div class="form-group">
                <label for="era-preset-start-year">Năm bắt đầu mô phỏng</label>
                <input type="number" id="era-preset-start-year" min="-5000" max="5000" value="1802" />
              </div>
            </div>
            <div class="form-group">
              <label for="era-preset-desc">Giả thuyết rẽ nhánh / ghi chú nghiên cứu</label>
              <input type="text" id="era-preset-desc" placeholder="VD: Khởi đầu từ bối cảnh giai đoạn này để thử nghiệm cải cách..." />
            </div>
          </div>

          <!-- TAB 2: TỰ NHẬP MỐC THỜI GIAN BẤT KỲ -->
          <div id="era-pane-custom" style="display:none;">
            <div class="form-row-2">
              <div class="form-group">
                <label for="era-custom-name">Tên nhánh thời gian *</label>
                <input type="text" id="era-custom-name" placeholder="VD: Tây Sơn 1789 — Quang Trung cải cách giáo dục" />
              </div>
              <div class="form-group">
                <label for="era-custom-polity">Tên quốc hiệu / Chính thể *</label>
                <input type="text" id="era-custom-polity" placeholder="VD: Đại Việt (Triều Tây Sơn)" />
              </div>
            </div>

            <div class="form-row-3">
              <div class="form-group">
                <label for="era-custom-min">Từ năm (âm = TCN) *</label>
                <input type="number" id="era-custom-min" min="-5000" max="5000" value="1771" />
              </div>
              <div class="form-group">
                <label for="era-custom-max">Đến năm *</label>
                <input type="number" id="era-custom-max" min="-5000" max="5000" value="1820" />
              </div>
              <div class="form-group">
                <label for="era-custom-focus">Năm mở màn *</label>
                <input type="number" id="era-custom-focus" min="-5000" max="5000" value="1789" />
              </div>
            </div>

            <div class="form-row-2">
              <div class="form-group">
                <label for="era-custom-capital">Kinh đô / Trung tâm quyền lực</label>
                <input type="text" id="era-custom-capital" placeholder="VD: Phú Xuân / Phượng Hoàng Trung Đô" />
              </div>
              <div class="form-group">
                <label for="era-custom-region">Khu vực trọng tâm (chọn tọa độ nhanh)</label>
                <select id="era-custom-region">
                  <option value="21.0285,105.8542,7">Đồng bằng Bắc Bộ (Cổ Loa / Thăng Long / Hà Nội)</option>
                  <option value="19.8067,105.7852,7">Bắc Trung Bộ (Hoa Lư / Lam Kinh / Nghệ An)</option>
                  <option value="16.4637,107.5909,7" selected>Trung Bộ (Phú Xuân / Huế / Đà Nẵng)</option>
                  <option value="13.7820,109.2197,7">Nam Trung Bộ (Đồ Bàn / Quy Nhơn / Hội An)</option>
                  <option value="10.7769,106.7009,7">Nam Bộ (Gia Định / Sài Gòn / Đồng bằng sông Cửu Long)</option>
                  <option value="16.1500,106.8000,6">Toàn cảnh lãnh thổ Việt Nam</option>
                </select>
              </div>
            </div>

            <div class="form-row-3-eq">
              <div class="form-group">
                <label for="era-custom-eco">Ngân khố & Vật lực (5–100)</label>
                <input type="number" id="era-custom-eco" min="5" max="100" value="62" />
              </div>
              <div class="form-group">
                <label for="era-custom-sta">Ổn định Nội trị (5–100)</label>
                <input type="number" id="era-custom-sta" min="5" max="100" value="60" />
              </div>
              <div class="form-group">
                <label for="era-custom-log">Hậu cần & Hàng hải (5–100)</label>
                <input type="number" id="era-custom-log" min="5" max="100" value="58" />
              </div>
            </div>

            <div class="form-group">
              <label for="era-custom-constraints">Lực cản vật chất & Bối cảnh Annales (mỗi dòng 1 ý)</label>
              <textarea id="era-custom-constraints" rows="3" placeholder="VD:
Hậu cần Bắc - Nam phụ thuộc gió mùa Đông Bắc và Tây Nam
Ngân khố kiệt quệ sau nhiều năm nội chiến, ruộng đất bỏ hoang"></textarea>
            </div>
          </div>

          <div class="form-group checkbox-row" style="margin-top:8px;">
            <input type="checkbox" id="era-is-alt" checked />
            <label for="era-is-alt">Đánh dấu nhánh phản thực / thí nghiệm sử học (màu đỏ son)</label>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn-outline" onclick="closeEraWizardModal()">Đóng</button>
          <button class="btn-primary" onclick="createBranchFromEraWizard()">Tạo & Mở Nhánh Giai Đoạn</button>
        </div>
      </div>
    </div>

    <!-- HỘP THOẠI 9: KHO GÓI CẮM RÚT (PACK MANAGER) -->
    <div class="modal-backdrop" id="packs-modal-backdrop">
      <div class="modal-card modal-wide">
        <div class="modal-head">
          <h3>Kho Gói Cắm Rút (Micro-Kernel Packs)</h3>
          <button class="panel-close" onclick="closePackManagerModal()">✕</button>
        </div>
        <div class="modal-body modal-scroll">
          <div class="pack-telemetry-bar" id="pack-telemetry-bar">
            <div class="pack-stat-card">
              <div class="pack-stat-val" id="pk-stat-packs">0</div>
              <div class="pack-stat-lbl">Gói ngoài đã cài</div>
            </div>
            <div class="pack-stat-card">
              <div class="pack-stat-val" id="pk-stat-sources">0</div>
              <div class="pack-stat-lbl">Phiếu nguồn sử liệu</div>
            </div>
            <div class="pack-stat-card">
              <div class="pack-stat-val" id="pk-stat-size">0 KB</div>
              <div class="pack-stat-lbl">Dung lượng gói (IDB)</div>
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn-primary" style="flex:0 0 auto; padding:7px 14px;" onclick="triggerPackImport()">+ Nhập tệp gói (.json)</button>
              <button type="button" class="btn-outline" style="padding:7px 12px;" onclick="downloadSampleSourcePack()">Tải gói Nguồn mẫu (.json)</button>
            </div>
            <input type="file" id="pack-import-input" accept=".json,application/json" style="display:none;" onchange="handlePackFileSelected(event)" />
            <span style="font-size:11.5px; color:var(--ink-muted,#5C4B3B);">Hỗ trợ: Gói Giai đoạn, Nguồn, Tài nguyên, Tính năng, Hệ thống</span>
          </div>

          <div class="pack-list" id="pack-manager-list"></div>
        </div>
        <div class="modal-foot">
          <button class="btn-outline" onclick="closePackManagerModal()">Đóng</button>
        </div>
      </div>
    </div>
  `;
  root.appendChild(wrapper);
}

/* ---------------- TỰ GẮN NÚT VÀO THANH TIÊU ĐỀ ---------------- */
function injectHeaderShortcuts() {
  if (document.getElementById('pk-header-shortcuts')) return;
  const indicator = document.getElementById('branch-indicator');
  if (!indicator) return;

  const group = document.createElement('div');
  group.id = 'pk-header-shortcuts';
  group.className = 'pk-header-group';
  group.innerHTML = `
    <button type="button" class="pk-header-btn accent" onclick="openEraWizardModal()" title="Khởi tạo nhánh từ bất kỳ giai đoạn lịch sử Việt Nam nào">
      ✦ Giai đoạn VN
    </button>
    <button type="button" class="pk-header-btn" onclick="openPackManagerModal()" title="Quản lý các Gói Giai đoạn, Nguồn, Tài nguyên và Hệ thống">
      ◫ Kho Gói
    </button>
  `;

  const parentWrap = indicator.parentElement;
  const grandParent = parentWrap?.parentElement;
  if (grandParent && parentWrap.querySelector('#branch-dropdown')) {
    grandParent.insertBefore(group, parentWrap);
  } else if (parentWrap) {
    parentWrap.insertBefore(group, indicator);
  }
}

/* ---------------- LOGIC TRÌNH KHỞI TẠO GIAI ĐOẠN ---------------- */
export async function openEraWizardModal() {
  closeAllHeaderMenus();
  store.emit('timeline:stopPlay');
  const rawEras = await getAvailableEras();
  cachedEras = rawEras.map((item, idx) => normalizeEraItem(item, idx));

  if (!selectedEraId || !cachedEras.some((e) => e.id === selectedEraId)) {
    selectedEraId = cachedEras[0]?.id || null;
  }

  renderEraPresetGrid();
  if (selectedEraId) selectEraCard(selectedEraId);
  switchEraWizardTab('preset');
  document.getElementById('era-modal-backdrop')?.classList.add('open');
}

export function closeEraWizardModal() {
  document.getElementById('era-modal-backdrop')?.classList.remove('open');
}

export function switchEraWizardTab(tab) {
  currentEraTab = tab === 'custom' ? 'custom' : 'preset';
  document.getElementById('era-tab-preset')?.classList.toggle('active', currentEraTab === 'preset');
  document.getElementById('era-tab-custom')?.classList.toggle('active', currentEraTab === 'custom');
  const panePreset = document.getElementById('era-pane-preset');
  const paneCustom = document.getElementById('era-pane-custom');
  if (panePreset) panePreset.style.display = currentEraTab === 'preset' ? 'block' : 'none';
  if (paneCustom) paneCustom.style.display = currentEraTab === 'custom' ? 'block' : 'none';
}

function renderEraPresetGrid() {
  const grid = document.getElementById('era-preset-grid');
  if (!grid) return;
  if (cachedEras.length === 0) {
    grid.innerHTML = '<div style="font-size:12.5px; color:var(--ink-muted);">Chưa nạp được giai đoạn nào. Bạn có thể chuyển sang tab "Tự nhập mốc thời gian bất kỳ".</div>';
    return;
  }

  grid.innerHTML = cachedEras.map((era) => `
    <button type="button" class="era-card ${era.id === selectedEraId ? 'selected' : ''}" onclick="selectEraCard('${escapeHtml(era.id)}')">
      <span class="era-card-years">${escapeHtml(formatYear(era.yearStart))} – ${escapeHtml(formatYear(era.yearEnd))}</span>
      <span class="era-card-name">${escapeHtml(era.name)}</span>
      <span class="era-card-polity">${escapeHtml(era.polity)} • ${escapeHtml(era.capital)}</span>
    </button>
  `).join('');
}

export function selectEraCard(eraId) {
  selectedEraId = eraId;
  const era = cachedEras.find((e) => e.id === eraId);
  renderEraPresetGrid();

  const preview = document.getElementById('era-preset-preview');
  if (!era || !preview) return;

  const constraintsHtml = era.constraints.length > 0
    ? `<ul style="margin:6px 0 0 18px; padding:0;">${era.constraints.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`
    : '<em>Chưa khai báo lực cản vật chất riêng.</em>';

  preview.innerHTML = `
    <div style="font-weight:700; font-size:13.5px;">${escapeHtml(era.name)} — ${escapeHtml(era.polity)}</div>
    <div class="era-preview-meta">
      <span class="era-tag">Khung năm: ${escapeHtml(formatYear(era.yearStart))} → ${escapeHtml(formatYear(era.yearEnd))}</span>
      <span class="era-tag">Kinh đô: ${escapeHtml(era.capital)}</span>
      <span class="era-tag">Chỉ số mở màn: Vật lực ${era.initialStats.economy} • Nội trị ${era.initialStats.stability} • Hậu cần ${era.initialStats.logistics}</span>
    </div>
    <div>${escapeHtml(era.summary)}</div>
    <div style="margin-top:6px;"><strong>Lực cản cấu trúc (Annales):</strong>${constraintsHtml}</div>
  `;

  const nameInput = document.getElementById('era-preset-branch-name');
  const yearInput = document.getElementById('era-preset-start-year');
  const descInput = document.getElementById('era-preset-desc');
  if (nameInput) nameInput.value = `${era.polity} (${formatYear(era.defaultYear)})`;
  if (yearInput) yearInput.value = era.defaultYear;
  if (descInput) descInput.value = era.summary || `Kịch bản khởi đầu giai đoạn ${era.name}`;
}

export async function createBranchFromEraWizard() {
  const isAlt = Boolean(document.getElementById('era-is-alt')?.checked);

  if (currentEraTab === 'preset') {
    const era = cachedEras.find((e) => e.id === selectedEraId);
    if (!era) {
      toast('Hãy chọn một giai đoạn lịch sử trước khi khởi tạo.');
      return;
    }
    const branchName = document.getElementById('era-preset-branch-name')?.value.trim() || era.name;
    const focusYear = Number(document.getElementById('era-preset-start-year')?.value);
    const desc = document.getElementById('era-preset-desc')?.value.trim() || era.summary;

    const validFocus = Number.isFinite(focusYear) ? focusYear : era.defaultYear;
    const minY = Math.min(era.yearStart, validFocus);
    const maxY = Math.max(era.yearEnd, validFocus);

    await createBranchFromEra({
      ...era,
      branchName,
      desc,
      isAlt,
      yearStart: minY,
      yearEnd: maxY,
      defaultYear: validFocus
    });
    closeEraWizardModal();
    return;
  }

  /* Tab tự nhập mốc bất kỳ */
  const branchName = document.getElementById('era-custom-name')?.value.trim();
  const polity = document.getElementById('era-custom-polity')?.value.trim() || branchName;
  const minY = Number(document.getElementById('era-custom-min')?.value);
  const maxY = Number(document.getElementById('era-custom-max')?.value);
  const focusY = Number(document.getElementById('era-custom-focus')?.value);

  if (!branchName) {
    toast('Bạn hãy nhập tên cho nhánh thời gian mới.');
    document.getElementById('era-custom-name')?.focus();
    return;
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || minY >= maxY) {
    toast('Năm bắt đầu phải nhỏ hơn năm kết thúc (nhập số âm cho năm TCN).');
    return;
  }

  const capital = document.getElementById('era-custom-capital')?.value.trim() || 'Trung tâm quyền lực';
  const regionVal = (document.getElementById('era-custom-region')?.value || '16.15,106.8,6').split(',').map(Number);
  const eco = Math.min(100, Math.max(5, Number(document.getElementById('era-custom-eco')?.value) || 60));
  const sta = Math.min(100, Math.max(5, Number(document.getElementById('era-custom-sta')?.value) || 60));
  const log = Math.min(100, Math.max(5, Number(document.getElementById('era-custom-log')?.value) || 55));
  const rawConstraints = document.getElementById('era-custom-constraints')?.value || '';
  const constraints = rawConstraints.split('\n').map((l) => l.trim()).filter(Boolean);

  const clampedFocus = Number.isFinite(focusY) ? Math.min(Math.max(focusY, minY), maxY) : minY;

  await createBranchFromEra({
    id: `custom_${Date.now()}`,
    name: `${polity} (${formatYear(minY)}–${formatYear(maxY)})`,
    branchName,
    polity,
    yearStart: minY,
    yearEnd: maxY,
    defaultYear: clampedFocus,
    capital,
    coords: [regionVal[0] || 16.15, regionVal[1] || 106.8],
    zoom: regionVal[2] || 6,
    summary: constraints[0] || `Khởi tạo tùy biến chính thể ${polity} giai đoạn ${formatYear(minY)}–${formatYear(maxY)}.`,
    desc: constraints[0] || `Nhánh tùy biến từ mốc ${formatYear(clampedFocus)}`,
    constraints,
    initialStats: { economy: eco, stability: sta, logistics: log },
    phases: [],
    cities: [],
    isAlt
  });
  closeEraWizardModal();
}

/* ---------------- LOGIC KHO GÓI CẮM RÚT (PACK MANAGER) ---------------- */
export async function openPackManagerModal() {
  closeAllHeaderMenus();
  await renderPackManagerModal();
  document.getElementById('packs-modal-backdrop')?.classList.add('open');
}

export function closePackManagerModal() {
  document.getElementById('packs-modal-backdrop')?.classList.remove('open');
}

async function renderPackManagerModal() {
  const [telemetry, installed, builtIn] = await Promise.all([
    getStorageTelemetry(),
    getInstalledPacks(),
    loadBuiltInEraPack().catch(() => null)
  ]);

  const elPacks = document.getElementById('pk-stat-packs');
  const elSources = document.getElementById('pk-stat-sources');
  const elSize = document.getElementById('pk-stat-size');
  if (elPacks) elPacks.textContent = String(telemetry.packCount);
  if (elSources) elSources.textContent = String(telemetry.sourceCardCount);
  if (elSize) elSize.textContent = `${telemetry.totalPackKB} KB`;

  const listEl = document.getElementById('pack-manager-list');
  if (!listEl) return;

  const rows = [];
  if (builtIn) {
    const eraCount = Array.isArray(builtIn.eras) ? builtIn.eras.length : 0;
    rows.push(`
      <div class="pack-row">
        <div>
          <div class="pack-row-title">
            ${escapeHtml(builtIn.name || 'Gói Giai đoạn Việt Nam Lõi')}
            <span class="pack-badge core">Gói Lõi</span>
            <span class="pack-badge">${PACK_TYPE_LABELS.era}</span>
          </div>
          <div class="pack-row-meta">
            Mã: <code>${escapeHtml(builtIn.packId || 'core-vietnam-eras')}</code> • Phiên bản ${escapeHtml(builtIn.version || '1.0')} • ${eraCount} giai đoạn lịch sử
          </div>
        </div>
        <div class="pack-row-actions">
          <button type="button" class="mini-btn" onclick="closePackManagerModal(); openEraWizardModal();">Dùng ngay</button>
        </div>
      </div>
    `);
  }

  if (installed.length === 0) {
    rows.push(`
      <div style="text-align:center; padding:18px 12px; color:var(--ink-muted,#5C4B3B); font-size:12.5px; border:1px dashed var(--gold-border,#C5AF82); border-radius:8px;">
        Chưa có gói mở rộng nào được cài thêm. Bạn có thể bấm <strong>"Tải gói Nguồn mẫu (.json)"</strong> rồi nhập thử để kiểm tra kho dữ liệu.
      </div>
    `);
  } else {
    installed.sort((a, b) => (b.installedAt || 0) - (a.installedAt || 0)).forEach((p) => {
      const kb = Math.round(((p.sizeBytes || 0) / 1024) * 10) / 10;
      const typeLabel = PACK_TYPE_LABELS[p.type] || p.type;
      rows.push(`
        <div class="pack-row ${p.enabled ? '' : 'disabled'}">
          <div>
            <div class="pack-row-title">
              ${escapeHtml(p.name)}
              <span class="pack-badge">${escapeHtml(typeLabel)}</span>
            </div>
            <div class="pack-row-meta">
              Mã: <code>${escapeHtml(p.packId)}</code> • v${escapeHtml(p.version)} • ${kb} KB • Tác giả: ${escapeHtml(p.author)}
              ${p.description ? `<br>${escapeHtml(p.description)}` : ''}
            </div>
          </div>
          <div class="pack-row-actions">
            <button type="button" class="mini-btn" onclick="handleTogglePack('${escapeHtml(p.packId)}', ${!p.enabled})">
              ${p.enabled ? 'Đang bật' : 'Đã tắt'}
            </button>
            <button type="button" class="mini-btn danger" onclick="handleUninstallPack('${escapeHtml(p.packId)}')">Gỡ</button>
          </div>
        </div>
      `);
    });
  }

  listEl.innerHTML = rows.join('');
}

export function triggerPackImport() {
  document.getElementById('pack-import-input')?.click();
}

export async function handlePackFileSelected(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const { record, indexedSources } = await importPackFile(file);
    await renderPackManagerModal();
    const extra = indexedSources > 0 ? ` (nạp ${indexedSources} phiếu nguồn)` : '';
    toast(`Đã cài gói "${record.name}"${extra}.`);
  } catch (err) {
    console.error('[PacksUI] Lỗi nhập gói:', err);
    toast(`Không nhập được gói: ${err.message}`);
  } finally {
    event.target.value = '';
  }
}

export async function handleTogglePack(packId, nextEnabled) {
  try {
    await togglePackEnabled(packId, nextEnabled);
    await renderPackManagerModal();
    toast(nextEnabled ? `Đã bật gói "${packId}".` : `Đã tắt gói "${packId}".`);
  } catch (err) {
    toast(`Lỗi cập nhật gói: ${err.message}`);
  }
}

export async function handleUninstallPack(packId) {
  if (!confirm(`Gỡ bỏ gói "${packId}" cùng các phiếu nguồn thuộc gói này?`)) return;
  try {
    await uninstallPack(packId);
    await renderPackManagerModal();
    toast(`Đã gỡ gói "${packId}".`);
  } catch (err) {
    toast(`Lỗi gỡ gói: ${err.message}`);
  }
}

export function downloadSampleSourcePack() {
  const sample = {
    packId: 'vn-annales-sample-sources-v1',
    type: 'source',
    name: 'Tư liệu mẫu: Thủy lợi, Gió mùa & Hậu cần Việt Nam',
    version: '1.0.0',
    author: 'THIÊN DIỄN TRƯỜNG CA',
    description: 'Gói mẫu gồm 2 phiếu nguồn sử học – địa lý để kiểm thử bộ lập chỉ mục kho Sources.',
    sources: [
      {
        id: 'src_monsoon_logistics_01',
        title: 'Hành hải ven bờ Việt Nam theo chế độ gió mùa Đông Bắc – Tây Nam',
        author: 'Tổng hợp Địa lý Lịch sử',
        category: 'Địa lý - Hậu cần',
        yearStart: -500,
        yearEnd: 1900,
        regions: ['Bắc Bộ', 'Trung Bộ', 'Nam Bộ'],
        tags: ['gió mùa', 'hải vận', 'tiếp vận', 'Annales'],
        excerpt: 'Thuyền buồm cổ vận tải lương thực và binh lực Bắc – Nam bị chi phối mạnh bởi mùa gió: gió mùa Đông Bắc (tháng 10–3) thuận đi từ Bắc vào Nam; gió mùa Tây Nam (tháng 5–9) thuận đi từ Nam ra Bắc.'
      },
      {
        id: 'src_red_river_dike_02',
        title: 'Cấu trúc đê điều châu thổ sông Hồng và rủi ro vỡ đê mùa lũ',
        author: 'Tổng hợp Sử liệu Thủy lợi',
        category: 'Kinh tế - Thủy lợi',
        yearStart: 1000,
        yearEnd: 1945,
        regions: ['Đồng bằng Bắc Bộ'],
        tags: ['đê điều', 'sông Hồng', 'lũ lụt', 'thuế nông nghiệp'],
        excerpt: 'Hệ thống đê sông Hồng đòi hỏi huy động dân phu và ngân khố bảo dưỡng thường niên; một đợt vỡ đê lớn thường kéo theo mất mùa, giảm thu thuế điền thổ và gia tăng dân lưu tán trong 1–3 năm tiếp theo.'
      }
    ]
  };

  const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample-pack-vn-sources.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Đã tải tệp gói mẫu sample-pack-vn-sources.json.');
}

/* ---------------- KHỞI TẠO MÔ-ĐUN ---------------- */
export function initPacksUI() {
  injectPacksUIStyles();
  mountPacksModals();
  injectHeaderShortcuts();
  window.addEventListener('packs:changed', () => {
    if (document.getElementById('packs-modal-backdrop')?.classList.contains('open')) {
      renderPackManagerModal();
    }
  });
}