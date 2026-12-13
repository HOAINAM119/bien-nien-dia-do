/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ — MÔ-ĐUN 3: CHRONICLE.JS (BIÊN NIÊN SỬ & NHÂN VẬT — 1.4.3)
   ============================================================================ */

let activeSubtab = 'events';
let chronicleFilterMode = 'upToYear';

let editingEventId = null;
let tempEventImageData = null;

let editingCharId = null;
let tempCharPortraitData = null;

/* ---------------- CHUYỂN TAB PHỤ & BỘ LỌC BIÊN NIÊN SỬ ---------------- */
function switchChronicleSubtab(tab) {
  activeSubtab = tab;
  const isEvents = tab === 'events';
  document.getElementById('events-list').style.display = isEvents ? 'block' : 'none';
  document.getElementById('chars-list').style.display = isEvents ? 'none' : 'grid';
  document.getElementById('subtab-events').classList.toggle('active', isEvents);
  document.getElementById('subtab-chars').classList.toggle('active', !isEvents);
  document.getElementById('chronicle-filter-wrap').style.visibility = isEvents ? 'visible' : 'hidden';
  document.getElementById('btn-add-event').style.display = isEvents ? 'inline-block' : 'none';
  document.getElementById('btn-add-char').style.display = isEvents ? 'none' : 'inline-block';
}

function setChronicleFilter(mode) {
  chronicleFilterMode = mode;
  document.getElementById('filter-upto-btn').classList.toggle('active', mode === 'upToYear');
  document.getElementById('filter-all-btn').classList.toggle('active', mode === 'all');
  renderChronicle();
}

/* ---------------- NÉN ẢNH TẢI LÊN & XỬ LÝ VĂN BẢN ---------------- */
function compressImageFile(file, maxW, maxH, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        const ratio = Math.min(maxW / width, maxH / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function stripSimpleHtml(str) {
  return String(str || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?strong>/gi, '')
    .replace(/"/g, '"')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>');
}

/* ---------------- TRÌNH SOẠN THẢO SỰ KIỆN ---------------- */
function openEventModal(eventId = null) {
  const br = getActiveBranch();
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

  tempEventImageData = ev && ev.imageData ? ev.imageData : null;
  updateEventImagePreview();

  document.getElementById('event-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('ev-title').focus(), 50);
}

function closeEventModal() {
  document.getElementById('event-modal-backdrop').classList.remove('open');
}

function updateEventImagePreview() {
  const wrap = document.getElementById('ev-image-preview-wrap');
  const img = document.getElementById('ev-image-preview');
  if (tempEventImageData) {
    img.src = tempEventImageData;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

async function handleEventImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    tempEventImageData = await compressImageFile(file, 720, 480, 0.82);
    updateEventImagePreview();
    showToast('Đã tải & tối ưu dung lượng ảnh minh họa.');
  } catch (err) {
    showToast('Không thể đọc tệp ảnh này.');
  }
}

function clearEventImage() {
  tempEventImageData = null;
  document.getElementById('ev-image-file').value = '';
  updateEventImagePreview();
}

function startPickEventCoords() {
  if (drawMode) cancelDrawing(true);
  isPickingCoords = true;

  document.getElementById('event-modal-backdrop').classList.remove('open');
  switchMode('map');
  document.getElementById('map').classList.add('drawing-active');

  document.getElementById('draw-status-text').textContent = 'Nhấp chuột trái lên bản đồ để lấy tọa độ cho sự kiện đang biên tập.';
  document.getElementById('draw-input-switch').style.display = 'none';
  document.getElementById('draw-balance-row').style.display = 'none';
  document.getElementById('btn-draw-undo').style.display = 'none';
  document.getElementById('btn-draw-finish').style.display = 'none';
  document.getElementById('draw-status-bar').classList.add('show');
}

function finishPickEventCoords(lat, lng) {
  isPickingCoords = false;
  document.getElementById('map').classList.remove('drawing-active');
  document.getElementById('draw-status-bar').classList.remove('show');

  switchMode('chronicle');
  document.getElementById('event-modal-backdrop').classList.add('open');
  showToast(`Đã lấy tọa độ từ bản đồ: ${lat}, ${lng}`);
}

function cancelPickEventCoords(silent = false) {
  isPickingCoords = false;
  document.getElementById('map').classList.remove('drawing-active');
  document.getElementById('draw-status-bar').classList.remove('show');
  if (!silent) {
    switchMode('chronicle');
    document.getElementById('event-modal-backdrop').classList.add('open');
  }
}

function saveEventFromModal() {
  const title = document.getElementById('ev-title').value.trim();
  const year = parseInt(document.getElementById('ev-year').value, 10);
  const summary = document.getElementById('ev-summary').value.trim();

  if (!title || isNaN(year) || !summary) {
    showToast('Bạn hãy điền đủ Tiêu đề, Năm xảy ra và Nội dung biên niên sử nhé.');
    return;
  }

  const br = getActiveBranch();
  const lat = parseFloat(document.getElementById('ev-lat').value);
  const lng = parseFloat(document.getElementById('ev-lng').value);

  const payload = {
    id: editingEventId || ('ev-' + Date.now()),
    year,
    region: document.getElementById('ev-region').value.trim() || 'Chưa ghi địa danh',
    category: document.getElementById('ev-category').value.trim() || 'Sự kiện lịch sử',
    title,
    coords: [isNaN(lat) ? 16.4637 : lat, isNaN(lng) ? 107.5909 : lng],
    illustration: document.getElementById('ev-illustration').value,
    imageData: tempEventImageData,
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

  closeEventModal();

  if (chronicleFilterMode === 'upToYear' && year > br.currentYear) {
    if (year <= br.timelineRange.max && year >= br.timelineRange.min) {
      setYear(year, true);
    } else {
      setChronicleFilter('all');
    }
  } else {
    renderChronicle();
  }

  persistWorkspace();
  showToast(editingEventId ? `Đã cập nhật sự kiện "${title}".` : `Đã thêm sự kiện năm ${formatYear(year)} vào nhánh "${br.name}".`);
}

function deleteEvent(eventId) {
  const ok = confirm('Bạn có chắc muốn xóa sự kiện này khỏi Biên niên sử của nhánh hiện tại không?');
  if (!ok) return;
  const br = getActiveBranch();
  br.chronicleEvents = (br.chronicleEvents || []).filter(e => e.id !== eventId);
  renderChronicle();
  persistWorkspace();
  showToast('Đã xóa sự kiện khỏi Biên niên sử.');
}

/* ---------------- TRÌNH SOẠN THẢO NHÂN VẬT ---------------- */
function openCharModal(charId = null) {
  const br = getActiveBranch();
  editingCharId = charId;
  const ch = charId ? (br.historicalCharacters || []).find(c => c.id === charId) : null;

  document.getElementById('char-modal-title').textContent = ch ? 'Chỉnh Sửa Hồ Sơ Nhân Vật' : 'Thêm Hồ Sơ Nhân Vật';
  document.getElementById('ch-name').value = ch ? ch.name : '';
  document.getElementById('ch-role').value = ch ? ch.role : '';
  document.getElementById('ch-region').value = ch ? (ch.region || '') : '';
  document.getElementById('ch-stance').value = ch ? (ch.stance || '') : '';
  document.getElementById('ch-bio').value = ch ? ch.bio : '';
  document.getElementById('ch-portrait-file').value = '';

  tempCharPortraitData = ch && ch.portraitData ? ch.portraitData : null;
  updateCharPortraitPreview();

  document.getElementById('char-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('ch-name').focus(), 50);
}

function closeCharModal() {
  document.getElementById('char-modal-backdrop').classList.remove('open');
}

function updateCharPortraitPreview() {
  const wrap = document.getElementById('ch-portrait-preview-wrap');
  const img = document.getElementById('ch-portrait-preview');
  if (tempCharPortraitData) {
    img.src = tempCharPortraitData;
    wrap.style.display = 'flex';
  } else {
    img.removeAttribute('src');
    wrap.style.display = 'none';
  }
}

async function handleCharPortraitUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    tempCharPortraitData = await compressImageFile(file, 300, 300, 0.82);
    updateCharPortraitPreview();
    showToast('Đã tải & tối ưu ảnh chân dung.');
  } catch (err) {
    showToast('Không thể đọc tệp ảnh chân dung.');
  }
}

function clearCharPortrait() {
  tempCharPortraitData = null;
  document.getElementById('ch-portrait-file').value = '';
  updateCharPortraitPreview();
}

function saveCharFromModal() {
  const name = document.getElementById('ch-name').value.trim();
  const role = document.getElementById('ch-role').value.trim();
  const bio = document.getElementById('ch-bio').value.trim();

  if (!name || !role || !bio) {
    showToast('Bạn hãy nhập đủ Họ tên, Chức danh và Tiểu sử nhân vật nhé.');
    return;
  }

  const br = getActiveBranch();
  const payload = {
    id: editingCharId || ('char-' + Date.now()),
    name,
    role,
    region: document.getElementById('ch-region').value.trim() || 'Toàn quốc',
    stance: document.getElementById('ch-stance').value.trim() || 'Chưa phân loại lập trường',
    portraitData: tempCharPortraitData,
    bio
  };

  if (!Array.isArray(br.historicalCharacters)) br.historicalCharacters = [];

  if (editingCharId) {
    const idx = br.historicalCharacters.findIndex(c => c.id === editingCharId);
    if (idx >= 0) br.historicalCharacters[idx] = payload;
  } else {
    br.historicalCharacters.push(payload);
  }

  closeCharModal();
  renderChronicle();
  persistWorkspace();
  showToast(editingCharId ? `Đã cập nhật hồ sơ "${name}".` : `Đã thêm nhân vật "${name}".`);
}

function deleteCharacter(charId) {
  const ok = confirm('Bạn có chắc muốn xóa hồ sơ nhân vật này không?');
  if (!ok) return;
  const br = getActiveBranch();
  br.historicalCharacters = (br.historicalCharacters || []).filter(c => c.id !== charId);
  renderChronicle();
  persistWorkspace();
  showToast('Đã xóa hồ sơ nhân vật.');
}

/* ---------------- HIỂN THỊ DANH SÁCH BIÊN NIÊN SỬ & NHÂN VẬT ---------------- */
function renderChronicle() {
  const br = getActiveBranch();
  const filterNote = chronicleFilterMode === 'all'
    ? `Nhánh "${br.name}" • Toàn bộ sự kiện`
    : `Nhánh "${br.name}" • Đến năm ${formatYear(br.currentYear)}`;
  document.getElementById('chronicle-subtitle').textContent =
    `Ghi chép đồng bộ theo mốc thời gian (${filterNote})`;

  const listEl = document.getElementById('events-list');
  const allEvents = br.chronicleEvents || [];
  const visibleEvents = (chronicleFilterMode === 'all'
    ? [...allEvents]
    : allEvents.filter(ev => ev.year <= br.currentYear)
  ).sort((a, b) => b.year - a.year);

  if (visibleEvents.length === 0) {
    listEl.innerHTML = '<p style="text-align:center; color: var(--ink-muted); padding: 20px;">Chưa có sự kiện nào ở mốc năm này. Bạn có thể bấm <strong>+ Thêm Sự kiện mới</strong> hoặc chuyển sang <strong>Hiện toàn bộ sự kiện</strong>.</p>';
  } else {
    listEl.innerHTML = visibleEvents.map(ev => {
      const artHtml = ev.imageData
        ? `<img class="event-photo" src="${ev.imageData}" alt="${escapeHtml(ev.caption || ev.title)}" />`
        : (ILLUSTRATIONS[ev.illustration] || ILLUSTRATIONS.mapScroll);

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
  }

  const charsEl = document.getElementById('chars-list');
  const chars = br.historicalCharacters || [];
  if (chars.length === 0) {
    charsEl.innerHTML = '<p style="grid-column: 1 / -1; text-align:center; color: var(--ink-muted); padding: 20px;">Chưa có hồ sơ nhân vật nào. Hãy bấm <strong>+ Thêm Nhân vật mới</strong>.</p>';
  } else {
    charsEl.innerHTML = chars.map(c => {
      const portraitHtml = c.portraitData
        ? `<img src="${c.portraitData}" alt="${escapeHtml(c.name)}" />`
        : `<svg width="34" height="34" viewBox="0 0 34 34" xmlns="http://www.w3.org/2000/svg">
            <circle cx="17" cy="12" r="6" fill="none" stroke="#5C4B3B" stroke-width="1.5"/>
            <path d="M6 29 C 7 21, 27 21, 28 29" fill="none" stroke="#5C4B3B" stroke-width="1.5"/>
          </svg>`;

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
  }
}