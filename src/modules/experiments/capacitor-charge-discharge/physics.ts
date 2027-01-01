import {
  CapacitorConfig,
  CapacitorTelemetry,
  SwitchPosition,
  WaveformSample,
} from './types';

export const WAVEFORM_WINDOW_S = 16.0;
const SAMPLE_INTERVAL_S = 0.04;
const MAX_STORED_SAMPLES = 520;

export function selectAmmeterRangeMa(iMaxMa: number): number {
  if (iMaxMa <= 6.05) return 6;
  if (iMaxMa <= 12.05) return 12;
  return 24;
}

export function selectVoltmeterRangeV(emfV: number): number {
  return emfV <= 6.05 ? 6 : 12;
}

/**
 * Exact analytical RC circuit solver with continuous waveform & I-t area integration.
 * Units: E in V, R in kΩ, C in mF -> τ = R C in s, I = U / R in mA, Q = C U in mC.
 */
export class CapacitorSimulation {
  private timeS = 0;
  private uC = 0;
  private switchPos: SwitchPosition;

  // Phase area accumulators (trapezoidal integral of I dt in mC)
  private chargeAreaMc = 0;
  private chargeStartU = 0;
  private dischargeAreaMc = 0;
  private dischargeStartU = 0;

  private samples: WaveformSample[] = [];
  private lastSampleTime = -1;

  constructor(initialConfig: CapacitorConfig) {
    this.switchPos = initialConfig.switchPos;
    this.reset(initialConfig);
  }

  public reset(config: CapacitorConfig): void {
    this.timeS = 0;
    this.switchPos = config.switchPos;
    // Start uncharged if charging/off, or pre-charged to E if starting directly in discharge
    this.uC = config.switchPos === 'discharge' ? config.emfV : 0;
    this.chargeAreaMc = 0;
    this.chargeStartU = this.uC;
    this.dischargeAreaMc = 0;
    this.dischargeStartU = this.uC;
    this.samples = [];
    this.lastSampleTime = -1;

    this.recordSample(this.computeInstantCurrent(config), true);
  }

  public clearWaveforms(config: CapacitorConfig): void {
    this.timeS = 0;
    this.chargeAreaMc = 0;
    this.chargeStartU = this.uC;
    this.dischargeAreaMc = 0;
    this.dischargeStartU = this.uC;
    this.samples = [];
    this.lastSampleTime = -1;
    this.recordSample(this.computeInstantCurrent(config), true);
  }

  public setSwitchPos(nextPos: SwitchPosition, config: CapacitorConfig): void {
    if (nextPos === this.switchPos) return;

    // Record pre-switch point so vertical jump in I-t graph is razor sharp
    const prevI = this.computeInstantCurrent(config);
    this.recordSample(prevI, true);

    this.switchPos = nextPos;
    if (nextPos === 'charge') {
      this.chargeAreaMc = 0;
      this.chargeStartU = this.uC;
    } else if (nextPos === 'discharge') {
      this.dischargeAreaMc = 0;
      this.dischargeStartU = this.uC;
    }

    // Record post-switch point at the exact same timestamp for instant current step/reversal
    const nextI = this.computeInstantCurrent(config);
    this.recordSample(nextI, true);
  }

  public step(dtRaw: number, config: CapacitorConfig): void {
    const dt = Math.max(0, Math.min(0.08, dtRaw));
    if (dt <= 0) return;

    const tau = Math.max(0.05, config.resistanceKOhm * config.capacitanceMF);
    const prevU = this.uC;

    if (this.switchPos === 'charge') {
      // Exact analytical solution: u_C(t + dt) = E + (u_0 - E) exp(-dt / tau)
      const nextU = config.emfV + (prevU - config.emfV) * Math.exp(-dt / tau);
      const deltaQ = config.capacitanceMF * (nextU - prevU);
      if (deltaQ > 0) {
        this.chargeAreaMc += deltaQ;
      }
      this.uC = nextU;
    } else if (this.switchPos === 'discharge') {
      // Exact analytical solution: u_C(t + dt) = u_0 exp(-dt / tau)
      const nextU = prevU * Math.exp(-dt / tau);
      const deltaQ = config.capacitanceMF * (prevU - nextU);
      if (deltaQ > 0) {
        this.dischargeAreaMc += deltaQ;
      }
      this.uC = nextU;
    }

    this.timeS += dt;
    this.recordSample(this.computeInstantCurrent(config), false);
  }

  private computeInstantCurrent(config: CapacitorConfig): number {
    if (this.switchPos === 'charge') {
      return (config.emfV - this.uC) / config.resistanceKOhm;
    }
    if (this.switchPos === 'discharge') {
      return -this.uC / config.resistanceKOhm;
    }
    return 0;
  }

  private recordSample(iMa: number, force: boolean): void {
    if (!force && this.timeS - this.lastSampleTime < SAMPLE_INTERVAL_S) {
      return;
    }
    this.lastSampleTime = this.timeS;
    this.samples.push({
      t: this.timeS,
      iMa,
      uC: this.uC,
      switchPos: this.switchPos,
    });

    // Trim samples older than the visible window + small buffer
    const cutoff = this.timeS - (WAVEFORM_WINDOW_S + 1.5);
    if (this.samples.length > MAX_STORED_SAMPLES) {
      let dropIdx = 0;
      while (dropIdx < this.samples.length - 2 && this.samples[dropIdx].t < cutoff) {
        dropIdx++;
      }
      if (dropIdx > 0) {
        this.samples = this.samples.slice(dropIdx);
      }
    }
  }

  public getTelemetry(config: CapacitorConfig): CapacitorTelemetry {
    const tauS = config.resistanceKOhm * config.capacitanceMF;
    const iMa = this.computeInstantCurrent(config);
    const qMc = config.capacitanceMF * this.uC;
    const iMaxMa = config.emfV / config.resistanceKOhm;
    const qMaxMc = config.capacitanceMF * config.emfV;

    let measuredCapMF: number | null = null;
    if (this.switchPos === 'charge') {
      const du = this.uC - this.chargeStartU;
      if (du > 0.15 && this.chargeAreaMc > 0.05) {
        measuredCapMF = this.chargeAreaMc / du;
      }
    } else if (this.switchPos === 'discharge') {
      const du = this.dischargeStartU - this.uC;
      if (du > 0.15 && this.dischargeAreaMc > 0.05) {
        measuredCapMF = this.dischargeAreaMc / du;
      }
    } else if (this.uC > 0.15) {
      measuredCapMF = qMc / this.uC;
    }

    const windowEndS = Math.max(WAVEFORM_WINDOW_S, this.timeS);
    const windowStartS = Math.max(0, windowEndS - WAVEFORM_WINDOW_S);

    return {
      timeS: this.timeS,
      switchPos: this.switchPos,
      iMa,
      uC: this.uC,
      qMc,
      tauS,
      iMaxMa,
      qMaxMc,
      chargeAreaMc: this.chargeAreaMc,
      dischargeAreaMc: this.dischargeAreaMc,
      measuredCapMF,
      ammeterMaxMa: selectAmmeterRangeMa(iMaxMa),
      voltmeterMaxV: selectVoltmeterRangeV(config.emfV),
      samples: this.samples.slice(),
      windowStartS,
      windowEndS,
    };
  }
}
