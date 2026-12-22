/* ================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — CORE: UTILS.JS
   Tiện ích định dạng, ID, làm mượt nét (RDP & Chaikin), xử lý Blob
================================================================ */

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function deepClone(obj) {
  return structuredClone ? structuredClone(obj) : JSON.parse(JSON.stringify(obj));
}

export function formatYear(year) {
  const n = Math.round(Number(year));
  if (Number.isNaN(n)) return '—';
  return n < 0 ? `${Math.abs(n)} TCN` : `${n}`;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* --- Khoảng cách địa lý (Haversine - đơn vị km) --- */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/* --- Làm mượt đường cong Chaikin (dùng cho lãnh thổ, tuyến, sông) --- */
export function chaikinSmooth(points, iterations = 2, closed = false) {
  if (!Array.isArray(points) || points.length < 3 || iterations <= 0) return points;
  let pts = points.map(p => [p[0], p[1]]);
  for (let it = 0; it < iterations; it++) {
    const next = [];
    const len = pts.length;
    if (!closed) next.push(pts[0]);
    const limit = closed ? len : len - 1;
    for (let i = 0; i < limit; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % len];
      next.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
      next.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
    }
    if (!closed) next.push(pts[len - 1]);
    pts = next;
  }
  return pts;
}

/* --- Rút gọn điểm thừa Ramer-Douglas-Peucker (cho vẽ tự do) --- */
export function rdpSimplify(points, epsilon = 0.04) {
  if (!Array.isArray(points) || points.length < 3) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;

  for (let i = 1; i < end; i++) {
    const d = perpDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      index = i;
      maxDist = d;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, index + 1), epsilon);
    const right = rdpSimplify(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[end]];
}

function perpDistance(pt, lineStart, lineEnd) {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];
  const mag = Math.hypot(dx, dy);
  if (mag === 0) return Math.hypot(pt[0] - lineStart[0], pt[1] - lineStart[1]);
  return Math.abs(dy * pt[0] - dx * pt[1] + lineEnd[0] * lineStart[1] - lineEnd[1] * lineStart[0]) / mag;
}

/* --- Nén tệp ảnh sang Blob nhị phân (nhẹ hơn Base64 ~30%) --- */
export function compressImageToBlob(file, maxWidth = 720, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        blob => (blob ? resolve(blob) : reject(new Error('Không thể nén ảnh sang Blob'))),
        'image/webp',
        quality
      );
    };
    img.onerror = err => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}