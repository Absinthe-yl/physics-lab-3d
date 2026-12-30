import {
  PrismDispersionConfig,
  PrismDispersionTelemetry,
  SpectralRayPath,
} from './types';

interface Vec2 {
  x: number;
  y: number;
}

function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}
function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}
function scale(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s };
}
function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}
function norm(a: Vec2): Vec2 {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
}

function raySegmentIntersect(
  ro: Vec2,
  rd: Vec2,
  p1: Vec2,
  p2: Vec2
): { t: number; pt: Vec2; normal: Vec2 } | null {
  const e = sub(p2, p1);
  const denom = rd.x * e.y - rd.y * e.x;
  if (Math.abs(denom) < 1e-6) return null;
  const qp = sub(p1, ro);
  const t = (qp.x * e.y - qp.y * e.x) / denom;
  const u = (qp.x * rd.y - qp.y * rd.x) / denom;
  if (t > 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
    const n = norm({ x: e.y, y: -e.x });
    return { t, pt: add(ro, scale(rd, t)), normal: n };
  }
  return null;
}

function refract2D(
  dir: Vec2,
  outwardNormal: Vec2,
  nFrom: number,
  nTo: number
): { dir: Vec2; isTIR: boolean; iDeg: number; rDeg: number | null } {
  const d = norm(dir);
  const n = dot(d, outwardNormal) < 0 ? outwardNormal : scale(outwardNormal, -1);
  const cosI = Math.max(-1, Math.min(1, -dot(d, n)));
  const sinI = Math.sqrt(Math.max(0, 1 - cosI * cosI));
  const iDeg = (Math.asin(sinI) * 180) / Math.PI;
  const eta = nFrom / nTo;
  const sinT = eta * sinI;
  if (sinT >= 1.0) {
    const refl = norm(add(d, scale(n, 2 * cosI)));
    return { dir: refl, isTIR: true, iDeg, rDeg: null };
  }
  const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
  const refr = norm(add(scale(d, eta), scale(n, eta * cosI - cosT)));
  const rDeg = (Math.asin(sinT) * 180) / Math.PI;
  return { dir: refr, isTIR: false, iDeg, rDeg };
}

export function getPrismVertices(
  mode: PrismDispersionConfig['mode'],
  apexDeg = 60
): Vec2[] {
  if (mode === 'dispersion') {
    // Isosceles prism with adjustable apex angle A (45° - 75°), CCW vertices
    const h = 2.25;
    const halfBase = h * Math.tan(((apexDeg / 2) * Math.PI) / 180);
    return [
      { x: -halfBase, y: -h * 0.36 },
      { x: halfBase, y: -h * 0.36 },
      { x: 0, y: h * 0.64 },
    ];
  }
  if (mode === 'tir90') {
    // 90° deflection prism: left vertical leg, bottom leg, 45° hypotenuse
    return [
      { x: -1.1, y: -1.1 },
      { x: 1.1, y: -1.1 },
      { x: -1.1, y: 1.1 },
    ];
  }
  // 180° Porro / retro-reflector prism: vertical hypotenuse on left, 90° apex on right!
  return [
    { x: -0.7, y: -1.45 },
    { x: 0.75, y: 0 },
    { x: -0.7, y: 1.45 },
  ];
}

const SPECTRUM_BANDS = [
  { label: '红', color: '#ef4444', dn: 0.0 },
  { label: '橙', color: '#f97316', dn: 0.024 },
  { label: '黄', color: '#eab308', dn: 0.048 },
  { label: '绿', color: '#22c55e', dn: 0.078 },
  { label: '青', color: '#06b6d4', dn: 0.105 },
  { label: '蓝', color: '#3b82f6', dn: 0.132 },
  { label: '紫', color: '#8b5cf6', dn: 0.165 },
];

export function tracePrismRays(config: PrismDispersionConfig): SpectralRayPath[] {
  const verts = getPrismVertices(config.mode, config.apexDeg);
  const edges: Array<[Vec2, Vec2]> = [
    [verts[0], verts[1]],
    [verts[1], verts[2]],
    [verts[2], verts[0]],
  ];

  // Entry point on left face (edge 2: verts[2] -> verts[0])
  const leftEdge = edges[2];
  const frac = config.mode === 'tir180' ? 0.28 : 0.5;
  const entryPt = {
    x: leftEdge[0].x * (1 - frac) + leftEdge[1].x * frac,
    y: leftEdge[0].y * (1 - frac) + leftEdge[1].y * frac,
  };
  const leftEdgeVec = sub(leftEdge[1], leftEdge[0]);
  const leftOutNormal = norm({ x: leftEdgeVec.y, y: -leftEdgeVec.x });
  const inNormal = scale(leftOutNormal, -1);
  const incRad = (config.incidenceDeg * Math.PI) / 180;
  const inDir: Vec2 = {
    x: inNormal.x * Math.cos(incRad) - inNormal.y * Math.sin(incRad),
    y: inNormal.x * Math.sin(incRad) + inNormal.y * Math.cos(incRad),
  };
  const startPt = add(entryPt, scale(inDir, -2.2));

  const bands =
    config.mode === 'dispersion'
      ? SPECTRUM_BANDS
      : [{ label: '激光', color: '#ef4444', dn: 0.04 }];

  return bands.map((band) => {
    const n = config.baseIndex + band.dn;
    const criticalDeg = (Math.asin(Math.min(1, 1 / n)) * 180) / Math.PI;
    const pts: Vec2[] = [startPt, entryPt];

    const step1 = refract2D(inDir, leftOutNormal, 1.0, n);
    let curOrigin = entryPt;
    let curDir = step1.dir;
    let lastEdgeIdx = 2;
    let isTIR = false;
    let i2Deg = 0;
    let emergentDeg: number | null = null;

    for (let bounce = 0; bounce < 4; bounce++) {
      let bestHit: { t: number; pt: Vec2; normal: Vec2; idx: number } | null = null;
      for (let ei = 0; ei < 3; ei++) {
        if (ei === lastEdgeIdx) continue;
        const h = raySegmentIntersect(curOrigin, curDir, edges[ei][0], edges[ei][1]);
        if (h && (!bestHit || h.t < bestHit.t)) {
          bestHit = { ...h, idx: ei };
        }
      }
      if (!bestHit) break;
      pts.push(bestHit.pt);
      const res = refract2D(curDir, bestHit.normal, n, 1.0);
      if (bounce === 0) i2Deg = res.iDeg;
      if (res.isTIR) {
        isTIR = true;
        curOrigin = bestHit.pt;
        curDir = res.dir;
        lastEdgeIdx = bestHit.idx;
      } else {
        emergentDeg = res.rDeg;
        curDir = res.dir;
        pts.push(add(bestHit.pt, scale(curDir, 2.8)));
        break;
      }
    }

    const inAngle = Math.atan2(inDir.y, inDir.x);
    const outAngle = Math.atan2(curDir.y, curDir.x);
    let dev = ((inAngle - outAngle) * 180) / Math.PI;
    while (dev > 180) dev -= 360;
    while (dev < -180) dev += 360;

    return {
      color: band.color,
      label: band.label,
      n,
      speedInGlass108: 3.0 / n,
      criticalDeg,
      r1Deg: step1.rDeg ?? 0,
      i2Deg,
      emergentDeg,
      totalDeviationDeg: emergentDeg !== null ? Math.abs(dev) : null,
      isTIR,
      points: pts,
    };
  });
}

export function buildPrismTelemetry(
  config: PrismDispersionConfig,
  rays: SpectralRayPath[]
): PrismDispersionTelemetry {
  const red = rays[0];
  const violet = rays[rays.length - 1];
  const spread =
    red.totalDeviationDeg !== null && violet.totalDeviationDeg !== null
      ? Math.abs(violet.totalDeviationDeg - red.totalDeviationDeg)
      : 0;

  return {
    mode: config.mode,
    apexDeg: config.apexDeg,
    incidenceDeg: config.incidenceDeg,
    redN: red.n,
    violetN: violet.n,
    redSpeed108: red.speedInGlass108,
    violetSpeed108: violet.speedInGlass108,
    redDeviationDeg: red.totalDeviationDeg,
    violetDeviationDeg: violet.totalDeviationDeg,
    angularSpreadDeg: spread,
    redCriticalDeg: red.criticalDeg,
    violetCriticalDeg: violet.criticalDeg,
    anyTIR: rays.some((r) => r.isTIR),
  };
}
