import * as THREE from 'three';
import { physicalToVisualRadius } from './physics';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 2:1 high-resolution procedural Earth globe texture (2048x1024)
 * with clean oceans, stylized continents, polar caps, and subtle latitude/longitude graticule.
 */
export function createEarthTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Deep satin ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#1e3a5f');
  oceanGrad.addColorStop(0.18, '#1d4ed8');
  oceanGrad.addColorStop(0.5, '#0284c7');
  oceanGrad.addColorStop(0.82, '#1d4ed8');
  oceanGrad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ocean depth variations
  let seed = 314159;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 65; i++) {
    const x = rand() * width;
    const y = height * (0.15 + rand() * 0.7);
    const rx = 50 + rand() * 140;
    const ry = 24 + rand() * 65;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rx);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    g.addColorStop(1, 'rgba(14, 116, 144, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper to convert (lonDeg [-180..180], latDeg [-90..90]) to canvas pixel
  const toXY = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ];

  const drawLand = (pts: [number, number][], fill: string, stroke: string) => {
    ctx.beginPath();
    pts.forEach(([lon, lat], idx) => {
      const [x, y] = toXY(lon, lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  // Stylized clean continents (Eurasia, Africa, Americas, Australia, Greenland)
  const landFill = '#34a875';
  const aridFill = '#86c68a';
  const coastStroke = 'rgba(209, 250, 229, 0.55)';

  // Eurasia
  drawLand(
    [
      [-10, 36], [5, 44], [2, 51], [12, 55], [28, 60], [44, 67], [76, 72],
      [115, 73], [150, 68], [172, 65], [160, 56], [142, 46], [132, 36],
      [121, 31], [116, 22], [105, 11], [98, 16], [88, 22], [77, 8],
      [68, 23], [56, 26], [48, 30], [36, 36], [24, 38], [12, 42],
    ],
    landFill,
    coastStroke
  );

  // Africa
  drawLand(
    [
      [-16, 16], [-6, 35], [10, 37], [25, 32], [33, 30], [42, 12],
      [50, 11], [40, -10], [34, -26], [20, -35], [14, -22], [10, -5],
      [8, 4], [-5, 5], [-16, 12],
    ],
    aridFill,
    coastStroke
  );

  // North America
  drawLand(
    [
      [-165, 62], [-145, 70], [-115, 69], [-85, 64], [-64, 52], [-66, 44],
      [-76, 35], [-81, 25], [-92, 26], [-97, 22], [-86, 14], [-80, 9],
      [-86, 12], [-105, 20], [-116, 32], [-125, 48], [-140, 58],
    ],
    landFill,
    coastStroke
  );

  // South America
  drawLand(
    [
      [-80, 9], [-68, 11], [-52, 4], [-35, -6], [-39, -20], [-52, -34],
      [-65, -45], [-70, -54], [-75, -42], [-72, -18], [-81, -5],
    ],
    landFill,
    coastStroke
  );

  // Australia
  drawLand(
    [
      [114, -22], [128, -14], [142, -12], [153, -25], [149, -37],
      [136, -35], [116, -34],
    ],
    aridFill,
    coastStroke
  );

  // Greenland
  drawLand(
    [
      [-52, 61], [-44, 72], [-22, 81], [-18, 71], [-36, 60],
    ],
    '#d9f2ec',
    coastStroke
  );

  // Polar ice caps
  const northCap = ctx.createLinearGradient(0, 0, 0, height * 0.11);
  northCap.addColorStop(0, 'rgba(248, 250, 252, 0.96)');
  northCap.addColorStop(1, 'rgba(248, 250, 252, 0)');
  ctx.fillStyle = northCap;
  ctx.fillRect(0, 0, width, height * 0.11);

  const southCap = ctx.createLinearGradient(0, height * 0.88, 0, height);
  southCap.addColorStop(0, 'rgba(248, 250, 252, 0)');
  southCap.addColorStop(1, 'rgba(248, 250, 252, 0.96)');
  ctx.fillStyle = southCap;
  ctx.fillRect(0, height * 0.88, width, height * 0.12);

  // Clean latitude & longitude graticule
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.24)';
  ctx.lineWidth = 2;
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = toXY(0, lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (let lon = -150; lon <= 180; lon += 30) {
    const [x] = toXY(lon, 0);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Highlighted equator line (subtle gold)
  const [, eqY] = toXY(0, 0);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(width, eqY);
  ctx.stroke();

  // Subtle cloud wisps
  for (let i = 0; i < 48; i++) {
    const x = rand() * width;
    const y = height * (0.14 + rand() * 0.72);
    const rx = 38 + rand() * 110;
    const ry = 8 + rand() * 20;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K 1:1 circular orbital scale dial for the laboratory pedestal top.
 * Shows clean radial markers at key physical radii (2 R地, 4 R地, 6.62 R地 同步).
 */
export function createOrbitalPedestalDialTexture(
  dialRadiusWorld: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const maxPx = size / 2;
  const pxPerWorld = maxPx / dialRadiusWorld;

  // Sleek dark-slate observatory dial base
  const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, maxPx);
  bgGrad.addColorStop(0, '#263244');
  bgGrad.addColorStop(0.55, '#1e293b');
  bgGrad.addColorStop(0.92, '#172030');
  bgGrad.addColorStop(1, '#111827');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle azimuth spokes every 30 deg
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180;
    const cardinal = deg % 90 === 0;
    ctx.strokeStyle = cardinal ? 'rgba(148, 163, 184, 0.24)' : 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = cardinal ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * pxPerWorld * 1.15, cy + Math.sin(rad) * pxPerWorld * 1.15);
    ctx.lineTo(cx + Math.cos(rad) * (maxPx - 48), cy + Math.sin(rad) * (maxPx - 48));
    ctx.stroke();
  }

  // Concentric physical radius graduations (1.5, 2, 3, 4, 5, 6.62 R地)
  const rings: { rRatio: number; label?: string; major?: boolean }[] = [
    { rRatio: 1.5 },
    { rRatio: 2.0, label: '2 R地', major: true },
    { rRatio: 3.0 },
    { rRatio: 4.0, label: '4 R地', major: true },
    { rRatio: 5.0 },
    { rRatio: 6.62, label: '6.62 R地', major: true },
  ];

  rings.forEach(({ rRatio, label, major }) => {
    const rPx = physicalToVisualRadius(rRatio) * pxPerWorld;
    ctx.strokeStyle = major ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = major ? 3 : 2;
    ctx.setLineDash(major ? [] : [10, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (label) {
      ctx.font = `600 30px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(23, 32, 48, 0.88)';
      ctx.fillRect(cx + rPx - 64, cy + 12, 128, 36);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(label, cx + rPx, cy + 30);
    }
  });

  // Outer degree graduation ring
  const outerR = maxPx - 16;
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.32)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const tickLen = isMajor ? 26 : isMid ? 16 : 9;
    ctx.strokeStyle = isMajor ? 'rgba(226, 232, 240, 0.65)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isMajor ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (outerR - tickLen), cy + Math.sin(rad) * (outerR - tickLen));
    ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Dedicated 1:1 aspect ratio anodized nameplate texture.
 * Strictly displays ONLY the module title: "万有引力与卫星变轨".
 */
export function createNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.round((width * worldH) / worldW);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18202c';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.46)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('万有引力与卫星变轨', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 photovoltaic solar array cell grid texture for satellite wings.
 */
export function createSolarPanelTexture(anisotropy = 16): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.5, '#1d4ed8');
  grad.addColorStop(1, '#172554');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Silver busbars & cell grid
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.52)';
  ctx.lineWidth = 3;
  const cols = 8;
  const rows = 4;
  for (let c = 0; c <= cols; c++) {
    const x = (c / cols) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Soft radial atmosphere halo texture (1:1).
 */
export function createAtmosphereHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, c * 0.42, c, c, c);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
  grad.addColorStop(0.52, 'rgba(56, 189, 248, 0.42)');
  grad.addColorStop(0.75, 'rgba(125, 211, 252, 0.18)');
  grad.addColorStop(1, 'rgba(125, 211, 252, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
