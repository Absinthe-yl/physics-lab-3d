import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { computeArrivalTime } from '../physics';
import { IsochronousConfig, IsochronousTelemetry } from '../types';

interface DataSheetProps {
  config: IsochronousConfig;
  telemetry: IsochronousTelemetry;
  onDemoPreset: (patch: Partial<IsochronousConfig>) => void;
  onClose: () => void;
}

const TRACK_TEXT_COLORS = ['text-rose-700', 'text-blue-700', 'text-amber-700'] as const;
const TRACK_SVG_COLORS = ['#e11d48', '#2563eb', '#d97706'] as const;

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isCircle = config.mode === 'circle';
  const minArrival = Math.min(...telemetry.tracks.map((t) => t.arrivalTimeS));

  // SVG chart dimensions for live t - theta curve
  const svgW = 264;
  const svgH = 140;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const degMin = 10;
  const degMax = 80;

  const tMax = useMemo(() => {
    if (isCircle) {
      return Math.max(1.2, Math.ceil((telemetry.referenceTimeS * 1.65) * 10) / 10);
    }
    const edgeT = computeArrivalTime(
      'same-base',
      18,
      config.radiusM,
      config.baseM,
      config.gravity
    );
    return Math.max(1.4, Math.ceil((edgeT * 1.15) * 10) / 10);
  }, [isCircle, telemetry.referenceTimeS, config.radiusM, config.baseM, config.gravity]);

  const toX = (deg: number) =>
    padL + ((Math.max(degMin, Math.min(degMax, deg)) - degMin) / (degMax - degMin)) * plotW;
  const toY = (tVal: number) =>
    padT + plotH - (Math.min(tMax, Math.max(0, tVal)) / tMax) * plotH;

  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const steps = 70;
    for (let i = 0; i <= steps; i++) {
      const deg = degMin + (i / steps) * (degMax - degMin);
      const tVal = computeArrivalTime(
        config.mode,
        deg,
        config.radiusM,
        config.baseM,
        config.gravity
      );
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(deg).toFixed(1)} ${toY(tVal).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [config.mode, config.radiusM, config.baseM, config.gravity, tMax]);

  const x45 = toX(45);
  const yRef = toY(telemetry.referenceTimeS);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isCircle ? '等时圆' : '同底斜面'}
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

      {/* Primary Hero Metric Card */}
      <div className="mb-3.5 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              {isCircle ? '三轨同时到达时间' : '最短到达时间 (θ = 45°)'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.referenceTimeS.toFixed(3)}
              </span>
              <span className="text-[12px] font-medium text-slate-400">s</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-500">当前时刻</div>
            <div className="mt-1 text-[16px] font-semibold text-slate-800">
              {telemetry.timeS.toFixed(2)} s
            </div>
          </div>
        </div>

        {/* 3-Track Arrival Comparison Table */}
        <div className="mt-3 divide-y divide-slate-900/[0.06] border-t border-slate-900/[0.08] pt-1.5">
          {telemetry.tracks.map((trk, idx) => {
            const isFastest = Math.abs(trk.arrivalTimeS - minArrival) < 0.0015;
            return (
              <div
                key={trk.id}
                className="flex items-center justify-between py-1.5 text-[12px]"
              >
                <div className="flex items-center gap-2">
                  <span className={`font-semibold ${TRACK_TEXT_COLORS[idx]}`}>
                    {trk.label}
                  </span>
                  <span className="text-slate-600">{trk.angleDeg.toFixed(1)}°</span>
                  <span className="text-[11px] text-slate-400">
                    L {trk.lengthM.toFixed(2)} m
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    a {trk.accelMs2.toFixed(1)} m/s²
                  </span>
                  <span
                    className={`font-semibold ${
                      isFastest ? 'text-emerald-700' : 'text-slate-800'
                    }`}
                  >
                    {trk.arrivalTimeS.toFixed(3)} s
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live t - theta SVG Curve */}
      <div className="mb-3.5 rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>下落时间 t 随角度 θ 变化</span>
          <span className="font-medium text-slate-700">
            {isCircle ? 't = √(4R / g)' : 't = √(4d / (g sin2θ))'}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const gy = padT + (1 - f) * plotH;
            return (
              <line
                key={f}
                x1={padL}
                y1={gy}
                x2={padL + plotW}
                y2={gy}
                stroke="rgba(15,23,42,0.06)"
                strokeWidth="1"
              />
            );
          })}

          {/* Axes */}
          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          {/* Axis Labels */}
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {tMax.toFixed(1)} s
          </text>
          <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
            10°
          </text>
          <text x={x45} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#059669" fontWeight="600">
            45°
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            80°
          </text>

          {/* Reference 45° vertical dashed line in same-base mode */}
          {!isCircle && (
            <line
              x1={x45}
              y1={padT}
              x2={x45}
              y2={padT + plotH}
              stroke="#059669"
              strokeWidth="1"
              strokeDasharray="2.5 2.5"
              opacity="0.55"
            />
          )}

          {/* Reference horizontal line */}
          <line
            x1={padL}
            y1={yRef}
            x2={padL + plotW}
            y2={yRef}
            stroke="#059669"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
            opacity="0.35"
          />

          {/* Theoretical t(theta) curve */}
          <path
            d={curvePath}
            fill="none"
            stroke="#059669"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Live 3-track markers */}
          {telemetry.tracks.map((trk, idx) => {
            const cx = toX(trk.angleDeg);
            const cy = toY(trk.arrivalTimeS);
            return (
              <g key={trk.id}>
                {idx === 1 && (
                  <circle cx={cx} cy={cy} r={7.5} fill={TRACK_SVG_COLORS[idx]} opacity="0.2" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={idx === 1 ? 4.2 : 3.5}
                  fill={TRACK_SVG_COLORS[idx]}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Concise Core Law Summary */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        {isCircle ? (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">弦长与加速度</span>
              <span className="font-medium text-emerald-700">L = 2R cosθ   a = g cosθ</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">cosθ 消去 与倾角无关</span>
              <span className="font-semibold text-slate-900">
                t = √(2L / a) = √(4R / g)
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">斜长与加速度</span>
              <span className="font-medium text-emerald-700">L = d / cosθ   a = g sinθ</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">θ = 45° 时 sin2θ 取极大值</span>
              <span className="font-semibold text-slate-900">
                t<sub>min</sub> = √(4d / g)
              </span>
            </div>
          </>
        )}
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onDemoPreset({ middleAngleDeg: 45 })}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          30° 45° 60°
        </button>
        <button
          type="button"
          onClick={() => onDemoPreset({ middleAngleDeg: 20 })}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          小角 20°
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              mode: isCircle ? 'same-base' : 'circle',
              middleAngleDeg: 45,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          {isCircle ? '同底对比' : '返回等时圆'}
        </button>
      </div>
    </div>
  );
};
