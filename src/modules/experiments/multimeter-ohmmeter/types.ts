import { CameraPresetConfig } from '../../../core/types';

export type OhmRangeId = 'x1' | 'x10' | 'x100' | 'x1k';

export interface OhmRangeSpec {
  id: OhmRangeId;
  label: string;
  multiplier: number;
  rMidOhm: number;
  nominalEmfV: number;
  fullScaleCurrentMa: number;
  /** Visual angle on the rotary switch in degrees (0 = up, negative = CCW, positive = CW) */
  knobAngleDeg: number;
}

export const OHM_RANGE_SPECS: OhmRangeSpec[] = [
  {
    id: 'x1',
    label: '×1',
    multiplier: 1,
    rMidOhm: 15,
    nominalEmfV: 1.5,
    fullScaleCurrentMa: 100,
    knobAngleDeg: -54,
  },
  {
    id: 'x10',
    label: '×10',
    multiplier: 10,
    rMidOhm: 150,
    nominalEmfV: 1.5,
    fullScaleCurrentMa: 10,
    knobAngleDeg: -18,
  },
  {
    id: 'x100',
    label: '×100',
    multiplier: 100,
    rMidOhm: 1500,
    nominalEmfV: 1.5,
    fullScaleCurrentMa: 1,
    knobAngleDeg: 18,
  },
  {
    id: 'x1k',
    label: '×1k',
    multiplier: 1000,
    rMidOhm: 15000,
    nominalEmfV: 1.5,
    fullScaleCurrentMa: 0.1,
    knobAngleDeg: 54,
  },
];

export type ProbeConnectionMode = 'short' | 'measure' | 'open';

export type TestComponentKind = 'resistor' | 'diode-fwd' | 'diode-rev';

export interface ResistorPreset {
  id: string;
  label: string;
  resistanceOhm: number;
  /** 4-band EIA color hex codes for 3D axial resistor */
  bands: [string, string, string, string];
}

export const RESISTOR_PRESETS: ResistorPreset[] = [
  {
    id: 'r15',
    label: '15 Ω',
    resistanceOhm: 15,
    bands: ['#8b4513', '#16a34a', '#1e293b', '#eab308'],
  },
  {
    id: 'r150',
    label: '150 Ω',
    resistanceOhm: 150,
    bands: ['#8b4513', '#16a34a', '#8b4513', '#eab308'],
  },
  {
    id: 'r1500',
    label: '1.5 kΩ',
    resistanceOhm: 1500,
    bands: ['#8b4513', '#16a34a', '#dc2626', '#eab308'],
  },
  {
    id: 'r15000',
    label: '15 kΩ',
    resistanceOhm: 15000,
    bands: ['#8b4513', '#16a34a', '#ea580c', '#eab308'],
  },
];

export interface MultimeterConfig {
  range: OhmRangeId;
  connection: ProbeConnectionMode;
  testComponent: TestComponentKind;
  rxOhm: number;
  /** Mechanical zero screw offset in [-0.06, +0.06] (0 = aligned with left 0/∞ mark) */
  mechZeroOffset: number;
  /**
   * Normalized zero-adjust knob offset in [-0.24, +0.24].
   * At nominal 1.5 V battery, zeroOffset = 0 means R内 = R中 and short-circuit hits exact 0 Ω.
   */
  zeroOffset: number;
  /** Internal battery EMF E (V), nominal 1.5 V */
  batteryEmfV: number;
  /** Whether the 3D internal circuit cutaway view is shown */
  showInternalCutaway: boolean;
}

export type DeflectionZone =
  | 'open'
  | 'short'
  | 'too-small'
  | 'optimal'
  | 'too-large';

export interface MultimeterTelemetry {
  rangeSpec: OhmRangeSpec;
  /** Actual internal resistance R内 (Ω) after Ω ADJ potentiometer setting */
  rInternalOhm: number;
  /** Instantaneous loop current I (mA) */
  currentMa: number;
  /** Full-scale current Ig for the active range (mA) */
  fullScaleCurrentMa: number;
  /**
   * Normalized pointer deflection ratio alpha / alpha_max in [0, 1.06].
   * 0 = left infinity, 0.5 = center 15, 1.0 = right 0 Ω.
   */
  deflectionRatio: number;
  /** Pointer rotation angle in radians relative to straight up (-48 deg to +48 deg) */
  pointerAngleRad: number;
  /** Printed top-arc ohm reading (e.g. 15.0), or null when at ∞ */
  dialReading: number | null;
  /** Final measured resistance = dialReading * multiplier (Ω), or null when at ∞ */
  measuredOhm: number | null;
  /** Current deflection classification */
  zone: DeflectionZone;
  /** True when the short-circuit zero error exceeds tolerance */
  needsZeroing: boolean;
  /** Short-circuit deflection ratio at current E and zeroOffset */
  shortDeflectionRatio: number;
  /** Recommended next range if deflection is out of optimal 1/3–2/3 band */
  suggestedRange: OhmRangeId | null;
  /** Concise textbook status guidance */
  guidanceText: string;
}

export interface DeflectionCurvePoint {
  ratioRxToMid: number;
  deflection: number;
}

export type MultimeterCameraPresetId = 'front' | 'dial' | 'internal' | 'top';

export const MULTIMETER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0.15, 5.15, 10.8],
    target: [0.05, 1.85, -0.15],
  },
  {
    id: 'dial',
    label: '表盘',
    position: [-1.15, 2.85, 3.65],
    target: [-1.15, 1.72, -0.62],
  },
  {
    id: 'internal',
    label: '内构',
    position: [-0.45, 3.9, 6.95],
    target: [-0.65, 2.15, -1.05],
  },
  {
    id: 'top',
    label: '俯视',
    position: [0.1, 9.4, 2.2],
    target: [0.05, 0.6, -0.1],
  },
];

export const INITIAL_MULTIMETER_CONFIG: MultimeterConfig = {
  range: 'x10',
  connection: 'measure',
  testComponent: 'resistor',
  rxOhm: 150,
  mechZeroOffset: 0,
  zeroOffset: 0,
  batteryEmfV: 1.5,
  showInternalCutaway: false,
};
