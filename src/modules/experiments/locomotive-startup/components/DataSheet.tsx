import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { LocomotiveConfig, LocomotiveSolution, LocomotiveTelemetry } from '../types';

interface DataSheetProps {
  config: LocomotiveConfig;
  solution: LocomotiveSolution;
  telemetry: LocomotiveTelemetry;
  onSeek: (t: number) => void;
  onClose: () => void;
}

type LowerChartMode = 'power' | 'force';

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  solution,
  telemetry,
  onSeek,
  onClose,
}) => {
  const [lowerMode, setLowerMode] = useState<LowerChartMode>('power');
  const isConstAccel = config.mode === 'const-accel';

  const svgW = 280;
  const svgH = 112;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 20;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const tMax = Math.max(solution.duration, 1);
  const vAxisMax = Math.max(10, Math.ceil((solution.vm * 1.15) / 5) * 5);
  const pAxisMaxKw = Math.max(40, Math.ceil((config.ratedPowerKw * 1.18) / 10) * 10);
  // Keep F-t scale readable: in const-power mode cap visual y-axis reasonably so F -> f is clear
  const fAxisMaxKn = useMemo(() => {
    const refKn = isConstAccel
      ? (solution.f1 / 1000) * 1.25
      : Math.min(solution.maxForceN / 1000, Math.max((config.resistanceN / 1000) * 4.5, 16));
    return Math.max(4, Math.ceil(refKn / 2) * 2);
  }, [isConstAccel, solution.f1, solution.maxForceN, config.resistanceN]);

  const toX = (t: number) => padL + (Math.max(0, Math.min(tMax, t)) / tMax) * plotW;
  const toYv = (v: number) => padT + plotH - (Math.min(vAxisMax, Math.max(0, v)) / vAxisMax) * plotH;
  const toYp = (pKw: number) =>
    padT + plotH - (Math.min(pAxisMaxKw, Math.max(0, pKw)) / pAxisMaxKw) * plotH;
  const toYf = (fKn: number) =>
    padT + plotH - (Math.min(fAxisMaxKn, Math.max(0, fKn)) / fAxisMaxKn) * plotH;

  // Subsample solution to ~110 crisp SVG points
  const { vtPath, ptPath, ftPath } = useMemo(() => {
    const samples = solution.samples;
    if (samples.length === 0) return { vtPath: '', ptPath: '', ftPath: '' };
    const stride = Math.max(1, Math.floor(samples.length / 110));
    const vPts: string[] = [];
    const pPts: string[] = [];
    const fPts: string[] = [];

    for (let i = 0; i < samples.length; i += stride) {
      const s = samples[i];
      const cmd = i === 0 ? 'M' : 'L';
      const x = toX(s.t).toFixed(1);
      vPts.push(`${cmd} ${x} ${toYv(s.v).toFixed(1)}`);
      pPts.push(`${cmd} ${x} ${toYp(s.P / 1000).toFixed(1)}`);
      fPts.push(`${cmd} ${x} ${toYf(s.F / 1000).toFixed(1)}`);
    }
    const last = samples[samples.length - 1];
    const lastX = toX(last.t).toFixed(1);
    vPts.push(`L ${lastX} ${toYv(last.v).toFixed(1)}`);
    pPts.push(`L ${lastX} ${toYp(last.P / 1000).toFixed(1)}`);
    fPts.push(`L ${lastX} ${toYf(last.F / 1000).toFixed(1)}`);

    return {
      vtPath: vPts.join(' '),
      ptPath: pPts.join(' '),
      ftPath: fPts.join(' '),
    };
  }, [solution, tMax, vAxisMax, pAxisMaxKw, fAxisMaxKn]);

  const liveX = toX(telemetry.t);
  const liveYv = toYv(telemetry.v);
  const liveYLower =
    lowerMode === 'power' ? toYp(telemetry.pKw) : toYf(telemetry.F / 1000);

  const t1X = toX(solution.t1);
  const v1Y = toYv(solution.v1);
  const vmY = toYv(solution.vm);
  const pRatedY = toYp(config.ratedPowerKw);
  const fResY = toYf(config.resistanceN / 1000);
  const f1Y = toYf(solution.f1 / 1000);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    onSeek(ratio * tMax);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold tracking-tight">实时数据与图像</span>
          <span className="rounded-full bg-slate-900/[0.06] px-2 py-0.5 text-[10.5px] font-semibold text-slate-700">
            {telemetry.stageLabel}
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

      {/* Symmetrical Live Telemetry Card: v vs P and F vs a */}
      <div className="mb-3 space-y-2 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.92)] tabular-nums">
        {/* Row 1: Speed v vs Power P */}
        <div className="grid grid-cols-2 items-start divide-x divide-slate-900/[0.08]">
          <div className="pr-3">
            <div className="text-[11px] font-semibold text-blue-700">瞬时速度 v</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.v.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">m/s</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">
              v<sub>m</sub> {telemetry.vm.toFixed(1)} m/s
            </div>
          </div>

          <div className="pl-3 text-right">
            <div className="text-[11px] font-semibold text-amber-700">输出功率 P</div>
            <div className="mt-1 flex items-baseline justify-end gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.pKw.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">kW</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">
              P<sub>额</sub> {config.ratedPowerKw} kW
            </div>
          </div>
        </div>

        <div className="h-px w-full bg-slate-900/[0.07]" />

        {/* Row 2: Traction F vs Acceleration a */}
        <div className="grid grid-cols-2 items-start divide-x divide-slate-900/[0.08]">
          <div className="pr-3">
            <div className="text-[11px] font-semibold text-rose-700">牵引力 F<sub>牵</sub></div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[19px] font-semibold leading-none tracking-tight text-slate-900">
                {(telemetry.F / 1000).toFixed(2)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">kN</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">
              阻力 f {(config.resistanceN / 1000).toFixed(1)} kN
            </div>
          </div>

          <div className="pl-3 text-right">
            <div className="text-[11px] font-semibold text-emerald-700">加速度 a</div>
            <div className="mt-1 flex items-baseline justify-end gap-1">
              <span className="text-[19px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.a.toFixed(2)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">m/s²</span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500">
              位移 x {telemetry.x.toFixed(0)} m
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Stacked SVG Curves */}
      <div className="mb-3 space-y-2.5 rounded-[20px] bg-white/58 p-3 ring-1 ring-white/80">
        {/* Top Graph: v - t */}
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">v - t 速度图像</span>
            <span>v<sub>m</sub> = P<sub>额</sub> / f = {solution.vm.toFixed(1)} m/s</span>
          </div>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            onClick={handleSvgClick}
            className="w-full cursor-pointer overflow-visible"
          >
            {/* Asymptote v_m */}
            <line
              x1={padL}
              y1={vmY}
              x2={padL + plotW}
              y2={vmY}
              stroke="#2563eb"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.55"
            />
            <text x={padL + plotW} y={vmY - 3} textAnchor="end" fontSize="8.5" fill="#1d4ed8" fontWeight="600">
              vₘ {solution.vm.toFixed(0)}
            </text>

            {/* Axes */}
            <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />

            <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#64748b">0</text>
            <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#64748b">{vAxisMax}</text>
            <text x={padL + plotW} y={padT + plotH + 13} textAnchor="end" fontSize="8.5" fill="#64748b">
              {tMax.toFixed(0)} s
            </text>

            {/* Stage 1 corner marker (t1, v1) in const-accel mode */}
            {isConstAccel && (
              <>
                <line
                  x1={t1X}
                  y1={v1Y}
                  x2={t1X}
                  y2={padT + plotH}
                  stroke="#be123c"
                  strokeWidth="1"
                  strokeDasharray="2.5 2.5"
                  opacity="0.65"
                />
                <line
                  x1={padL}
                  y1={v1Y}
                  x2={t1X}
                  y2={v1Y}
                  stroke="#be123c"
                  strokeWidth="1"
                  strokeDasharray="2.5 2.5"
                  opacity="0.5"
                />
                <circle cx={t1X} cy={v1Y} r={2.8} fill="#be123c" />
                <text x={t1X} y={padT + plotH + 13} textAnchor="middle" fontSize="8.5" fill="#be123c" fontWeight="600">
                  t₁ {solution.t1.toFixed(1)}s
                </text>
                <text x={padL - 5} y={v1Y + 3} textAnchor="end" fontSize="8.5" fill="#be123c" fontWeight="600">
                  v₁
                </text>
              </>
            )}

            {/* v-t curve */}
            <path d={vtPath} fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />

            {/* Live playhead */}
            <line
              x1={liveX}
              y1={padT}
              x2={liveX}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth="1"
              strokeDasharray="2 2"
              opacity="0.4"
            />
            <circle cx={liveX} cy={liveYv} r={6.5} fill="#2563eb" opacity="0.2" />
            <circle cx={liveX} cy={liveYv} r={3.5} fill="#2563eb" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
        </div>

        <div className="h-px w-full bg-slate-900/[0.07]" />

        {/* Bottom Graph: P - t / F - t toggleable */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700">
              {lowerMode === 'power' ? 'P - t 功率图像' : 'F - t 牵引力图像'}
            </span>
            <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setLowerMode('power')}
                className={`rounded-full px-2 py-0.5 transition cursor-pointer ${
                  lowerMode === 'power'
                    ? 'bg-white text-amber-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                P - t
              </button>
              <button
                type="button"
                onClick={() => setLowerMode('force')}
                className={`rounded-full px-2 py-0.5 transition cursor-pointer ${
                  lowerMode === 'force'
                    ? 'bg-white text-rose-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                F - t
              </button>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            onClick={handleSvgClick}
            className="w-full cursor-pointer overflow-visible"
          >
            {/* Reference horizontal line */}
            {lowerMode === 'power' ? (
              <>
                <line
                  x1={padL}
                  y1={pRatedY}
                  x2={padL + plotW}
                  y2={pRatedY}
                  stroke="#d97706"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />
                <text x={padL + plotW} y={pRatedY - 3} textAnchor="end" fontSize="8.5" fill="#b45309" fontWeight="600">
                  P额 {config.ratedPowerKw} kW
                </text>
              </>
            ) : (
              <>
                <line
                  x1={padL}
                  y1={fResY}
                  x2={padL + plotW}
                  y2={fResY}
                  stroke="#475569"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />
                <text x={padL + plotW} y={fResY - 3} textAnchor="end" fontSize="8.5" fill="#475569" fontWeight="600">
                  f {(config.resistanceN / 1000).toFixed(1)} kN
                </text>
              </>
            )}

            {/* Axes */}
            <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />

            <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#64748b">0</text>
            <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#64748b">
              {lowerMode === 'power' ? `${pAxisMaxKw}` : `${fAxisMaxKn}`}
            </text>
            <text x={padL + plotW} y={padT + plotH + 13} textAnchor="end" fontSize="8.5" fill="#64748b">
              {tMax.toFixed(0)} s
            </text>

            {/* Stage 1 boundary marker t1 */}
            {isConstAccel && (
              <>
                <line
                  x1={t1X}
                  y1={lowerMode === 'power' ? pRatedY : f1Y}
                  x2={t1X}
                  y2={padT + plotH}
                  stroke="#be123c"
                  strokeWidth="1"
                  strokeDasharray="2.5 2.5"
                  opacity="0.6"
                />
                <circle
                  cx={t1X}
                  cy={lowerMode === 'power' ? pRatedY : f1Y}
                  r={2.8}
                  fill="#be123c"
                />
                <text x={t1X} y={padT + plotH + 13} textAnchor="middle" fontSize="8.5" fill="#be123c" fontWeight="600">
                  t₁
                </text>
              </>
            )}

            {/* Curve */}
            <path
              d={lowerMode === 'power' ? ptPath : ftPath}
              fill="none"
              stroke={lowerMode === 'power' ? '#d97706' : '#e11d48'}
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Live playhead */}
            <line
              x1={liveX}
              y1={padT}
              x2={liveX}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth="1"
              strokeDasharray="2 2"
              opacity="0.4"
            />
            <circle
              cx={liveX}
              cy={liveYLower}
              r={6.5}
              fill={lowerMode === 'power' ? '#d97706' : '#e11d48'}
              opacity="0.2"
            />
            <circle
              cx={liveX}
              cy={liveYLower}
              r={3.5}
              fill={lowerMode === 'power' ? '#d97706' : '#e11d48'}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </div>

      {/* Concise Core Law Summary */}
      <div className="space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">最大速度</span>
          <span className="font-medium text-blue-700">
            v<sub>m</sub> = P<sub>额</sub> / f = {solution.vm.toFixed(1)} m/s
          </span>
        </div>
        {isConstAccel ? (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">匀加速终点</span>
            <span className="font-semibold text-slate-900">
              v₁ = {solution.v1.toFixed(1)} m/s   t₁ = {solution.t1.toFixed(1)} s
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">动力学方程</span>
            <span className="font-semibold text-slate-900">
              a = (P<sub>额</sub> / v - f) / m
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
