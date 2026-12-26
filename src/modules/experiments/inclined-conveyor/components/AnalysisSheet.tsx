import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { getPhaseLabel, sampleConveyorState } from '../physics';
import {
  ConveyorSimulationState,
  ConveyorSummary,
  DEFAULT_MU,
  InclinedConveyorConfig,
} from '../types';

interface AnalysisSheetProps {
  config: InclinedConveyorConfig;
  summary: ConveyorSummary;
  simState: ConveyorSimulationState;
  onDemoPreset: (patch: Partial<InclinedConveyorConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  summary,
  simState,
  onDemoPreset,
  onClose,
}) => {
  const svgW = 268;
  const svgH = 142;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const tMax = Math.max(1.0, summary.totalDuration);

  // Compute clean vertical axis range covering v_belt, v0, and final v
  const endState = useMemo(
    () => sampleConveyorState(config, summary, summary.totalDuration),
    [config, summary]
  );

  const vMin = Math.min(-1.2, Math.floor(Math.min(config.initialVelocity, endState.velocity) - 0.4));
  const vMax = Math.max(config.beltSpeed + 0.6, 2.6);

  const toX = (t: number) => padL + (Math.min(tMax, Math.max(0, t)) / tMax) * plotW;
  const toY = (v: number) =>
    padT + plotH - ((Math.min(vMax, Math.max(vMin, v)) - vMin) / Math.max(0.5, vMax - vMin)) * plotH;

  // Build exact piecewise v(t) polyline and shaded enclosed area between v_belt and v(t) up to current t
  const { fullCurvePath, shadedAreaPath } = useMemo(() => {
    const keyTimes: number[] = [0];
    if (summary.tTurn !== null && summary.tTurn > 0 && summary.tTurn < tMax) {
      keyTimes.push(summary.tTurn);
    }
    if (summary.tSync !== null && summary.tSync > 0 && summary.tSync < tMax) {
      keyTimes.push(summary.tSync);
    }
    keyTimes.push(tMax);

    const curvePts = keyTimes.map((kt) => {
      const st = sampleConveyorState(config, summary, kt);
      return `${toX(kt).toFixed(1)} ${toY(st.velocity).toFixed(1)}`;
    });
    const fullPath = curvePts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt}`).join(' ');

    // Enclosed area up to min(simState.t, tSync ?? tMax)
    const slipEndT =
      summary.tSync !== null ? Math.min(simState.t, summary.tSync) : simState.t;

    let areaPath = '';
    if (slipEndT > 1e-3) {
      const areaTimes: number[] = [0];
      if (summary.tTurn !== null && summary.tTurn > 0 && summary.tTurn < slipEndT) {
        areaTimes.push(summary.tTurn);
      }
      areaTimes.push(slipEndT);

      const beltY = toY(config.beltSpeed).toFixed(1);
      const startX = toX(0).toFixed(1);
      const endX = toX(slipEndT).toFixed(1);

      const lowerPts = [...areaTimes]
        .reverse()
        .map((kt) => {
          const st = sampleConveyorState(config, summary, kt);
          return `L ${toX(kt).toFixed(1)} ${toY(st.velocity).toFixed(1)}`;
        })
        .join(' ');

      areaPath = `M ${startX} ${beltY} L ${endX} ${beltY} ${lowerPts} Z`;
    }

    return { fullCurvePath: fullPath, shadedAreaPath: areaPath };
  }, [config, summary, simState.t, tMax, vMin, vMax]);

  const yZero = toY(0);
  const yBelt = toY(config.beltSpeed);
  const liveX = toX(simState.t);
  const liveY = toY(simState.velocity);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与能量</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {getPhaseLabel(simState.phase)}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Symmetrical Primary Telemetry: v_block vs x_rel (scratch) */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-rose-700">物块速度 v</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {simState.velocity >= 0 ? `+${simState.velocity.toFixed(2)}` : simState.velocity.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            a {simState.acceleration >= 0 ? `+${simState.acceleration.toFixed(2)}` : simState.acceleration.toFixed(2)} m/s²
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-amber-700">划痕长度 x<sub>相对</sub></div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {simState.scratchLenM.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            x<sub>带</sub> {simState.beltTravelM.toFixed(2)}  x<sub>物</sub> {simState.blockDispM.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Live v - t Graph showing enclosed area = x_rel */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>v - t 图像（阴影面积 = x<sub>相对</sub>）</span>
          <span>
            {summary.tSync !== null ? `t共 ${summary.tSync.toFixed(2)} s` : '持续打滑'}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Zero velocity axis */}
          <line
            x1={padL}
            y1={yZero}
            x2={padL + plotW}
            y2={yZero}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.1"
          />
          {/* Vertical time axis */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.1"
          />

          {/* Shaded relative displacement area */}
          {shadedAreaPath && (
            <path d={shadedAreaPath} fill="rgba(245, 158, 11, 0.24)" />
          )}

          {/* Belt speed dashed reference line */}
          <line
            x1={padL}
            y1={yBelt}
            x2={padL + plotW}
            y2={yBelt}
            stroke="#0284c7"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          <text
            x={padL + plotW - 2}
            y={yBelt - 4}
            textAnchor="end"
            fontSize="9"
            fontWeight="600"
            fill="#0284c7"
          >
            v带 {config.beltSpeed.toFixed(1)}
          </text>

          {/* Sync time vertical guide */}
          {summary.tSync !== null && summary.tSync > 0 && (
            <>
              <line
                x1={toX(summary.tSync)}
                y1={yBelt}
                x2={toX(summary.tSync)}
                y2={yZero}
                stroke="#059669"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.7"
              />
              <text
                x={toX(summary.tSync)}
                y={yZero + 11}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="600"
                fill="#059669"
              >
                {summary.tSync.toFixed(1)}s
              </text>
            </>
          )}

          {/* Axis labels */}
          <text x={padL - 5} y={yZero + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {vMax.toFixed(0)}
          </text>
          <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="9" fill="#64748b">
            {vMin.toFixed(0)}
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {tMax.toFixed(1)} s
          </text>

          {/* Block v(t) curve */}
          <path
            d={fullCurvePath}
            fill="none"
            stroke="#be123c"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Live time marker */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2 2"
            opacity="0.3"
          />
          <circle cx={liveX} cy={liveY} r={6.5} fill="#be123c" opacity="0.2" />
          <circle
            cx={liveX}
            cy={liveY}
            r={3.5}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Energy Conservation Breakdown */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/58 px-3.5 py-3 text-[12px] text-slate-700 ring-1 ring-white/80 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-medium text-amber-700">摩擦生热 Q = μmg cosθ x<sub>相对</sub></span>
          <span className="font-semibold text-slate-900">{simState.heatJ.toFixed(2)} J</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">重力势能增量 ΔE<sub>p</sub></span>
          <span className="font-semibold text-slate-900">
            {simState.deltaEpJ >= 0 ? `+${simState.deltaEpJ.toFixed(2)}` : simState.deltaEpJ.toFixed(2)} J
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">动能增量 ΔE<sub>k</sub></span>
          <span className="font-semibold text-slate-900">
            {simState.deltaEkJ >= 0 ? `+${simState.deltaEkJ.toFixed(2)}` : simState.deltaEkJ.toFixed(2)} J
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-slate-900/[0.08] pt-1.5">
          <span className="font-semibold text-slate-900">电机额外做功 W<sub>电机</sub></span>
          <span className="font-semibold text-emerald-700">{simState.motorWorkJ.toFixed(2)} J</span>
        </div>
      </div>

      {/* Quick Classic Scenario Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              angleDeg: 30,
              beltSpeed: 2.0,
              initialVelocity: -1.0,
              mu: DEFAULT_MU,
              massKg: 1.0,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          双向滑行
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              angleDeg: 30,
              beltSpeed: 2.0,
              initialVelocity: 0.0,
              mu: DEFAULT_MU,
              massKg: 1.0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          静止释放
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              angleDeg: 35,
              beltSpeed: 2.0,
              initialVelocity: 0.0,
              mu: 0.45,
              massKg: 1.0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          下滑打滑
        </button>
      </div>
    </div>
  );
};
