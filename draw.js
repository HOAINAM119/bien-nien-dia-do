/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ — MÔ-ĐUN 2: DRAW.JS
   (Vẽ tự do, Bo nét Chaikin, Lớp tự tạo & Thước đo Hậu cần Annales — Bản 1.4.4)
   ============================================================================ */

let drawMode = null;             // null | 'landmass' | 'territory' | 'route'
let drawInputMode = 'click';     // 'click' | 'freehand'
let draftSmoothLevel = 3;        // 0..4
let editingCustomItem = null;    // { type, id } | null
let draftPoints = [];
let isFreehandMouseDown = false;
let freehandStrokePoints = [];
let selectedDrawColor = '#8F2D24';
let isPickingCoords = false;

/* Trạng thái Thước đo Hậu cần & Hành quân Annales (Bản 1.4.4) */
let isMeasuringLogistics = false;
let rulerPoints = [];
let rulerGroup = null;

function getEffectiveSmoothLevel(item) {
  if (typeof item.smoothLevel === 'number') return item.smoothLevel;
  return item.smooth === false ? 0 : 2;
}

function getDashArray(style) {
  if (style === 'dashed') return '7 6';
  if (style === 'dotted') return '2 6';
  return '';
}

/* ---------------- THUẬT TOÁN ĐƯỜNG CONG & CÂN ĐỐI NÉT ---------------- */
function densifyCatmullRom(points, closed = false, subSteps = 3) {
  if (!points || points.length < 3 || subSteps <= 1) return points;
  const n = points.length;
  const out = [];
  const segCount = closed ? n : n - 1;

  const getPt = (idx) => {
    if (closed) return points[(idx + n) % n];
    return points[Math.max(0, Math.min(n - 1, idx))];
  };

  for (let i = 0; i < segCount; i++) {
    const p0 = getPt(i - 1);
    const p1 = getPt(i);
    const p2 = getPt(i + 1);
    const p3 = getPt(i + 2);

    out.push([p1[0], p1[1]]);
    for (let s = 1; s < subSteps; s++) {
      const t = s / subSteps;
      const t2 = t * t;
      const t3 = t2 * t;

      const lat = 0.5 * (
        (2 * p1[0]) +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const lng = 0.5 * (
        (2 * p1[1]) +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      out.push([Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
    }
  }

  if (!closed) {
    const last = points[n - 1];
    out.push([last[0], last[1]]);
  }
  return out;
}

function smoothPolygonChaikin(coords, iterations = 2) {
  if (!coords || coords.length < 3 || iterations <= 0) return coords;
  let pts = densifyCatmullRom(coords, true, 2);
  const passes = Math.min(2, iterations);
  for (let it = 0; it < passes; it++) {
    const next = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      next.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
      next.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
    }
    pts = next;
  }
  return pts;
}

function smoothPolylineChaikin(coords, iterations = 2) {
  if (!coords || coords.length < 3 || iterations <= 0) return coords;
  let pts = densifyCatmullRom(coords, false, 2);
  const passes = Math.min(2, iterations);
  for (let it = 0; it < passes; it++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      next.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
      next.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

function perpendicularDistance(pt, lineStart, lineEnd) {
  const dx = lineEnd[1] - lineStart[1];
  const dy = lineEnd[0] - lineStart[0];
  if (dx === 0 && dy === 0) {
    return Math.hypot(pt[0] - lineStart[0], pt[1] - lineStart[1]);
  }
  const num = Math.abs(dy * pt[1] - dx * pt[0] + lineEnd[1] * lineStart[0] - lineEnd[0] * lineStart[1]);
  return num / Math.hypot(dx, dy);
}

function simplifyRDP(points, epsilon) {
  if (!points || points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, index + 1), epsilon);
    const right = simplifyRDP(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[end]];
}

function rebalancePoints(points, closed = false) {
  if (!points || points.length < (closed ? 3 : 2)) return points;
  let pts = points.map(p => [p[0], p[1]]);

  const filtered = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = filtered[filtered.length - 1];
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) > 0.008) {
      filtered.push(pts[i]);
    }
  }
  if (closed && filtered.length > 3) {
    const first = filtered[0];
    const last = filtered[filtered.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.008) {
      filtered.pop();
    }
  }
  pts = filtered;
  if (pts.length < (closed ? 3 : 2)) return pts;

  const segLengths = [];
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    segLengths.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const avgLen = segLengths.reduce((s, v) => s + v, 0) / Math.max(1, segLengths.length);
  const resampled = [];
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    resampled.push(a);
    const len = segLengths[i];
    if (avgLen > 0 && len > avgLen * 1.75) {
      const steps = Math.min(4, Math.ceil(len / avgLen));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        resampled.push([
          Number((a[0] + (b[0] - a[0]) * t).toFixed(5)),
          Number((a[1] + (b[1] - a[1]) * t).toFixed(5))
        ]);
      }
    }
  }
  if (!closed) resampled.push(pts[pts.length - 1]);

  const n = resampled.length;
  if (n < 3) return resampled;

  return resampled.map((curr, idx) => {
    if (!closed && (idx === 0 || idx === n - 1)) return curr;
    const prev = resampled[(idx - 1 + n) % n];
    const next = resampled[(idx + 1) % n];
    const midLat = (prev[0] + next[0]) * 0.5;
    const midLng = (prev[1] + next[1]) * 0.5;
    return [
      Number((curr[0] * 0.68 + midLat * 0.32).toFixed(5)),
      Number((curr[1] * 0.68 + midLng * 0.32).toFixed(5))
    ];
  });
}

/* ---------------- GẮN SỰ KIỆN CHUỘT TRÊN BẢN ĐỒ (GỌI TỪ APP.JS) ---------------- */
function initDrawTools() {
  if (!rulerGroup) {
    rulerGroup = L.layerGroup().addTo(map);
  }

  map.on('click', (e) => {
    if (isPickingCoords) {
      const lat = Number(e.latlng.lat.toFixed(4));
      const lng = Number(e.latlng.lng.toFixed(4));
      document.getElementById('ev-lat').value = lat;
      document.getElementById('ev-lng').value = lng;
      finishPickEventCoords(lat, lng);
      return;
    }

    if (isMeasuringLogistics) {
      rulerPoints.push([Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]);
      renderLogisticsRuler();
      return;
    }

    if (!drawMode || drawInputMode !== 'click') return;
    draftPoints.push([Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]);
    renderDraftPreview();
    updateDrawStatusBar();
  });

  map.on('mousedown', (e) => {
    if (!drawMode || drawInputMode !== 'freehand') return;
    if (e.originalEvent && e.originalEvent.button !== 0) return;

    isFreehandMouseDown = true;
    freehandStrokePoints = [[Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]];
  });

  map.on('mousemove', (e) => {
    if (!isFreehandMouseDown || !drawMode || drawInputMode !== 'freehand') return;

    const pt = [Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))];
    const last = freehandStrokePoints[freehandStrokePoints.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.01) {
      freehandStrokePoints.push(pt);
      const combined = draftPoints.concat(freehandStrokePoints);
      const saved = draftPoints;
      draftPoints = combined;
      renderDraftPreview();
      draftPoints = saved;
    }
  });

  map.on('mouseup', finishFreehandStroke);
  document.addEventListener('mouseup', finishFreehandStroke);
}

function finishFreehandStroke() {
  if (!isFreehandMouseDown) return;
  isFreehandMouseDown = false;

  if (freehandStrokePoints.length >= 2) {
    const zoom = map.getZoom();
    const eps = 0.12 / Math.pow(2, Math.max(0, zoom - 4));
    const simplified = simplifyRDP(freehandStrokePoints, eps);
    draftPoints = draftPoints.concat(simplified);
  }
  freehandStrokePoints = [];
  renderDraftPreview();
  updateDrawStatusBar();
}

/* ---------------- THƯỚC ĐO HẬU CẦN & HÀNH QUÂN ANNALES (1.4.4) ---------------- */
function formatTravelDays(km, speedKmPerDay) {
  if (km <= 0) return '0 ngày';
  const days = km / speedKmPerDay;
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `~${hours} giờ`;
  }
  if (days < 10) return `${days.toFixed(1).replace('.', ',')} ngày`;
  return `${Math.round(days)} ngày`;
}

function toggleLogisticsRuler(forceState) {
  const nextState = typeof forceState === 'boolean' ? forceState : !isMeasuringLogistics;

  if (nextState) {
    if (drawMode) cancelDrawing(true);
    if (isPickingCoords) cancelPickEventCoords(true);
    toggleCustomLayersPanel(false);
    isMeasuringLogistics = true;
    document.getElementById('map').classList.add('drawing-active');
    document.getElementById('btn-measure-logistics').classList.add('active');
    document.getElementById('logistics-ruler-box').classList.add('open');
    renderLogisticsRuler();
    showToast('Đã bật Thước đo Hậu cần — nhấp liên tiếp lên bản đồ để đo cự ly & số ngày hành quân.');
  } else {
    isMeasuringLogistics = false;
    rulerPoints = [];
    if (rulerGroup) rulerGroup.clearLayers();
    if (!drawMode && !isPickingCoords) {
      document.getElementById('map').classList.remove('drawing-active');
    }
    const btn = document.getElementById('btn-measure-logistics');
    if (btn) btn.classList.remove('active');
    const box = document.getElementById('logistics-ruler-box');
    if (box) box.classList.remove('open');
  }
}

function undoLogisticsPoint() {
  if (rulerPoints.length === 0) return;
  rulerPoints.pop();
  renderLogisticsRuler();
}

function clearLogisticsRuler() {
  rulerPoints = [];
  renderLogisticsRuler();
}

function renderLogisticsRuler() {
  if (!rulerGroup) rulerGroup = L.layerGroup().addTo(map);
  rulerGroup.clearLayers();

  let totalKm = 0;
  const cumulative = [0];

  for (let i = 1; i < rulerPoints.length; i++) {
    const a = L.latLng(rulerPoints[i - 1][0], rulerPoints[i - 1][1]);
    const b = L.latLng(rulerPoints[i][0], rulerPoints[i][1]);
    totalKm += map.distance(a, b) / 1000;
    cumulative.push(totalKm);
  }

  if (rulerPoints.length >= 2) {
    L.polyline(rulerPoints, {
      pane: 'draftPane',
      color: '#FAF6EC',
      weight: 5,
      opacity: 0.75,
      interactive: false
    }).addTo(rulerGroup);

    L.polyline(rulerPoints, {
      pane: 'draftPane',
      color: '#8F2D24',
      weight: 2.6,
      dashArray: '7 5',
      opacity: 0.95,
      interactive: false
    }).addTo(rulerGroup);
  }

  rulerPoints.forEach((pt, idx) => {
    const isEnd = idx === rulerPoints.length - 1;
    L.circleMarker(pt, {
      pane: 'draftPane',
      radius: idx === 0 || isEnd ? 5 : 3.8,
      color: '#2B2118',
      weight: 1.5,
      fillColor: idx === 0 ? '#2A4D69' : (isEnd ? '#8F2D24' : '#FAF6EC'),
      fillOpacity: 1,
      interactive: false
    }).addTo(rulerGroup);

    if (idx > 0) {
      const kmLabel = cumulative[idx] < 10
        ? `${cumulative[idx].toFixed(1)} km`
        : `${Math.round(cumulative[idx])} km`;
      const pinIcon = L.divIcon({
        className: '',
        html: `<div class="ruler-pin">${kmLabel}</div>`,
        iconSize: null,
        iconAnchor: [-8, 12]
      });
      L.marker(pt, { pane: 'draftPane', icon: pinIcon, interactive: false }).addTo(rulerGroup);
    }
  });

  const kmText = totalKm === 0
    ? '0 km'
    : (totalKm < 10 ? `${totalKm.toFixed(1).replace('.', ',')} km` : `${Math.round(totalKm).toLocaleString('vi-VN')} km`);

  document.getElementById('ruler-points-count').textContent = rulerPoints.length;
  document.getElementById('ruler-dist-km').textContent = kmText;
  document.getElementById('ruler-days-infantry').textContent = formatTravelDays(totalKm, 28);
  document.getElementById('ruler-days-sail').textContent = formatTravelDays(totalKm, 110);
  document.getElementById('ruler-days-steam').textContent = formatTravelDays(totalKm, 240);

  let note = 'Chọn ít nhất 2 điểm để ước tính độ trễ truyền tin và tải lương.';
  if (rulerPoints.length >= 2) {
    if (totalKm < 150) {
      note = 'Cự ly ngắn cấp tỉnh/trấn: Tiếp tế đường bộ khả thi trong vài ngày, hao hụt lương thảo ở mức thấp.';
    } else if (totalKm < 450) {
      note = 'Cự ly liên vùng: Đòi hỏi trạm dịch và kho lương trung chuyển; vận tải thủy rút ngắn đáng kể độ trễ.';
    } else if (totalKm < 900) {
      note = 'Cự ly dài trục Bắc – Trung – Nam: Hành quân bộ mất nhiều tuần, hao hụt dân phu lớn; hải vận ven biển giữ vai trò sinh tử.';
    } else {
      note = 'Hành trình xuyên lãnh thổ: Độ trễ truyền tin và tiếp vận rất cao dưới lực cản địa hình – gió mùa; tàu hơi nước tạo đột biến chiến lược.';
    }
  }
  document.getElementById('ruler-supply-note').textContent = note;
}

/* ---------------- ĐIỀU KHIỂN CHẾ ĐỘ VẼ & XEM TRƯỚC ---------------- */
function setDrawInputMode(mode) {
  drawInputMode = mode;
  document.getElementById('pill-mode-click').classList.toggle('active', mode === 'click');
  document.getElementById('pill-mode-freehand').classList.toggle('active', mode === 'freehand');

  const mapEl = document.getElementById('map');
  if (mode === 'freehand' && drawMode) {
    map.dragging.disable();
    mapEl.classList.add('freehand-active');
  } else {
    map.dragging.enable();
    mapEl.classList.remove('freehand-active');
  }
  updateDrawStatusBar();
}

function onSmoothSliderChange(val) {
  draftSmoothLevel = val;
  document.getElementById('draw-smooth-val').textContent = val === 0 ? 'Góc thẳng' : `Mức ${val}`;
  document.getElementById('draw-smooth').checked = val > 0;
  renderDraftPreview();
}

function balanceCurrentDraft() {
  const closed = drawMode !== 'route';
  const minPts = closed ? 3 : 2;
  if (draftPoints.length < minPts) {
    showToast(`Cần ít nhất ${minPts} điểm để cân đối đường nét.`);
    return;
  }
  draftPoints = rebalancePoints(draftPoints, closed);
  if (draftSmoothLevel < 2) {
    onSmoothSliderChange(2);
    document.getElementById('draw-smooth-level').value = 2;
  } else {
    renderDraftPreview();
  }
  updateDrawStatusBar();
  showToast('Đã giãn đều điểm mốc & làm dịu góc nhọn cho đường nét.');
}

function startDrawing(mode, existingItem = null) {
  if (isPickingCoords) cancelPickEventCoords(true);
  if (isMeasuringLogistics) toggleLogisticsRuler(false);
  if (!existingItem && drawMode === mode) {
    cancelDrawing();
    return;
  }
  cancelDrawing(true);

  drawMode = mode;
  editingCustomItem = existingItem ? { type: mode, id: existingItem.id } : null;
  draftPoints = existingItem ? existingItem.coords.map(p => [...p]) : [];
  draftSmoothLevel = existingItem ? getEffectiveSmoothLevel(existingItem) : 3;

  document.getElementById('draw-smooth-level').value = draftSmoothLevel;
  document.getElementById('draw-smooth-val').textContent = draftSmoothLevel === 0 ? 'Góc thẳng' : `Mức ${draftSmoothLevel}`;

  document.getElementById('map').classList.add('drawing-active');
  map.doubleClickZoom.disable();
  toggleCustomLayersPanel(false);

  document.getElementById('btn-draw-land').classList.toggle('active', mode === 'landmass');
  document.getElementById('btn-draw-poly').classList.toggle('active', mode === 'territory');
  document.getElementById('btn-draw-route').classList.toggle('active', mode === 'route');

  document.getElementById('draw-input-switch').style.display = 'flex';
  document.getElementById('draw-balance-row').style.display = 'flex';
  document.getElementById('btn-draw-undo').style.display = 'inline-block';
  document.getElementById('btn-draw-finish').style.display = 'inline-block';

  setDrawInputMode('click');
  renderDraftPreview();
  updateDrawStatusBar();
  document.getElementById('draw-status-bar').classList.add('show');
}

function editCustomItemStroke(type, id) {
  const br = getActiveBranch();
  const arr = type === 'landmass'
    ? br.customLandmasses
    : (type === 'territory' ? br.customTerritories : br.customRoutes);
  const item = (arr || []).find(i => i.id === id);
  if (!item) return;

  if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) {
    const clamped = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, item.yearStart));
    setYear(clamped, true);
  }
  startDrawing(type, item);
  const bounds = L.latLngBounds(item.coords);
  map.flyToBounds(bounds.pad(0.25), { duration: 0.7 });
  showToast(`Đang chỉnh nét "${item.name}" — dùng Vẽ tự do, Chấm điểm hoặc Cân đối nét.`);
}

function updateDrawStatusBar() {
  const minPts = drawMode === 'route' ? 2 : 3;
  const label = drawMode === 'landmass' ? 'Vùng đất' : (drawMode === 'territory' ? 'Lãnh thổ' : 'Tuyến / Sông');
  const editTag = editingCustomItem ? ' [Sửa nét]' : '';
  const count = draftPoints.length;
  const textEl = document.getElementById('draw-status-text');

  if (drawInputMode === 'freehand') {
    textEl.textContent = `${label}${editTag} (${count} mốc) — Nhấn giữ chuột trái & kéo tay tự do trên bản đồ.`;
  } else if (count < minPts) {
    textEl.textContent = `${label}${editTag} (${count} điểm) — Nhấp chuột trái chấm ít nhất ${minPts} điểm.`;
  } else {
    textEl.textContent = `${label}${editTag} (${count} điểm) — Chấm thêm, bấm "Cân đối nét" hoặc "Hoàn tất".`;
  }
}

function renderDraftPreview() {
  draftDrawGroup.clearLayers();
  if (!drawMode || draftPoints.length === 0) return;

  if (draftPoints.length <= 45) {
    draftPoints.forEach((pt, idx) => {
      L.circleMarker(pt, {
        pane: 'draftPane',
        radius: idx === 0 ? 5.2 : 3.6,
        color: '#2B2118',
        weight: 1.4,
        fillColor: idx === 0 ? '#8F2D24' : '#FAF6EC',
        fillOpacity: 1
      }).addTo(draftDrawGroup);
    });
  }

  if (draftPoints.length >= 2) {
    if (drawMode === 'landmass' && draftPoints.length >= 3) {
      const previewCoords = draftSmoothLevel > 0 ? smoothPolygonChaikin(draftPoints, draftSmoothLevel) : draftPoints;
      L.polygon(previewCoords, {
        pane: 'draftPane',
        color: '#9BBAC3',
        weight: 10,
        opacity: 0.45,
        fill: false,
        lineJoin: 'round',
        smoothFactor: 0.25
      }).addTo(draftDrawGroup);
      L.polygon(previewCoords, {
        pane: 'draftPane',
        color: '#7A6343',
        weight: 2.2,
        dashArray: '4 3',
        fillColor: '#E5DFC5',
        fillOpacity: 0.85,
        lineJoin: 'round',
        smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    } else if (drawMode === 'territory' && draftPoints.length >= 3) {
      const previewCoords = draftSmoothLevel > 0 ? smoothPolygonChaikin(draftPoints, draftSmoothLevel) : draftPoints;
      L.polygon(previewCoords, {
        pane: 'draftPane',
        color: '#8F2D24',
        weight: 2.2,
        dashArray: '5 4',
        fillColor: '#8F2D24',
        fillOpacity: 0.24,
        lineJoin: 'round',
        lineCap: 'round',
        smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    } else {
      const previewCoords = (draftPoints.length >= 3 && draftSmoothLevel > 0)
        ? smoothPolylineChaikin(draftPoints, draftSmoothLevel)
        : draftPoints;
      L.polyline(previewCoords, {
        pane: 'draftPane',
        color: '#2A4D69',
        weight: 2.8,
        dashArray: '6 5',
        lineCap: 'round',
        lineJoin: 'round',
        smoothFactor: 0.25
      }).addTo(draftDrawGroup);
    }
  }
}

function undoLastDrawPoint() {
  if (!drawMode || draftPoints.length === 0) return;
  draftPoints.pop();
  renderDraftPreview();
  updateDrawStatusBar();
}

function handleStatusCancel() {
  if (isPickingCoords) {
    cancelPickEventCoords(false);
  } else {
    cancelDrawing();
  }
}

function cancelDrawing(silent = false) {
  drawMode = null;
  editingCustomItem = null;
  draftPoints = [];
  isFreehandMouseDown = false;
  freehandStrokePoints = [];
  draftDrawGroup.clearLayers();

  const mapEl = document.getElementById('map');
  if (!isMeasuringLogistics && !isPickingCoords) {
    mapEl.classList.remove('drawing-active');
  }
  mapEl.classList.remove('freehand-active');
  map.dragging.enable();
  map.doubleClickZoom.enable();

  document.getElementById('btn-draw-land').classList.remove('active');
  document.getElementById('btn-draw-poly').classList.remove('active');
  document.getElementById('btn-draw-route').classList.remove('active');
  document.getElementById('draw-status-bar').classList.remove('show');
  document.getElementById('draw-modal-backdrop').classList.remove('open');

  if (!silent) showToast('Đã hủy thao tác vẽ.');
}

/* ---------------- HỘP THOẠI LƯU & HIỂN THỊ LỚP TỰ VẼ ---------------- */
function openSaveDrawModal() {
  const minPts = drawMode === 'route' ? 2 : 3;
  if (draftPoints.length < minPts) {
    showToast(`Cần ít nhất ${minPts} điểm trên bản đồ trước khi lưu.`);
    return;
  }

  const br = getActiveBranch();
  const isLand = drawMode === 'landmass';
  const isRoute = drawMode === 'route';

  let existing = null;
  if (editingCustomItem) {
    const arr = isLand ? br.customLandmasses : (isRoute ? br.customRoutes : br.customTerritories);
    existing = (arr || []).find(i => i.id === editingCustomItem.id) || null;
  }

  document.getElementById('draw-modal-title').textContent = existing
    ? `Cập Nhật "${existing.name}"`
    : (isLand ? 'Lưu Vùng Đất / Đảo Mới' : (isRoute ? 'Lưu Tuyến Đường / Sông Ngòi' : 'Lưu Vùng Lãnh Thổ Mới'));

  document.getElementById('draw-name').value = existing ? existing.name : '';
  document.getElementById('draw-year-start').value = existing ? existing.yearStart : (isLand ? br.timelineRange.min : br.currentYear);
  document.getElementById('draw-year-end').value = existing ? existing.yearEnd : br.timelineRange.max;
  document.getElementById('draw-notes').value = existing ? (existing.notes || '') : '';
  document.getElementById('draw-smooth').checked = draftSmoothLevel > 0;

  document.getElementById('draw-terrain-group').style.display = isLand ? 'flex' : 'none';
  document.getElementById('draw-show-label-group').style.display = isLand ? 'flex' : 'none';
  document.getElementById('draw-route-kind-group').style.display = isRoute ? 'flex' : 'none';
  document.getElementById('draw-color-style-row').style.display = isLand ? 'none' : 'grid';

  if (isLand) {
    document.getElementById('draw-terrain').value = existing ? (existing.terrain || 'delta') : 'delta';
    document.getElementById('draw-show-label').checked = existing ? (existing.showLabel !== false) : true;
  } else if (isRoute) {
    document.getElementById('draw-route-kind').value = existing ? (existing.routeKind || 'route') : 'route';
    document.getElementById('draw-style').value = existing ? (existing.lineStyle || 'dashed') : 'dashed';
    const col = existing ? existing.color : '#2A4D69';
    pickDrawColor(col, document.querySelector(`.color-dot[data-color="${col}"]`));
  } else {
    document.getElementById('draw-style').value = existing ? (existing.lineStyle || 'solid') : 'solid';
    const col = existing ? existing.color : '#8F2D24';
    pickDrawColor(col, document.querySelector(`.color-dot[data-color="${col}"]`));
  }

  document.getElementById('draw-modal-backdrop').classList.add('open');
  setTimeout(() => document.getElementById('draw-name').focus(), 50);
}

function onRouteKindChange(kind) {
  if (kind === 'river') {
    document.getElementById('draw-style').value = 'solid';
    pickDrawColor('#4F819C', document.querySelector('.color-dot[data-color="#4F819C"]'));
  } else {
    document.getElementById('draw-style').value = 'dashed';
    pickDrawColor('#2A4D69', document.querySelector('.color-dot[data-color="#2A4D69"]'));
  }
}

function closeSaveDrawModal() {
  document.getElementById('draw-modal-backdrop').classList.remove('open');
}

function pickDrawColor(hex, btnEl) {
  selectedDrawColor = hex;
  document.getElementById('draw-color').value = hex;
  document.querySelectorAll('.color-dot').forEach(dot => dot.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
}

function syncCustomColor(hex) {
  selectedDrawColor = hex;
  document.querySelectorAll('.color-dot').forEach(dot => dot.classList.remove('active'));
}

function confirmSaveDrawing() {
  const name = document.getElementById('draw-name').value.trim();
  if (!name) {
    showToast('Bạn hãy đặt tên cho đối tượng trước khi lưu nhé.');
    document.getElementById('draw-name').focus();
    return;
  }

  const br = getActiveBranch();
  let yearStart = parseInt(document.getElementById('draw-year-start').value, 10);
  let yearEnd = parseInt(document.getElementById('draw-year-end').value, 10);
  if (isNaN(yearStart)) yearStart = br.currentYear;
  if (isNaN(yearEnd)) yearEnd = br.timelineRange.max;
  if (yearEnd < yearStart) [yearStart, yearEnd] = [yearEnd, yearStart];

  const useSmooth = document.getElementById('draw-smooth').checked;
  const finalSmoothLevel = useSmooth ? Math.max(1, draftSmoothLevel) : 0;

  if (!Array.isArray(br.customLandmasses)) br.customLandmasses = [];
  if (!Array.isArray(br.customTerritories)) br.customTerritories = [];
  if (!Array.isArray(br.customRoutes)) br.customRoutes = [];

  if (drawMode === 'landmass') {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('lnd-' + Date.now()),
      name,
      coords: draftPoints.map(p => [...p]),
      terrain: document.getElementById('draw-terrain').value,
      showLabel: document.getElementById('draw-show-label').checked,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customLandmasses.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customLandmasses[idx] = payload;
    } else {
      br.customLandmasses.push(payload);
    }
  } else if (drawMode === 'territory') {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('ter-' + Date.now()),
      name,
      coords: draftPoints.map(p => [...p]),
      color: selectedDrawColor,
      lineStyle: document.getElementById('draw-style').value,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customTerritories.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customTerritories[idx] = payload;
    } else {
      br.customTerritories.push(payload);
    }
  } else {
    const payload = {
      id: editingCustomItem ? editingCustomItem.id : ('rte-' + Date.now()),
      name,
      routeKind: document.getElementById('draw-route-kind').value,
      coords: draftPoints.map(p => [...p]),
      color: selectedDrawColor,
      lineStyle: document.getElementById('draw-style').value,
      smooth: useSmooth,
      smoothLevel: finalSmoothLevel,
      yearStart,
      yearEnd,
      notes: document.getElementById('draw-notes').value.trim()
    };
    if (editingCustomItem) {
      const idx = br.customRoutes.findIndex(i => i.id === editingCustomItem.id);
      if (idx >= 0) br.customRoutes[idx] = payload;
    } else {
      br.customRoutes.push(payload);
    }
  }

  const wasEdit = Boolean(editingCustomItem);
  cancelDrawing(true);
  renderCustomDrawnLayers();
  renderCustomLayersPanel();
  persistWorkspace();
  showToast(wasEdit ? `Đã cập nhật đường nét cho "${name}".` : `Đã lưu "${name}" (${formatYearRange(yearStart, yearEnd)}) lên bản đồ.`);
}

function renderCustomDrawnLayers() {
  landmassGroup.clearLayers();
  customDrawGroup.clearLayers();

  const br = getActiveBranch();
  const landmasses = br.customLandmasses || [];
  const territories = br.customTerritories || [];
  const routes = br.customRoutes || [];

  landmasses.forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const preset = TERRAIN_PRESETS[item.terrain] || TERRAIN_PRESETS.delta;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;

    L.polygon(displayCoords, {
      pane: 'landmassPane',
      color: preset.shelf,
      weight: 10,
      opacity: 0.44,
      fill: false,
      lineJoin: 'round',
      smoothFactor: 0.25,
      interactive: false
    }).addTo(landmassGroup);

    const landPoly = L.polygon(displayCoords, {
      pane: 'landmassPane',
      color: preset.coast,
      weight: 2.2,
      opacity: 0.92,
      fillColor: preset.fill,
      fillOpacity: 1.0,
      lineJoin: 'round',
      smoothFactor: 0.25
    }).addTo(landmassGroup);

    landPoly.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Vùng đất tự tạo:</strong> ${preset.label}<br>
        <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú địa lý.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('landmass', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('landmass', '${item.id}')">Xóa</button>
      </div>
    `);

    if (item.showLabel !== false) {
      const center = landPoly.getBounds().getCenter();
      const labelIcon = L.divIcon({
        className: '',
        html: `<div class="landmass-label">${escapeHtml(item.name)}</div>`,
        iconSize: null
      });
      L.marker(center, { pane: 'landmassPane', icon: labelIcon, interactive: false }).addTo(landmassGroup);
    }
  });

  territories.forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolygonChaikin(item.coords, lvl) : item.coords;

    L.polygon(displayCoords, {
      color: item.color,
      weight: 6.5,
      opacity: 0.2,
      fill: false,
      lineJoin: 'round',
      lineCap: 'round',
      smoothFactor: 0.25,
      interactive: false
    }).addTo(customDrawGroup);

    const poly = L.polygon(displayCoords, {
      color: item.color,
      weight: 2.2,
      opacity: 0.94,
      dashArray: getDashArray(item.lineStyle),
      fillColor: item.color,
      fillOpacity: 0.24,
      lineJoin: 'round',
      lineCap: 'round',
      smoothFactor: 0.25
    }).addTo(customDrawGroup);

    poly.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> Lãnh thổ tự vẽ • <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú sử học.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('territory', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('territory', '${item.id}')">Xóa</button>
      </div>
    `);
  });

  routes.forEach(item => {
    if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) return;
    const lvl = getEffectiveSmoothLevel(item);
    const displayCoords = lvl > 0 ? smoothPolylineChaikin(item.coords, lvl) : item.coords;
    const isRiver = item.routeKind === 'river';

    if (isRiver) {
      L.polyline(displayCoords, {
        pane: 'routePane',
        color: '#A9C8D8',
        weight: 6,
        opacity: 0.45,
        lineCap: 'round',
        lineJoin: 'round',
        smoothFactor: 0.25,
        interactive: false
      }).addTo(customDrawGroup);
    }

    const line = L.polyline(displayCoords, {
      pane: 'routePane',
      color: item.color,
      weight: isRiver ? 2.8 : 3,
      dashArray: getDashArray(item.lineStyle),
      opacity: 0.92,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 0.25
    }).addTo(customDrawGroup);

    line.bindPopup(`
      <div class="popup-title">${escapeHtml(item.name)}</div>
      <div class="popup-meta">
        <strong>Loại:</strong> ${isRiver ? 'Sông ngòi tự nhiên' : 'Tuyến đường tự vẽ'} • <strong>Giai đoạn:</strong> ${formatYearRange(item.yearStart, item.yearEnd)}<br>
        ${item.notes ? escapeHtml(item.notes) : '<em>Chưa có ghi chú sử học.</em>'}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button class="mini-btn" onclick="editCustomItemStroke('route', '${item.id}')">Sửa nét</button>
        <button class="popup-del-btn" style="margin-top:0;" onclick="deleteCustomItem('route', '${item.id}')">Xóa</button>
      </div>
    `);
  });

  updateCustomCountBadge();
}

function updateCustomCountBadge() {
  const br = getActiveBranch();
  const total = (br.customLandmasses?.length || 0)
    + (br.customTerritories?.length || 0)
    + (br.customRoutes?.length || 0);
  const el = document.getElementById('custom-count');
  if (el) el.textContent = total;
}

function toggleCustomLayersPanel(forceState) {
  const panel = document.getElementById('custom-layers-panel');
  const shouldOpen = typeof forceState === 'boolean' ? forceState : !panel.classList.contains('open');
  if (shouldOpen && isMeasuringLogistics) toggleLogisticsRuler(false);
  panel.classList.toggle('open', shouldOpen);
  if (shouldOpen) renderCustomLayersPanel();
}

function renderCustomLayersPanel() {
  const br = getActiveBranch();
  const listEl = document.getElementById('custom-layers-list');
  const allItems = [
    ...(br.customLandmasses || []).map(i => ({
      ...i,
      _type: 'landmass',
      _color: (TERRAIN_PRESETS[i.terrain] || TERRAIN_PRESETS.delta).fill,
      _label: 'Vùng đất'
    })),
    ...(br.customTerritories || []).map(i => ({
      ...i,
      _type: 'territory',
      _color: i.color,
      _label: 'Lãnh thổ'
    })),
    ...(br.customRoutes || []).map(i => ({
      ...i,
      _type: 'route',
      _color: i.color,
      _label: i.routeKind === 'river' ? 'Sông ngòi' : 'Tuyến đường'
    }))
  ];

  updateCustomCountBadge();

  if (allItems.length === 0) {
    listEl.innerHTML = `<div style="font-size:12px; color:var(--ink-muted); padding:10px 4px; text-align:center;">Nhánh "<strong>${escapeHtml(br.name)}</strong>" chưa có lớp tự tạo nào.</div>`;
    return;
  }

  listEl.innerHTML = allItems.map(item => {
    const activeNow = br.currentYear >= item.yearStart && br.currentYear <= item.yearEnd;
    return `
      <div class="custom-item">
        <div class="custom-item-top">
          <span class="custom-color-dot" style="background:${item._color}"></span>
          <span>${escapeHtml(item.name)}</span>
        </div>
        <div class="custom-item-meta">
          ${item._label} • ${formatYearRange(item.yearStart, item.yearEnd)} • ${activeNow ? '<strong style="color:var(--sage)">Đang hiện</strong>' : 'Ẩn ở mốc năm này'}
        </div>
        <div class="custom-item-actions">
          <button class="mini-btn" onclick="focusCustomItem('${item._type}', '${item.id}')">Đi tới</button>
          <button class="mini-btn" onclick="editCustomItemStroke('${item._type}', '${item.id}')">Sửa nét</button>
          <button class="mini-btn danger" onclick="deleteCustomItem('${item._type}', '${item.id}')">Xóa</button>
        </div>
      </div>
    `;
  }).join('');
}

function focusCustomItem(type, id) {
  const br = getActiveBranch();
  const arr = type === 'landmass'
    ? br.customLandmasses
    : (type === 'territory' ? br.customTerritories : br.customRoutes);
  const item = (arr || []).find(i => i.id === id);
  if (!item || !item.coords || item.coords.length === 0) return;

  if (br.currentYear < item.yearStart || br.currentYear > item.yearEnd) {
    const clamped = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, item.yearStart));
    setYear(clamped);
  }
  const bounds = L.latLngBounds(item.coords);
  map.flyToBounds(bounds.pad(0.25), { duration: 0.9 });
}

function deleteCustomItem(type, id) {
  const ok = confirm('Bạn có chắc muốn xóa đối tượng này khỏi bản đồ của nhánh hiện tại?');
  if (!ok) return;

  const br = getActiveBranch();
  if (type === 'landmass') {
    br.customLandmasses = (br.customLandmasses || []).filter(i => i.id !== id);
  } else if (type === 'territory') {
    br.customTerritories = (br.customTerritories || []).filter(i => i.id !== id);
  } else {
    br.customRoutes = (br.customRoutes || []).filter(i => i.id !== id);
  }

  renderCustomDrawnLayers();
  renderCustomLayersPanel();
  persistWorkspace();
  showToast('Đã xóa đối tượng tự vẽ.');
}