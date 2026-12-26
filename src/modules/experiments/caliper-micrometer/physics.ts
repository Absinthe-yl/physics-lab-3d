import { CameraPresetConfig } from '../../../core/types';

export type InstrumentType = 'caliper' | 'micrometer';
export type VernierDivisions = 10 | 20 | 50;
export type CaliperCameraPresetId = 'front' | 'closeup' | 'angle';

export interface CaliperMicrometerConfig {
  instrument: InstrumentType;
  divisions: VernierDivisions;
  /** Vernier caliper jaw opening in mm (0.00 .. 40.00) */
  caliperMm: number;
  /** Micrometer spindle opening in mm (0.000 .. 12.000) */
  micrometerMm: number;
  /** Whether alignment highlight marker is shown on the 3D caliper */
  showAlignmentHint: boolean;
}

export interface CaliperReading {
  divisions: VernierDivisions;
  precisionMm: number;
  decimalPlaces: number;
  /** Main scale integer mm immediately to the left of vernier 0 line */
  mainScaleMm: number;
  /** Aligned vernier tick index k (0 .. divisions - 1) */
  alignedIndex: number;
  /** Vernier scale contribution k * precisionMm */
  vernierMm: number;
  /** Total exact reading in mm */
  totalMm: number;
  /** Formatted reading string obeying Gaokao no-estimation rule */
  formattedMm: string;
  /** Exact main-scale mm coordinate where the k-th vernier tick aligns */
  alignedMainScaleMm: number;
  /** Clean breakdown formula (no middle dots) */
  formulaText: string;
}

export interface MicrometerReading {
  /** Fixed sleeve reading in mm (integer or integer + 0.5) */
  fixedSleeveMm: number;
  /** Integer millimeter part on upper sleeve scale */
  integerMm: number;
  /** Whether the lower 0.5 mm half-millimeter tick is exposed */
  halfTickExposed: boolean;
  /** Thimble contribution in mm (0.000 .. 0.499) */
  thimbleMm: number;
  /** Thimble division reading (0.0 .. 49.9, includes estimation tenth) */
  thimbleDivisions: number;
  /** Total exact reading in mm */
  totalMm: number;
  /** Formatted reading strictly to 3 decimal places (0.001 mm) */
  formattedMm: string;
  /** Clean breakdown formula (no middle dots) */
  formulaText: string;
}

export interface QuizState {
  active: boolean;
  targetMm: number;
  inputValue: string;
  submitted: boolean;
  verdict: 'idle' | 'correct' | 'wrong' | 'format';
  feedback: string;
}

export const CALIPER_MIN_MM = 0;
export const CALIPER_MAX_MM = 40;
export const MICROMETER_MIN_MM = 0;
export const MICROMETER_MAX_MM = 12;

export const INITIAL_CONFIG: CaliperMicrometerConfig = {
  instrument: 'caliper',
  divisions: 20,
  caliperMm: 14.35,
  micrometerMm: 4.734,
  showAlignmentHint: true,
};

export const CALIPER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '全景',
    position: [0.75, 3.05, 15.2],
    target: [0.75, 2.65, 0],
  },
  {
    id: 'closeup',
    label: '读数特写',
    position: [-0.2, 2.95, 5.4],
    target: [-0.2, 2.85, 0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [5.4, 4.9, 11.4],
    target: [0.4, 2.75, 0],
  },
];

export const MICROMETER_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '全景',
    position: [0.3, 3.15, 11.8],
    target: [0.3, 2.85, 0],
  },
  {
    id: 'closeup',
    label: '读数特写',
    position: [1.55, 3.55, 4.5],
    target: [1.55, 3.52, 0],
  },
  {
    id: 'angle',
    label: '三维斜视',
    position: [4.8, 4.8, 9.8],
    target: [0.3, 2.85, 0],
  },
];

export function getVernierPrecision(divisions: VernierDivisions): number {
  return 1 / divisions;
}

export function getVernierDecimalPlaces(divisions: VernierDivisions): number {
  return divisions === 10 ? 1 : 2;
}

export function quantizeCaliperMm(mm: number, divisions: VernierDivisions): number {
  const clamped = Math.max(CALIPER_MIN_MM, Math.min(CALIPER_MAX_MM, mm));
  const step = getVernierPrecision(divisions);
  const steps = Math.round(clamped / step);
  return Number((steps * step).toFixed(4));
}

export function quantizeMicrometerMm(mm: number): number {
  const clamped = Math.max(MICROMETER_MIN_MM, Math.min(MICROMETER_MAX_MM, mm));
  return Number((Math.round(clamped * 1000) / 1000).toFixed(3));
}

/**
 * Exact Gaokao vernier caliper reading (不估读).
 */
export function solveCaliperReading(
  rawMm: number,
  divisions: VernierDivisions
): CaliperReading {
  const precisionMm = getVernierPrecision(divisions);
  const decimalPlaces = getVernierDecimalPlaces(divisions);
  const totalMm = quantizeCaliperMm(rawMm, divisions);

  const mainScaleMm = Math.floor(totalMm + 1e-6);
  const rawIndex = Math.round((totalMm - mainScaleMm) / precisionMm);
  const alignedIndex = rawIndex >= divisions ? 0 : Math.max(0, rawIndex);
  const vernierMm = Number((alignedIndex * precisionMm).toFixed(4));
  const formattedMm = totalMm.toFixed(decimalPlaces);
  const alignedMainScaleMm = mainScaleMm + alignedIndex;

  const precStr = precisionMm.toFixed(decimalPlaces);
  const formulaText = `${mainScaleMm} mm + ${alignedIndex} × ${precStr} mm = ${formattedMm} mm`;

  return {
    divisions,
    precisionMm,
    decimalPlaces,
    mainScaleMm,
    alignedIndex,
    vernierMm,
    totalMm,
    formattedMm,
    alignedMainScaleMm,
    formulaText,
  };
}

/**
 * Exact Gaokao micrometer reading (必须估读到 0.001 mm).
 */
export function solveMicrometerReading(rawMm: number): MicrometerReading {
  const totalMm = quantizeMicrometerMm(rawMm);
  const halfSteps = Math.floor(totalMm / 0.5 + 1e-9);
  const fixedSleeveMm = halfSteps * 0.5;
  const integerMm = Math.floor(fixedSleeveMm + 1e-9);
  const halfTickExposed = halfSteps % 2 === 1;

  const thimbleMm = Number(Math.max(0, totalMm - fixedSleeveMm).toFixed(3));
  const thimbleDivisions = Number((thimbleMm / 0.01).toFixed(1));
  const formattedMm = totalMm.toFixed(3);

  const formulaText = `${fixedSleeveMm.toFixed(1)} mm + ${thimbleDivisions.toFixed(1)} × 0.01 mm = ${formattedMm} mm`;

  return {
    fixedSleeveMm,
    integerMm,
    halfTickExposed,
    thimbleMm,
    thimbleDivisions,
    totalMm,
    formattedMm,
    formulaText,
  };
}

/**
 * Generates a realistic Gaokao self-test reading.
 */
export function generateQuizTarget(
  instrument: InstrumentType,
  divisions: VernierDivisions
): number {
  if (instrument === 'caliper') {
    const mainMm = 4 + Math.floor(Math.random() * 24); // 4 .. 27 mm
    // Favor non-zero vernier index (85% of time) for meaningful practice
    const k =
      Math.random() < 0.85
        ? 1 + Math.floor(Math.random() * (divisions - 1))
        : 0;
    return quantizeCaliperMm(mainMm + k / divisions, divisions);
  }

  // Micrometer: 1.500 .. 9.500 mm, covering both half-mm exposed and hidden
  const halfSteps = 3 + Math.floor(Math.random() * 16); // 1.5 .. 9.0 mm
  const wholeDiv = 2 + Math.floor(Math.random() * 46); // 2 .. 47
  const estDigit =
    Math.random() < 0.85 ? 1 + Math.floor(Math.random() * 9) : 0;
  return quantizeMicrometerMm(halfSteps * 0.5 + wholeDiv * 0.01 + estDigit * 0.001);
}

/**
 * Checks a student's quiz answer against Gaokao numerical & significant-figure rules.
 */
export function evaluateQuizAnswer(
  rawInput: string,
  instrument: InstrumentType,
  divisions: VernierDivisions,
  targetMm: number
): { verdict: 'correct' | 'wrong' | 'format'; feedback: string } {
  const cleaned = rawInput.trim().replace(/mm$/i, '').trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return {
      verdict: 'format',
      feedback: '请输入有效的数字读数（单位 mm）',
    };
  }

  const parsed = Number(cleaned);
  const dotIdx = cleaned.indexOf('.');
  const decimals = dotIdx === -1 ? 0 : cleaned.length - dotIdx - 1;

  if (instrument === 'caliper') {
    const reading = solveCaliperReading(targetMm, divisions);
    const diff = Math.abs(parsed - reading.totalMm);

    if (decimals !== reading.decimalPlaces) {
      const valueMatch = diff < 1e-4;
      const prefix = valueMatch ? '数值接近，但有效数字位数不符：' : '小数位数不符合规范：';
      return {
        verdict: 'format',
        feedback: `${prefix}${divisions} 分度游标卡尺不估读，应保留 ${reading.decimalPlaces} 位小数（标准读数 ${reading.formattedMm} mm）`,
      };
    }

    if (diff < 1e-4) {
      return {
        verdict: 'correct',
        feedback: `读数准确！${reading.formulaText}`,
      };
    }

    const mainDiff = Math.abs(Math.floor(parsed + 1e-6) - reading.mainScaleMm);
    if (mainDiff >= 1) {
      return {
        verdict: 'wrong',
        feedback: `主尺读数有偏差，请以游标 0 刻线左侧最近的整毫米线为准（标准读数 ${reading.formattedMm} mm）`,
      };
    }
    return {
      verdict: 'wrong',
      feedback: `游标对齐格数有偏差，当前为第 ${reading.alignedIndex} 格对齐（标准读数 ${reading.formattedMm} mm）`,
    };
  }

  // Micrometer grading
  const reading = solveMicrometerReading(targetMm);
  const diff = Math.abs(parsed - reading.totalMm);

  if (decimals !== 3) {
    const valueClose = diff <= 0.005;
    const prefix = valueClose ? '数值接近，但缺少估读位：' : '小数位数不符合规范：';
    return {
      verdict: 'format',
      feedback: `${prefix}螺旋测微器必须估读到 0.001 mm，应保留 3 位小数（标准读数 ${reading.formattedMm} mm）`,
    };
  }

  if (diff <= 0.002 + 1e-9) {
    return {
      verdict: 'correct',
      feedback: `读数准确（允许估读误差 ±0.002 mm）！${reading.formulaText}`,
    };
  }

  if (Math.abs(diff - 0.5) <= 0.015) {
    return {
      verdict: 'wrong',
      feedback: reading.halfTickExposed
        ? `漏读了半毫米刻线！固定刻度下方的 0.5 mm 刻线已露出（标准读数 ${reading.formattedMm} mm）`
        : `多读了半毫米刻线！固定刻度下方的 0.5 mm 刻线尚未露出（标准读数 ${reading.formattedMm} mm）`,
    };
  }

  return {
    verdict: 'wrong',
    feedback: `读数有偏差，标准读数为 ${reading.formattedMm} mm（${reading.formulaText}）`,
  };
}
