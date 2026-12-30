import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type UTubeMode = 'add-hg' | 'dual-gas' | 'accel' | 'tilt';

export type MercuryUTubePresetId = 'front' | 'oblique' | 'meniscus';

export interface MercuryUTubeConfig {
  mode: UTubeMode;
  /** Extra mercury added to right open arm in cm (-8 to +24 cm) */
  addedHgCm: number;
  /** Left gas temperature TA in K (250 - 450 K) */
  tempAK: number;
  /** Right gas temperature TB in K (250 - 450 K, used in dual-gas mode) */
  tempBK: number;
  /** Simultaneous ΔT heating for dual-gas hypothesis test (-60 to +150 K) */
  commonDeltaTK: number;
  /** Vertical acceleration a in m/s² (-9.8 freefall to +10.0 upward hyper-g) */
  accelMs2: number;
  /** Tilt angle θ from vertical in degrees (0° - 65°) */
  tiltDeg: number;
}

export interface MercuryUTubeTelemetry {
  mode: UTubeMode;
  /** Left trapped gas column length LA (cm) */
  gasALengthCm: number;
  /** Right gas length LB (cm) — only meaningful when right arm is sealed in dual-gas mode */
  gasBLengthCm: number;
  leftHgHeightCm: number;
  rightHgHeightCm: number;
  /** Initial reference left mercury height (cm) so user sees displacement x */
  refLeftHgCm: number;
  /** Left meniscus rise x = leftHg - refLeftHg (cm) */
  leftRiseCm: number;
  /** Along-tube height difference Δh = hR - hL (cm) */
  deltaHCm: number;
  /** Effective vertical pressure head Δh_eff = Δh * (g_eff / g) * cosθ (cmHg) */
  effectiveHeadCmHg: number;
  /** Left gas pressure pA (cmHg) */
  pACmHg: number;
  /** Right pressure pB (cmHg; 76.0 when open to atmosphere) */
  pBCmHg: number;
  /** Effective gravity g_eff = g + a (m/s²) */
  gEffMs2: number;
  /** Key exam conclusion sentence for current mode */
  conclusionText: string;
  /** Key exam formula line */
  formulaLine: string;
}

export interface MercuryUTubeLabels {
  gasA: ProjectedPoint;
  rightTop: ProjectedPoint;
  deltaH: ProjectedPoint;
  actionHint: ProjectedPoint;
}

export const ATM_CMHG = 76.0;
export const G_STD = 9.8;
export const TUBE_ARM_HEIGHT_CM = 44.0;
export const INIT_GAS_A_CM = 20.0;
export const INIT_GAS_B_CM = 20.0;
export const INIT_TEMP_K = 300.0;

export const INITIAL_MERCURY_UTUBE_CONFIG: MercuryUTubeConfig = {
  mode: 'add-hg',
  addedHgCm: 12,
  tempAK: 300,
  tempBK: 300,
  commonDeltaTK: 0,
  accelMs2: 0,
  tiltDeg: 0,
};

export const MERCURY_UTUBE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.55, 10.6],
    target: [0, 2.4, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.4, 4.2, 8.8],
    target: [0, 2.35, 0],
  },
  {
    id: 'meniscus',
    label: '液面特写',
    position: [0.2, 2.7, 5.4],
    target: [0.0, 2.6, 0],
  },
];
