/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ — MÔ-ĐUN 5: APP.JS
   (Lõi IndexedDB, Đa nhánh, Thủy văn, Chống đè nhãn, Khung in & Can thiệp 1.4.4)
   ============================================================================ */

/* ============================================================================
   1. BỘ MÁY LƯU TRỮ BỀN VỮNG (INDEXEDDB) & XUẤT/NHẬP DỮ LIỆU
   ============================================================================ */
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadWorkspaceFromDB() {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WORKSPACE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Không đọc được IndexedDB:', err);
    return null;
  }
}

function normalizeAllBranches() {
  if (!workspace || !workspace.branches) return;
  Object.values(workspace.branches).forEach(br => {
    if (!br.timelineRange) {
      br.timelineRange = {
        min: DEFAULT_TIMELINE_MIN,
        max: DEFAULT_TIMELINE_MAX,
        label: 'Toàn khung (1802–1865)'
      };
    }
    if (!br.statsConfig) br.statsConfig = deepClone(DEFAULT_STATS_CONFIG);
    if (!br.statsConfig.labels) br.statsConfig.labels = deepClone(DEFAULT_STATS_CONFIG.labels);
    if (!Array.isArray(br.statKeyframes)) br.statKeyframes = [];
    if (!Array.isArray(br.phases) || br.phases.length === 0) br.phases = createDefaultPhases();
    if (!Array.isArray(br.chronicleEvents)) br.chronicleEvents = [];
    if (!Array.isArray(br.historicalCharacters)) br.historicalCharacters = [];
    if (!Array.isArray(br.altMapEffects)) br.altMapEffects = [];
    if (typeof br.showBaseRivers !== 'boolean') br.showBaseRivers = true;
    if (typeof br.smartLabels !== 'boolean') br.smartLabels = true;
  });
}

async function persistWorkspace() {
  const statusEl = document.getElementById('save-status');
  workspace.id = WORKSPACE_KEY;
  workspace.schemaVersion = '1.4.4';
  workspace.updatedAt = new Date().toISOString();

  if (typeof renderTimelineEventTicks === 'function') {
    renderTimelineEventTicks();
  }

  if (statusEl) statusEl.textContent = '● Đang lưu...';

  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(workspace);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (statusEl) statusEl.textContent = `● Đã lưu lúc ${timeStr}`;
  } catch (err) {
    console.error('Lỗi khi lưu IndexedDB:', err);
    if (statusEl) statusEl.textContent = '● Lỗi lưu tự động';
  }
}

function closeAllHeaderMenus() {
  const dMenu = document.getElementById('data-dropdown');
  const bMenu = document.getElementById('branch-dropdown');
  if (dMenu) dMenu.classList.remove('open');
  if (bMenu) bMenu.classList.remove('open');
}

function toggleDataMenu(event) {
  event.stopPropagation();
  const dMenu = document.getElementById('data-dropdown');
  const bMenu = document.getElementById('branch-dropdown');
  if (bMenu) bMenu.classList.remove('open');
  dMenu.classList.toggle('open');
}

document.addEventListener('click', closeAllHeaderMenus);

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportBackupJSON() {
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BienNienDiaDo_DaNhanh_${dateTag}.json`;
  downloadFile(JSON.stringify(workspace, null, 2), filename, 'application/json');
  showToast(`Đã tải xuống tệp sao lưu toàn bộ: ${filename}`);
}

function exportGeoJSON() {
  const br = getActiveBranch();
  const landmasses = br.customLandmasses || [];
  const territories = br.customTerritories || [];
  const routes = br.customRoutes || [];

  if (landmasses.length === 0 && territories.length === 0 && routes.length === 0) {
    showToast(`Nhánh "${br.name}" chưa có vùng đất, lãnh thổ hoặc tuyến đường tự vẽ nào để xuất GeoJSON.`);
    return;
  }

  const features = [];

  landmasses.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    const ring = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    if (ring.length > 0) ring.push([...ring[0]]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id,
        name: item.name,
        branch: br.name,
        layerType: 'landmass',
        terrain: item.terrain || 'delta',
        yearStart: item.yearStart,
        yearEnd: item.yearEnd,
        notes: item.notes || ''
      },
      geometry: { type: 'Polygon', coordinates: [ring] }
    });
  });

  territories.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;
    const ring = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    if (ring.length > 0) ring.push([...ring[0]]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id,
        name: item.name,
        branch: br.name,
        layerType: 'territory',
        yearStart: item.yearStart,
        yearEnd: item.yearEnd,
        color: item.color,
        lineStyle: item.lineStyle,
        notes: item.notes || ''
      },
      geometry: { type: 'Polygon', coordinates: [ring] }
    });
  });

  routes.forEach(item => {
    const lvl = getEffectiveSmoothLevel(item);
    const pts = lvl > 0 ? smoothPolylineChaikin(item.coords, lvl) : item.coords;
    const line = pts.map(([lat, lng]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    features.push({
      type: 'Feature',
      properties: {
        id: item.id,
        name: item.name,
        branch: br.name,
        layerType: item.routeKind === 'river' ? 'river' : 'route',
        yearStart: item.yearStart,
        yearEnd: item.yearEnd,
        color: item.color,
        lineStyle: item.lineStyle,
        notes: item.notes || ''
      },
      geometry: { type: 'LineString', coordinates: line }
    });
  });

  const geojson = {
    type: 'FeatureCollection',
    name: `BienNienDiaDo_${br.name}`,
    generatedAt: new Date().toISOString(),
    features
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BienNienDiaDo_LopTuVe_${dateTag}.geojson`;
  downloadFile(JSON.stringify(geojson, null, 2), filename, 'application/geo+json');
  showToast(`Đã xuất ${features.length} đối tượng của nhánh "${br.name}" sang GeoJSON.`);
}

function triggerImportJSON() {
  document.getElementById('import-file-input').click();
}

function importBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && parsed.branches && typeof parsed.branches === 'object') {
        workspace = { ...createDefaultWorkspace(), ...parsed, id: WORKSPACE_KEY };
      } else if (parsed && Array.isArray(parsed.chronicleEvents) && parsed.worldStats) {
        workspace = migrateLegacyToWorkspace(parsed);
      } else {
        throw new Error('Cấu trúc tệp không hợp lệ');
      }
      stopTimelinePlay();
      normalizeAllBranches();
      await persistWorkspace();
      applyFullWorkspaceToUI();
      showToast('Đã khôi phục dự án từ tệp sao lưu!');
    } catch (err) {
      showToast('Tệp sao lưu bị lỗi hoặc không đúng định dạng Biên Niên Địa Đồ.');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

async function resetCurrentBranchToDefault() {
  const br = getActiveBranch();
  const ok = confirm(`Đặt lại nhánh "${br.name}" về mốc Lịch sử gốc ban đầu? Các nhánh khác vẫn được giữ nguyên.`);
  if (!ok) return;

  stopTimelinePlay();
  cancelDrawing(true);
  toggleLogisticsRuler(false);
  const freshBranch = createDefaultBranchData(br.id, br.name, br.isAlt, br.desc);
  freshBranch.createdAt = br.createdAt;
  workspace.branches[br.id] = freshBranch;

  await persistWorkspace();
  document.getElementById('chronicle-badge').classList.remove('show');
  applyFullWorkspaceToUI();
  map.flyTo([16.15, 106.8], 6, { duration: 0.9 });
  showToast(`Đã đặt lại nhánh "${br.name}" về mốc gốc.`);
}

async function resetAllToDefault() {
  const ok = confirm('Xóa toàn bộ các nhánh phụ, vùng đất/lớp tự vẽ và dữ liệu chỉnh sửa để quay về 1 nhánh Lịch sử gốc duy nhất?');
  if (!ok) return;

  stopTimelinePlay();
  cancelDrawing(true);
  toggleLogisticsRuler(false);
  workspace = createDefaultWorkspace();
  await persistWorkspace();
  document.getElementById('chronicle-badge').classList.remove('show');
  applyFullWorkspaceToUI();
  map.flyTo([16.15, 106.8], 6, { duration: 0.9 });
  showToast('Đã khôi phục toàn bộ kho về mốc Lịch sử gốc.');
}

/* ============================================================================
   2. QUẢN LÝ ĐA NHÁNH THỜI GIAN SONG SONG
   ============================================================================ */
let branchModalMode = 'create';
let renamingBranchId = null;

function toggleBranchMenu(event) {
  event.stopPropagation();
  const bMenu = document.getElementById('branch-dropdown');
  const dMenu = document.getElementById('data-dropdown');
  if (dMenu) dMenu.classList.remove('open');
  const willOpen = !bMenu.classList.contains('open');
  bMenu.classList.toggle('open', willOpen);
  if (willOpen) renderBranchDropdown();
}

function renderBranchDropdown() {
  const listEl = document.getElementById('branch-list');
  const countEl = document.getElementById('branch-count-tag');
  const branchEntries = Object.values(workspace.branches || {});

  countEl.textContent = `${branchEntries.length} nhánh`;

  listEl.innerHTML = branchEntries.map(b => {
    const isActive = b.id === workspace.activeBranchId;
    const customTotal = (b.customLandmasses?.length || 0) + (b.customTerritories?.length || 0) + (b.customRoutes?.length || 0);
    const evTotal = (b.chronicleEvents?.length || 0);
    const dotClass = b.isAlt ? 'dot-alt' : 'dot-main';

    return `
      <div class="branch-row ${isActive ? 'active' : ''}">
        <div class="branch-row-head">
          <button class="branch-select-btn" onclick="switchBranch('${b.id}')">
            <span class="${dotClass}">●</span>
            <span>${escapeHtml(b.name)}</span>
          </button>
          ${isActive ? '<span style="font-size:10.5px; color:var(--sage); font-weight:700;">Đang mở</span>' : ''}
        </div>
        <div class="branch-row-meta">
          Năm ${formatYear(b.currentYear ?? 1832)} • ${evTotal} sự kiện • ${customTotal} lớp tự tạo
          ${b.desc ? `<br><em>${escapeHtml(b.desc)}</em>` : ''}
        </div>
        <div class="branch-row-actions">
          ${!isActive ? `<button class="mini-btn" onclick="switchBranch('${b.id}')">Mở nhánh</button>` : ''}
          <button class="mini-btn" onclick="openRenameBranchModal('${b.id}')">Đổi tên</button>
          ${branchEntries.length > 1 ? `<button class="mini-btn danger" onclick="deleteBranch('${b.id}')">Xóa</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function switchBranch(targetId) {
  if (!workspace.branches[targetId]) return;
  stopTimelinePlay();
  if (drawMode) cancelDrawing(true);
  if (isPickingCoords) cancelPickEventCoords(true);
  if (isMeasuringLogistics) toggleLogisticsRuler(false);

  workspace.activeBranchId = targetId;
  await persistWorkspace();
  closeAllHeaderMenus();
  document.getElementById('chronicle-badge').classList.remove('show');
  applyFullWorkspaceToUI();

  const br = getActiveBranch();
  showToast(`Đã chuyển sang nhánh: "${br.name}" (Năm ${formatYear(br.currentYear)})`);
}

function openCreateBranchModal(sourcePreset = 'clone') {
  closeAllHeaderMenus();
  stopTimelinePlay();
  branchModalMode = 'create';
  renamingBranchId = null;

  const activeBr = getActiveBranch();
  document.getElementById('branch-modal-title').textContent = 'Tạo Nhánh Thời Gian Mới';
  document.getElementById('br-name').value = '';
  document.getElementById('br-source-group').style.display = 'flex';
  document.getElementById('br-source-mode').value = sourcePreset;
  document.getElementById('br-desc').value = sourcePreset === 'clone'
    ? `Rẽ nhánh từ "${activeBr.name}" (mốc năm ${formatYear(activeBr.currentYear)})`
    : 'Kịch bản độc lập khởi đầu từ Lịch sử gốc Đại Nam';
  document.getElementById('br-is-alt').checked = true;

  document.getElementById('branch-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('br-name').focus(), 50);
}

function openRenameBranchModal(branchId) {
  closeAllHeaderMenus();
  const br = workspace.branches[branchId];
  if (!br) return;

  branchModalMode = 'rename';
  renamingBranchId = branchId;

  document.getElementById('branch-modal-title').textContent = 'Đổi Tên & Ghi Chú Nhánh';
  document.getElementById('br-name').value = br.name;
  document.getElementById('br-source-group').style.display = 'none';
  document.getElementById('br-desc').value = br.desc || '';
  document.getElementById('br-is-alt').checked = Boolean(br.isAlt);

  document.getElementById('branch-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('br-name').focus(), 50);
}

function closeBranchModal() {
  const modal = document.getElementById('branch-modal-backdrop');
  if (modal) modal.classList.remove('open');
}

async function saveBranchFromModal() {
  const name = document.getElementById('br-name').value.trim();
  if (!name) {
    showToast('Bạn hãy đặt tên cho nhánh thời gian nhé.');
    document.getElementById('br-name').focus();
    return;
  }

  const desc = document.getElementById('br-desc').value.trim();
  const isAlt = document.getElementById('br-is-alt').checked;

  if (branchModalMode === 'rename' && renamingBranchId && workspace.branches[renamingBranchId]) {
    const br = workspace.branches[renamingBranchId];
    br.name = name;
    br.desc = desc;
    br.isAlt = isAlt;
    if (isAlt) br.isCounterfactual = true;

    closeBranchModal();
    await persistWorkspace();
    applyFullWorkspaceToUI();
    showToast(`Đã cập nhật nhánh "${name}".`);
    return;
  }

  const newId = 'branch-' + Date.now();
  const sourceMode = document.getElementById('br-source-mode').value;
  const activeBr = getActiveBranch();

  let newBranch;
  if (sourceMode === 'clone') {
    newBranch = deepClone(activeBr);
    newBranch.id = newId;
    newBranch.name = name;
    newBranch.desc = desc;
    newBranch.isAlt = isAlt;
    if (isAlt) newBranch.isCounterfactual = true;
    newBranch.createdAt = new Date().toISOString();
  } else {
    newBranch = createDefaultBranchData(newId, name, isAlt, desc);
  }

  workspace.branches[newId] = newBranch;
  workspace.activeBranchId = newId;

  closeBranchModal();
  await persistWorkspace();
  applyFullWorkspaceToUI();
  showToast(`Đã tạo và mở nhánh mới: "${name}".`);
}

async function deleteBranch(branchId) {
  const allIds = Object.keys(workspace.branches || {});
  if (allIds.length <= 1) {
    showToast('Phải giữ lại ít nhất 1 nhánh thời gian trong dự án.');
    return;
  }

  const br = workspace.branches[branchId];
  if (!br) return;
  const ok = confirm(`Bạn có chắc muốn xóa nhánh "${br.name}" cùng toàn bộ dữ liệu riêng của nhánh này không?`);
  if (!ok) return;

  delete workspace.branches[branchId];
  if (workspace.activeBranchId === branchId) {
    workspace.activeBranchId = Object.keys(workspace.branches)[0];
  }

  await persistWorkspace();
  renderBranchDropdown();
  applyFullWorkspaceToUI();
  showToast(`Đã xóa nhánh "${br.name}".`);
}

function updateBranchIndicatorUI() {
  const br = getActiveBranch();
  const count = Object.keys(workspace.branches || {}).length;
  const pill = document.getElementById('branch-indicator');
  pill.textContent = `● Nhánh: ${br.name}${count > 1 ? ` (${count})` : ''} ▾`;
  pill.classList.toggle('alt', Boolean(br.isAlt || br.isCounterfactual));

  const chatSub = document.getElementById('chat-branch-sub');
  if (chatSub) chatSub.textContent = `Đang ghi vào: ${br.name}`;
}

/* ============================================================================
   3. KHỞI TẠO BẢN ĐỒ LEAFLET, 4 LỚP NỀN, SÔNG NGÒI & CHỐNG ĐÈ NHÃN
   ============================================================================ */
const map = L.map('map', {
  center: [16.15, 106.8],
  zoom: 6,
  minZoom: 3,
  maxZoom: 11,
  zoomControl: false
});

L.control.zoom({ position: 'bottomleft' }).addTo(map);

map.createPane('oceanGridPane');
map.getPane('oceanGridPane').style.zIndex = 250;
map.getPane('oceanGridPane').style.pointerEvents = 'none';

map.createPane('landmassPane');
map.getPane('landmassPane').style.zIndex = 360;

map.createPane('riverPane');
map.getPane('riverPane').style.zIndex = 410;

map.createPane('routePane');
map.getPane('routePane').style.zIndex = 425;

map.createPane('draftPane');
map.getPane('draftPane').style.zIndex = 460;

const baseLayers = {
  relief: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 13,
    maxZoom: 13,
    attribution: 'Địa hình: Esri Shaded Relief'
  }),
  physical: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 8,
    maxZoom: 12,
    attribution: 'Địa lý tự nhiên: Esri World Physical'
  }),
  clean: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 16,
    maxZoom: 16,
    attribution: 'Giấy vẽ tối giản: Esri Light Gray Base'
  })
};

let currentBaseLayer = null;
const oceanGridGroup = L.layerGroup().addTo(map);
const landmassGroup = L.layerGroup().addTo(map);
const territoryGroup = L.layerGroup().addTo(map);
const riverGroup = L.layerGroup().addTo(map);
const routeGroup = L.layerGroup().addTo(map);
const customDrawGroup = L.layerGroup().addTo(map);
const markerGroup = L.layerGroup().addTo(map);
const altGroup = L.layerGroup().addTo(map);
const draftDrawGroup = L.layerGroup().addTo(map);

function renderOceanGrid() {
  oceanGridGroup.clearLayers();
  const style = {
    pane: 'oceanGridPane',
    color: '#6C8A8E',
    weight: 0.75,
    opacity: 0.36,
    dashArray: '4 5',
    interactive: false
  };
  for (let lat = -60; lat <= 70; lat += 5) {
    L.polyline([[lat, -180], [lat, 180]], style).addTo(oceanGridGroup);
  }
  for (let lng = -180; lng <= 180; lng += 5) {
    L.polyline([[-70, lng], [75, lng]], style).addTo(oceanGridGroup);
  }
}

function setBaseLayer(key, btnEl, skipSave = false) {
  const br = getActiveBranch();
  const mapEl = document.getElementById('map');

  if (currentBaseLayer) {
    map.removeLayer(currentBaseLayer);
    currentBaseLayer = null;
  }
  oceanGridGroup.clearLayers();
  mapEl.classList.remove('ocean-mode');

  if (key === 'ocean') {
    mapEl.classList.add('ocean-mode');
    renderOceanGrid();
    br.activeBaseLayer = 'ocean';
    if (!skipSave) {
      showToast('Đã bật Mặt biển cổ điển — mở "Lớp" nếu muốn ẩn bản đồ Đại Nam gốc.');
    }
  } else {
    if (!baseLayers[key]) key = 'relief';
    currentBaseLayer = baseLayers[key].addTo(map);
    br.activeBaseLayer = key;
  }

  document.querySelectorAll('.layer-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.layer === br.activeBaseLayer);
  });

  if (!skipSave) persistWorkspace();
}

function toggleBaseVietnam(checked) {
  const br = getActiveBranch();
  br.showBaseVietnam = checked;
  renderBaseMapData();
  persistWorkspace();
}

function toggleBaseRivers(checked) {
  const br = getActiveBranch();
  br.showBaseRivers = checked;
  renderBaseMapData();
  persistWorkspace();
  showToast(checked ? 'Đã bật lớp thủy văn Sông Hồng & Cửu Long.' : 'Đã ẩn lớp thủy văn nền.');
}

function toggleSmartLabels(checked) {
  const br = getActiveBranch();
  br.smartLabels = checked;
  renderSmartMarkersAndEffects();
  persistWorkspace();
  showToast(checked ? 'Đã bật chống đè nhãn & phân cấp theo độ phóng.' : 'Đã tắt chống đè nhãn (hiển thị toàn bộ nhãn).');
}

function renderBaseMapData() {
  const br = getActiveBranch();
  territoryGroup.clearLayers();
  riverGroup.clearLayers();
  routeGroup.clearLayers();

  const stage = getStageLayerForYear(br.currentYear);
  const stageBadge = document.getElementById('stage-layer-badge');
  if (stageBadge) {
    stageBadge.textContent = br.showBaseVietnam !== false ? stage.label : 'Lớp nền Việt Nam: Đang ẩn';
  }

  if (br.showBaseVietnam !== false) {
    stage.regions.forEach(reg => {
      const smoothRegCoords = smoothPolygonChaikin(reg.coords, 2);

      // Viền đôi nổi khối giúp biên giới sắc nét trên nền địa hình
      L.polygon(smoothRegCoords, {
        color: reg.color,
        weight: stage.strokeWeight + 4.2,
        opacity: 0.17,
        fill: false,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25,
        interactive: false
      }).addTo(territoryGroup);

      const poly = L.polygon(smoothRegCoords, {
        color: reg.color,
        weight: stage.strokeWeight,
        opacity: 0.94,
        dashArray: stage.dashArray,
        fillColor: reg.fillColor,
        fillOpacity: stage.fillOpacity,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25
      }).addTo(territoryGroup);

      poly.bindPopup(`
        <div class="popup-title">${escapeHtml(reg.name)}</div>
        <div class="popup-meta">${escapeHtml(reg.info)}<br><em>Lớp giai đoạn: ${escapeHtml(stage.label)} • Năm ${formatYear(br.currentYear)}</em></div>
      `);
    });

    const smoothMaritime = smoothPolylineChaikin(MARITIME_ROUTE, 2);
    L.polyline(smoothMaritime, {
      pane: 'routePane',
      color: '#2A4D69',
      weight: 2,
      dashArray: '6 6',
      opacity: 0.78,
      lineJoin: 'round',
      lineCap: 'round',
      smoothFactor: 0.25
    }).addTo(routeGroup).bindPopup('<div class="popup-title">Tuyến hải vận & tiếp tế Bắc - Nam</div><div class="popup-meta">Mạch vận chuyển lương thực chủ lực giữa Gia Định, Phú Xuân và Bắc Kỳ.</div>');

    if (br.currentYear >= 1858 && br.currentYear <= 1883) {
      L.circle([16.0544, 108.2022], {
        radius: 48000,
        color: '#8F2D24',
        weight: 1.5,
        fillColor: '#8F2D24',
        fillOpacity: 0.16,
        dashArray: '5 4'
      }).addTo(territoryGroup).bindPopup('<div class="popup-title">Điểm nóng quân sự 1858</div><div class="popup-meta">Khu vực giao tranh và phong tỏa tại cửa biển Đà Nẵng.</div>');
    }
  }

  // Lớp thủy văn huyết mạch: Sông Hồng & Hệ thống Cửu Long (Bản 1.4.4)
  if (br.showBaseRivers !== false && Array.isArray(VIETNAM_MAJOR_RIVERS)) {
    VIETNAM_MAJOR_RIVERS.forEach(riv => {
      const smoothRiv = smoothPolylineChaikin(riv.coords, 2);

      L.polyline(smoothRiv, {
        pane: 'riverPane',
        color: '#B5D2E0',
        weight: riv.weight + 3.2,
        opacity: 0.42,
        lineCap: 'round',
        lineJoin: 'round',
        smoothFactor: 0.25,
        interactive: false
      }).addTo(riverGroup);

      L.polyline(smoothRiv, {
        pane: 'riverPane',
        color: '#4F819C',
        weight: riv.weight,
        opacity: 0.88,
        lineCap: 'round',
        lineJoin: 'round',
        smoothFactor: 0.25
      }).addTo(riverGroup).bindPopup(`
        <div class="popup-title">${escapeHtml(riv.name)}</div>
        <div class="popup-meta"><strong>Thủy văn huyết mạch:</strong> ${escapeHtml(riv.info)}</div>
      `);
    });
  }

  renderCustomDrawnLayers();
  renderSmartMarkersAndEffects();
}

function boxesOverlap(a, b, pad = 4) {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  );
}

/* Phân cấp biểu tượng & tự giãn vị trí nhãn chống đè theo độ phóng */
function renderSmartMarkersAndEffects() {
  const br = getActiveBranch();
  markerGroup.clearLayers();
  altGroup.clearLayers();

  const zoom = map.getZoom();
  const useSmart = br.smartLabels !== false;
  const stage = getStageLayerForYear(br.currentYear);

  const candidates = [];

  const visibleEffects = (br.altMapEffects || [])
    .filter(ef => ef.year <= br.currentYear)
    .sort((a, b) => b.year - a.year);

  visibleEffects.forEach((ef, idx) => {
    const popupHtml = `
      <div class="popup-title">[${escapeHtml(br.name)} • ${formatYear(ef.year)}]</div>
      <div class="popup-meta"><strong>${escapeHtml(ef.title)}</strong><br>${escapeHtml(ef.shortTerm)}</div>
    `;

    L.circle(ef.coords, {
      radius: ef.radius || 62000,
      color: '#8F2D24',
      weight: 1.8,
      fillColor: '#C44536',
      fillOpacity: 0.18,
      dashArray: '6 4'
    }).addTo(altGroup).bindPopup(popupHtml);

    candidates.push({
      group: altGroup,
      coords: ef.coords,
      label: `★ Biến cố ${formatYear(ef.year)}`,
      kind: 'alt',
      priority: idx === 0 ? 1 : 2.2,
      minZoom: idx === 0 ? 4 : 6,
      popupHtml
    });
  });

  if (br.showBaseVietnam !== false) {
    const citiesToShow = [...KEY_CITIES, ...(stage.extraCities || [])];
    citiesToShow.forEach(city => {
      candidates.push({
        group: markerGroup,
        coords: city.coords,
        label: city.name,
        kind: city.kind || 'capital',
        priority: city.priority || 2,
        minZoom: city.minZoom || 4,
        popupHtml: `<div class="popup-title">${escapeHtml(city.name)}</div><div class="popup-meta">${escapeHtml(city.desc)}</div>`
      });
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);

  const placedBoxes = [];

  candidates.forEach(item => {
    const pt = map.latLngToLayerPoint(item.coords);
    const estW = Math.max(76, Math.min(188, item.label.length * 6.4 + 26));
    const estH = 24;

    let showPill = true;
    let chosenOffset = [10, -Math.round(estH / 2)];

    if (useSmart) {
      if (zoom < item.minZoom) {
        showPill = false;
      } else {
        const offsets = [
          [10, -Math.round(estH / 2)],
          [-Math.round(estW / 2), -estH - 10],
          [-estW - 10, -Math.round(estH / 2)],
          [-Math.round(estW / 2), 10],
          [8, -estH - 8],
          [-estW - 8, 8]
        ];

        let found = false;
        for (const [dx, dy] of offsets) {
          const box = {
            x1: pt.x + dx,
            y1: pt.y + dy,
            x2: pt.x + dx + estW,
            y2: pt.y + dy + estH
          };
          if (!placedBoxes.some(pb => boxesOverlap(box, pb, 4))) {
            chosenOffset = [dx, dy];
            placedBoxes.push(box);
            found = true;
            break;
          }
        }
        if (!found) showPill = false;
      }
    }

    if (showPill) {
      const cls = item.kind === 'alt'
        ? 'city-pin alt-marker'
        : `city-pin ${item.kind}`;
      const dotHtml = item.kind === 'alt'
        ? '<span class="pulse-dot"></span>'
        : '<span class="dot"></span>';

      const icon = L.divIcon({
        className: '',
        html: `<div class="${cls}">${dotHtml}${escapeHtml(item.label)}</div>`,
        iconSize: null,
        iconAnchor: [-chosenOffset[0], -chosenOffset[1]]
      });

      L.marker(item.coords, { icon })
        .addTo(item.group)
        .bindPopup(item.popupHtml);
    } else {
      const dotCls = item.kind === 'alt'
        ? 'city-dot-only alt'
        : (item.kind === 'port' ? 'city-dot-only port' : 'city-dot-only');

      const dotIcon = L.divIcon({
        className: '',
        html: `<div class="${dotCls}" title="${escapeHtml(item.label)}"></div>`,
        iconSize: [10, 10],
        iconAnchor: [5, 5]
      });

      L.marker(item.coords, { icon: dotIcon })
        .addTo(item.group)
        .bindTooltip(escapeHtml(item.label), { direction: 'top', offset: [0, -6] })
        .bindPopup(item.popupHtml);
    }
  });
}

map.on('zoomend', () => {
  renderSmartMarkersAndEffects();
});

/* ============================================================================
   4. CHẾ ĐỘ KHUNG IN TƯ LIỆU, CHUYỂN GIAO DIỆN & CAN THIỆP NHÂN QUẢ
   ============================================================================ */
function toggleCleanView(forceState) {
  const isCurrentlyClean = document.body.classList.contains('clean-view-active');
  const nextState = typeof forceState === 'boolean' ? forceState : !isCurrentlyClean;

  if (nextState) {
    stopTimelinePlay();
    switchMode('map');
    if (drawMode) cancelDrawing(true);
    if (isMeasuringLogistics) toggleLogisticsRuler(false);
    toggleCustomLayersPanel(false);
    closeAllHeaderMenus();
    updateCleanViewBanner();
  }

  document.body.classList.toggle('clean-view-active', nextState);
  const btn = document.getElementById('btn-clean-view');
  if (btn) btn.classList.toggle('active', nextState);

  setTimeout(() => {
    map.invalidateSize();
    renderSmartMarkersAndEffects();
  }, 80);

  if (nextState) {
    showToast('Đã bật Khung in tư liệu — nhấn Esc hoặc "Thoát khung in" để quay lại.');
  }
}

function renderChatHistory() {
  const br = getActiveBranch();
  const box = document.getElementById('chat-messages');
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

function applyFullWorkspaceToUI() {
  const br = getActiveBranch();
  const vnCheckbox = document.getElementById('toggle-base-vn');
  if (vnCheckbox) vnCheckbox.checked = br.showBaseVietnam !== false;
  const riverCheckbox = document.getElementById('toggle-base-rivers');
  if (riverCheckbox) riverCheckbox.checked = br.showBaseRivers !== false;
  const smartCheckbox = document.getElementById('toggle-smart-labels');
  if (smartCheckbox) smartCheckbox.checked = br.smartLabels !== false;

  setBaseLayer(br.activeBaseLayer || 'relief', null, true);
  updateBranchIndicatorUI();
  renderChatHistory();
  syncTimelineRangeControls();
  setYear(br.currentYear ?? 1832, true);
}

function locateOnMap(lat, lng) {
  switchMode('map');
  setTimeout(() => {
    map.flyTo([lat, lng], 8, { duration: 1.1 });
  }, 120);
}

function switchMode(mode) {
  const mapView = document.getElementById('map-view');
  const chronView = document.getElementById('chronicle-view');
  const btnMap = document.getElementById('btn-map-mode');
  const btnChron = document.getElementById('btn-chronicle-mode');

  if (mode === 'map') {
    mapView.style.display = 'block';
    chronView.style.display = 'none';
    btnMap.classList.add('active');
    btnChron.classList.remove('active');
    setTimeout(() => {
      map.invalidateSize();
      renderSmartMarkersAndEffects();
    }, 60);
  } else {
    stopTimelinePlay();
    if (drawMode) cancelDrawing(true);
    if (isMeasuringLogistics) toggleLogisticsRuler(false);
    mapView.style.display = 'none';
    chronView.style.display = 'block';
    btnMap.classList.remove('active');
    btnChron.classList.add('active');
    document.getElementById('chronicle-badge').classList.remove('show');
    renderChronicle();
  }
}

function toggleChatPanel() {
  document.getElementById('chat-panel').classList.toggle('collapsed');
  setTimeout(() => {
    map.invalidateSize();
    renderSmartMarkersAndEffects();
  }, 260);
}

function fillPrompt(text) {
  const input = document.getElementById('intervention-input');
  input.value = text;
  input.focus();
}

function runIntervention() {
  stopTimelinePlay();
  const inputEl = document.getElementById('intervention-input');
  const rawText = inputEl.value.trim();
  if (!rawText) return;

  const br = getActiveBranch();
  br.chatHistory.push({
    role: 'user',
    title: 'Biến cố can thiệp của bạn',
    content: rawText,
    isHtml: false
  });
  inputEl.value = '';

  const yearMatch = rawText.match(/\b(-?\d{3,4})\b/);
  const parsedYear = yearMatch ? parseInt(yearMatch[1], 10) : (br.currentYear + 2);
  const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parsedYear));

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

  let analysis = {};
  if (lower.includes('tặng') || lower.includes('viện trợ') || lower.includes('súng') || lower.includes('vũ khí') || lower.includes('hơi nước') || lower.includes('công nghệ')) {
    analysis = {
      title: `Tiếp nhận Khí tài & Hiện đại hóa Quân sự (${formatYear(targetYear)})`,
      reality: 'Sở hữu đột biến khí tài hiện đại nhưng vấp phải nút thắt vật chất lớn: thiếu nguồn than đá ổn định, xưởng sửa chữa nồi hơi, đạn dược chuẩn hóa và đội ngũ sĩ quan, thợ máy vận hành.',
      shortTerm: 'Năng lực phòng thủ duyên hải tăng vọt; ngân khố phát sinh chi phí bảo dưỡng định kỳ và đào tạo nhân lực kỹ thuật.',
      longTerm: 'Nếu triều đình lập ngay xưởng cơ khí nội địa để tự chủ phụ tùng, Đại Nam sẽ tạo bước ngoặt tự cường; ngược lại, sau 5–10 năm khí tài sẽ xuống cấp nhanh do đứt nguồn linh kiện.',
      deltas: { economy: -4, stability: +4, logistics: +18 },
      impactText: 'Hậu cần & Hàng hải +18 • Ổn định nội trị +4 • Ngân khố -4 (chi phí vận hành & bảo trì)',
      illustration: 'harbor',
      caption: 'Biên chế tàu hơi nước và khí tài mới tại cửa biển'
    };
  } else if (lower.includes('tấn công') || lower.includes('chiến tranh') || lower.includes('phong tỏa') || lower.includes('xâm lược') || lower.includes('nổ súng') || lower.includes('pháp')) {
    analysis = {
      title: `Khủng hoảng Quân sự & Phong tỏa Duyên hải (${formatYear(targetYear)})`,
      reality: 'Hỏa lực hải quân hiện đại tạo áp lực trực diện lên các pháo đài cửa biển, trong khi tuyến tiếp vận lương thực Bắc - Nam qua đường biển đứng trước nguy cơ bị cắt đứt.',
      shortTerm: 'Triều đình buộc phải điều động quân tinh nhuệ về phòng thủ kinh kỳ, ngân khố chi tiêu quân sự tăng đột biến.',
      longTerm: 'Nếu không sớm cải tổ kỹ thuật quân sự hoặc mở lối thoát ngoại giao linh hoạt, sự bế tắc kéo dài sẽ làm suy kiệt hậu cần và kích hoạt bất ổn nội trị.',
      deltas: { economy: -10, stability: -12, logistics: -16 },
      impactText: 'Hậu cần & Hàng hải -16 • Ổn định nội trị -12 • Ngân khố -10',
      illustration: 'crisis',
      caption: 'Sơ đồ phòng thủ cửa biển và tuyến tiếp vận khẩn cấp'
    };
  } else if (lower.includes('cảng') || lower.includes('thương') || lower.includes('tàu') || lower.includes('mở cửa')) {
    analysis = {
      title: `Thử nghiệm Mở Cảng & Đóng Tàu (${formatYear(targetYear)})`,
      reality: 'Ngân khố ban đầu chịu áp lực lớn do phải nhập vật liệu cơ khí và thuê kỹ sư ngoại quốc; giới quan lại bảo thủ phản đối vì lo ngại mất kiểm soát ngoại thương.',
      shortTerm: 'Lưu lượng thương thuyền tăng rõ rệt tại cửa biển mục tiêu; hình thành nhóm thợ thủ công tiếp cận kỹ thuật hơi nước.',
      longTerm: 'Sau 8–12 năm, năng lực vận tải ven biển Bắc - Nam cải thiện mạnh, giảm nguy cơ bị phong tỏa hàng hải nhưng làm tăng sự chênh lệch giàu nghèo vùng cảng thị.',
      deltas: { economy: +8, stability: -6, logistics: +15 },
      impactText: 'Hậu cần & Hàng hải +15 • Ngân khố +8 • Ổn định nội trị -6 (ma sát thể chế)',
      illustration: 'harbor',
      caption: 'Ký họa thương cảng và xưởng đóng tàu thí điểm'
    };
  } else if (lower.includes('hạn hán') || lower.includes('vỡ đê') || lower.includes('thiên tai') || lower.includes('lũ') || lower.includes('mất mùa')) {
    analysis = {
      title: `Khủng hoảng Thiên tai & Lương thực (${formatYear(targetYear)})`,
      reality: 'Hệ thống vận chuyển Bắc - Nam phụ thuộc gió mùa khiến việc điều chuyển lúa gạo cứu tế từ Nam Kỳ ra Bắc gặp độ trễ lớn.',
      shortTerm: 'Sản lượng nông nghiệp sụt giảm mạnh; triều đình buộc phải mở kho dự trữ và miễn giảm thuế tại các huyện chịu thiệt hại.',
      longTerm: 'Nếu không kết hợp khai hoang và đắp đê kiên cố ngay sau đó, nguy cơ dân lưu tán và biến động xã hội vùng nông thôn sẽ kéo dài 3–5 năm.',
      deltas: { economy: -12, stability: -11, logistics: -5 },
      impactText: 'Ngân khố -12 • Ổn định xã hội -11 • Áp lực đê điều tăng cao',
      illustration: 'crisis',
      caption: 'Sơ đồ vùng chịu ảnh hưởng thiên tai & cứu tế'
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
      caption: `Bản đồ ghi nhận biến chuyển mới tại ${regionName}`
    };
  }

  br.isCounterfactual = true;
  br.isAlt = true;
  updateBranchIndicatorUI();

  if (targetYear > br.currentYear) {
    br.currentYear = targetYear;
  }

  const htmlReply = `
    <ul>
      <li><strong>Kiểm định thực tế (Lực cản):</strong> ${analysis.reality}</li>
      <li><strong>Ngắn hạn:</strong> ${analysis.shortTerm}</li>
      <li><strong>Trung & Dài hạn:</strong> ${analysis.longTerm}</li>
    </ul>
    <div style="font-size:11.5px; color: var(--prussian); margin-top:6px;">
      ✓ Đã lưu vào nhánh "<strong>${escapeHtml(br.name)}</strong>", chấm mốc <strong>★ ${formatYear(targetYear)}</strong> lên thanh thời gian và ghi vào <strong>Biên niên sử</strong>.
    </div>
  `;

  br.chatHistory.push({
    role: 'system',
    title: analysis.title,
    content: htmlReply,
    isHtml: true
  });

  br.altMapEffects.push({
    id: 'ef-' + Date.now(),
    year: targetYear,
    title: analysis.title,
    shortTerm: analysis.shortTerm,
    coords: coords,
    radius: 62000,
    deltas: analysis.deltas
  });

  br.chronicleEvents.push({
    id: 'alt-' + Date.now(),
    year: targetYear,
    region: regionName,
    category: 'Phản thực',
    title: analysis.title,
    coords: coords,
    illustration: analysis.illustration,
    imageData: null,
    caption: analysis.caption,
    summary: `<strong>Biến cố khởi phát:</strong> "${escapeHtml(rawText)}"<br><br><strong>Phân tích khách quan:</strong> ${analysis.reality} ${analysis.longTerm}`,
    summaryIsHtml: true,
    impact: analysis.impactText,
    isAlt: true
  });

  renderChatHistory();
  syncTimelineRangeControls();
  setYear(br.currentYear, true);
  map.flyTo(coords, 7, { duration: 1.0 });
  document.getElementById('chronicle-badge').classList.add('show');

  persistWorkspace();
}

function copyGeminiBridge() {
  const br = getActiveBranch();
  const cfg = br.statsConfig || DEFAULT_STATS_CONFIG;
  const phase = getPhaseForYear(br, br.currentYear);
  const draft = document.getElementById('intervention-input').value.trim() || '(Chưa nhập biến cố mới)';
  const customCount = (br.customLandmasses?.length || 0)
    + (br.customTerritories?.length || 0)
    + (br.customRoutes?.length || 0);
  const branchCount = Object.keys(workspace.branches || {}).length;
  const payload = `[GÓI DỮ KIỆN MÔ PHỎNG — NĂM ${formatYear(br.currentYear)}]
- Nhánh hiện tại: ${br.name} (Tổng: ${branchCount} nhánh đang lưu)
- Phân kỳ giai đoạn hiện tại: ${phase ? `${phase.name} (${formatYearRange(phase.startYear, phase.endYear)})` : br.timelineRange.label}
- Lực cản vật chất giai đoạn: ${phase?.logistics || '(Chưa ghi nhận)'}
- Chỉ số nền tảng (${cfg.panelTitle}): ${cfg.labels.economy} ${br.worldStats.economy}/100 | ${cfg.labels.stability} ${br.worldStats.stability}/100 | ${cfg.labels.logistics} ${br.worldStats.logistics}/100
- Số mốc Keyframe tùy chỉnh: ${(br.statKeyframes || []).length} | Lớp địa đồ tự tạo: ${customCount}
- Biến cố muốn Gemini phân tích nhân quả khách quan: ${draft}
Yêu cầu: Phân tích theo lực cản vật chất (địa hình, hậu cần, thể chế), đưa ra diễn biến ngắn-trung-dài hạn và đề xuất tọa độ/chỉ số cập nhật cho bản đồ Leaflet.`;

  navigator.clipboard.writeText(payload).then(() => {
    showToast('Đã sao chép gói dữ kiện — bạn chỉ cần dán (Ctrl+V) vào khung chat Gemini.');
  }).catch(() => {
    showToast('Trình duyệt chặn tự sao chép. Hãy gõ trực tiếp biến cố sang Gemini.');
  });
}

/* ============================================================================
   5. TIỆN ÍCH PHÍM TẮT, THÔNG BÁO & KHỞI ĐỘNG ỨNG DỤNG
   ============================================================================ */
let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.body.classList.contains('clean-view-active')) {
      toggleCleanView(false);
    } else if (isPickingCoords) {
      cancelPickEventCoords(false);
    } else if (isMeasuringLogistics) {
      toggleLogisticsRuler(false);
    } else if (drawMode) {
      cancelDrawing();
    } else {
      closeStatsModal();
      closePhaseModal();
      closeBranchDiffModal();
      closeBranchModal();
      closeEventModal();
      closeCharModal();
    }
  }
});

document.getElementById('intervention-input').addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'Enter') {
    runIntervention();
  }
});

async function initApp() {
  initDrawTools();
  const saved = await loadWorkspaceFromDB();
  if (saved && saved.branches && typeof saved.branches === 'object') {
    workspace = { ...createDefaultWorkspace(), ...saved };
    normalizeAllBranches();
    applyFullWorkspaceToUI();
    document.getElementById('save-status').textContent = '● Đã tải dữ liệu đa nhánh';
  } else if (saved && saved.worldStats && Array.isArray(saved.chronicleEvents)) {
    workspace = migrateLegacyToWorkspace(saved);
    normalizeAllBranches();
    applyFullWorkspaceToUI();
    await persistWorkspace();
  } else {
    workspace = createDefaultWorkspace();
    applyFullWorkspaceToUI();
    await persistWorkspace();
  }
}

initApp();