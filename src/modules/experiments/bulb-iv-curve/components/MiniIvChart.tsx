import React, { useMemo } from 'react';
import { sampleBulbIvCurve } from '../physics';
import {
  BulbIvConfig,
  BulbIvTelemetry,
  IvDataPoint,
  RATED_BULB_I,
  RATED_BULB_U,
} from '../types';

interface MiniIvChartProps {
  config: BulbIvConfig;
  telemetry: BulbIvTelemetry;
  recordedPoints: IvDataPoint[];
  inline?: boolean;
}

export const MiniIvChart: React.FC<MiniIvChartProps> = ({
  config,
  telemetry,
  recordedPoints,
  inline = false,
}) => {
  const maxU = Math.max(4.5, Math.ceil(config.emfV * 2) / 2);
  const maxI = 0.38;

  const curvePts = useMemo(
    () => sampleBulbIvCurve(config.rColdOhm, maxU, 56),
    [config.rColdOhm, maxU]
  );

  const svgW = 228;
  const svgH = 148;
  const padL = 32;
  const padR = 12;
  const padT = 14;
  const padB = 22;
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

  // Dashed linear ohmic resistor reference line passing through rated (3.8 V, 0.30 A)
  const refSlope = RATED_BULB_I / RATED_BULB_U;
  const refEndU = Math.min(maxU, maxI / refSlope);
  const refEndI = refEndU * refSlope;

  const opX = xOf(telemetry.voltageV);
  const opY = yOf(telemetry.currentA);
  const originX = xOf(0);
  const originY = yOf(0);
  const deadZoneW = Math.max(0, xOf(telemetry.limiterMinVoltageV) - padL);
  const isLimiter = config.wiringMode === 'limiter';

  return (
    <div
      className={
        inline
          ? 'liquid-glass pointer-events-auto hidden sm:block w-[232px] rounded-[22px] p-3 text-slate-900'
          : 'liquid-glass hidden sm:block fixed left-6 top-[72px] z-20 w-[256px] rounded-[22px] p-3.5 text-slate-900'
      }
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[12px] font-semibold tracking-tight text-slate-800">
          伏安特性曲线 I - U
        </span>
        <span className="text-[10.5px] font-semibold text-amber-700 tabular-nums">
          斜率 1 / R
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="小电珠 I-U 伏安特性曲线实时图"
      >
        {/* Grid */}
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
                stroke="#cbd5e1"
                strokeOpacity={0.55}
                strokeDasharray="2 3"
                strokeWidth={0.8}
              />
              <line
                x1={gx}
                y1={padT}
                x2={gx}
                y2={padT + plotH}
                stroke="#cbd5e1"
                strokeOpacity={0.55}
                strokeDasharray="2 3"
                strokeWidth={0.8}
              />
            </g>
          );
        })}

        {/* Unreachable dead zone in 限流接法 */}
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
            <text
              x={padL + deadZoneW * 0.5}
              y={padT + 14}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={600}
              fill="#be123c"
            >
              限流盲区
            </text>
            <text
              x={padL + deadZoneW * 0.5}
              y={padT + 25}
              textAnchor="middle"
              fontSize={8}
              fill="#be123c"
            >
              U &lt; {telemetry.limiterMinVoltageV.toFixed(2)} V
            </text>
          </g>
        )}

        {/* Axes */}
        <line
          x1={padL}
          y1={padT + plotH}
          x2={padL + plotW + 4}
          y2={padT + plotH}
          stroke="#475569"
          strokeWidth={1.2}
        />
        <line
          x1={padL}
          y1={padT - 4}
          x2={padL}
          y2={padT + plotH}
          stroke="#475569"
          strokeWidth={1.2}
        />

        {/* Axis labels */}
        <text
          x={padL - 4}
          y={padT - 5}
          textAnchor="end"
          fontSize={8.5}
          fontWeight={600}
          fill="#475569"
        >
          I / A
        </text>
        <text
          x={padL + plotW + 2}
          y={svgH - 3}
          textAnchor="end"
          fontSize={8.5}
          fontWeight={600}
          fill="#475569"
        >
          U / V
        </text>

        {/* Ticks */}
        <text x={padL - 4} y={padT + 3} textAnchor="end" fontSize={8} fill="#64748b">
          {maxI.toFixed(2)}
        </text>
        <text
          x={padL - 4}
          y={padT + plotH * 0.5 + 3}
          textAnchor="end"
          fontSize={8}
          fill="#64748b"
        >
          {(maxI * 0.5).toFixed(2)}
        </text>
        <text x={padL - 4} y={padT + plotH + 3} textAnchor="end" fontSize={8} fill="#64748b">
          0
        </text>
        <text
          x={padL + plotW * 0.5}
          y={padT + plotH + 11}
          textAnchor="middle"
          fontSize={8}
          fill="#64748b"
        >
          {(maxU * 0.5).toFixed(1)}
        </text>
        <text
          x={padL + plotW}
          y={padT + plotH + 11}
          textAnchor="middle"
          fontSize={8}
          fill="#64748b"
        >
          {maxU.toFixed(1)}
        </text>

        {/* Dashed linear fixed resistor reference line */}
        <line
          x1={originX}
          y1={originY}
          x2={xOf(refEndU)}
          y2={yOf(refEndI)}
          stroke="#64748b"
          strokeWidth={1.3}
          strokeDasharray="4 3"
        />

        {/* Nonlinear tungsten filament I - U curve */}
        <path
          d={curvePath}
          fill="none"
          stroke="#ea580c"
          strokeWidth={2.2}
          strokeLinecap="round"
        />

        {/* Secant line from origin to operating point (slope = 1 / R) */}
        {telemetry.voltageV > 0.05 && (
          <line
            x1={originX}
            y1={originY}
            x2={opX}
            y2={opY}
            stroke="#2563eb"
            strokeWidth={1.35}
            strokeOpacity={0.8}
          />
        )}

        {/* Recorded sweep data dots */}
        {recordedPoints.map((pt, i) => (
          <circle
            key={i}
            cx={xOf(pt.uV)}
            cy={yOf(pt.iA)}
            r={2.5}
            fill="#ffffff"
            stroke="#dc2626"
            strokeWidth={1.4}
          />
        ))}

        {/* Live operating point */}
        <circle
          cx={opX}
          cy={opY}
          r={4.2}
          fill="#ea580c"
          stroke="#ffffff"
          strokeWidth={1.6}
        />
      </svg>

      {/* Compact legend + live numeric strip */}
      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
        <span className="text-orange-700 font-medium">━ 灯丝曲线</span>
        <span>╌ 定值电阻</span>
        <span className="text-blue-700 font-medium">╱ 割线 1/R</span>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1 border-t border-slate-900/[0.08] pt-2 text-center tabular-nums">
        <div>
          <div className="text-[9.5px] text-slate-500">电压 U</div>
          <div className="text-[12px] font-bold text-blue-700">
            {telemetry.voltageV.toFixed(2)} V
          </div>
        </div>
        <div>
          <div className="text-[9.5px] text-slate-500">电流 I</div>
          <div className="text-[12px] font-bold text-rose-600">
            {telemetry.currentA.toFixed(3)} A
          </div>
        </div>
        <div>
          <div className="text-[9.5px] text-slate-500">电阻 R</div>
          <div className="text-[12px] font-bold text-amber-700">
            {telemetry.resistanceOhm.toFixed(1)} Ω
          </div>
        </div>
      </div>
    </div>
  );
};
