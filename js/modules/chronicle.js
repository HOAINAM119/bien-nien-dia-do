/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MODULES: CHRONICLE.JS
   Quản lý Biên niên sự kiện, Hồ sơ Nhân vật & Kho ảnh nhị phân Blob (IDB v3)
   ============================================================================ */

import { store } from '../core/store.js';
import { dbAPI } from '../core/db.js';
import { compressImageToBlob, escapeHtml, formatYear, generateId } from '../core/utils.js';

let activeSubtab = 'events';
let chronicleFilterMode = 'upToYear';

/* Trạng thái biên tập Sự kiện */
let editingEventId = null;
let tempEventImageData = null;   // Tương thích ảnh Base64 cũ (1.4.4)
let tempEventMediaId = null;     // ID ảnh Blob đã lưu trong media_blobs (1.5)
let tempEventBlob = null;        // Blob mới tải lên chưa bấm Lưu
let tempEventPreviewUrl = null;  // ObjectURL tạm cho khung xem trước

/* Trạng thái biên tập Nhân vật */
let editingCharId = null;
let tempCharPortraitData = null;
let tempCharMediaId = null;
let tempCharBlob = null;
let tempCharPreviewUrl = null;

/* Bộ nhớ đệm mediaId -> ObjectURL tránh giải mã lặp lại */
const mediaUrlCache = new Map();

const getActiveBranch = () => store.get('activeBranch');
const getIllustrations = () => store.get('presets')?.illustrations || {};
const toast = (msg) => store.emit('ui:toast', msg);

/* ---------------- KHỞI TẠO & LẮNG NGHE EVENT BUS ---------------- */
export function initChronicle() {
  store.on('event:coordsPicked', ({ lat, lng }) => finishPickEventCoords(lat, lng));
  store.on('event:cancelPickCoords', ({ silent = false } = {}) => cancelPickEventCoords(silent));
  store.on('branch:loaded', () => renderChronicle());
  store.on('year:changed', () => renderChronicle());
  store.on('chronicle:render', () => renderChronicle());
}

/* ---------------- QUẢN LÝ ẢNH NHỊ PHÂN BLOB (MEDIA_BLOBS) ---------------- */
async function resolveMediaUrl(mediaId) {
  if (!mediaId) return null;
  if (mediaUrlCache.has(mediaId)) return mediaUrlCache.get(mediaId);
  try {
    const rec = await dbAPI.getMediaBlob(mediaId);
    if (rec && rec.blob) {
      const url = URL.createObjectURL(rec.blob);
      mediaUrlCache.set(mediaId, url);
      return url;
    }
  } catch (err) {
    console.warn(`[Chronicle] Không đọc được media "${mediaId}":`, err);
  }
  return null;
}

function hydrateMediaImages(container) {
  if (!container) return;
  const imgs = container.querySelectorAll('img[data-media-id]');
  imgs.forEach(async (img) => {
    const mediaId = img.dataset.mediaId;
    const url = await resolveMediaUrl(mediaId);
    if (url && img.dataset.mediaId === mediaId) {
      img.src = url;
    }
  });
}

function revokeTempPreview(kind) {
  if (kind === 'event' && tempEventPreviewUrl) {
    URL.revokeObjectURL(tempEventPreviewUrl);
    tempEventPreviewUrl = null;
  }
  if (kind === 'char' && tempCharPreviewUrl) {
    URL.revokeObjectURL(tempCharPreviewUrl);
    tempCharPreviewUrl = null;
  }
}

/* ---------------- CHUYỂN TAB PHỤ & BỘ LỌC BIÊN NIÊN SỬ ---------------- */
export function switchChronicleSubtab(tab) {
  activeSubtab = tab;
  const isEvents = tab === 'events';
  document.getElementById('events-list').style.display = isEvents ? 'block' : 'none';
  document.getElementById('chars-list').style.display = isEvents ? 'none' : 'grid';
  document.getElementById('subtab-events')?.classList.toggle('active', isEvents);
  document.getElementById('subtab-chars')?.classList.toggle('active', !isEvents);
  const filterWrap = document.getElementById('chronicle-filter-wrap');
  if (filterWrap) filterWrap.style.visibility = isEvents ? 'visible' : 'hidden';
  document.getElementById('btn-add-event').style.display = isEvents ? 'inline-block' : 'none';
  document.getElementById('btn-add-char').style.display = isEvents ? 'none' : 'inline-block';
}

export function setChronicleFilter(mode) {
  chronicleFilterMode = mode;
  document.getElementById('filter-upto-btn')?.classList.toggle('active', mode === 'upToYear');
  document.getElementById('filter-all-btn')?.classList.toggle('active', mode === 'all');
  renderChronicle();
}

function stripSimpleHtml(str) {
  return String(str || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?strong>/gi, '')
    .replace(/"/g, '"')
    .replace(/'/g, "'")
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/&/g, '&');
}

/* ---------------- TRÌNH SOẠN THẢO SỰ KIỆN ---------------- */
export async function openEventModal(eventId = null) {
  const br = getActiveBranch();
  if (!br) return;
  editingEventId = eventId;
  const ev = eventId ? (br.chronicleEvents || []).find(e => e.id === eventId) : null;

  document.getElementById('event-modal-title').textContent = ev ? 'Chỉnh Sửa Sự Kiện' : 'Thêm Sự Kiện Biên Niên Sử';
  document.getElementById('ev-title').value = ev ? ev.title : '';
  document.getElementById('ev-year').value = ev ? ev.year : br.currentYear;
  document.getElementById('ev-region').value = ev ? ev.region : '';
  document.getElementById('ev-category').value = ev ? ev.category : 'Chính trị - Địa lý';
  document.getElementById('ev-is-alt').checked = ev ? Boolean(ev.isAlt) : Boolean(br.isAlt);
  document.getElementById('ev-lat').value = ev && ev.coords ? ev.coords[0] : 16.4637;
  document.getElementById('ev-lng').value = ev && ev.coords ? ev.coords[1] : 107.5909;
  document.getElementById('ev-illustration').value = ev && ev.illustration ? ev.illustration : 'mapScroll';
  document.getElementById('ev-caption').value = ev ? (ev.caption || '') : '';
  document.getElementById('ev-summary').value = ev ? stripSimpleHtml(ev.summary) : '';
  document.getElementById('ev-impact').value = ev ? (ev.impact || '') : '';
  document.getElementById('ev-image-file').value = '';

  revokeTempPreview('event');
  tempEventBlob = null;
  tempEventMediaId = ev?.imageMediaId || null;
  tempEventImageData = ev?.imageData || null;

  await updateEventImagePreview();

  document.getElementById('event-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('ev-title')?.focus(), 50);
}

export function closeEventModal() {
  revokeTempPreview('event');
  tempEventBlob = null;
  document.getElementById('event-modal-backdrop')?.classList.remove('open');
}

async function updateEventImagePreview() {
  const wrap = document.getElementById('ev-image-preview-wrap');
  const img = document.getElementById('ev-image-preview');
  if (!wrap || !img) return;

  let src = null;
  if (tempEventPreviewUrl) {
    src = tempEventPreviewUrl;
  } else if (tempEventMediaId) {
    src = await resolveMediaUrl(tempEventMediaId);
  } else if (tempEventImageData) {
    src = tempEventImageData;
  }

  if (src) {
    img.src = src;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

export async function handleEventImageUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const blob = await compressImageToBlob(file, 720, 0.82);
    revokeTempPreview('event');
    tempEventBlob = blob;
    tempEventMediaId = null;
    tempEventImageData = null;
    tempEventPreviewUrl = URL.createObjectURL(blob);
    await updateEventImagePreview();
    toast('Đã nén ảnh sang định dạng WebP gọn nhẹ (sẽ lưu vào kho Blob).');
  } catch (err) {
    console.error('[Chronicle] Lỗi nén ảnh sự kiện:', err);
    toast('Không thể đọc tệp ảnh này.');
  }
}

export function clearEventImage() {
  revokeTempPreview('event');
  tempEventBlob = null;
  tempEventMediaId = null;
  tempEventImageData = null;
  const input = document.getElementById('ev-image-file');
  if (input) input.value = '';
  updateEventImagePreview();
}

export function startPickEventCoords() {
  if (store.get('drawMode')) store.emit('draw:cancel', { silent: true });
  if (store.get('isMeasuringLogistics')) store.emit('ruler:toggle', false);

  store.setState({ isPickingCoords: true }, null);
  document.getElementById('event-modal-backdrop')?.classList.remove('open');
  store.emit('view:switch', 'map');
  document.getElementById('map')?.classList.add('drawing-active');

  const textEl = document.getElementById('draw-status-text');
  if (textEl) textEl.textContent = 'Nhấp chuột trái lên bản đồ để lấy tọa độ cho sự kiện đang biên tập.';
  ['draw-input-switch', 'draw-balance-row', 'btn-draw-undo', 'btn-draw-finish'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.getElementById('draw-status-bar')?.classList.add('show');
}

export function finishPickEventCoords(lat, lng) {
  store.setState({ isPickingCoords: false }, null);
  document.getElementById('map')?.classList.remove('drawing-active');
  document.getElementById('draw-status-bar')?.classList.remove('show');

  store.emit('view:switch', 'chronicle');
  document.getElementById('event-modal-backdrop')?.classList.add('open');
  toast(`Đã lấy tọa độ từ bản đồ: ${lat}, ${lng}`);
}

export function cancelPickEventCoords(silent = false) {
  store.setState({ isPickingCoords: false }, null);
  document.getElementById('map')?.classList.remove('drawing-active');
  document.getElementById('draw-status-bar')?.classList.remove('show');
  if (!silent) {
    store.emit('view:switch', 'chronicle');
    document.getElementById('event-modal-backdrop')?.classList.add('open');
  }
}

export async function saveEventFromModal() {
  const title = document.getElementById('ev-title').value.trim();
  const year = parseInt(document.getElementById('ev-year').value, 10);
  const summary = document.getElementById('ev-summary').value.trim();

  if (!title || Number.isNaN(year) || !summary) {
    toast('Bạn hãy điền đủ Tiêu đề, Năm xảy ra và Nội dung biên niên sử nhé.');
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  const eventId = editingEventId || generateId('ev');
  let finalMediaId = tempEventMediaId;
  let finalImageData = tempEventImageData;

  if (tempEventBlob) {
    finalMediaId = generateId('media_ev');
    await dbAPI.saveMediaBlob(finalMediaId, tempEventBlob, { ownerType: 'event', ownerId: eventId });
    mediaUrlCache.set(finalMediaId, URL.createObjectURL(tempEventBlob));
    finalImageData = null;
  }

  const lat = parseFloat(document.getElementById('ev-lat').value);
  const lng = parseFloat(document.getElementById('ev-lng').value);

  const payload = {
    id: eventId,
    year,
    region: document.getElementById('ev-region').value.trim() || 'Chưa ghi địa danh',
    category: document.getElementById('ev-category').value.trim() || 'Sự kiện lịch sử',
    title,
    coords: [Number.isNaN(lat) ? 16.4637 : lat, Number.isNaN(lng) ? 107.5909 : lng],
    illustration: document.getElementById('ev-illustration').value,
    imageMediaId: finalMediaId,
    imageData: finalImageData,
    caption: document.getElementById('ev-caption').value.trim() || title,
    summary,
    summaryIsHtml: false,
    impact: document.getElementById('ev-impact').value.trim() || 'Đang cập nhật đánh giá hệ quả',
    isAlt: document.getElementById('ev-is-alt').checked
  };

  if (!Array.isArray(br.chronicleEvents)) br.chronicleEvents = [];

  if (editingEventId) {
    const idx = br.chronicleEvents.findIndex(e => e.id === editingEventId);
    if (idx >= 0) br.chronicleEvents[idx] = payload;
  } else {
    br.chronicleEvents.push(payload);
  }

  const wasEdit = Boolean(editingEventId);
  closeEventModal();

  if (chronicleFilterMode === 'upToYear' && year > br.currentYear) {
    if (year <= br.timelineRange.max && year >= br.timelineRange.min) {
      store.emit('year:request', { year, silent: true });
    } else {
      setChronicleFilter('all');
    }
  } else {
    renderChronicle();
  }

  store.emit('chronicle:updated');
  store.emit('branch:save');
  toast(wasEdit ? `Đã cập nhật sự kiện "${title}".` : `Đã thêm sự kiện năm ${formatYear(year)} vào nhánh "${br.name}".`);
}

export function deleteEvent(eventId) {
  if (!confirm('Bạn có chắc muốn xóa sự kiện này khỏi Biên niên sử của nhánh hiện tại không?')) return;
  const br = getActiveBranch();
  if (!br) return;
  br.chronicleEvents = (br.chronicleEvents || []).filter(e => e.id !== eventId);
  renderChronicle();
  store.emit('chronicle:updated');
  store.emit('branch:save');
  toast('Đã xóa sự kiện khỏi Biên niên sử.');
}

/* ---------------- TRÌNH SOẠN THẢO NHÂN VẬT ---------------- */
export async function openCharModal(charId = null) {
  const br = getActiveBranch();
  if (!br) return;
  editingCharId = charId;
  const ch = charId ? (br.historicalCharacters || []).find(c => c.id === charId) : null;

  document.getElementById('char-modal-title').textContent = ch ? 'Chỉnh Sửa Hồ Sơ Nhân Vật' : 'Thêm Hồ Sơ Nhân Vật';
  document.getElementById('ch-name').value = ch ? ch.name : '';
  document.getElementById('ch-role').value = ch ? ch.role : '';
  document.getElementById('ch-region').value = ch ? (ch.region || '') : '';
  document.getElementById('ch-stance').value = ch ? (ch.stance || '') : '';
  document.getElementById('ch-bio').value = ch ? ch.bio : '';
  document.getElementById('ch-portrait-file').value = '';

  revokeTempPreview('char');
  tempCharBlob = null;
  tempCharMediaId = ch?.portraitMediaId || null;
  tempCharPortraitData = ch?.portraitData || null;

  await updateCharPortraitPreview();

  document.getElementById('char-modal-backdrop')?.classList.add('open');
  setTimeout(() => document.getElementById('ch-name')?.focus(), 50);
}

export function closeCharModal() {
  revokeTempPreview('char');
  tempCharBlob = null;
  document.getElementById('char-modal-backdrop')?.classList.remove('open');
}

async function updateCharPortraitPreview() {
  const wrap = document.getElementById('ch-portrait-preview-wrap');
  const img = document.getElementById('ch-portrait-preview');
  if (!wrap || !img) return;

  let src = null;
  if (tempCharPreviewUrl) {
    src = tempCharPreviewUrl;
  } else if (tempCharMediaId) {
    src = await resolveMediaUrl(tempCharMediaId);
  } else if (tempCharPortraitData) {
    src = tempCharPortraitData;
  }

  if (src) {
    img.src = src;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

export async function handleCharPortraitUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const blob = await compressImageToBlob(file, 320, 0.82);
    revokeTempPreview('char');
    tempCharBlob = blob;
    tempCharMediaId = null;
    tempCharPortraitData = null;
    tempCharPreviewUrl = URL.createObjectURL(blob);
    await updateCharPortraitPreview();
    toast('Đã nén chân dung sang WebP gọn nhẹ (sẽ lưu vào kho Blob).');
  } catch (err) {
    console.error('[Chronicle] Lỗi nén chân dung:', err);
    toast('Không thể đọc tệp ảnh chân dung.');
  }
}

export function clearCharPortrait() {
  revokeTempPreview('char');
  tempCharBlob = null;
  tempCharMediaId = null;
  tempCharPortraitData = null;
  const input = document.getElementById('ch-portrait-file');
  if (input) input.value = '';
  updateCharPortraitPreview();
}

export async function saveCharFromModal() {
  const name = document.getElementById('ch-name').value.trim();
  const role = document.getElementById('ch-role').value.trim();
  const bio = document.getElementById('ch-bio').value.trim();

  if (!name || !role || !bio) {
    toast('Bạn hãy nhập đủ Họ tên, Chức danh và Tiểu sử nhân vật nhé.');
    return;
  }

  const br = getActiveBranch();
  if (!br) return;
  const charId = editingCharId || generateId('char');
  let finalMediaId = tempCharMediaId;
  let finalPortraitData = tempCharPortraitData;

  if (tempCharBlob) {
    finalMediaId = generateId('media_ch');
    await dbAPI.saveMediaBlob(finalMediaId, tempCharBlob, { ownerType: 'character', ownerId: charId });
    mediaUrlCache.set(finalMediaId, URL.createObjectURL(tempCharBlob));
    finalPortraitData = null;
  }

  const payload = {
    id: charId,
    name,
    role,
    region: document.getElementById('ch-region').value.trim() || 'Toàn quốc',
    stance: document.getElementById('ch-stance').value.trim() || 'Chưa phân loại lập trường',
    portraitMediaId: finalMediaId,
    portraitData: finalPortraitData,
    bio
  };

  if (!Array.isArray(br.historicalCharacters)) br.historicalCharacters = [];

  if (editingCharId) {
    const idx = br.historicalCharacters.findIndex(c => c.id === editingCharId);
    if (idx >= 0) br.historicalCharacters[idx] = payload;
  } else {
    br.historicalCharacters.push(payload);
  }

  const wasEdit = Boolean(editingCharId);
  closeCharModal();
  renderChronicle();
  store.emit('branch:save');
  toast(wasEdit ? `Đã cập nhật hồ sơ "${name}".` : `Đã thêm nhân vật "${name}".`);
}

export function deleteCharacter(charId) {
  if (!confirm('Bạn có chắc muốn xóa hồ sơ nhân vật này không?')) return;
  const br = getActiveBranch();
  if (!br) return;
  br.historicalCharacters = (br.historicalCharacters || []).filter(c => c.id !== charId);
  renderChronicle();
  store.emit('branch:save');
  toast('Đã xóa hồ sơ nhân vật.');
}

/* ---------------- HIỂN THỊ DANH SÁCH BIÊN NIÊN SỬ & NHÂN VẬT ---------------- */
export function renderChronicle() {
  const br = getActiveBranch();
  if (!br) return;

  const filterNote = chronicleFilterMode === 'all'
    ? `Nhánh "${br.name}" • Toàn bộ sự kiện`
    : `Nhánh "${br.name}" • Đến năm ${formatYear(br.currentYear)}`;
  const subEl = document.getElementById('chronicle-subtitle');
  if (subEl) subEl.textContent = `Ghi chép đồng bộ theo mốc thời gian (${filterNote})`;

  const illustrations = getIllustrations();
  const listEl = document.getElementById('events-list');
  const allEvents = br.chronicleEvents || [];
  const visibleEvents = (chronicleFilterMode === 'all'
    ? [...allEvents]
    : allEvents.filter(ev => ev.year <= br.currentYear)
  ).sort((a, b) => b.year - a.year);

  if (listEl) {
    if (visibleEvents.length === 0) {
      listEl.innerHTML = '<p style="text-align:center; color: var(--ink-muted); padding: 20px;">Chưa có sự kiện nào ở mốc năm này. Bạn có thể bấm <strong>+ Thêm Sự kiện mới</strong> hoặc chuyển sang <strong>Hiện toàn bộ sự kiện</strong>.</p>';
    } else {
      listEl.innerHTML = visibleEvents.map(ev => {
        let artHtml = '';
        if (ev.imageMediaId) {
          const cached = mediaUrlCache.get(ev.imageMediaId) || '';
          artHtml = `<img class="event-photo" data-media-id="${escapeHtml(ev.imageMediaId)}" src="${cached}" alt="${escapeHtml(ev.caption || ev.title)}" />`;
        } else if (ev.imageData) {
          artHtml = `<img class="event-photo" src="${ev.imageData}" alt="${escapeHtml(ev.caption || ev.title)}" />`;
        } else {
          artHtml = illustrations[ev.illustration] || illustrations.mapScroll || '';
        }

        const isPreformattedAlt = ev.summaryIsHtml || (ev.isAlt && String(ev.summary).includes('<strong>Biến cố khởi phát:</strong>'));
        const summaryHtml = isPreformattedAlt
          ? ev.summary
          : escapeHtml(ev.summary).replace(/\n/g, '<br>');

        const hasCoords = Array.isArray(ev.coords) && ev.coords.length >= 2;
        const locateBtnHtml = hasCoords
          ? `<button class="locate-link" onclick="locateOnMap(${ev.coords[0]}, ${ev.coords[1]})">Xem tọa độ trên bản đồ →</button>`
          : '';

        return `
          <article class="event-card ${ev.isAlt ? 'counterfactual' : ''}">
            <figure class="event-art">
              ${artHtml}
              <figcaption>${escapeHtml(ev.caption || ev.title)}</figcaption>
            </figure>
            <div class="event-body">
              <div class="event-meta">
                <div class="event-tags">
                  <span class="tag">${formatYear(ev.year)}</span>
                  <span class="tag">${escapeHtml(ev.region)}</span>
                  <span class="tag ${ev.isAlt ? 'alt' : ''}">${ev.isAlt ? 'Nhánh Can Thiệp' : escapeHtml(ev.category)}</span>
                </div>
                <div class="card-edit-actions">
                  <button class="mini-btn" onclick="openEventModal('${ev.id}')">Sửa</button>
                  <button class="mini-btn danger" onclick="deleteEvent('${ev.id}')">Xóa</button>
                </div>
              </div>
              <h3>${escapeHtml(ev.title)}</h3>
              <p>${summaryHtml}</p>
              <div class="impact-line">
                <span><strong>Hệ quả cấu trúc:</strong> ${escapeHtml(ev.impact || '')}</span>
                ${locateBtnHtml}
              </div>
            </div>
          </article>
        `;
      }).join('');
      hydrateMediaImages(listEl);
    }
  }

  const charsEl = document.getElementById('chars-list');
  const chars = br.historicalCharacters || [];
  if (charsEl) {
    if (chars.length === 0) {
      charsEl.innerHTML = '<p style="grid-column: 1 / -1; text-align:center; color: var(--ink-muted); padding: 20px;">Chưa có hồ sơ nhân vật nào. Hãy bấm <strong>+ Thêm Nhân vật mới</strong>.</p>';
    } else {
      charsEl.innerHTML = chars.map(c => {
        let portraitHtml = '';
        if (c.portraitMediaId) {
          const cached = mediaUrlCache.get(c.portraitMediaId) || '';
          portraitHtml = `<img data-media-id="${escapeHtml(c.portraitMediaId)}" src="${cached}" alt="${escapeHtml(c.name)}" />`;
        } else if (c.portraitData) {
          portraitHtml = `<img src="${c.portraitData}" alt="${escapeHtml(c.name)}" />`;
        } else {
          portraitHtml = `<svg width="34" height="34" viewBox="0 0 34 34" xmlns="http://www.w3.org/2000/svg">
              <circle cx="17" cy="12" r="6" fill="none" stroke="#5C4B3B" stroke-width="1.5"/>
              <path d="M6 29 C 7 21, 27 21, 28 29" fill="none" stroke="#5C4B3B" stroke-width="1.5"/>
            </svg>`;
        }

        return `
          <div class="char-card">
            <div class="char-top">
              <div class="char-portrait">${portraitHtml}</div>
              <div>
                <h4>${escapeHtml(c.name)}</h4>
                <div class="char-role">${escapeHtml(c.role)}</div>
              </div>
            </div>
            <div style="font-size:11.5px; color: var(--prussian); font-weight:600;">${escapeHtml(c.region)} • ${escapeHtml(c.stance)}</div>
            <p class="char-desc">${escapeHtml(c.bio).replace(/\n/g, '<br>')}</p>
            <div class="char-foot">
              <button class="mini-btn" onclick="openCharModal('${c.id}')">Sửa</button>
              <button class="mini-btn danger" onclick="deleteCharacter('${c.id}')">Xóa</button>
            </div>
          </div>
        `;
      }).join('');
      hydrateMediaImages(charsEl);
    }
  }
}