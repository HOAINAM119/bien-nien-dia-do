/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.6.1 — MAP: GRAPHICS-V3.JS (V3 HIGHER)
   Hệ thống Đồ họa Sa bàn Cổ điển & Tối ưu Màn hình Web:
   - 4 mức chất lượng: Siêu nét (ultra) / Cao (high) / Cân bằng / Nhẹ (low)
   - Chất liệu vân giấy cổ (Procedural Parchment Texture) hòa trộn GPU (0% CPU)
   - Ánh sáng & sắc độ động theo 4 mùa + Gió mùa uốn lượn dạng dải lụa hải đồ
   - Bóng mây thị sai 2 tầng + màn mưa dịu mắt mùa gió Tây Nam (chế độ Siêu nét)
   - Lưới kinh-vĩ tuyến & Tia phương vị hải đồ cổ (Rhumb lines) chỉ vẽ lại khi zoom
   - La bàn 16 hướng cổ điển có kim chỉ hướng gió mùa trực tiếp
   - Thanh kéo giãn khung Hội thoại + Phím tắt Toàn màn hình Sa bàn (Alt + M)
   ============================================================================ */

import { store } from '../core/store.js';

const STORAGE_KEY_GRAPHICS = 'bndd_graphics_v3_higher_prefs';
const STORAGE_KEY_CHAT_W = 'bndd_chat_panel_width';

const DEFAULT_PREFS = {
  preset: 'ultra', // 'ultra' | 'high' | 'balanced' | 'low'
  showMonsoon: true,
  showClouds: true,
  showPaperGrain: true,
  showRhumbLines: true,
  showVignette: true,
  seasonalTint: true
};

const GFX_STATE = {
  map: null,
  prefs: loadPrefs(),
  atmoCanvas: null,
  atmoCtx: null,
  cartoCanvas: null,
  cartoCtx: null,
  rafId: null,
  dpr: 1,
  currentMonth: 4,
  ribbons: [],
  clouds: [],
  rainDrops: [],
  parchmentDataUrl: null,
  fps: 60,
  fpsFrames: 0,
  fpsLastSample: 0,
  mapFocusMode: false,
  initialized: false
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GRAPHICS);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY_GRAPHICS, JSON.stringify(GFX_STATE.prefs));
  } catch { /* noop */ }
}

/* ---------------- 1. TẠO VÂN GIẤY CỔ PROCEDURAL (1 LẦN DUY NHẤT) ---------------- */
function generateParchmentTileDataUrl() {
  if (GFX_STATE.parchmentDataUrl) return GFX_STATE.parchmentDataUrl;
  const size = 220;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 24;
    d[i] = Math.max(0, Math.min(255, 244 + n));
    d[i + 1] = Math.max(0, Math.min(255, 236 + n));
    d[i + 2] = Math.max(0, Math.min(255, 218 + n));
    d[i + 3] = 28;
  }
  ctx.putImageData(img, 0, 0);

  /* Thêm vài sợi xơ giấy dó siêu mảnh */
  ctx.strokeStyle = 'rgba(130, 102, 62, 0.08)';
  ctx.lineWidth = 0.7;
  for (let k = 0; k < 24; k++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 18;
    const ang = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  GFX_STATE.parchmentDataUrl = c.toDataURL('image/png');
  return GFX_STATE.parchmentDataUrl;
}

/* ---------------- 2. BƠM CSS V3 HIGHER, LOD 4 CẤP & RESPONSIVE ---------------- */
function injectGraphicsV3Styles() {
  if (document.getElementById('bndd-graphics-v3-styles')) return;
  const grainUrl = generateParchmentTileDataUrl();
  const style = document.createElement('style');
  style.id = 'bndd-graphics-v3-styles';
  style.textContent = `
    /* Thanh kéo giãn độ rộng khung Hội thoại */
    .v3-chat-resizer {
      position: absolute; top: 0; bottom: 0; left: -5px; width: 10px;
      cursor: col-resize; z-index: 650; display: flex; align-items: center;
      justify-content: center; user-select: none;
    }
    .v3-chat-resizer::after {
      content: ''; width: 3px; height: 48px; border-radius: 99px;
      background: rgba(154, 119, 56, 0.45); transition: background 0.16s ease, height 0.16s ease;
    }
    .v3-chat-resizer:hover::after,
    .v3-chat-resizer.dragging::after {
      background: #8F2D24; height: 84px;
    }
    #chat-panel { position: relative; transition: box-shadow 0.2s ease; }

    /* Chế độ Toàn màn hình Sa bàn (ẩn tạm khung chat để soi địa đồ rộng tối đa) */
    body.v3-map-focus #chat-panel {
      display: none !important;
    }

    /* Lớp vân giấy cổ hòa trộn GPU (không tốn CPU mỗi khung hình) */
    .v3-paper-grain {
      position: absolute; inset: 0; pointer-events: none; z-index: 442;
      background-image: url("${grainUrl}");
      background-repeat: repeat;
      mix-blend-mode: multiply;
      opacity: 0.72;
      transition: opacity 0.25s ease;
    }
    .v3-paper-grain.hidden { opacity: 0; }

    /* Lớp ánh sáng 4 mùa mềm mại */
    .v3-season-tint {
      position: absolute; inset: 0; pointer-events: none; z-index: 443;
      mix-blend-mode: soft-light;
      opacity: 0.45;
      transition: background 0.8s ease, opacity 0.35s ease;
    }
    .v3-season-tint.hidden { opacity: 0; }

    /* Khung viền cổ điển vignette + viền mảnh kiểu bản đồ đồng khắc */
    .v3-map-vignette {
      position: absolute; inset: 0; pointer-events: none; z-index: 446;
      background:
        radial-gradient(ellipse at center, rgba(255, 250, 235, 0) 60%, rgba(56, 38, 19, 0.27) 100%);
      box-shadow:
        inset 0 0 36px rgba(42, 26, 12, 0.22),
        inset 0 0 0 1px rgba(154, 119, 56, 0.35);
      transition: opacity 0.25s ease;
    }
    .v3-map-vignette.hidden { opacity: 0; }

    /* La bàn 16 hướng cổ điển + Kim chỉ hướng gió mùa trực tiếp */
    .v3-compass-badge {
      position: absolute; left: 14px; bottom: 16px; width: 62px; height: 62px;
      pointer-events: none; z-index: 456; opacity: 0.88;
      filter: drop-shadow(0 3px 6px rgba(32, 20, 10, 0.32));
    }
    #v3-wind-vane {
      transform-origin: 32px 32px;
      transition: transform 0.75s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .v3-monsoon-pill {
      position: absolute; left: 82px; bottom: 26px; z-index: 456; pointer-events: none;
      font-family: 'Lora', Georgia, serif; font-size: 11px; font-weight: 600;
      color: #362516; background: rgba(253, 248, 236, 0.90);
      border: 1px solid rgba(154, 119, 56, 0.56); border-radius: 99px;
      padding: 4px 10px; box-shadow: 0 3px 8px rgba(36, 25, 17, 0.14);
      backdrop-filter: blur(4px);
    }

    /* Hộp nút điều khiển Đồ họa V3 Higher góc dưới phải */
    .v3-gfx-control {
      position: absolute; right: 12px; bottom: 16px; z-index: 620;
      display: flex; align-items: center; gap: 6px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .v3-gfx-btn {
      height: 31px; padding: 0 11px; border-radius: 99px;
      border: 1px solid #B59E72; background: rgba(255, 251, 240, 0.94);
      color: #2B2118; font-size: 11.5px; font-weight: 700; cursor: pointer;
      box-shadow: 0 3px 10px rgba(36, 25, 17, 0.18); backdrop-filter: blur(4px);
      transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
    }
    .v3-gfx-btn:hover { background: #F5EBD4; border-color: #8F2D24; transform: translateY(-1px); }
    .v3-gfx-btn.active { background: #8F2D24; color: #FFFDF7; border-color: #8F2D24; }

    .v3-gfx-popover {
      position: absolute; right: 0; bottom: calc(100% + 8px); width: 266px;
      background: #FFFDF7; border: 1px solid #B59E72; border-radius: 10px;
      padding: 11px 12px; box-shadow: 0 12px 30px rgba(32, 20, 10, 0.26);
      display: none; flex-direction: column; gap: 8px; color: #2B2118;
    }
    .v3-gfx-popover.open { display: flex; }
    .v3-gfx-title {
      font-size: 12px; font-weight: 700; color: #5C431C;
      display: flex; justify-content: space-between; align-items: center;
    }
    .v3-gfx-pills { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
    .v3-gfx-pill {
      border: 1px solid #C5AF82; background: #F8F2E2; color: #3B2B1B;
      border-radius: 6px; padding: 5px 2px; font-size: 10.5px; font-weight: 700;
      cursor: pointer; transition: all 0.14s ease;
    }
    .v3-gfx-pill.active { background: #8F2D24; border-color: #8F2D24; color: #FFFDF7; }
    .v3-gfx-check {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 11.5px; cursor: pointer; padding: 1.5px 0;
    }
    .v3-gfx-foot {
      border-top: 1px dashed #D8C59E; padding-top: 6px;
      display: flex; justify-content: space-between; font-size: 10.5px; color: #6E5D48;
    }

    /* HỆ THỐNG ZOOM LOD & CHIỀU SÂU 2.5D CHO 4 CẤP THÀNH TRÌ */
    .leaflet-container .leaflet-marker-icon {
      transition: transform 0.18s ease, filter 0.18s ease, opacity 0.18s ease;
    }
    .leaflet-container.gfx-ultra .leaflet-marker-icon svg {
      filter: drop-shadow(0 3px 5px rgba(26, 16, 8, 0.50)) drop-shadow(0 0 1px rgba(255, 246, 224, 0.65));
    }
    .leaflet-container.gfx-high .leaflet-marker-icon svg {
      filter: drop-shadow(0 2px 4px rgba(30, 20, 12, 0.42));
    }
    .leaflet-container.gfx-balanced .leaflet-marker-icon svg {
      filter: drop-shadow(0 1.5px 2.5px rgba(30, 20, 12, 0.28));
    }
    .leaflet-container.gfx-low .leaflet-marker-icon svg { filter: none; }

    .leaflet-container.lod-world .carto-tier-fortress,
    .leaflet-container.lod-world .carto-tier-medium_citadel,
    .leaflet-container.lod-world .carto-label-minor {
      opacity: 0.36;
    }
    .leaflet-container.lod-region .carto-tier-fortress { opacity: 0.76; }
    .leaflet-container.lod-tactical .leaflet-marker-icon svg {
      filter: drop-shadow(0 4px 7px rgba(24, 14, 6, 0.52));
    }

    /* Nâng nhẹ tương phản nền bản đồ cổ ở chế độ Siêu nét */
    .leaflet-container.gfx-ultra .leaflet-tile-pane {
      filter: sepia(0.14) contrast(1.05) saturate(0.95);
    }
    .leaflet-container.gfx-high .leaflet-tile-pane {
      filter: sepia(0.08) contrast(1.03);
    }

    @media (max-height: 780px) {
      header, .top-bar, .app-header {
        min-height: 44px !important; padding-top: 4px !important; padding-bottom: 4px !important;
      }
      .timeline-bar, #timeline-bar {
        padding-top: 6px !important; padding-bottom: 6px !important;
      }
    }
    @media (max-width: 1180px) {
      .v3-monsoon-pill { display: none; }
    }
  `;
  document.head.appendChild(style);
}

/* ---------------- 3. MÔ HÌNH KHÍ HẬU 4 MÙA & GIÓ MÙA THEO THÁNG ---------------- */
function getSeasonProfile(month) {
  const m = Number(month) || 4;
  /* Đông & Gió mùa Đông Bắc (Tháng 11 – 2) */
  if (m >= 11 || m <= 2) {
    return {
      vx: -0.82, vy: 0.62, deg: 225,
      label: 'Gió mùa Đông Bắc • Mùa khô lạnh',
      ribbonColor: 'rgba(46, 82, 114, 0.36)',
      tintCss: 'radial-gradient(circle at 22% 18%, rgba(164, 194, 218, 0.22), rgba(52, 74, 98, 0.24))',
      rainy: false
    };
  }
  /* Xuân chuyển mùa (Tháng 3 – 4) */
  if (m === 3 || m === 4) {
    return {
      vx: 0.30, vy: -0.34, deg: 42,
      label: 'Giao mùa Xuân – Hạ',
      ribbonColor: 'rgba(78, 112, 84, 0.30)',
      tintCss: 'radial-gradient(circle at 30% 25%, rgba(255, 240, 198, 0.28), rgba(168, 186, 134, 0.14))',
      rainy: false
    };
  }
  /* Hè – Thu & Gió mùa Tây Nam (Tháng 5 – 9) */
  if (m >= 5 && m <= 9) {
    return {
      vx: 0.78, vy: -0.66, deg: 48,
      label: m >= 7 ? 'Gió mùa Tây Nam • Đỉnh mưa bão' : 'Gió mùa Tây Nam • Mùa hạ',
      ribbonColor: 'rgba(146, 94, 40, 0.34)',
      tintCss: m >= 7
        ? 'radial-gradient(circle at 75% 78%, rgba(112, 132, 152, 0.26), rgba(196, 156, 92, 0.16))'
        : 'radial-gradient(circle at 75% 22%, rgba(255, 218, 136, 0.32), rgba(176, 116, 48, 0.14))',
      rainy: m >= 7
    };
  }
  /* Tháng 10: Thu chuyển Đông Bắc */
  return {
    vx: -0.52, vy: 0.45, deg: 222,
    label: 'Chuyển gió Đông Bắc • Mùa thu',
    ribbonColor: 'rgba(128, 92, 54, 0.32)',
    tintCss: 'radial-gradient(circle at 50% 25%, rgba(235, 194, 126, 0.30), rgba(128, 86, 44, 0.18))',
    rainy: false
  };
}

function seedAtmosphereEntities(w, h) {
  const p = GFX_STATE.prefs.preset;
  const ribbonCount = p === 'ultra' ? 70 : (p === 'high' ? 46 : (p === 'balanced' ? 24 : 0));
  const cloudCount = p === 'ultra' ? 11 : (p === 'high' ? 7 : (p === 'balanced' ? 4 : 0));
  const rainCount = p === 'ultra' ? 48 : (p === 'high' ? 24 : 0);

  GFX_STATE.ribbons = Array.from({ length: ribbonCount }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    len: 26 + Math.random() * 44,
    amp: 2.5 + Math.random() * 4.5,
    speed: 0.48 + Math.random() * 0.78,
    alpha: 0.14 + Math.random() * 0.34,
    phase: Math.random() * Math.PI * 2
  }));

  /* 2 tầng bóng mây tạo chiều sâu thị sai (layer 0 cao chậm, layer 1 thấp nhanh hơn) */
  GFX_STATE.clouds = Array.from({ length: cloudCount }, (_, idx) => {
    const layer = idx % 2;
    return {
      layer,
      x: Math.random() * w,
      y: Math.random() * h,
      rx: (layer === 0 ? 115 : 75) + Math.random() * 135,
      ry: (layer === 0 ? 48 : 32) + Math.random() * 58,
      speed: (layer === 0 ? 0.09 : 0.19) + Math.random() * 0.12,
      alpha: (layer === 0 ? 0.045 : 0.032) + Math.random() * 0.028
    };
  });

  GFX_STATE.rainDrops = Array.from({ length: rainCount }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    len: 10 + Math.random() * 14,
    speed: 3.4 + Math.random() * 2.2,
    alpha: 0.08 + Math.random() * 0.12
  }));
}

/* ---------------- 4. LỚP LƯỚI HẢI ĐỒ & TIA PHƯƠNG VỊ (CHỈ VẼ KHI ZOOM/PAN) ---------------- */
function drawCartographicFrame() {
  const { map, cartoCanvas, cartoCtx, dpr, prefs } = GFX_STATE;
  if (!map || !cartoCanvas || !cartoCtx) return;

  const w = cartoCanvas.width / dpr;
  const h = cartoCanvas.height / dpr;
  cartoCtx.clearRect(0, 0, w, h);

  if (prefs.preset === 'low' || !prefs.showRhumbLines) return;

  const zoom = map.getZoom();
  const bounds = map.getBounds();
  const stepDeg = zoom <= 4 ? 10 : (zoom <= 6 ? 5 : (zoom <= 8 ? 2 : 1));

  cartoCtx.save();

  /* A. Lưới kinh - vĩ tuyến siêu mảnh kiểu atlas cổ */
  cartoCtx.strokeStyle = 'rgba(118, 92, 54, 0.14)';
  cartoCtx.lineWidth = 0.75;
  cartoCtx.font = '600 9.5px Georgia, serif';
  cartoCtx.fillStyle = 'rgba(92, 68, 36, 0.56)';

  const minLat = Math.floor(bounds.getSouth() / stepDeg) * stepDeg;
  const maxLat = Math.ceil(bounds.getNorth() / stepDeg) * stepDeg;
  const minLng = Math.floor(bounds.getWest() / stepDeg) * stepDeg;
  const maxLng = Math.ceil(bounds.getEast() / stepDeg) * stepDeg;

  for (let lat = minLat; lat <= maxLat; lat += stepDeg) {
    if (lat < -80 || lat > 80) continue;
    const p = map.latLngToContainerPoint([lat, bounds.getWest()]);
    if (p.y < 14 || p.y > h - 14) continue;
    cartoCtx.beginPath();
    cartoCtx.moveTo(0, p.y);
    cartoCtx.lineTo(w, p.y);
    cartoCtx.stroke();
    cartoCtx.fillText(`${Math.abs(lat)}°${lat >= 0 ? 'B' : 'N'}`, 6, p.y - 3);
  }

  for (let lng = minLng; lng <= maxLng; lng += stepDeg) {
    if (lng < -180 || lng > 180) continue;
    const p = map.latLngToContainerPoint([bounds.getNorth(), lng]);
    if (p.x < 28 || p.x > w - 28) continue;
    cartoCtx.beginPath();
    cartoCtx.moveTo(p.x, 0);
    cartoCtx.lineTo(p.x, h);
    cartoCtx.stroke();
    cartoCtx.fillText(`${Math.abs(lng)}°${lng >= 0 ? 'Đ' : 'T'}`, p.x + 3, 12);
  }

  /* B. Tia phương vị hải đồ cổ (Rhumb lines 16 tia tỏa từ Biển Đông & gốc la bàn) */
  if (prefs.preset === 'ultra' || prefs.preset === 'high') {
    const seaAnchor = map.latLngToContainerPoint([14.2, 113.4]);
    const diag = Math.hypot(w, h);
    cartoCtx.strokeStyle = 'rgba(132, 102, 56, 0.11)';
    cartoCtx.lineWidth = 0.7;

    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16;
      cartoCtx.beginPath();
      cartoCtx.moveTo(seaAnchor.x, seaAnchor.y);
      cartoCtx.lineTo(seaAnchor.x + Math.cos(a) * diag, seaAnchor.y + Math.sin(a) * diag);
      cartoCtx.stroke();
    }

    /* Vòng hoa gió nhỏ ngay tâm Biển Đông */
    if (seaAnchor.x > -60 && seaAnchor.x < w + 60 && seaAnchor.y > -60 && seaAnchor.y < h + 60) {
      cartoCtx.beginPath();
      cartoCtx.arc(seaAnchor.x, seaAnchor.y, 18, 0, Math.PI * 2);
      cartoCtx.strokeStyle = 'rgba(132, 102, 56, 0.25)';
      cartoCtx.lineWidth = 1;
      cartoCtx.stroke();
    }
  }

  cartoCtx.restore();
}

/* ---------------- 5. GẮN CÁC LỚP ĐỒ HỌA V3 HIGHER VÀO MAP CONTAINER ---------------- */
function mountOverlays(map) {
  const container = map.getContainer();
  if (!container) return;

  /* 1. Canvas lưới hải đồ & tia phương vị (tĩnh giữa các lần zoom) */
  if (!document.getElementById('bndd-carto-frame-v3')) {
    const cf = document.createElement('canvas');
    cf.id = 'bndd-carto-frame-v3';
    cf.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:438;';
    container.appendChild(cf);
    GFX_STATE.cartoCanvas = cf;
    GFX_STATE.cartoCtx = cf.getContext('2d');
  }

  /* 2. Canvas khí quyển động (gió mùa uốn cong, mây 2 tầng, mưa dịu) */
  if (!document.getElementById('bndd-atmo-canvas-v3')) {
    const ac = document.createElement('canvas');
    ac.id = 'bndd-atmo-canvas-v3';
    ac.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:440;';
    container.appendChild(ac);
    GFX_STATE.atmoCanvas = ac;
    GFX_STATE.atmoCtx = ac.getContext('2d');
  }

  /* 3. Vân giấy cổ GPU + ánh sáng 4 mùa + khung vignette */
  if (!document.getElementById('v3-paper-grain')) {
    const pg = document.createElement('div');
    pg.id = 'v3-paper-grain';
    pg.className = 'v3-paper-grain';
    container.appendChild(pg);
  }
  if (!document.getElementById('v3-season-tint')) {
    const st = document.createElement('div');
    st.id = 'v3-season-tint';
    st.className = 'v3-season-tint';
    container.appendChild(st);
  }
  if (!document.getElementById('v3-map-vignette')) {
    const vig = document.createElement('div');
    vig.id = 'v3-map-vignette';
    vig.className = 'v3-map-vignette';
    container.appendChild(vig);
  }

  /* 4. La bàn 16 hướng cổ điển + Kim chỉ hướng gió mùa trực tiếp */
  const oldComp = document.getElementById('v3-compass-badge');
  if (oldComp) oldComp.remove();
  const comp = document.createElement('div');
  comp.id = 'v3-compass-badge';
  comp.className = 'v3-compass-badge';
  comp.innerHTML = `
    <svg viewBox="0 0 64 64" width="62" height="62" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="rgba(253,247,232,0.82)" stroke="#8A6C3B" stroke-width="1.5"/>
      <circle cx="32" cy="32" r="24.5" fill="none" stroke="#B89F72" stroke-width="0.9" stroke-dasharray="2 2"/>
      <circle cx="32" cy="32" r="14" fill="none" stroke="rgba(138,108,59,0.35)" stroke-width="0.8"/>
      <!-- 4 tia chéo phụ -->
      <polygon points="48,16 35,31 33,29" fill="#9E8255"/>
      <polygon points="16,48 29,33 31,35" fill="#9E8255"/>
      <polygon points="48,48 33,35 35,33" fill="#9E8255"/>
      <polygon points="16,16 31,29 29,31" fill="#9E8255"/>
      <!-- 4 hướng chính -->
      <polygon points="32,5 36.2,29.5 32,26 27.8,29.5" fill="#8F2D24"/>
      <polygon points="32,59 36.2,34.5 32,38 27.8,34.5" fill="#4A3826"/>
      <polygon points="59,32 34.5,27.8 38,32 34.5,36.2" fill="#6F5738"/>
      <polygon points="5,32 29.5,27.8 26,32 29.5,36.2" fill="#6F5738"/>
      <!-- Kim hướng gió mùa xoay động -->
      <g id="v3-wind-vane">
        <line x1="32" y1="14" x2="32" y2="50" stroke="#244B6B" stroke-width="1.3" stroke-dasharray="2 1.5"/>
        <polygon points="32,11 34.8,17 29.2,17" fill="#244B6B"/>
      </g>
      <circle cx="32" cy="32" r="3.4" fill="#FFFDF7" stroke="#5C431C" stroke-width="1.4"/>
      <text x="32" y="13.5" text-anchor="middle" font-size="6.8" font-weight="800" fill="#8F2D24" font-family="Georgia,serif">B</text>
    </svg>
  `;
  container.appendChild(comp);

  if (!document.getElementById('v3-monsoon-pill')) {
    const pill = document.createElement('div');
    pill.id = 'v3-monsoon-pill';
    pill.className = 'v3-monsoon-pill';
    container.appendChild(pill);
  }

  /* 5. Cụm điều khiển V3 Higher (Nút Toàn màn hình Sa bàn + Bảng Chất lượng V3) */
  const oldCtrl = document.getElementById('v3-gfx-control');
  if (oldCtrl) oldCtrl.remove();
  const ctrl = document.createElement('div');
  ctrl.id = 'v3-gfx-control';
  ctrl.className = 'v3-gfx-control';
  ctrl.innerHTML = `
    <button type="button" class="v3-gfx-btn" id="v3-focus-map-btn" title="Ẩn/hiện khung Hội thoại để xem toàn màn hình sa bàn (Alt + M)">⛶ Sa bàn</button>
    <button type="button" class="v3-gfx-btn" id="v3-gfx-toggle-btn" title="Tùy chỉnh đồ họa V3 Higher">✦ V3 Higher</button>
    <div class="v3-gfx-popover" id="v3-gfx-popover">
      <div class="v3-gfx-title">
        <span>Đồ họa Sa bàn V3 Higher</span>
        <span id="v3-lod-readout" style="font-size:10px;color:#6E5D48;">LOD: Vùng</span>
      </div>
      <div class="v3-gfx-pills">
        <button type="button" class="v3-gfx-pill" data-gfx-preset="ultra">Siêu nét</button>
        <button type="button" class="v3-gfx-pill" data-gfx-preset="high">Cao</button>
        <button type="button" class="v3-gfx-pill" data-gfx-preset="balanced">Vừa</button>
        <button type="button" class="v3-gfx-pill" data-gfx-preset="low">Nhẹ</button>
      </div>
      <label class="v3-gfx-check"><span>Chất liệu giấy cổ (GPU)</span><input type="checkbox" id="v3-chk-paper" /></label>
      <label class="v3-gfx-check"><span>Lưới hải đồ & tia phương vị</span><input type="checkbox" id="v3-chk-rhumb" /></label>
      <label class="v3-gfx-check"><span>Ánh sáng 4 mùa</span><input type="checkbox" id="v3-chk-season" /></label>
      <label class="v3-gfx-check"><span>Luồng gió mùa uốn cong</span><input type="checkbox" id="v3-chk-monsoon" /></label>
      <label class="v3-gfx-check"><span>Bóng mây thị sai 2 tầng</span><input type="checkbox" id="v3-chk-clouds" /></label>
      <label class="v3-gfx-check"><span>Khung viền đồng khắc</span><input type="checkbox" id="v3-chk-vignette" /></label>
      <div class="v3-gfx-foot">
        <span id="v3-fps-readout">Khung hình: ~60 FPS</span>
        <span>HiDPI ${Math.min(window.devicePixelRatio || 1, 2)}x</span>
      </div>
    </div>
  `;
  container.appendChild(ctrl);

  const focusBtn = ctrl.querySelector('#v3-focus-map-btn');
  const toggleBtn = ctrl.querySelector('#v3-gfx-toggle-btn');
  const pop = ctrl.querySelector('#v3-gfx-popover');

  focusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMapFocusMode();
  });
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (!ctrl.contains(e.target)) pop.classList.remove('open');
  });

  ctrl.querySelectorAll('[data-gfx-preset]').forEach(btn => {
    btn.addEventListener('click', () => setGraphicsPreset(btn.dataset.gfxPreset));
  });

  const bindCheck = (id, key) => {
    const el = ctrl.querySelector(id);
    if (!el) return;
    el.addEventListener('change', (e) => {
      GFX_STATE.prefs[key] = e.target.checked;
      applyGraphicsPrefs();
    });
  };
  bindCheck('#v3-chk-paper', 'showPaperGrain');
  bindCheck('#v3-chk-rhumb', 'showRhumbLines');
  bindCheck('#v3-chk-season', 'seasonalTint');
  bindCheck('#v3-chk-monsoon', 'showMonsoon');
  bindCheck('#v3-chk-clouds', 'showClouds');
  bindCheck('#v3-chk-vignette', 'showVignette');

  resizeAllCanvases();
  map.on('resize', resizeAllCanvases);
  map.on('moveend zoomend', drawCartographicFrame);
  window.addEventListener('resize', resizeAllCanvases);
}

function resizeAllCanvases() {
  const { map, atmoCanvas, atmoCtx, cartoCanvas, cartoCtx } = GFX_STATE;
  if (!map) return;
  const size = map.getSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  GFX_STATE.dpr = dpr;
  const w = Math.max(1, Math.round(size.x * dpr));
  const h = Math.max(1, Math.round(size.y * dpr));

  if (atmoCanvas && atmoCtx) {
    atmoCanvas.width = w;
    atmoCanvas.height = h;
    atmoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if (cartoCanvas && cartoCtx) {
    cartoCanvas.width = w;
    cartoCanvas.height = h;
    cartoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  seedAtmosphereEntities(size.x, size.y);
  drawCartographicFrame();
}

/* ---------------- 6. VÒNG LẶP KHÍ QUYỂN V3 HIGHER (DẢI GIÓ LỤA + MÂY 2 TẦNG + MƯA) ---------------- */
function startAtmosphereLoop() {
  if (GFX_STATE.rafId !== null || document.hidden) return;
  GFX_STATE.fpsLastSample = performance.now();
  GFX_STATE.fpsFrames = 0;

  const loop = (now) => {
    GFX_STATE.rafId = null;
    if (document.hidden) return;

    const { atmoCanvas, atmoCtx, dpr, prefs } = GFX_STATE;
    if (!atmoCanvas || !atmoCtx) return;

    const w = atmoCanvas.width / dpr;
    const h = atmoCanvas.height / dpr;
    atmoCtx.clearRect(0, 0, w, h);

    if (prefs.preset === 'low' || (!prefs.showMonsoon && !prefs.showClouds)) {
      return;
    }

    /* Cập nhật chỉ số FPS mỗi 900ms */
    GFX_STATE.fpsFrames += 1;
    if (now - GFX_STATE.fpsLastSample >= 900) {
      GFX_STATE.fps = Math.round((GFX_STATE.fpsFrames * 1000) / (now - GFX_STATE.fpsLastSample));
      GFX_STATE.fpsFrames = 0;
      GFX_STATE.fpsLastSample = now;
      const fpsEl = document.getElementById('v3-fps-readout');
      if (fpsEl) fpsEl.textContent = `Khung hình: ${GFX_STATE.fps} FPS`;
    }

    const season = getSeasonProfile(GFX_STATE.currentMonth);

    /* A. Bóng mây thị sai 2 tầng */
    if (prefs.showClouds && GFX_STATE.clouds.length > 0) {
      atmoCtx.save();
      for (const cl of GFX_STATE.clouds) {
        cl.x += season.vx * cl.speed;
        cl.y += season.vy * cl.speed;
        if (cl.x < -cl.rx * 1.5) cl.x = w + cl.rx * 1.2;
        if (cl.x > w + cl.rx * 1.5) cl.x = -cl.rx * 1.2;
        if (cl.y < -cl.ry * 1.5) cl.y = h + cl.ry * 1.2;
        if (cl.y > h + cl.ry * 1.5) cl.y = -cl.ry * 1.2;

        const grad = atmoCtx.createRadialGradient(cl.x, cl.y, 6, cl.x, cl.y, cl.rx);
        const shade = cl.layer === 0 ? '255, 251, 240' : '64, 48, 30';
        grad.addColorStop(0, `rgba(${shade}, ${cl.alpha})`);
        grad.addColorStop(1, `rgba(${shade}, 0)`);
        atmoCtx.fillStyle = grad;
        atmoCtx.beginPath();
        atmoCtx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0.2, 0, Math.PI * 2);
        atmoCtx.fill();
      }
      atmoCtx.restore();
    }

    /* B. Luồng gió mùa uốn cong dạng dải lụa hải đồ */
    if (prefs.showMonsoon && GFX_STATE.ribbons.length > 0) {
      const mag = Math.hypot(season.vx, season.vy) || 1;
      const ux = season.vx / mag;
      const uy = season.vy / mag;
      const px = -uy;
      const py = ux;

      atmoCtx.save();
      atmoCtx.strokeStyle = season.ribbonColor;
      atmoCtx.lineCap = 'round';

      for (const rb of GFX_STATE.ribbons) {
        rb.x += season.vx * rb.speed;
        rb.y += season.vy * rb.speed;
        if (rb.x < -70) rb.x = w + 50;
        if (rb.x > w + 70) rb.x = -50;
        if (rb.y < -70) rb.y = h + 50;
        if (rb.y > h + 70) rb.y = -50;

        const wave = Math.sin(now * 0.002 + rb.phase);
        const pulse = 0.45 + 0.55 * (0.5 + 0.5 * wave);
        const tailX = rb.x - ux * rb.len;
        const tailY = rb.y - uy * rb.len;
        const ctrlX = (rb.x + tailX) * 0.5 + px * wave * rb.amp;
        const ctrlY = (rb.y + tailY) * 0.5 + py * wave * rb.amp;

        atmoCtx.globalAlpha = rb.alpha * pulse;
        atmoCtx.lineWidth = prefs.preset === 'ultra' ? 1.35 : 1.05;
        atmoCtx.beginPath();
        atmoCtx.moveTo(tailX, tailY);
        atmoCtx.quadraticCurveTo(ctrlX, ctrlY, rb.x, rb.y);
        atmoCtx.stroke();
      }
      atmoCtx.restore();
    }

    /* C. Màn mưa dịu mắt khi vào đỉnh mùa mưa Tây Nam (Tháng 7–9, preset ultra/high) */
    if (prefs.showMonsoon && season.rainy && GFX_STATE.rainDrops.length > 0) {
      atmoCtx.save();
      atmoCtx.strokeStyle = 'rgba(72, 102, 128, 0.24)';
      atmoCtx.lineWidth = 0.9;
      for (const rd of GFX_STATE.rainDrops) {
        rd.x += 0.9;
        rd.y += rd.speed;
        if (rd.y > h + 20) {
          rd.y = -15;
          rd.x = Math.random() * w;
        }
        if (rd.x > w + 20) rd.x = -10;
        atmoCtx.globalAlpha = rd.alpha;
        atmoCtx.beginPath();
        atmoCtx.moveTo(rd.x, rd.y);
        atmoCtx.lineTo(rd.x - 2.4, rd.y - rd.len);
        atmoCtx.stroke();
      }
      atmoCtx.restore();
    }

    GFX_STATE.rafId = requestAnimationFrame(loop);
  };

  GFX_STATE.rafId = requestAnimationFrame(loop);
}

/* ---------------- 7. ZOOM LOD, KÉO GIÃN KHUNG CHAT & CHẾ ĐỘ SA BÀN RỘNG ---------------- */
function updateZoomLOD(map) {
  const container = map?.getContainer();
  if (!container) return;
  const z = map.getZoom();

  container.classList.remove('lod-world', 'lod-region', 'lod-province', 'lod-tactical');
  let label = 'Vùng';
  if (z <= 4) {
    container.classList.add('lod-world');
    label = 'Toàn cục';
  } else if (z <= 6) {
    container.classList.add('lod-region');
    label = 'Khu vực';
  } else if (z <= 8) {
    container.classList.add('lod-province');
    label = 'Cấp tỉnh';
  } else {
    container.classList.add('lod-tactical');
    label = 'Cận cảnh';
  }

  const readout = document.getElementById('v3-lod-readout');
  if (readout) readout.textContent = `LOD: ${label} (z${z})`;
}

function setupChatResizer(map) {
  const chatPanel = document.getElementById('chat-panel');
  if (!chatPanel || chatPanel.querySelector('.v3-chat-resizer')) return;

  try {
    const savedW = parseInt(localStorage.getItem(STORAGE_KEY_CHAT_W), 10);
    if (Number.isFinite(savedW) && savedW >= 290 && savedW <= 680 && window.innerWidth > 960) {
      chatPanel.style.width = `${savedW}px`;
      chatPanel.style.flexBasis = `${savedW}px`;
      setTimeout(() => map?.invalidateSize(), 120);
    }
  } catch { /* noop */ }

  const handle = document.createElement('div');
  handle.className = 'v3-chat-resizer';
  handle.title = 'Kéo ngang để chỉnh độ rộng khung Hội thoại (nhấp đúp để đặt lại)';
  chatPanel.appendChild(handle);

  let startX = 0;
  let startWidth = 0;
  let dragging = false;

  const onMove = (e) => {
    if (!dragging) return;
    const dx = startX - e.clientX;
    const maxW = Math.min(680, Math.round(window.innerWidth * 0.52));
    const nextW = Math.max(290, Math.min(maxW, startWidth + dx));
    chatPanel.style.width = `${nextW}px`;
    chatPanel.style.flexBasis = `${nextW}px`;
  };

  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('dragging');
    document.body.style.cursor = '';
    try {
      localStorage.setItem(STORAGE_KEY_CHAT_W, String(Math.round(chatPanel.getBoundingClientRect().width)));
    } catch { /* noop */ }
    map?.invalidateSize();
  };

  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startWidth = chatPanel.getBoundingClientRect().width;
    handle.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
  });

  handle.addEventListener('dblclick', () => {
    chatPanel.style.width = '';
    chatPanel.style.flexBasis = '';
    try { localStorage.removeItem(STORAGE_KEY_CHAT_W); } catch { /* noop */ }
    map?.invalidateSize();
  });

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

export function toggleMapFocusMode(forceState = null) {
  GFX_STATE.mapFocusMode = forceState === null ? !GFX_STATE.mapFocusMode : Boolean(forceState);
  document.body.classList.toggle('v3-map-focus', GFX_STATE.mapFocusMode);
  const btn = document.getElementById('v3-focus-map-btn');
  if (btn) {
    btn.classList.toggle('active', GFX_STATE.mapFocusMode);
    btn.textContent = GFX_STATE.mapFocusMode ? '◧ Hiện Chat' : '⛶ Sa bàn';
  }
  setTimeout(() => {
    GFX_STATE.map?.invalidateSize();
    resizeAllCanvases();
  }, 60);
}

/* ---------------- 8. ÁP CẤU HÌNH & API CÔNG KHAI ---------------- */
function updateSeasonVisuals() {
  const season = getSeasonProfile(GFX_STATE.currentMonth);
  const pill = document.getElementById('v3-monsoon-pill');
  const vane = document.getElementById('v3-wind-vane');
  const tint = document.getElementById('v3-season-tint');

  const active = GFX_STATE.prefs.preset !== 'low';
  if (pill) {
    pill.style.display = active && GFX_STATE.prefs.showMonsoon ? '' : 'none';
    pill.textContent = `≈ Tháng ${GFX_STATE.currentMonth} • ${season.label}`;
  }
  if (vane) {
    vane.style.transform = `rotate(${season.deg}deg)`;
  }
  if (tint) {
    tint.style.background = season.tintCss;
    tint.classList.toggle('hidden', !active || !GFX_STATE.prefs.seasonalTint);
  }
}

function applyGraphicsPrefs() {
  savePrefs();
  const { map, prefs } = GFX_STATE;
  const container = map?.getContainer();
  const isLow = prefs.preset === 'low';

  if (container) {
    container.classList.remove('gfx-ultra', 'gfx-high', 'gfx-balanced', 'gfx-low');
    container.classList.add(`gfx-${prefs.preset}`);
  }

  document.getElementById('v3-paper-grain')?.classList.toggle('hidden', isLow || !prefs.showPaperGrain);
  document.getElementById('v3-map-vignette')?.classList.toggle('hidden', isLow || !prefs.showVignette);

  document.querySelectorAll('[data-gfx-preset]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.gfxPreset === prefs.preset);
  });

  const syncChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };
  syncChk('v3-chk-paper', prefs.showPaperGrain);
  syncChk('v3-chk-rhumb', prefs.showRhumbLines);
  syncChk('v3-chk-season', prefs.seasonalTint);
  syncChk('v3-chk-monsoon', prefs.showMonsoon);
  syncChk('v3-chk-clouds', prefs.showClouds);
  syncChk('v3-chk-vignette', prefs.showVignette);

  updateSeasonVisuals();
  resizeAllCanvases();
  store.emit('graphics:preset', prefs.preset);

  if (!isLow && (prefs.showMonsoon || prefs.showClouds)) {
    startAtmosphereLoop();
  } else if (GFX_STATE.atmoCtx && GFX_STATE.atmoCanvas) {
    GFX_STATE.atmoCtx.clearRect(0, 0, GFX_STATE.atmoCanvas.width, GFX_STATE.atmoCanvas.height);
  }
}

export function setGraphicsPreset(preset = 'ultra') {
  if (!['ultra', 'high', 'balanced', 'low'].includes(preset)) return;
  GFX_STATE.prefs.preset = preset;
  if (preset === 'ultra' || preset === 'high') {
    GFX_STATE.prefs.showMonsoon = true;
    GFX_STATE.prefs.showClouds = true;
    GFX_STATE.prefs.showPaperGrain = true;
    GFX_STATE.prefs.showRhumbLines = true;
    GFX_STATE.prefs.showVignette = true;
    GFX_STATE.prefs.seasonalTint = true;
  }
  applyGraphicsPrefs();
}

export function setAtmosphereMonth(month = 4) {
  const m = Math.max(1, Math.min(12, Math.round(Number(month) || 4)));
  GFX_STATE.currentMonth = m;
  updateSeasonVisuals();
}

export function initGraphicsV3(mapInstance = null) {
  const map = mapInstance || store.get('map');
  if (!map) return;
  GFX_STATE.map = map;

  injectGraphicsV3Styles();
  mountOverlays(map);
  setupChatResizer(map);
  updateZoomLOD(map);
  applyGraphicsPrefs();

  if (!GFX_STATE.initialized) {
    GFX_STATE.initialized = true;
    map.on('zoomend', () => updateZoomLOD(map));

    store.on('date:changed', (payload) => {
      if (payload?.month) setAtmosphereMonth(payload.month);
    });
    store.on('year:changed', () => {
      const br = store.get('activeBranch');
      if (br?.currentMonth) setAtmosphereMonth(br.currentMonth);
    });

    document.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        toggleMapFocusMode();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && GFX_STATE.prefs.preset !== 'low') {
        startAtmosphereLoop();
      }
    });
  }
}

export function getGraphicsV3Prefs() {
  return { ...GFX_STATE.prefs };
}