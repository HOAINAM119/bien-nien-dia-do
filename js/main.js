/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — MAIN.JS
   Điểm khởi chạy ES Module duy nhất: lắp ráp lõi, bản đồ V3 Higher, mô-đun & phím tắt
   ============================================================================ */

import { store } from './core/store.js';
import { initSixAgentsUI } from './modules/six-agents-ui.js';
import { loadPresets } from './core/data-loader.js';
import { mountModals } from './modules/modals-ui.js';
import { initDesktopInstall, installToDesktop } from './core/pwa-desktop.js';
import { showBootloader, updateBootloader, finishBootloader } from './core/bootloader.js';
import { initProvinceMesh, preloadSubregionMesh } from './map/province-mesh.js';
import { preloadCanonCorpus, verifyScenarioAgainstCanon } from './core/fact-checker.js';
import { initStrategicLayer } from './map/strategic-layer.js';
import { initGraphicsV3, toggleMapFocusMode, setGraphicsPreset } from './map/graphics-v3.js';
import { initMotionEngine } from './map/motion-engine.js';

import {
  initBaseMap,
  setBaseLayer,
  toggleBaseVietnam,
  toggleBaseRivers,
  toggleSmartLabels
} from './map/base-map.js';

import {
  initSplitMap,
  toggleSplitMap,
  openSplitMap,
  closeSplitMap
} from './map/split-map.js';

import {
  initMapPatches,
  toggleMapPatches,
  focusMapPatch,
  deleteMapPatch,
  openPatchImportModal,
  closePatchImportModal,
  fillPatchImportSample,
  applyPatchImportJSON
} from './map/map-patches.js';

import {
  initDrawTools,
  setDrawInputMode,
  onSmoothSliderChange,
  balanceCurrentDraft,
  startDrawing,
  editCustomItemStroke,
  undoLastDrawPoint,
  handleStatusCancel,
  cancelDrawing,
  openSaveDrawModal,
  onRouteKindChange,
  closeSaveDrawModal,
  pickDrawColor,
  syncCustomColor,
  confirmSaveDrawing,
  toggleCustomLayersPanel,
  focusCustomItem,
  deleteCustomItem
} from './map/draw-tools.js';

import {
  initLogisticsRuler,
  toggleLogisticsRuler,
  undoLogisticsPoint,
  clearLogisticsRuler
} from './map/logistics-ruler.js';

import {
  initChronicle,
  switchChronicleSubtab,
  setChronicleFilter,
  openEventModal,
  closeEventModal,
  handleEventImageUpload,
  clearEventImage,
  startPickEventCoords,
  cancelPickEventCoords,
  saveEventFromModal,
  deleteEvent,
  openCharModal,
  closeCharModal,
  handleCharPortraitUpload,
  clearCharPortrait,
  saveCharFromModal,
  deleteCharacter,
  renderChronicle
} from './modules/chronicle.js';

import {
  initTimeline,
  jumpToPhase,
  jumpToTimelineEvent,
  openPhaseModal,
  closePhaseModal,
  resetPhaseForm,
  loadPhaseIntoForm,
  savePhaseFromModal,
  deletePhase,
  resetBranchPhasesToDefault,
  toggleSparkline,
  openStatsModal,
  closeStatsModal,
  loadKeyframeIntoForm,
  saveStatKeyframe,
  deleteStatKeyframe,
  saveStatsLabelsFromModal,
  toggleTimelinePlay,
  stopTimelinePlay,
  onPlaySpeedChange,
  toggleStageInputBox,
  applyCustomStageRange,
  resetFullStageRange,
  updateCleanViewBanner,
  setYear
} from './modules/timeline.js';

import {
  openBranchDiffModal,
  closeBranchDiffModal,
  renderBranchDiffContent
} from './modules/branch-diff.js';

import {
  initBranches,
  bootstrapWorkspace,
  closeAllHeaderMenus,
  toggleDataMenu,
  toggleBranchMenu,
  switchBranch,
  openCreateBranchModal,
  openForkBranchModal,
  openRenameBranchModal,
  closeBranchModal,
  saveBranchFromModal,
  reparentBranch,
  deleteBranch,
  exportBackupJSON,
  exportGeoJSON,
  triggerImportJSON,
  importBackupJSON,
  resetCurrentBranchToDefault,
  resetAllToDefault
} from './modules/branches.js';

import {
  initBranchTree,
  openBranchTreeModal,
  closeBranchTreeModal
} from './modules/branch-tree.js';

import {
  initIntervention,
  fillPrompt,
  runIntervention,
  copyGeminiBridge
} from './modules/intervention.js';

import {
  initPacksUI,
  openEraWizardModal,
  closeEraWizardModal,
  switchEraWizardTab,
  selectEraCard,
  createBranchFromEraWizard,
  openPackManagerModal,
  closePackManagerModal,
  triggerPackImport,
  handlePackFileSelected,
  handleTogglePack,
  handleUninstallPack,
  downloadSampleSourcePack
} from './modules/packs-ui.js';

/* ---------------- ĐIỀU KHIỂN GIAO DIỆN CHUNG & TOAST ---------------- */
let toastTimer = null;

function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function switchMode(mode) {
  const mapView = document.getElementById('map-view');
  const chronView = document.getElementById('chronicle-view');
  const btnMap = document.getElementById('btn-map-mode');
  const btnChron = document.getElementById('btn-chronicle-mode');

  if (mode === 'map') {
    mapView.style.display = 'block';
    chronView.style.display = 'none';
    btnMap?.classList.add('active');
    btnChron?.classList.remove('active');
    setTimeout(() => store.emit('map:invalidate'), 60);
  } else {
    stopTimelinePlay();
    closeSplitMap(true);
    if (store.get('drawMode')) cancelDrawing(true);
    if (store.get('isMeasuringLogistics')) toggleLogisticsRuler(false);
    mapView.style.display = 'none';
    chronView.style.display = 'block';
    btnMap?.classList.remove('active');
    btnChron?.classList.add('active');
    document.getElementById('chronicle-badge')?.classList.remove('show');
    renderChronicle();
  }
}

function locateOnMap(lat, lng) {
  switchMode('map');
  setTimeout(() => {
    store.emit('map:flyTo', { coords: [lat, lng], zoom: 8, duration: 1.1 });
  }, 120);
}

function toggleChatPanel() {
  document.getElementById('chat-panel')?.classList.toggle('collapsed');
  setTimeout(() => store.emit('map:invalidate'), 260);
}

function toggleCleanView(forceState) {
  const isCurrentlyClean = document.body.classList.contains('clean-view-active');
  const nextState = typeof forceState === 'boolean' ? forceState : !isCurrentlyClean;

  if (nextState) {
    stopTimelinePlay();
    closeSplitMap(true);
    switchMode('map');
    if (store.get('drawMode')) cancelDrawing(true);
    if (store.get('isMeasuringLogistics')) toggleLogisticsRuler(false);
    toggleCustomLayersPanel(false);
    closeAllHeaderMenus();
    updateCleanViewBanner();
  }

  document.body.classList.toggle('clean-view-active', nextState);
  document.getElementById('btn-clean-view')?.classList.toggle('active', nextState);

  setTimeout(() => store.emit('map:invalidate'), 80);

  if (nextState) {
    showToast('Đã bật Khung in tư liệu — nhấn Esc hoặc "Thoát khung in" để quay lại.');
  }
}

/* ---------------- CẦU NỐI HÀM CHO SỰ KIỆN HTML (ONCLICK) ---------------- */
Object.assign(window, {
  installToDesktop,
  switchMode, locateOnMap, toggleChatPanel, toggleCleanView,
  toggleMapFocusMode, setGraphicsPreset,
  setBaseLayer, toggleBaseVietnam, toggleBaseRivers, toggleSmartLabels,
  toggleSplitMap, openSplitMap, closeSplitMap,
  toggleMapPatches, focusMapPatch, deleteMapPatch,
  openPatchImportModal, closePatchImportModal, fillPatchImportSample, applyPatchImportJSON,
  setDrawInputMode, onSmoothSliderChange, balanceCurrentDraft, startDrawing,
  editCustomItemStroke, undoLastDrawPoint, handleStatusCancel,
  openSaveDrawModal, onRouteKindChange, closeSaveDrawModal, pickDrawColor,
  syncCustomColor, confirmSaveDrawing, toggleCustomLayersPanel, focusCustomItem, deleteCustomItem,
  toggleLogisticsRuler, undoLogisticsPoint, clearLogisticsRuler,
  switchChronicleSubtab, setChronicleFilter, openEventModal, closeEventModal,
  handleEventImageUpload, clearEventImage, startPickEventCoords, saveEventFromModal, deleteEvent,
  openCharModal, closeCharModal, handleCharPortraitUpload, clearCharPortrait, saveCharFromModal, deleteCharacter,
  jumpToPhase, jumpToTimelineEvent, openPhaseModal, closePhaseModal, resetPhaseForm,
  loadPhaseIntoForm, savePhaseFromModal, deletePhase, resetBranchPhasesToDefault,
  toggleSparkline, openStatsModal, closeStatsModal, loadKeyframeIntoForm,
  saveStatKeyframe, deleteStatKeyframe, saveStatsLabelsFromModal,
  toggleTimelinePlay, onPlaySpeedChange, toggleStageInputBox,
  applyCustomStageRange, resetFullStageRange, setYear,
  openBranchDiffModal, closeBranchDiffModal, renderBranchDiffContent,
  toggleDataMenu, toggleBranchMenu, switchBranch, openCreateBranchModal,
  openForkBranchModal, openRenameBranchModal, closeBranchModal, saveBranchFromModal,
  reparentBranch, deleteBranch,
  openBranchTreeModal, closeBranchTreeModal,
  exportBackupJSON, exportGeoJSON, triggerImportJSON, importBackupJSON,
  resetCurrentBranchToDefault, resetAllToDefault,
  fillPrompt, runIntervention, copyGeminiBridge, openEraWizardModal, closeEraWizardModal, switchEraWizardTab,
  selectEraCard, createBranchFromEraWizard,
  openPackManagerModal, closePackManagerModal, triggerPackImport,
  handlePackFileSelected, handleTogglePack, handleUninstallPack, verifyScenarioAgainstCanon,
  downloadSampleSourcePack
});

/* ---------------- PHÍM TẮT & LẮNG NGHE EVENT BUS CHUNG ---------------- */
store.on('ui:toast', (msg) => showToast(msg));
store.on('view:switch', (mode) => switchMode(mode));

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (document.body.classList.contains('clean-view-active')) {
    toggleCleanView(false);
  } else if (store.get('isPickingCoords')) {
    cancelPickEventCoords(false);
  } else if (store.get('isMeasuringLogistics')) {
    toggleLogisticsRuler(false);
  } else if (store.get('drawMode')) {
    cancelDrawing();
  } else {
    closePatchImportModal();
    closeBranchTreeModal();
    closeStatsModal();
    closePhaseModal();
    closeBranchDiffModal();
    closeBranchModal();
    closeEventModal();
    closeCharModal();
    closeEraWizardModal();
    closePackManagerModal();
  }
});

/* ---------------- KHỞI CHẠY ỨNG DỤNG ---------------- */
async function startApp() {
  try {
    showBootloader('1/4 • Khởi tạo IndexedDB & Gói giai đoạn lịch sử...');
    mountModals('modals-root');

    const presets = await loadPresets();
    store.setState({ presets }, null);

    updateBootloader(35, '2/4 • Đang nạp Bản đồ GIS Admin-1 & Kho Chính sử cục bộ...');
    await Promise.all([
      preloadSubregionMesh().catch((err) => console.warn('[Boot] Lỗi nạp trước lưới:', err)),
      preloadCanonCorpus().catch((err) => console.warn('[Boot] Lỗi nạp Kho Chính sử:', err))
    ]);

    const mapHandles = initBaseMap();
    initProvinceMesh();
    initStrategicLayer();
    initSixAgentsUI();

    updateBootloader(70, '3/4 • Kích hoạt Đồ họa Sa bàn & Bản đồ Động V3 Higher...');
    initGraphicsV3(mapHandles.map);
    initMotionEngine(mapHandles.map);

    initSplitMap(mapHandles.map);
    initMapPatches(mapHandles.map);
    initDrawTools(mapHandles);
    initLogisticsRuler(mapHandles.map);
    initChronicle();
    initTimeline();
    initBranches();
    initBranchTree();
    initIntervention();
    initPacksUI();

    await bootstrapWorkspace();

    updateBootloader(95, '4/4 • Hoàn tất Khung 4 Tầng & Bản đồ Chiến lược V3 Higher...');
    store.emit('year:changed');
  } catch (err) {
    console.error('[Main] Lỗi khởi chạy THIÊN DIỄN TRƯỜNG CA 1.6.1:', err);
    showToast('Không khởi chạy được ứng dụng – hãy kiểm tra bạn đang mở bằng Live Server.');
  } finally {
    finishBootloader();
  }
}

startApp();
initDesktopInstall();