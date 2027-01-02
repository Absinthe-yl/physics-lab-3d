import React, { useMemo } from 'react';
import { Trash2, X } from 'lucide-react';
import { sampleBulbIvCurve } from '../physics';
import {
  BulbIvConfig,
  BulbIvTelemetry,
  IvDataPoint,
  RATED_BULB_I,
  RATED_BULB_U,
} from '../types';

interface DataSheetProps {
  config: BulbIvConfig;
  telemetry: BulbIvTelemetry;
  recordedPoints: IvDataPoint[];
  onClearPoints: () => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  recordedPoints,
  onClearPoints,
  onClose,
}) => {
  const maxU = Math.max(4.5, Math.ceil(config.emfV * 2) / 2);
  const maxI = 0.38;

  const curvePts = useMemo(
    () => sampleBulbIvCurve(config.rColdOhm, maxU, 64),
    [config.rColdOhm, maxU]
  );

  const svgW = 324;
  const svgH = 166;
  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const xOf = (uV: number) => padL + (Math.min(uV, maxU) / maxU) * plotW;
  const yOf = (iA: number) => padT + plotH - (Math.min(iA, maxI) / maxI) * plotH;

  const curvePath = useMemo(() => {
    return curvePts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${xOf(pt.uV).toFixed(1)} ${yOf(pt.iA).toFixed(1)}`
      )
      .join(' ');
  }, [curvePts, maxU]);

  const refSlope = RATED_BULB_I / RATED_BULB_U;
  const refEndU = Math.min(maxU, maxI / refSlope);
  const refEndI = refEndU * refSlope;

  const opX = xOf(telemetry.voltageV);
  const opY = yOf(telemetry.currentA);
  const deadZoneW = Math.max(0, xOf(telemetry.limiterMinVoltageV) - padL);
  const isLimiter = config.wiringMode === 'limiter';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[372px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            伏安数据与 I - U 曲线
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {isLimiter ? '限流接法 电流表外接' : '分压接法 电流表外接'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary Readouts */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
          <div className="text-[11px] font-semibold text-amber-700">
            灯丝电阻 R = U / I
          </div>
          <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
            {telemetry.resistanceOhm.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-500">Ω</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            冷态 R冷 = {config.rColdOhm.toFixed(1)} Ω
          </div>
        </div>

        <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
          <div className="text-[11px] font-semibold text-orange-700">
            电功率 P = UI
          </div>
          <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
            {telemetry.powerW.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-500">W</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            灯丝温度约 {Math.round(telemetry.filamentTempC)} °C
          </div>
        </div>
      </div>

      {/* Voltage Range Banner */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[16px] bg-white/60 px-3 py-2 ring-1 ring-white/80 text-[11.5px] tabular-nums">
        <span className="font-medium text-slate-600">可调电压范围</span>
        <span
          className={`font-semibold ${
            isLimiter ? 'text-rose-600' : 'text-emerald-700'
          }`}
        >
          {isLimiter
            ? `${telemetry.limiterMinVoltageV.toFixed(2)} V 至 ${telemetry.maxVoltageV.toFixed(2)} V`
            : `0.00 V 至 ${telemetry.maxVoltageV.toFixed(2)} V`}
        </span>
      </div>

      {/* Full SVG I - U Chart */}
      <div className="mt-3 rounded-[20px] bg-white/72 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-700">非线性 I - U 特性</span>
          <div className="flex items-center gap-2.5 font-medium">
            <span className="text-orange-700">━ 小电珠</span>
            <span className="text-slate-500">╌ 定值电阻</span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label="小电珠 I-U 伏安特性曲线详细图"
        >
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = padT + plotH * (1 - frac);
            const gx = padL + plotW * frac;
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={padL + plotW}
                  y2={gy}
                  stroke="#e2e8f0"
                  strokeDasharray="2 3"
                  strokeWidth={0.9}
                />
                <line
                  x1={gx}
                  y1={padT}
                  x2={gx}
                  y2={padT + plotH}
                  stroke="#e2e8f0"
                  strokeDasharray="2 3"
                  strokeWidth={0.9}
                />
              </g>
            );
          })}

          {isLimiter && deadZoneW > 2 && (
            <g>
              <rect
                x={padL}
                y={padT}
                width={deadZoneW}
                height={plotH}
                fill="rgba(244, 63, 94, 0.13)"
              />
              <line
                x1={padL + deadZoneW}
                y1={padT}
                x2={padL + deadZoneW}
                y2={padT + plotH}
                stroke="#e11d48"
                strokeWidth={1.1}
                strokeDasharray="3 2.5"
              />
            </g>
          )}

          <line
            x1={padL}
            y1={padT + plotH}
            x2={svgW - padR + 4}
            y2={padT + plotH}
            stroke="#64748b"
            strokeWidth={1.2}
          />
          <line
            x1={padL}
            y1={padT - 4}
            x2={padL}
            y2={padT + plotH}
            stroke="#64748b"
            strokeWidth={1.2}
          />

          <text
            x={padL - 4}
            y={padT - 6}
            textAnchor="end"
            fontSize={9.5}
            fontWeight={600}
            fill="#475569"
          >
            I / A
          </text>
          <text
            x={svgW - padR + 2}
            y={svgH - 4}
            textAnchor="end"
            fontSize={9.5}
            fontWeight={600}
            fill="#475569"
          >
            U / V
          </text>

          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize={9} fill="#64748b">
            {maxI.toFixed(2)}
          </text>
          <text
            x={padL - 5}
            y={padT + plotH * 0.5 + 3}
            textAnchor="end"
            fontSize={9}
            fill="#64748b"
          >
            {(maxI * 0.5).toFixed(2)}
          </text>
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize={9} fill="#64748b">
            0
          </text>

          <text
            x={padL + plotW * 0.5}
            y={padT + plotH + 12}
            textAnchor="middle"
            fontSize={9}
            fill="#64748b"
          >
            {(maxU * 0.5).toFixed(1)}
          </text>
          <text
            x={padL + plotW}
            y={padT + plotH + 12}
            textAnchor="middle"
            fontSize={9}
            fill="#64748b"
          >
            {maxU.toFixed(1)}
          </text>

          <line
            x1={xOf(0)}
            y1={yOf(0)}
            x2={xOf(refEndU)}
            y2={yOf(refEndI)}
            stroke="#64748b"
            strokeWidth={1.5}
            strokeDasharray="5 3.5"
          />

          <path
            d={curvePath}
            fill="none"
            stroke="#ea580c"
            strokeWidth={2.4}
            strokeLinecap="round"
          />

          {telemetry.voltageV > 0.05 && (
            <line
              x1={xOf(0)}
              y1={yOf(0)}
              x2={opX}
              y2={opY}
              stroke="#2563eb"
              strokeWidth={1.5}
              strokeOpacity={0.8}
            />
          )}

          {recordedPoints.map((pt, idx) => (
            <circle
              key={idx}
              cx={xOf(pt.uV)}
              cy={yOf(pt.iA)}
              r={3}
              fill="#ffffff"
              stroke="#dc2626"
              strokeWidth={1.5}
            />
          ))}

          <circle
            cx={opX}
            cy={opY}
            r={4.6}
            fill="#ea580c"
            stroke="#ffffff"
            strokeWidth={1.6}
          />
        </svg>
      </div>

      {/* Recorded Sweep Data Table */}
      {recordedPoints.length > 0 && (
        <div className="mt-3 rounded-[18px] bg-white/65 p-3 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-slate-700">
              描点记录 ({recordedPoints.length} 组)
            </span>
            <button
              type="button"
              onClick={onClearPoints}
              className="flex items-center gap-1 rounded-full bg-slate-900/[0.06] px-2.5 py-0.5 text-[10.5px] font-medium text-slate-600 transition hover:bg-slate-900/[0.12] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              清空
            </button>
          </div>
          <div className="max-h-[120px] overflow-y-auto text-[11px] tabular-nums">
            <div className="grid grid-cols-3 border-b border-slate-900/[0.08] pb-1 font-semibold text-slate-500">
              <span>U / V</span>
              <span>I / A</span>
              <span>R / Ω</span>
            </div>
            {recordedPoints.map((pt, idx) => (
              <div
                key={idx}
                className="grid grid-cols-3 border-b border-slate-900/[0.05] py-1 text-slate-700 last:border-0"
              >
                <span>{pt.uV.toFixed(2)}</span>
                <span>{pt.iA.toFixed(3)}</span>
                <span>{pt.rOhm.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
