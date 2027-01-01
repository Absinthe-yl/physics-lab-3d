import { EmfLabParams, EmfTelemetry } from './types';

/**
 * Exact DC circuit solver for all three Gaokao EMF & internal resistance topologies:
 * 1. volt-ammeter-ext (相对电源外接法): Voltmeter directly across battery -> shunt error Iv = U/RV, E测 < E真, r测 < r真
 * 2. volt-ammeter-int (相对电源内接法): Ammeter in series with battery -> voltage drop error I*RA, E测 = E真, r测 = r真 + RA
 * 3. ammeter-box (安阻法): Series R_box + A -> 1/I = R/E + (r+RA)/E, E测 = E真, r测 = r真 + RA
 */
export function solveEmfCircuit(params: EmfLabParams): EmfTelemetry {
  const { mode, switchClosed, trueE, trueR, rA, rV, wiperPos } = params;
  const rLoad = Number((0.4 + Math.max(0, Math.min(1, wiperPos)) * 9.6).toFixed(2));
  const iShort = trueE / Math.max(trueR, 0.05);

  let apparentE = trueE;
  let apparentR = trueR;
  let errorSummary = '';

  if (mode === 'volt-ammeter-ext') {
    apparentE = (trueE * rV) / (trueR + rV);
    apparentR = (trueR * rV) / (trueR + rV);
    errorSummary = '电压表分流：E测 < E真，r测 < r真（短路电流准确）';
  } else if (mode === 'volt-ammeter-int') {
    apparentE = trueE;
    apparentR = trueR + rA;
    errorSummary = '电流表分压：E测 = E真，r测 = r真 + RA > r真（断路电压准确）';
  } else {
    apparentE = trueE;
    apparentR = trueR + rA;
    errorSummary = '安阻法 1/I - R 图：斜率 1/E 准确，截距含 RA 故 r测 > r真';
  }

  if (!switchClosed) {
    return {
      rLoad,
      iMeasured: 0,
      uMeasured: mode === 'volt-ammeter-ext' ? apparentE : 0,
      iTrue: 0,
      iVoltmeter: 0,
      apparentE,
      apparentR,
      iShort,
      errorSummary,
    };
  }

  if (mode === 'volt-ammeter-ext') {
    const rBranch = rLoad + rA;
    const rParallel = (rBranch * rV) / (rBranch + rV);
    const iTrue = trueE / (trueR + rParallel);
    const uMeasured = iTrue * rParallel;
    const iMeasured = uMeasured / rBranch;
    const iVoltmeter = uMeasured / rV;
    return {
      rLoad,
      iMeasured,
      uMeasured,
      iTrue,
      iVoltmeter,
      apparentE,
      apparentR,
      iShort,
      errorSummary,
    };
  }

  if (mode === 'volt-ammeter-int') {
    const iTrue = trueE / (trueR + rA + rLoad);
    const uMeasured = iTrue * rLoad;
    return {
      rLoad,
      iMeasured: iTrue,
      uMeasured,
      iTrue,
      iVoltmeter: 0,
      apparentE,
      apparentR,
      iShort,
      errorSummary,
    };
  }

  // ammeter-box
  const iTrue = trueE / (trueR + rA + rLoad);
  return {
    rLoad,
    iMeasured: iTrue,
    uMeasured: iTrue * rLoad,
    iTrue,
    iVoltmeter: 0,
    apparentE,
    apparentR,
    iShort,
    errorSummary,
  };
}
