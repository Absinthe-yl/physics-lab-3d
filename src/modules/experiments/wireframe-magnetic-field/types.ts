import { CameraPresetConfig } from '../../../core/types';

export type WireframeShape = 'rectangle' | 'triangle';
export type WireframeMotionMode = 'uniform' | 'freefall';
export type WireframeCameraPresetId = 'front' | 'iso' | 'top' | 'side';
export type WireframePhase = 'before' | 'entering' | 'inside' | 'exiting' | 'after';
export type WireframeCurveKind = 'flux' | 'current' | 'velocity';

export const WIREFRAME_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 3.25, 14.5],
    target: [0, 2.62, 0],
  },
  {
    id: 'iso',
    label: '斜视',
    position: [5.4, 5.4, 12.2],
    target: [0, 3.0, 0],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0, 14.5, 2.2],
    target: [0, 2.8, 0],
  },
  {
    id: 'side',
    label: '侧视',
    position: [13.2, 3.8, 2.6],
    target: [0, 3.1, 0],
  },
];

export const WIREFRAME_SHAPE_LABELS: Record<WireframeShape, string> = {
  rectangle: '矩形线框',
  triangle: '三角线框',
};

export const WIREFRAME_MOTION_LABELS: Record<WireframeMotionMode, string> = {
  uniform: '匀速穿过',
  freefall: '竖直下落',
};

export const WIREFRAME_PHASE_LABELS: Record<WireframePhase, string> = {
  before: '进入前',
  entering: '进入磁场',
  inside: '完全在磁场内',
  exiting: '穿出磁场',
  after: '完全穿出',
};

export interface WireframeConfig {
  shape: WireframeShape;
  motionMode: WireframeMotionMode;
  /** Uniform inward magnetic field B (T) */
  magneticB: number;
  /** Wireframe side length / height L (m) */
  sideLength: number;
  /** Bounded magnetic field width d (m), strictly > L */
  fieldWidth: number;
  /** Loop total resistance R (ohm) */
  resistance: number;
  /** Constant crossing velocity v0 (m/s) in uniform mode */
  speedV0: number;
  /** Wireframe mass m (kg) in freefall mode */
  mass: number;
  /** Initial drop height h (m) above upper field boundary in freefall mode */
  dropHeight: number;
  /** Show 3D velocity & force vectors */
  showVectors: boolean;
  /** Show 3D magnetic field markers & volume */
  showField: boolean;
}

export interface WireframeSnapshot {
  t: number;
  duration: number;
  phase: WireframePhase;
  /** Leading edge coordinate s relative to entry boundary (m) */
  s: number;
  /** Velocity along +s axis (m/s) */
  v: number;
  /** Acceleration along +s axis (m/s^2) */
  a: number;
  /** Magnetic flux Phi (Wb) */
  fluxWb: number;
  /** Maximum magnetic flux B * S0 (Wb) */
  fluxMaxWb: number;
  /** Effective cutting length magnitude |l_eff| (m) */
  effectiveLen: number;
  /** Signed effective cutting length dA/ds (m): >0 entering, <0 exiting */
  signedEffectiveLen: number;
  /** Signed induced EMF (V): >0 CCW, <0 CW */
  emf: number;
  /** Signed induced current I (A): >0 CCW (逆时针), <0 CW (顺时针) */
  currentA: number;
  /** Ampère force along +s axis (N): opposes motion */
  ampereN: number;
  /** Gravity mg along +s axis (N) in freefall mode; 0 in uniform mode */
  gravityN: number;
  /** Cumulative Joule heat Q (J) */
  heatJ: number;
  /** Cumulative absolute charge passed (C) */
  chargeAbsC: number;
  /** Single-pass charge q = Delta Phi / R (C) */
  chargePassC: number;
  /** Reference terminal speed vm = mgR / (B^2 L^2) in freefall mode */
  terminalV: number;
  /** Whether currently driven by manual 3D drag */
  manualDrag: boolean;
}

export const INITIAL_WIREFRAME_CONFIG: WireframeConfig = {
  shape: 'rectangle',
  motionMode: 'uniform',
  magneticB: 1.0,
  sideLength: 0.8,
  fieldWidth: 1.6,
  resistance: 0.8,
  speedV0: 2.0,
  mass: 0.2,
  dropHeight: 1.0,
  showVectors: true,
  showField: true,
};
