import React, { useMemo } from 'react';
import { Trash2, X } from 'lucide-react';
import { computeMeasuredG, fitLinearT2L } from '../physics';
import {
  PendulumDataPoint,
  SimplePendulumConfig,
  SimplePendulumTelemetry,
} from '../types';

interface DataSheetProps {
  config: SimplePendulumConfig;
  telemetry: SimplePendulumTelemetry;
  dataPoints: PendulumDataPoint[];
  onToggleOmitRadius: (omit: boolean) => void;
  onRecordPoint: () => void;
  onClearPoints: () => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  dataPoints,
  onToggleOmitRadius,
  onRecordPoint,
  onClearPoints,
  onClose,
}) => {
  const omitR = config.omitRadiusError;
  const activeT = telemetry.measuredPeriodS ?? telemetry.theoreticalPeriodS;
  const activeT2 = activeT * activeT;
  const usedLength = omitR ? config.stringLengthM : telemetry.effectiveLengthM;
  const formulaG = computeMeasuredG(usedLength, activeT);

  const fit = useMemo(
    () => fitLinearT2L(dataPoints, omitR),
    [dataPoints, omitR]
  );

  const theorySlope = (4 * Math.PI * Math.PI) / config.gravity;
  const displaySlope = fit ? fit.slope : theorySlope;
  const displaySlopeG = fit ? fit.fittedG : config.gravity;

  // Interactive T² - l (or T² - L) SVG plot geometry
  // Horizontal axis spans [-0.12, 1.12] m so x = 0 and negative x-intercept (-R) are clearly visible
  const svgW = 286;
  const svgH = 166;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const xMin = -0.12;
  const xMax = 1.12;
  const yMax = 4.6;

  const toX = (xVal: number) =>
    padL + ((xVal - xMin) / (xMax - xMin)) * plotW;
  const toY = (yVal: number) =>
    padT + plotH - (Math.max(0, Math.min(yMax, yVal)) / yMax) * plotH;

  const zeroX = toX(0);
  const negRX = toX(-config.bobRadiusM);

  // Ideal line passing through origin: T² = k * L
  const idealEndL = Math.min(xMax, yMax / theorySlope);
  // Shifted line when plotting T² vs wire length l only: T² = k * (l + R), x-intercept = -R
  const shiftedEndL = Math.min(xMax, yMax / theorySlope - config.bobRadiusM);

  const liveXVal = omitR ? config.stringLengthM : telemetry.effectiveLengthM;
  const liveX = toX(liveXVal);
  const liveY = toY(activeT2);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">实验数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {telemetry.isMeasuring ? `已计 ${telemetry.cycleCount} 周期` : '最低点计时'}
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

      {/* Primary Period & Stopwatch Readout */}
      <div className="mb-3.5 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500">周期 T</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {activeT.toFixed(3)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">s</span>
            </div>
          </div>

          <div className="border-x border-slate-900/[0.08] px-2">
            <div className="text-[11px] font-medium text-slate-500">T²</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {activeT2.toFixed(3)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">s²</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-blue-700">公式法 g</div>
            <div className="mt-1 flex items-baseline justify-end gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {formulaG.toFixed(2)}
              </span>
              <span className="text-[10px] font-medium text-slate-400">m/s²</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.07] pt-2 text-[11.5px] text-slate-600">
          <span>
            秒表 {telemetry.liveStopwatchS.toFixed(2)} s   周期数 N = {telemetry.cycleCount}
          </span>
          <span className="font-medium text-slate-700">
            {omitR
              ? `l = ${config.stringLengthM.toFixed(2)} m`
              : `L = ${telemetry.effectiveLengthM.toFixed(3)} m`}
          </span>
        </div>
      </div>

      {/* Interactive T² - l Linear Plot */}
      <div className="mb-3.5 rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
          <span className="font-semibold text-slate-800">
            {omitR ? 'T² - l 图像（仅计摆线长）' : 'T² - L 图像（L = l + R）'}
          </span>
          <span>k = {displaySlope.toFixed(2)} s²/m</span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal grid lines */}
          {[1, 2, 3, 4].map((yVal) => {
            const gy = toY(yVal);
            return (
              <g key={yVal}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={padL + plotW}
                  y2={gy}
                  stroke="rgba(15,23,42,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 5}
                  y={gy + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                >
                  {yVal}
                </text>
              </g>
            );
          })}

          {/* Vertical grid lines */}
          {[0.2, 0.4, 0.6, 0.8, 1.0].map((xVal) => {
            const gx = toX(xVal);
            return (
              <g key={xVal}>
                <line
                  x1={gx}
                  y1={padT}
                  x2={gx}
                  y2={padT + plotH}
                  stroke="rgba(15,23,42,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={gx}
                  y={padT + plotH + 13}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#64748b"
                >
                  {xVal.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* X-axis (T² = 0) */}
          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.32)"
            strokeWidth="1.2"
          />

          {/* Y-axis at x = 0 */}
          <line
            x1={zeroX}
            y1={padT}
            x2={zeroX}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.42)"
            strokeWidth="1.25"
          />
          <text
            x={zeroX}
            y={padT + plotH + 13}
            textAnchor="middle"
            fontSize="9"
            fontWeight="600"
            fill="#334155"
          >
            0
          </text>
          <text x={zeroX + 5} y={padT + 6} fontSize="9" fill="#475569">
            T² / s²
          </text>
          <text
            x={padL + plotW}
            y={padT + plotH - 5}
            textAnchor="end"
            fontSize="9"
            fill="#475569"
          >
            {omitR ? 'l / m' : 'L / m'}
          </text>

          {/* Reference ideal line through origin (dashed when omitR is active to show pure leftward shift) */}
          <line
            x1={zeroX}
            y1={toY(0)}
            x2={toX(idealEndL)}
            y2={toY(theorySlope * idealEndL)}
            stroke={omitR ? '#94a3b8' : '#2563eb'}
            strokeWidth={omitR ? '1.3' : '1.9'}
            strokeDasharray={omitR ? '3 3' : undefined}
            strokeLinecap="round"
          />

          {/* Shifted line when omitting R: T² = k(l + R), x-intercept at -R, identical slope k */}
          {omitR && (
            <>
              <line
                x1={negRX}
                y1={toY(0)}
                x2={toX(shiftedEndL)}
                y2={toY(theorySlope * (shiftedEndL + config.bobRadiusM))}
                stroke="#be123c"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Negative x-intercept marker at -R */}
              <circle
                cx={negRX}
                cy={toY(0)}
                r={3.2}
                fill="#be123c"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              <text
                x={negRX - 4}
                y={toY(0) + 13}
                textAnchor="end"
                fontSize="9"
                fontWeight="700"
                fill="#be123c"
              >
                -R
              </text>
            </>
          )}

          {/* Recorded experimental points */}
          {dataPoints.map((pt) => {
            const px = toX(omitR ? pt.stringLengthM : pt.effectiveLengthM);
            const py = toY(pt.periodSqS2);
            return (
              <circle
                key={pt.id}
                cx={px}
                cy={py}
                r={3.5}
                fill={omitR ? '#be123c' : '#0f172a'}
                stroke="#ffffff"
                strokeWidth="1.4"
              />
            );
          })}

          {/* Live operating point */}
          <circle
            cx={liveX}
            cy={liveY}
            r={6.5}
            fill={omitR ? '#be123c' : '#2563eb'}
            opacity="0.18"
          />
          <circle
            cx={liveX}
            cy={liveY}
            r={3.6}
            fill={omitR ? '#be123c' : '#2563eb'}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* High-School Exam Error-Analysis Toggle: 漏测小球半径 R */}
      <div className="mb-3.5 rounded-[18px] bg-white/60 px-3.5 py-3 ring-1 ring-white/80 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-semibold text-slate-900">
            漏测小球半径 R
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={omitR}
            onClick={() => onToggleOmitRadius(!omitR)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
              omitR ? 'bg-rose-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                omitR ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-2.5 space-y-1.5 border-t border-slate-900/[0.07] pt-2 text-[11.5px] text-slate-600">
          <div className="flex items-center justify-between">
            <span>图像斜率 k = 4π² / g</span>
            <span className="font-semibold text-emerald-700">
              {displaySlope.toFixed(2)} s²/m（不变）
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>横轴截距</span>
            <span className={`font-semibold ${omitR ? 'text-rose-700' : 'text-slate-800'}`}>
              {omitR ? `-R = -${config.bobRadiusM.toFixed(3)} m` : '0.000 m'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>图像斜率法测得 g</span>
            <span className="font-semibold text-slate-900">
              {displaySlopeG.toFixed(2)} m/s²（无偏差）
            </span>
          </div>
        </div>
      </div>

      {/* Recorded Points Table + Actions */}
      <div className="rounded-[18px] bg-white/55 p-3 ring-1 ring-white/75 tabular-nums">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11.5px] font-semibold text-slate-700">
            已记录数据（{dataPoints.length} 组）
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRecordPoint}
              className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              记录此组
            </button>
            {dataPoints.length > 0 && (
              <button
                type="button"
                onClick={onClearPoints}
                title="清空记录"
                aria-label="清空记录"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-500 transition hover:bg-slate-900/[0.12] hover:text-slate-800 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {dataPoints.length === 0 ? (
          <div className="py-2 text-center text-[11.5px] text-slate-400">
            调节摆长 l 后点击记录数据以绘制直线
          </div>
        ) : (
          <div className="max-h-28 overflow-y-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-slate-900/[0.08] text-slate-400">
                  <th className="pb-1 font-medium">{omitR ? 'l / m' : 'L / m'}</th>
                  <th className="pb-1 font-medium">T / s</th>
                  <th className="pb-1 font-medium">T² / s²</th>
                  <th className="pb-1 text-right font-medium">g / m/s²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/[0.05] text-slate-700">
                {dataPoints.map((pt) => {
                  const len = omitR ? pt.stringLengthM : pt.effectiveLengthM;
                  const gVal = computeMeasuredG(len, pt.periodS);
                  return (
                    <tr key={pt.id}>
                      <td className="py-1">{len.toFixed(3)}</td>
                      <td className="py-1">{pt.periodS.toFixed(3)}</td>
                      <td className="py-1">{pt.periodSqS2.toFixed(3)}</td>
                      <td className="py-1 text-right font-medium text-slate-900">
                        {gVal.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
