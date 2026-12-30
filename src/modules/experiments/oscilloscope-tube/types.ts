import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type OscilloscopeMode = 'dc' | 'ac';

export type OscilloscopePresetId = 'oblique' | 'side' | 'screen';

export interface OscilloscopeConfig {
  mode: OscilloscopeMode;
  /** Accelerating voltage U1 in V (400 - 1200 V) */
  accelVoltageV: number;
  /** DC Y-plate voltage Uy in V (-120 to +120 V) */
  dcUyV: number;
  /** DC X-plate voltage Ux in V (-120 to +120 V) */
  dcUxV: number;
  /** AC Y-signal amplitude Um in V (20 - 120 V) */
  acAmpV: number;
  /** Number of sine cycles visible on screen (1 - 4) */
  acCycles: number;
  /** Show dashed velocity backward extension to Y-plate midpoint */
  showExtension: boolean;
}

export interface OscilloscopeTelemetry {
  mode: OscilloscopeMode;
  accelVoltageV: number;
  uyV: number;
  uxV: number;
  screenYCm: number;
  screenXCm: number;
  yDeflectionDeg: number;
}

export interface OscilloscopeLabels {
  gun: ProjectedPoint;
  yPlates: ProjectedPoint;
  xPlates: ProjectedPoint;
  screenSpot: ProjectedPoint;
}

export const INITIAL_OSCILLOSCOPE_CONFIG: OscilloscopeConfig = {
  mode: 'dc',
  accelVoltageV: 800,
  dcUyV: 70,
  dcUxV: 35,
  acAmpV: 85,
  acCycles: 2,
  showExtension: true,
};

export const OSCILLOSCOPE_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'oblique',
    label: '立体视角',
    position: [1.8, 3.6, 10.6],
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
    position: [7.8, 2.15, 0.0],
    target: [3.2, 2.15, 0],
  },
];
