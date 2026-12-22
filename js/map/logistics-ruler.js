/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MAP: LOGISTICS-RULER.JS
   Thước đo Hậu cần & Hành quân Annales (Bộ binh, Thuyền buồm, Tàu hơi nước)
   ============================================================================ */

import { store } from '../core/store.js';

let mapRef = null;
let rulerGroup = null;
let isMeasuringLogistics = false;
let rulerPoints = [];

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

export function initLogisticsRuler(map) {
  mapRef = map;
  if (!rulerGroup) {
    rulerGroup = L.layerGroup().addTo(mapRef);
  }

  mapRef.on('click', (e) => {
    if (!isMeasuringLogistics || store.get('isPickingCoords')) return;
    rulerPoints.push([Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))]);
    renderLogisticsRuler();
  });

  store.on('ruler:toggle', (state) => toggleLogisticsRuler(state));
}

export function isRulerActive() {
  return isMeasuringLogistics;
}

export function toggleLogisticsRuler(forceState) {
  const nextState = typeof forceState === 'boolean' ? forceState : !isMeasuringLogistics;

  if (nextState) {
    if (store.get('drawMode')) store.emit('draw:cancel', { silent: true });
    if (store.get('isPickingCoords')) store.emit('event:cancelPickCoords', { silent: true });
    store.emit('layers:togglePanel', false);

    isMeasuringLogistics = true;
    store.setState({ isMeasuringLogistics: true }, null);
    document.getElementById('map')?.classList.add('drawing-active');
    document.getElementById('btn-measure-logistics')?.classList.add('active');
    document.getElementById('logistics-ruler-box')?.classList.add('open');
    renderLogisticsRuler();
    store.emit('ui:toast', 'Đã bật Thước đo Hậu cần — nhấp liên tiếp lên bản đồ để đo cự ly & số ngày hành quân.');
  } else {
    isMeasuringLogistics = false;
    rulerPoints = [];
    store.setState({ isMeasuringLogistics: false }, null);
    if (rulerGroup) rulerGroup.clearLayers();
    if (!store.get('drawMode') && !store.get('isPickingCoords')) {
      document.getElementById('map')?.classList.remove('drawing-active');
    }
    document.getElementById('btn-measure-logistics')?.classList.remove('active');
    document.getElementById('logistics-ruler-box')?.classList.remove('open');
  }
}

export function undoLogisticsPoint() {
  if (rulerPoints.length === 0) return;
  rulerPoints.pop();
  renderLogisticsRuler();
}

export function clearLogisticsRuler() {
  rulerPoints = [];
  renderLogisticsRuler();
}

export function renderLogisticsRuler() {
  if (!mapRef) return;
  if (!rulerGroup) rulerGroup = L.layerGroup().addTo(mapRef);
  rulerGroup.clearLayers();

  let totalKm = 0;
  const cumulative = [0];

  for (let i = 1; i < rulerPoints.length; i++) {
    const a = L.latLng(rulerPoints[i - 1][0], rulerPoints[i - 1][1]);
    const b = L.latLng(rulerPoints[i][0], rulerPoints[i][1]);
    totalKm += mapRef.distance(a, b) / 1000;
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

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt('ruler-points-count', rulerPoints.length);
  setTxt('ruler-dist-km', kmText);
  setTxt('ruler-days-infantry', formatTravelDays(totalKm, 28));
  setTxt('ruler-days-sail', formatTravelDays(totalKm, 110));
  setTxt('ruler-days-steam', formatTravelDays(totalKm, 240));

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
  setTxt('ruler-supply-note', note);
}