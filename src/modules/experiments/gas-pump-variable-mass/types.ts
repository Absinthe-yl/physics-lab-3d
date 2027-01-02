import { CameraPresetConfig } from '../../../core/types';

export type PumpMode = 'inflate' | 'evacuate';

export type StrokePhase = 'idle' | 'pulling' | 'pushing';

export type GasPumpCameraPresetId = 'front' | 'gauge' | 'valves' | 'iso';

export const VESSEL_V_MIN = 1.0;
export const VESSEL_V_MAX = 5.0;

export const PUMP_DV_MIN = 0.2;
export const PUMP_DV_MAX = 1.5;

export const P0_MIN = 80;
export const P0_MAX = 120;

export const MAX_STROKES = 10;

export interface GasPumpConfig {
  mode: PumpMode;
  vesselVolumeL: number;
  pumpVolumeL: number;
  p0Kpa: number;
  showMolecules: boolean;
}

export const INITIAL_GAS_PUMP_CONFIG: GasPumpConfig = {
  mode: 'inflate',
  vesselVolumeL: 2.0,
  pumpVolumeL: 0.5,
  p0Kpa: 100,
  showMolecules: true,
};

export interface StrokeRecord {
  n: number;
  pressureKpa: number;
  deltaPressureKpa: number;
  massRatio: number;
  deltaMassRatio: number;
}

export interface GasPumpTelemetry {
  mode: PumpMode;
  strokeCount: number;
  maxStrokes: number;
  /** Smooth live pressure (kPa) shown on the Bourdon gauge during strokes */
  livePressureKpa: number;
  /** Exact analytical pressure pₙ (kPa) after n completed strokes */
  exactPressureKpa: number;
  /** Exact analytical pressure pₙ₊₁ (kPa) for the next stroke */
  nextPressureKpa: number;
  /** Pressure change of the most recent stroke (or first stroke if n = 0) */
  deltaPressureKpa: number;
  /** Relative gas mass mₙ / m₀ = pₙ / p₀ */
  massRatio: number;
  /** Mass transferred in the most recent stroke relative to m₀ */
  lastDeltaMassRatio: number;
  /** Normalized piston position: 0 = bottom, 1 = top */
  pistonNorm: number;
  strokePhase: StrokePhase;
  /** K₁ intake valve open state */
  k1Open: boolean;
  /** K₂ outlet/exhaust one-way valve open state */
  k2Open: boolean;
  isAutoPlaying: boolean;
  isDraggingHandle: boolean;
  vesselVolumeL: number;
  pumpVolumeL: number;
  p0Kpa: number;
  history: StrokeRecord[];
}

export const GAS_PUMP_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.1, 2.95, 11.4],
    target: [0.1, 2.35, 0],
    minHorizontalHalfSpan: 4.5,
  },
  {
    id: 'gauge',
    label: '气压表',
    position: [-2.05, 4.35, 4.25],
    target: [-2.05, 4.28, 0],
    minHorizontalHalfSpan: 1.5,
  },
  {
    id: 'valves',
    label: '单向阀',
    position: [0.95, 1.55, 4.55],
    target: [0.95, 1.15, 0],
    minHorizontalHalfSpan: 2.2,
  },
  {
    id: 'iso',
    label: '俯斜',
    position: [6.4, 5.1, 9.6],
    target: [0.05, 2.2, 0],
    minHorizontalHalfSpan: 4.6,
  },
];
