import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type OscilloscopeMode = 'dc' | 'ac';

export type ChargedParticleType = 'electron' | 'proton' | 'alpha';

export type OscilloscopePresetId = 'oblique' | 'side' | 'screen';

export interface OscilloscopeConfig {
  mode: OscilloscopeMode;
  /** Particle species — proves deflection y is independent of q/m! */
  particleType: ChargedParticleType;
  /** Accelerating voltage U1 in V (400 - 1200 V) */
  accelVoltageV: number;
  /** Deflection plate length L in cm (4.0 - 8.0 cm) */
  plateLengthCm: number;
  /** Deflection plate spacing d in cm (2.0 - 5.0 cm) */
  plateSpacingCm: number;
  /** Distance D from Y-plate exit to phosphor screen in cm (10 - 22 cm) */
  screenDistCm: number;
  /** DC Y-plate voltage Uy in V (-180 to +180 V) */
  dcUyV: number;
  /** DC X-plate voltage Ux in V (-180 to +180 V) */
  dcUxV: number;
  /** AC Y-signal amplitude Um in V (20 - 160 V) */
  acAmpV: number;
  /** AC X-axis sawtooth sweep ON/OFF (OFF collapses sine wave into vertical line!) */
  xSweepEnabled: boolean;
  /** Number of sine cycles visible on screen (1 - 4) */
  acCycles: number;
  /** Show dashed velocity backward extension to Y-plate midpoint */
  showExtension: boolean;
}

export interface OscilloscopeTelemetry {
  mode: OscilloscopeMode;
  particleLabel: string;
  specificChargeLabel: string;
  accelVoltageV: number;
  uyV: number;
  uxV: number;
  yExitCm: number;
  screenYCm: number;
  screenXCm: number;
  yDeflectionDeg: number;
  /** True when |y_exit| >= d/2 so beam hits Y-plate and cannot reach screen! */
  hitYPlate: boolean;
  /** Maximum non-hitting voltage Uy_max = 2 d² U1 / L² */
  maxSafeUyV: number;
  xSweepEnabled: boolean;
}

export interface OscilloscopeLabels {
  gun: ProjectedPoint;
  yPlates: ProjectedPoint;
  xPlates: ProjectedPoint;
  screenSpot: ProjectedPoint;
}

export const INITIAL_OSCILLOSCOPE_CONFIG: OscilloscopeConfig = {
  mode: 'dc',
  particleType: 'electron',
  accelVoltageV: 800,
  plateLengthCm: 6.0,
  plateSpacingCm: 3.6,
  screenDistCm: 16.0,
  dcUyV: 90,
  dcUxV: 40,
  acAmpV: 95,
  xSweepEnabled: true,
  acCycles: 2,
  showExtension: true,
};

export const OSCILLOSCOPE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '立体视角',
    position: [1.8, 3.6, 10.8],
    target: [0.0, 2.0, 0],
  },
  {
    id: 'side',
    label: '侧面正视',
    position: [-0.2, 2.2, 10.8],
    target: [-0.2, 2.05, 0],
  },
  {
    id: 'screen',
    label: '荧光屏正视',
    position: [9.6, 2.15, 0.0],
    target: [3.2, 2.15, 0],
    minHorizontalHalfSpan: 1.5,
  },
];
