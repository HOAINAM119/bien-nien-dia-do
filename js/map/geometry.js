/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MAP: GEOMETRY.JS
   Thuật toán đường cong Catmull-Rom, làm mượt Chaikin, rút gọn RDP & Cân đối nét
   ============================================================================ */

export function getEffectiveSmoothLevel(item) {
  if (typeof item.smoothLevel === 'number') return item.smoothLevel;
  return item.smooth === false ? 0 : 2;
}

export function getDashArray(style) {
  if (style === 'dashed') return '7 6';
  if (style === 'dotted') return '2 6';
  return '';
}

export function densifyCatmullRom(points, closed = false, subSteps = 3) {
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

export function smoothPolygonChaikin(coords, iterations = 2) {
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

export function smoothPolylineChaikin(coords, iterations = 2) {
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

export function simplifyRDP(points, epsilon) {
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

export function rebalancePoints(points, closed = false) {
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