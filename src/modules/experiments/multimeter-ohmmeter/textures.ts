import * as THREE from 'three';
import {
  DIAL_HALF_SWEEP_RAD,
  OPTIMAL_DEFLECTION_MAX,
  OPTIMAL_DEFLECTION_MIN,
  scaleValueToDeflection,
} from './physics';

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Segoe UI", sans-serif';

/**
 * 1:1 aspect ratio anodized base nameplate texture.
 * Displays ONLY the model title ("多用电表与欧姆表原理") — no parameters or formulas.
 */
export function createBaseNameplateTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1400;
  const height = Math.max(96, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#263040');
  grad.addColorStop(1, '#161e2b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(height * 0.45)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('多用电表与欧姆表原理', width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2K 1:1 aspect ratio classic MF-47 analog ohmmeter dial texture.
 * Features:
 * - Top reverse non-uniform Ω scale strictly obeying alpha(R) = 15 / (15 + R) * alpha_max
 * - Highlighted central 1/3 to 2/3 optimal reading zone (30 to 7.5, centered at 15)
 * - Anti-parallax silver mirror arc
 * - Lower uniform linear current/voltage division scale (0 to 10)
 */
export function createOhmmeterDialTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 2048;
  const height = Math.max(768, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm porcelain meter face
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#f4f6f9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Clean subtle inner frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Arc center sits near bottom of dial face, matching 3D needle pivot exactly
  const cx = width * 0.5;
  const cy = height * 0.96;
  const rOhm = Math.min(width * 0.44, height * 0.78);
  const rMirror = rOhm * 0.855;
  const rLinear = rOhm * 0.745;

  const startAngle = -Math.PI / 2 - DIAL_HALF_SWEEP_RAD;
  const endAngle = -Math.PI / 2 + DIAL_HALF_SWEEP_RAD;
  const sweep = endAngle - startAngle;

  // 1. Optimal 1/3 to 2/3 reading zone highlight band on top Ω arc
  const optStart = startAngle + OPTIMAL_DEFLECTION_MIN * sweep;
  const optEnd = startAngle + OPTIMAL_DEFLECTION_MAX * sweep;
  ctx.beginPath();
  ctx.arc(cx, cy, rOhm + 14, optStart, optEnd);
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.lineWidth = 34;
  ctx.stroke();

  // Thin crisp emerald top edge for optimal zone
  ctx.beginPath();
  ctx.arc(cx, cy, rOhm + 30, optStart, optEnd);
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.65)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 2. Anti-parallax metallic mirror band
  const mirrorGrad = ctx.createLinearGradient(0, cy - rMirror, 0, cy - rMirror + 40);
  mirrorGrad.addColorStop(0, '#cbd5e1');
  mirrorGrad.addColorStop(0.5, '#f1f5f9');
  mirrorGrad.addColorStop(1, '#94a3b8');
  ctx.beginPath();
  ctx.arc(cx, cy, rMirror, startAngle, endAngle);
  ctx.strokeStyle = mirrorGrad;
  ctx.lineWidth = 26;
  ctx.stroke();

  // 3. Main top Ω scale arc
  ctx.beginPath();
  ctx.arc(cx, cy, rOhm, startAngle, endAngle);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.5;
  ctx.stroke();

  // Major labeled Ω ticks (exact non-uniform spacing)
  const majorOhmTicks: { val: number; label: string; isMid?: boolean }[] = [
    { val: Infinity, label: '∞' },
    { val: 200, label: '200' },
    { val: 100, label: '100' },
    { val: 50, label: '50' },
    { val: 30, label: '30' },
    { val: 20, label: '20' },
    { val: 15, label: '15', isMid: true },
    { val: 10, label: '10' },
    { val: 5, label: '5' },
    { val: 2, label: '2' },
    { val: 0, label: '0' },
  ];

  // Minor unlabelled Ω ticks to show authentic left-dense right-sparse non-linearity
  const minorOhmTicks = [
    500, 300, 150, 80, 60, 40, 25, 18, 16, 14, 12, 9, 8, 7, 6, 4, 3, 1.5, 1, 0.5,
  ];

  for (const val of minorOhmTicks) {
    const frac = scaleValueToDeflection(val);
    const ang = startAngle + frac * sweep;
    const isMedium = val === 40 || val === 25 || val === 12 || val === 8 || val === 3 || val === 1;
    const rIn = rOhm - 3;
    const rOut = rOhm + (isMedium ? 22 : 14);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
    ctx.strokeStyle = isMedium ? '#334155' : '#64748b';
    ctx.lineWidth = isMedium ? 4.5 : 3;
    ctx.stroke();
  }

  for (const tick of majorOhmTicks) {
    const frac = scaleValueToDeflection(tick.val);
    const ang = startAngle + frac * sweep;
    const rIn = rOhm - 6;
    const rOut = rOhm + (tick.isMid ? 36 : 30);

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
    ctx.strokeStyle = tick.isMid ? '#047857' : '#0f172a';
    ctx.lineWidth = tick.isMid ? 8.5 : 6.5;
    ctx.stroke();

    // Label positioned radially outside the tick with generous clearance
    const labelR = rOhm + (tick.isMid ? 78 : 72);
    const lx = cx + Math.cos(ang) * labelR;
    const ly = cy + Math.sin(ang) * labelR;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = tick.isMid ? '#047857' : '#0f172a';
    ctx.font = tick.isMid
      ? `800 54px ${FONT_STACK}`
      : tick.label === '∞'
        ? `700 56px ${FONT_STACK}`
        : `700 44px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tick.label, 0, 0);
    ctx.restore();
  }

  // Subtle "中值" marker right below the 15 tick inside the arc
  ctx.fillStyle = '#047857';
  ctx.font = `700 32px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('中值', cx, cy - rOhm + 34);

  // Ω symbol at both ends of the top arc
  ctx.fillStyle = '#047857';
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText('Ω', cx - rOhm * Math.sin(DIAL_HALF_SWEEP_RAD) - 72, cy - rOhm * Math.cos(DIAL_HALF_SWEEP_RAD) + 18);
  ctx.fillText('Ω', cx + rOhm * Math.sin(DIAL_HALF_SWEEP_RAD) + 72, cy - rOhm * Math.cos(DIAL_HALF_SWEEP_RAD) + 18);

  // 4. Lower uniform current/voltage scale (0 to 10, 50 divisions)
  ctx.beginPath();
  ctx.arc(cx, cy, rLinear, startAngle, endAngle);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  const totalLinearDivs = 50;
  for (let i = 0; i <= totalLinearDivs; i++) {
    const frac = i / totalLinearDivs;
    const ang = startAngle + frac * sweep;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0 && !isMajor;

    const rOut = rLinear;
    const rIn = rLinear - (isMajor ? 24 : isMid ? 16 : 10);

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
    ctx.strokeStyle = isMajor ? '#1e293b' : '#64748b';
    ctx.lineWidth = isMajor ? 5 : isMid ? 3.5 : 2.2;
    ctx.stroke();

    if (isMajor) {
      const val = (i / 5).toFixed(0); // 0, 2, 4, 6, 8, 10
      const labelR = rLinear - 54;
      const lx = cx + Math.cos(ang) * labelR;
      const ly = cy + Math.sin(ang) * labelR;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang + Math.PI / 2);
      ctx.fillStyle = '#334155';
      ctx.font = `700 38px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val, 0, 0);
      ctx.restore();
    }
  }

  // Uniform scale legend on left/right
  ctx.fillStyle = '#475569';
  ctx.font = `700 32px ${FONT_STACK}`;
  ctx.fillText(
    'A V',
    cx - rLinear * Math.sin(DIAL_HALF_SWEEP_RAD) - 56,
    cy - rLinear * Math.cos(DIAL_HALF_SWEEP_RAD) + 28
  );

  // Classic MF-47 center badge in clear lower area above pivot
  ctx.fillStyle = '#1e293b';
  ctx.font = `800 50px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MF-47', cx, height * 0.66);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 30px ${FONT_STACK}`;
  ctx.fillText('A  V  Ω', cx, height * 0.74);

  // Subtle optimal zone legend near bottom-left
  ctx.fillStyle = '#059669';
  ctx.font = `600 28px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('绿区 1/3 至 2/3 最佳读数区', 44, height - 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio lower control panel face of the MF-47 multimeter.
 * Positions range markings around the rotary switch center, Ω ADJ around the right knob,
 * and + / - jack polarity labels at bottom corners.
 */
export function createMeterControlPanelTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1536;
  const height = Math.max(512, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Matte charcoal bakelite panel
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#27303f');
  grad.addColorStop(1, '#1b2230');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.2)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Rotary switch center corresponds to local (-0.32, +0.08) on panel of W=3.16, H=2.12
  const swCx = width * (0.5 - 0.32 / worldW);
  const swCy = height * (0.5 - 0.08 / worldH);
  const ringR = width * 0.22;

  // Green Ω range sector arc
  ctx.beginPath();
  ctx.arc(swCx, swCy, ringR, -Math.PI / 2 - (68 * Math.PI) / 180, -Math.PI / 2 + (68 * Math.PI) / 180);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Range labels around rotary switch
  const ranges = [
    { label: '×1', deg: -54 },
    { label: '×10', deg: -18 },
    { label: '×100', deg: 18 },
    { label: '×1k', deg: 54 },
  ];

  for (const r of ranges) {
    const rad = -Math.PI / 2 + (r.deg * Math.PI) / 180;
    const tx = swCx + Math.cos(rad) * (ringR + 58);
    const ty = swCy + Math.sin(rad) * (ringR + 58);

    // Radial tick
    ctx.beginPath();
    ctx.moveTo(swCx + Math.cos(rad) * (ringR - 8), swCy + Math.sin(rad) * (ringR - 8));
    ctx.lineTo(swCx + Math.cos(rad) * (ringR + 18), swCy + Math.sin(rad) * (ringR + 18));
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 42px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.label, tx, ty);
  }

  // Ω sector title below switch
  ctx.fillStyle = '#34d399';
  ctx.font = `800 46px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ω 欧姆挡', swCx, swCy + ringR + 54);

  // Ω ADJ knob center corresponds to local (+0.96, +0.28)
  const adjCx = width * (0.5 + 0.96 / worldW);
  const adjCy = height * (0.5 - 0.28 / worldH);

  ctx.beginPath();
  ctx.arc(adjCx, adjCy, width * 0.115, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.fillText('Ω ADJ', adjCx, adjCy - width * 0.155);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 32px ${FONT_STACK}`;
  ctx.fillText('欧姆调零', adjCx, adjCy + width * 0.165);

  // Bottom jacks: Red '+' at (-0.98, -0.74), Black '-' at (+0.98, -0.74)
  const redX = width * (0.5 - 0.98 / worldW);
  const blkX = width * (0.5 + 0.98 / worldW);
  const jackY = height * (0.5 + 0.74 / worldH);

  ctx.fillStyle = '#f87171';
  ctx.font = `800 54px ${FONT_STACK}`;
  ctx.fillText('+', redX - 96, jackY);
  ctx.font = `600 30px ${FONT_STACK}`;
  ctx.fillText('红表笔', redX + 110, jackY);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `800 54px ${FONT_STACK}`;
  ctx.fillText('−', blkX + 96, jackY);
  ctx.font = `600 30px ${FONT_STACK}`;
  ctx.fillText('黑表笔', blkX - 110, jackY);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio silkscreen backing for the 3D Internal Equivalent Circuit Cutaway.
 * Clearly shows: Black probe -> internal battery (+), Red probe -> internal battery (-),
 * microammeter G, zero-adjust potentiometer R0, and "电流 红进黑出".
 */
export function createInternalSchematicTexture(
  worldW: number,
  worldH: number,
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 1600;
  const height = Math.max(512, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#eef2f7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Header bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 14, width - 28, 92);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('欧姆表内部等效回路透视', width / 2, 62);

  // Polarity callouts matching the 3D components mounted in front of this board
  ctx.font = `700 36px ${FONT_STACK}`;
  ctx.fillStyle = '#dc2626';
  ctx.textAlign = 'left';
  ctx.fillText('红表笔 (+ 孔)', 54, height - 118);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 30px ${FONT_STACK}`;
  ctx.fillText('接内部电池负极 电流流入', 54, height - 68);

  ctx.font = `700 36px ${FONT_STACK}`;
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'right';
  ctx.fillText('黑表笔 (− 孔)', width - 54, height - 118);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 30px ${FONT_STACK}`;
  ctx.fillText('接内部电池正极 电流流出', width - 54, height - 68);

  // Component labels positioned cleanly below/above 3D models
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillText('表头 G', width * 0.24, height * 0.25);
  ctx.fillText('调零电阻 R0', width * 0.52, height * 0.25);
  ctx.fillText('内部电源 E', width * 0.80, height * 0.25);

  // Battery polarity markers around right component
  ctx.fillStyle = '#2563eb';
  ctx.font = `800 40px ${FONT_STACK}`;
  ctx.fillText('−', width * 0.69, height * 0.52);
  ctx.fillStyle = '#dc2626';
  ctx.fillText('+', width * 0.91, height * 0.52);

  // Center bottom formula reminder
  ctx.fillStyle = '#047857';
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillText('红进黑出   R内 = Rg + r + R0 = E / Ig', width / 2, height - 178);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 1:1 aspect ratio silkscreen plate for test bench elements (Rx stand / shorting pad).
 */
export function createSilkscreenPlateTexture(
  worldW: number,
  worldH: number,
  title: string,
  accentColor = '#1e293b',
  anisotropy = 16
): THREE.CanvasTexture {
  const width = 768;
  const height = Math.max(128, Math.round((width * worldH) / worldW));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = accentColor;
  ctx.font = `700 ${Math.round(height * 0.48)}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
