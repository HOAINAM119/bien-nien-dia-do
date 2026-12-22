/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6.1 — MAP: MOTION-ENGINE.JS (V3 HIGHER)
   Động cơ Bản đồ Động 60 FPS HiDPI Canvas (0 DOM Reflow):
   - Lộ trình đa điểm mượt (Catmull-Rom Spline) & đường cong Bezier
   - Hệ hạt vật lý theo thực thể: vệt rẽ sóng V (thủy quân/thương thuyền),
     bụi mực hành quân (bộ binh), hào quang vàng (dời Hoàng thành),
     khói mực & tia lửa giao đấu (mặt trận sống liên tục)
   - Hiệu ứng quét viền & tràn sắc khi lãnh thổ/tỉnh đổi chủ (territoryFlash)
   - Thẻ chân dung nhân vật lịch sử khung đồng cổ + thẻ nhãn nổi
   - Tự dừng khi ẩn tab (Page Visibility) & tự giảm tải theo preset đồ họa V3
   ============================================================================ */

import { store } from '../core/store.js';

const MOTION_STATE = {
  map: null,
  canvas: null,
  ctx: null,
  rafId: null,
  enabled: true,
  preset: 'ultra', // 'ultra' | 'high' | 'balanced' | 'low'
  speedScale: 1,
  dpr: 1,
  lastFrameAt: 0,
  moves: [],
  ripples: [],
  particles: [],
  territoryFlashes: [],
  activeBattles: new Map(), // id -> { id, coords, label, color, intensity, nextSparkAt, nextSmokeAt }
  ambientRoutes: [],
  imageCache: new Map(),
  _storeBound: false
};

const ENTITY_STYLE = {
  army:    { color: '#8F2D24', accent: '#E0A458', stroke: '#FAF3E3', symbol: '⚔', radius: 14, trail: 'dust' },
  navy:    { color: '#204766', accent: '#7EB2CE', stroke: '#FAF3E3', symbol: '⚓', radius: 14, trail: 'wake' },
  trade:   { color: '#246148', accent: '#8CC4A8', stroke: '#FAF3E3', symbol: '⛵', radius: 13, trail: 'wake' },
  envoy:   { color: '#643A71', accent: '#C69CD4', stroke: '#FAF3E3', symbol: '✦', radius: 13, trail: 'gold' },
  capital: { color: '#9C6819', accent: '#F3D27A', stroke: '#FFF9E8', symbol: '♛', radius: 17, trail: 'gold' },
  figure:  { color: '#782B1B', accent: '#D9A75A', stroke: '#FFF9EC', symbol: '◈', radius: 19, trail: 'gold' },
  supply:  { color: '#8C6B32', accent: '#E2C485', stroke: '#FFFDF7', symbol: '▲', radius: 12, trail: 'dust' }
};

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function getParticleBudget() {
  if (MOTION_STATE.preset === 'ultra') return 420;
  if (MOTION_STATE.preset === 'high') return 260;
  if (MOTION_STATE.preset === 'balanced') return 120;
  return 0;
}

function getCachedPortrait(url) {
  if (!url) return null;
  if (MOTION_STATE.imageCache.has(url)) {
    const entry = MOTION_STATE.imageCache.get(url);
    return entry.loaded ? entry.img : null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const entry = { img, loaded: false, failed: false };
  img.onload = () => {
    entry.loaded = true;
    ensureLoopRunning();
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = url;
  MOTION_STATE.imageCache.set(url, entry);
  return null;
}

/* ---------------- NỘI SUY ĐƯỜNG CONG BEZIER & CATMULL-ROM ĐA ĐIỂM ---------------- */
function computeBezierControl(p0, p2, curvature = 0.22) {
  const mx = (p0.x + p2.x) * 0.5;
  const my = (p0.y + p2.y) * 0.5;
  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const offset = Math.min(140, dist * curvature);
  return { x: mx + nx * offset, y: my + ny * offset };
}

function quadPoint(p0, p1, p2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
  };
}

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (
      (2 * p1.x)
      + (-p0.x + p2.x) * t
      + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2
      + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
    ),
    y: 0.5 * (
      (2 * p1.y)
      + (-p0.y + p2.y) * t
      + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2
      + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
    )
  };
}

function samplePathScreenPoint(screenPts, t, curvature = 0.22) {
  const clamped = Math.max(0, Math.min(1, t));
  if (screenPts.length <= 1) return screenPts[0] || { x: 0, y: 0 };
  if (screenPts.length === 2) {
    const ctrl = computeBezierControl(screenPts[0], screenPts[1], curvature);
    return quadPoint(screenPts[0], ctrl, screenPts[1], clamped);
  }

  const segCount = screenPts.length - 1;
  const scaled = clamped * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = screenPts[Math.max(0, idx - 1)];
  const p1 = screenPts[idx];
  const p2 = screenPts[Math.min(segCount, idx + 1)];
  const p3 = screenPts[Math.min(segCount, idx + 2)];
  return catmullRomPoint(p0, p1, p2, p3, localT);
}

function samplePathTangent(screenPts, t, curvature = 0.22) {
  const eps = 0.012;
  const a = samplePathScreenPoint(screenPts, Math.max(0, t - eps), curvature);
  const b = samplePathScreenPoint(screenPts, Math.min(1, t + eps), curvature);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/* ---------------- HỆ HẠT VẬT LÝ (RẼ SÓNG, BỤI MỰC, HÀO QUANG, KHÓI & TIA LỬA) ---------------- */
function spawnParticle(p) {
  const budget = getParticleBudget();
  if (budget <= 0) return;
  if (MOTION_STATE.particles.length >= budget) {
    MOTION_STATE.particles.shift();
  }
  MOTION_STATE.particles.push(p);
}

function emitTrailParticles(mv, pos, angle, now) {
  const budget = getParticleBudget();
  if (budget <= 0) return;
  const interval = MOTION_STATE.preset === 'ultra' ? 42 : (MOTION_STATE.preset === 'high' ? 68 : 115);
  if (now - (mv.lastTrailAt || 0) < interval) return;
  mv.lastTrailAt = now;

  const backX = -Math.cos(angle);
  const backY = -Math.sin(angle);
  const perpX = -backY;
  const perpY = backX;

  if (mv.trail === 'wake') {
    /* Vệt rẽ sóng chữ V hai bên mạn tàu */
    [-1, 1].forEach(side => {
      spawnParticle({
        kind: 'wake',
        x: pos.x + backX * 8 + perpX * side * 4,
        y: pos.y + backY * 8 + perpY * side * 4,
        vx: (backX * 0.22 + perpX * side * 0.36),
        vy: (backY * 0.22 + perpY * side * 0.36),
        size: 2.4,
        grow: 0.08,
        alpha: 0.58,
        color: '#E9F4F8',
        bornAt: now,
        lifeMs: 920
      });
    });
  } else if (mv.trail === 'gold') {
    /* Hào quang vàng rơi nhẹ khi dời Hoàng thành / sứ bộ / nhân vật */
    const jitter = (Math.random() - 0.5) * 12;
    spawnParticle({
      kind: 'gold',
      x: pos.x + backX * 6 + perpX * jitter,
      y: pos.y + backY * 6 + perpY * jitter,
      vx: backX * 0.15 + (Math.random() - 0.5) * 0.25,
      vy: backY * 0.15 - 0.18 - Math.random() * 0.22,
      size: 1.8 + Math.random() * 1.8,
      grow: -0.008,
      alpha: 0.85,
      color: '#F3D27A',
      bornAt: now,
      lifeMs: 850
    });
  } else {
    /* Bụi mực hành quân */
    const jitter = (Math.random() - 0.5) * 9;
    spawnParticle({
      kind: 'dust',
      x: pos.x + backX * 8 + perpX * jitter,
      y: pos.y + backY * 8 + perpY * jitter,
      vx: backX * 0.12 + (Math.random() - 0.5) * 0.18,
      vy: backY * 0.12 - 0.08,
      size: 3.0 + Math.random() * 2.2,
      grow: 0.06,
      alpha: 0.32,
      color: '#7A6348',
      bornAt: now,
      lifeMs: 780
    });
  }
}

function emitBattleBurst(pt, color = '#D96B27', count = 9, now = performance.now()) {
  if (getParticleBudget() <= 0) return;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = 0.7 + Math.random() * 1.5;
    spawnParticle({
      kind: 'spark',
      x: pt.x,
      y: pt.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2.0 + Math.random() * 1.5,
      grow: -0.02,
      alpha: 0.95,
      color: i % 2 === 0 ? '#FFD479' : color,
      bornAt: now,
      lifeMs: 520 + Math.random() * 260
    });
  }
}

/* ---------------- KHỞI TẠO LỚP CANVAS PHỦ TRÊN LEAFLET ---------------- */
function ensureCanvasMounted() {
  const map = MOTION_STATE.map || store.get('map');
  if (!map) return false;
  MOTION_STATE.map = map;

  if (MOTION_STATE.canvas && MOTION_STATE.canvas.isConnected) return true;
  const container = map.getContainer();
  if (!container) return false;

  const existing = document.getElementById('bndd-motion-canvas-v3');
  if (existing) existing.remove();

  const canvas = document.createElement('canvas');
  canvas.id = 'bndd-motion-canvas-v3';
  canvas.className = 'bndd-motion-canvas-v3';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:460;';

  container.appendChild(canvas);
  MOTION_STATE.canvas = canvas;
  MOTION_STATE.ctx = canvas.getContext('2d');
  resizeMotionCanvas();

  const onMapTransform = () => {
    /* Xóa hạt không gian màn hình cũ khi kéo bản đồ mạnh để không bị lệch điểm */
    if (MOTION_STATE.particles.length > 0) MOTION_STATE.particles.length = 0;
    if (hasActiveAnimations()) renderFrame(performance.now(), 16);
  };
  const onResize = () => {
    resizeMotionCanvas();
    if (hasActiveAnimations()) renderFrame(performance.now(), 16);
  };

  map.on('move zoom viewreset zoomend moveend', onMapTransform);
  map.on('resize', onResize);
  window.addEventListener('resize', onResize);

  return true;
}

function resizeMotionCanvas() {
  const { map, canvas, ctx } = MOTION_STATE;
  if (!map || !canvas || !ctx) return;
  const size = map.getSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  MOTION_STATE.dpr = dpr;

  const w = Math.max(1, Math.round(size.x * dpr));
  const h = Math.max(1, Math.round(size.y * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function hasActiveAnimations() {
  return MOTION_STATE.moves.length > 0
    || MOTION_STATE.ripples.length > 0
    || MOTION_STATE.particles.length > 0
    || MOTION_STATE.territoryFlashes.length > 0
    || MOTION_STATE.activeBattles.size > 0
    || (MOTION_STATE.enabled && MOTION_STATE.preset !== 'low' && MOTION_STATE.ambientRoutes.length > 0);
}

function ensureLoopRunning() {
  if (!MOTION_STATE.enabled || document.hidden) return;
  if (!ensureCanvasMounted()) return;
  if (MOTION_STATE.rafId !== null) return;

  MOTION_STATE.lastFrameAt = performance.now();
  const tick = (now) => {
    MOTION_STATE.rafId = null;
    if (document.hidden || !MOTION_STATE.enabled) return;
    const dt = Math.min(50, Math.max(4, now - MOTION_STATE.lastFrameAt));
    MOTION_STATE.lastFrameAt = now;

    renderFrame(now, dt);

    if (hasActiveAnimations()) {
      MOTION_STATE.rafId = requestAnimationFrame(tick);
    }
  };
  MOTION_STATE.rafId = requestAnimationFrame(tick);
}

/* ---------------- BỘ VẼ CHÍNH V3 HIGHER (60 FPS) ---------------- */
function renderFrame(now, dt = 16) {
  const { map, ctx, canvas, dpr } = MOTION_STATE;
  if (!map || !ctx || !canvas) return;

  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  ctx.clearRect(0, 0, width, height);

  if (!MOTION_STATE.enabled) return;

  /* 1. Hiệu ứng quét viền & chuyển sắc khi lãnh thổ đổi chủ */
  drawTerritoryFlashes(ctx, map, now);

  /* 2. Tuyến giao thương & tuần tra chạy nền */
  if (MOTION_STATE.preset !== 'low' && MOTION_STATE.ambientRoutes.length > 0) {
    drawAmbientRoutes(ctx, map, now);
  }

  /* 3. Mặt trận chiến sự sống liên tục (khói mực + vòng giao đấu + tia lửa) */
  drawActiveBattles(ctx, map, now);

  /* 4. Vòng sóng xung kích (đổi biên, dựng thành, an vị kinh đô) */
  for (let i = MOTION_STATE.ripples.length - 1; i >= 0; i--) {
    const r = MOTION_STATE.ripples[i];
    const elapsed = (now - r.startAt) * MOTION_STATE.speedScale;
    if (elapsed >= r.durationMs) {
      MOTION_STATE.ripples.splice(i, 1);
      continue;
    }
    drawRipple(ctx, map, r, elapsed / r.durationMs);
  }

  /* 5. Hệ hạt vật lý (rẽ sóng, bụi, hào quang vàng, khói, tia lửa) */
  updateAndDrawParticles(ctx, now, dt);

  /* 6. Các thực thể đang di chuyển (quân đội, thủy quân, Hoàng thành, chân dung nhân vật) */
  for (let i = MOTION_STATE.moves.length - 1; i >= 0; i--) {
    const mv = MOTION_STATE.moves[i];
    const elapsed = (now - mv.startAt) * MOTION_STATE.speedScale;
    const totalWindow = mv.durationMs + mv.holdMs;

    if (elapsed >= totalWindow) {
      MOTION_STATE.moves.splice(i, 1);
      if (typeof mv.onComplete === 'function') {
        try { mv.onComplete(); } catch { /* noop */ }
      }
      continue;
    }

    const rawT = Math.min(1, Math.max(0, elapsed / mv.durationMs));
    const easedT = easeInOutCubic(rawT);
    const fadeOut = elapsed > mv.durationMs
      ? Math.max(0, 1 - (elapsed - mv.durationMs) / Math.max(1, mv.holdMs))
      : 1;

    const screenPts = mv.waypoints.map(c => map.latLngToContainerPoint(c));
    const pos = samplePathScreenPoint(screenPts, easedT, mv.curvature);
    const angle = samplePathTangent(screenPts, easedT, mv.curvature);

    if (rawT < 0.98) {
      emitTrailParticles(mv, pos, angle, now);
    }

    if (!mv.arrivedFired && rawT >= 1) {
      mv.arrivedFired = true;
      const destCoords = mv.waypoints[mv.waypoints.length - 1];
      if (mv.arrivalRipple !== false) {
        animateBorderRipple({
          coords: destCoords,
          color: mv.color,
          rings: mv.type === 'capital' ? 3 : 2,
          maxRadiusPx: mv.type === 'capital' ? 66 : 42,
          durationMs: mv.type === 'capital' ? 1550 : 1000
        });
      }
      if (mv.type === 'army' || mv.type === 'capital') {
        emitBattleBurst(pos, mv.accent || mv.color, mv.type === 'capital' ? 14 : 9, now);
      }
    }

    drawMovingEntity(ctx, screenPts, mv, pos, angle, easedT, fadeOut, now);
  }
}

function drawTerritoryFlashes(ctx, map, now) {
  for (let i = MOTION_STATE.territoryFlashes.length - 1; i >= 0; i--) {
    const fl = MOTION_STATE.territoryFlashes[i];
    const elapsed = now - fl.startAt;
    if (elapsed >= fl.durationMs) {
      MOTION_STATE.territoryFlashes.splice(i, 1);
      continue;
    }

    const progress = elapsed / fl.durationMs;
    const pulse = Math.sin(progress * Math.PI);

    ctx.save();
    for (const ring of fl.rings) {
      if (!Array.isArray(ring) || ring.length < 3) continue;
      ctx.beginPath();
      ring.forEach((coord, idx) => {
        const pt = map.latLngToContainerPoint(coord);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();

      ctx.fillStyle = fl.color || '#8F2D24';
      ctx.globalAlpha = pulse * 0.28;
      ctx.fill();

      ctx.strokeStyle = fl.glowColor || '#F3D27A';
      ctx.lineWidth = 2.6 + pulse * 2.2;
      ctx.globalAlpha = pulse * 0.92;
      ctx.shadowColor = fl.color || '#8F2D24';
      ctx.shadowBlur = 10;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawActiveBattles(ctx, map, now) {
  if (MOTION_STATE.activeBattles.size === 0) return;

  MOTION_STATE.activeBattles.forEach((b) => {
    const pt = map.latLngToContainerPoint(b.coords);
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0055);

    ctx.save();
    /* Vòng tác chiến nét đứt xoay chậm quanh điểm giao tranh */
    ctx.translate(pt.x, pt.y);
    ctx.rotate(now * 0.00085);
    ctx.beginPath();
    ctx.arc(0, 0, 18 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = b.color || '#8F2D24';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.55 + pulse * 0.25;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    /* Phát khói mực & tia lửa định kỳ theo cường độ */
    if (MOTION_STATE.preset !== 'low') {
      if (now >= (b.nextSmokeAt || 0)) {
        b.nextSmokeAt = now + (MOTION_STATE.preset === 'ultra' ? 240 : 420);
        spawnParticle({
          kind: 'smoke',
          x: pt.x + (Math.random() - 0.5) * 10,
          y: pt.y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.24,
          vy: -0.35 - Math.random() * 0.28,
          size: 4.5 + Math.random() * 3,
          grow: 0.14,
          alpha: 0.26,
          color: '#3B2F27',
          bornAt: now,
          lifeMs: 1350
        });
      }
      if (now >= (b.nextSparkAt || 0)) {
        b.nextSparkAt = now + (MOTION_STATE.preset === 'ultra' ? 520 : 900);
        emitBattleBurst(pt, '#D96B27', MOTION_STATE.preset === 'ultra' ? 5 : 3, now);
      }
    }
  });
}

function updateAndDrawParticles(ctx, now, dt) {
  const step = dt / 16.67;
  ctx.save();
  for (let i = MOTION_STATE.particles.length - 1; i >= 0; i--) {
    const p = MOTION_STATE.particles[i];
    const age = now - p.bornAt;
    if (age >= p.lifeMs) {
      MOTION_STATE.particles.splice(i, 1);
      continue;
    }

    const prog = age / p.lifeMs;
    p.x += p.vx * step;
    p.y += p.vy * step;
    p.size = Math.max(0.4, p.size + (p.grow || 0) * step);
    const alpha = p.alpha * (1 - prog);

    ctx.globalAlpha = alpha;
    if (p.kind === 'wake') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (p.kind === 'spark') {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, p.size * 0.8);
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRipple(ctx, map, ripple, progress) {
  const pt = map.latLngToContainerPoint(ripple.coords);
  const count = ripple.rings || 2;

  ctx.save();
  for (let k = 0; k < count; k++) {
    const phase = (progress - k * 0.2) / (1 - k * 0.2);
    if (phase <= 0 || phase >= 1) continue;

    const radius = 7 + easeOutQuart(phase) * (ripple.maxRadiusPx || 48);
    const alpha = Math.pow(1 - phase, 1.45) * 0.88;

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ripple.color || '#8F2D24';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = k === 0 ? 2.6 : 1.4;
    ctx.stroke();

    if (k === 0) {
      ctx.fillStyle = ripple.color || '#8F2D24';
      ctx.globalAlpha = alpha * 0.14;
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawMovingEntity(ctx, screenPts, mv, pos, angle, t, fadeOut, now) {
  const pStart = screenPts[0];

  ctx.save();
  ctx.globalAlpha = fadeOut;

  /* A. Vẽ vệt lộ trình mực cổ (có lớp viền sáng nền + nét mực đậm ở trên) */
  const steps = Math.max(24, screenPts.length * 14);
  const maxStep = Math.max(2, Math.floor(steps * t));

  ctx.beginPath();
  ctx.moveTo(pStart.x, pStart.y);
  for (let s = 1; s <= maxStep; s++) {
    const sp = samplePathScreenPoint(screenPts, (s / steps) * t, mv.curvature);
    ctx.lineTo(sp.x, sp.y);
  }
  ctx.lineTo(pos.x, pos.y);

  /* Lớp nền sáng giúp lộ trình nổi bật trên cả biển xanh lẫn nền tối */
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.72)';
  ctx.lineWidth = mv.type === 'capital' ? 6.2 : 4.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  /* Lớp mực chính */
  ctx.strokeStyle = mv.color;
  ctx.lineWidth = mv.type === 'capital' ? 3.4 : 2.4;
  ctx.setLineDash(mv.dashed ? [8, 5] : []);
  ctx.stroke();
  ctx.setLineDash([]);

  /* Nút khởi hành khắc vòng đôi */
  ctx.beginPath();
  ctx.arc(pStart.x, pStart.y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = mv.color;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#FFFDF7';
  ctx.stroke();

  /* Mũi tên dẫn hướng sắc nét phía trước thực thể */
  const arrowDist = (mv.radius || 14) + 8;
  const ax = pos.x + Math.cos(angle) * arrowDist;
  const ay = pos.y + Math.sin(angle) * arrowDist;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4.5, -5.2);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4.5, 5.2);
  ctx.closePath();
  ctx.fillStyle = mv.color;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#FFFDF7';
  ctx.stroke();
  ctx.restore();

  /* B. Huy hiệu hoặc Chân dung nhân vật khung đồng cổ */
  const r = mv.radius || 14;
  const breathe = mv.type === 'capital' ? Math.sin(now * 0.007) * 1.4 : 0;

  /* Vòng hào quang ngoài cho Hoàng thành & Nhân vật */
  if (mv.type === 'capital' || mv.type === 'figure') {
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 4.8 + breathe, 0, Math.PI * 2);
    ctx.strokeStyle = mv.accent || '#D9A75A';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = fadeOut * 0.85;
    ctx.stroke();
    ctx.globalAlpha = fadeOut;
  }

  ctx.shadowColor = 'rgba(20, 12, 6, 0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fillStyle = mv.color;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const portraitImg = mv.portraitUrl ? getCachedPortrait(mv.portraitUrl) : null;
  if (portraitImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r - 2.4, 0, Math.PI * 2);
    ctx.clip();
    const scale = Math.max((r * 2) / portraitImg.width, (r * 2) / portraitImg.height);
    const dw = portraitImg.width * scale;
    const dh = portraitImg.height * scale;
    ctx.drawImage(portraitImg, pos.x - dw / 2, pos.y - dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = mv.strokeColor || '#FFFDF7';
    ctx.font = `700 ${Math.round(r * 0.92)}px "Segoe UI Symbol", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mv.symbol || '✦', pos.x, pos.y + 0.5);
  }

  /* Viền khung đồng/giấy cổ sắc nét */
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.lineWidth = mv.type === 'capital' || mv.type === 'figure' ? 2.8 : 2.1;
  ctx.strokeStyle = mv.strokeColor || '#FFFDF7';
  ctx.stroke();

  /* C. Biển tên mực cổ trôi mượt theo đơn vị */
  if (mv.label) {
    ctx.font = '700 11.5px "Lora", Georgia, serif';
    const textW = ctx.measureText(mv.label).width;
    const padX = 9;
    const boxW = textW + padX * 2;
    const boxH = 22;
    const bx = pos.x - boxW / 2;
    const by = pos.y - r - boxH - 8;

    ctx.shadowColor = 'rgba(28, 18, 10, 0.22)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(255, 251, 240, 0.96)';
    ctx.strokeStyle = mv.color;
    ctx.lineWidth = 1.25;
    roundRectPath(ctx, bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();

    ctx.fillStyle = '#241911';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mv.label, pos.x, by + boxH / 2 + 0.5);
  }

  ctx.restore();
}

function drawAmbientRoutes(ctx, map, now) {
  ctx.save();
  for (const route of MOTION_STATE.ambientRoutes) {
    if (!Array.isArray(route.points) || route.points.length < 2) continue;
    const pts = route.points.map(c => map.latLngToContainerPoint(c));

    /* Đường hải trình/tào vận uốn mượt */
    const steps = Math.max(20, pts.length * 10);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let s = 1; s <= steps; s++) {
      const sp = samplePathScreenPoint(pts, s / steps, 0.14);
      ctx.lineTo(sp.x, sp.y);
    }
    ctx.strokeStyle = route.color || 'rgba(36, 74, 104, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -(now * 0.012);
    ctx.stroke();
    ctx.setLineDash([]);

    /* Nhiều đoàn tàu/hành thương chạy giãn đều trên tuyến */
    const convoyCount = MOTION_STATE.preset === 'ultra' ? (route.convoys || 2) : 1;
    const periodMs = (route.periodMs || 12000) / MOTION_STATE.speedScale;

    for (let cIdx = 0; cIdx < convoyCount; cIdx++) {
      const phase = ((now + (route.phaseOffset || 0) + (cIdx * periodMs) / convoyCount) % periodMs) / periodMs;
      const pos = samplePathScreenPoint(pts, phase, 0.14);
      const ang = samplePathTangent(pts, phase, 0.14);

      /* Vẽ hình mũi thuyền / chấm hướng nhỏ thay vì chấm tròn đơn điệu */
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-3.8, -3.2);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-3.8, 3.2);
      ctx.closePath();
      ctx.fillStyle = route.dotColor || '#244B6B';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#FFFDF7';
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ============================================================================
   API CÔNG KHAI V3 HIGHER
   ============================================================================ */

export function initMotionEngine(mapInstance = null) {
  if (mapInstance) MOTION_STATE.map = mapInstance;
  ensureCanvasMounted();

  if (!MOTION_STATE._storeBound) {
    MOTION_STATE._storeBound = true;

    store.on('motion:move', (payload) => animateEntityMove(payload));
    store.on('motion:capital', (payload) => animateCapitalRelocation(payload));
    store.on('motion:ripple', (payload) => animateBorderRipple(payload));
    store.on('motion:ambient', (routes) => setAmbientRoutes(routes));
    store.on('motion:territoryFlash', (payload) => animateTerritoryFlash(payload));
    store.on('motion:battle', (payload) => addActiveBattleEffect(payload));
    store.on('motion:battleStop', (id) => removeActiveBattleEffect(id));

    store.on('graphics:preset', (preset) => {
      MOTION_STATE.preset = preset || 'high';
      if (preset === 'low') {
        MOTION_STATE.particles.length = 0;
      }
      ensureLoopRunning();
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && hasActiveAnimations()) {
        ensureLoopRunning();
      }
    });
  }
}

export function animateEntityMove({
  from,
  to,
  waypoints = null,
  type = 'army',
  label = '',
  portraitUrl = null,
  color = null,
  durationMs = 1850,
  holdMs = 900,
  curvature = 0.22,
  dashed = false,
  arrivalRipple = true,
  onComplete = null
} = {}) {
  const pathPoints = Array.isArray(waypoints) && waypoints.length >= 2
    ? waypoints
    : (Array.isArray(from) && Array.isArray(to) ? [from, to] : null);

  if (!pathPoints) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }

  const style = ENTITY_STYLE[type] || ENTITY_STYLE.army;
  const dur = MOTION_STATE.preset === 'low' ? Math.min(650, durationMs) : durationMs;

  if (portraitUrl) getCachedPortrait(portraitUrl);

  MOTION_STATE.moves.push({
    waypoints: pathPoints,
    type,
    label,
    portraitUrl,
    color: color || style.color,
    accent: style.accent,
    strokeColor: style.stroke,
    symbol: style.symbol,
    trail: style.trail,
    radius: portraitUrl ? 19 : style.radius,
    durationMs: dur,
    holdMs: MOTION_STATE.preset === 'low' ? 280 : holdMs,
    curvature,
    dashed,
    arrivalRipple,
    startAt: performance.now(),
    lastTrailAt: 0,
    arrivedFired: false,
    onComplete
  });

  ensureLoopRunning();
}

export function animateCapitalRelocation({
  from,
  to,
  newName = 'Kinh đô mới',
  durationMs = 2400,
  onComplete = null
} = {}) {
  if (Array.isArray(from)) {
    animateBorderRipple({ coords: from, color: '#9C6819', rings: 2, maxRadiusPx: 38, durationMs: 950 });
  }
  animateEntityMove({
    from: from || to,
    to,
    type: 'capital',
    label: `Dời đô → ${newName}`,
    color: '#9C6819',
    durationMs,
    holdMs: 1200,
    curvature: 0.26,
    dashed: false,
    arrivalRipple: true,
    onComplete
  });
}

export function animateBorderRipple({
  coords,
  color = '#8F2D24',
  rings = 2,
  maxRadiusPx = 48,
  durationMs = 1150
} = {}) {
  if (!Array.isArray(coords)) return;
  MOTION_STATE.ripples.push({
    coords,
    color,
    rings,
    maxRadiusPx,
    durationMs: MOTION_STATE.preset === 'low' ? Math.min(550, durationMs) : durationMs,
    startAt: performance.now()
  });
  ensureLoopRunning();
}

/* Hiệu ứng quét viền phát sáng cho đa giác lãnh thổ vừa đổi chủ */
export function animateTerritoryFlash({
  rings = [],
  color = '#8F2D24',
  glowColor = '#F3D27A',
  durationMs = 1750
} = {}) {
  if (!Array.isArray(rings) || rings.length === 0) return;
  MOTION_STATE.territoryFlashes.push({
    rings,
    color,
    glowColor,
    durationMs: MOTION_STATE.preset === 'low' ? 650 : durationMs,
    startAt: performance.now()
  });
  ensureLoopRunning();
}

/* Duy trì hiệu ứng giao tranh sống (vòng tác chiến + khói mực + tia lửa) tại mặt trận */
export function addActiveBattleEffect({
  id = `battle_${Date.now()}`,
  coords,
  label = '',
  color = '#8F2D24',
  intensity = 1
} = {}) {
  if (!Array.isArray(coords)) return null;
  MOTION_STATE.activeBattles.set(id, {
    id,
    coords,
    label,
    color,
    intensity,
    nextSmokeAt: 0,
    nextSparkAt: 0
  });
  ensureLoopRunning();
  return id;
}

export function removeActiveBattleEffect(id) {
  if (!id) return;
  MOTION_STATE.activeBattles.delete(id);
}

export function setAmbientRoutes(routes = []) {
  MOTION_STATE.ambientRoutes = Array.isArray(routes)
    ? routes.map((r, i) => ({ ...r, phaseOffset: i * 2100 }))
    : [];
  ensureLoopRunning();
}

export function setMotionSpeed(multiplier = 1) {
  const m = Number(multiplier);
  if (Number.isFinite(m) && m >= 0.25 && m <= 4) {
    MOTION_STATE.speedScale = m;
  }
}

export function setMotionEnabled(flag = true) {
  MOTION_STATE.enabled = Boolean(flag);
  if (!MOTION_STATE.enabled && MOTION_STATE.ctx && MOTION_STATE.canvas) {
    MOTION_STATE.ctx.clearRect(0, 0, MOTION_STATE.canvas.width, MOTION_STATE.canvas.height);
  } else if (MOTION_STATE.enabled) {
    ensureLoopRunning();
  }
}

export function clearMotionEffects() {
  MOTION_STATE.moves = [];
  MOTION_STATE.ripples = [];
  MOTION_STATE.particles = [];
  MOTION_STATE.territoryFlashes = [];
  MOTION_STATE.activeBattles.clear();
  if (MOTION_STATE.ctx && MOTION_STATE.canvas) {
    MOTION_STATE.ctx.clearRect(0, 0, MOTION_STATE.canvas.width, MOTION_STATE.canvas.height);
  }
}

export function getMotionEngineStats() {
  return {
    preset: MOTION_STATE.preset,
    activeMoves: MOTION_STATE.moves.length,
    activeRipples: MOTION_STATE.ripples.length,
    activeParticles: MOTION_STATE.particles.length,
    activeBattles: MOTION_STATE.activeBattles.size,
    ambientRoutes: MOTION_STATE.ambientRoutes.length
  };
}