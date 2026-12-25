import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { sampleAxisProfile } from '../physics';
import {
  DualChargeConfig,
  DualChargeTelemetry,
  FIELD_X_LIMIT_M,
  FIELD_Y_LIMIT_M,
} from '../types';

interface FieldAnalysisSheetProps {
  config: DualChargeConfig;
  telemetry: DualChargeTelemetry;
  onSnapProbe: (x: number, y: number) => void;
  onClose: () => void;
}

type AxisTab = 'x' | 'y';

export const FieldAnalysisSheet: React.FC<FieldAnalysisSheetProps> = ({
  config,
  telemetry,
  onSnapProbe,
  onClose,
}) => {
  const [axisTab, setAxisTab] = useState<AxisTab>('x');
  const isOpposite = config.mode === 'opposite';
  const a = config.halfSpacing;

  const samples = useMemo(
    () => sampleAxisProfile(axisTab, a, config.mode, 160),
    [axisTab, a, config.mode]
  );

  // SVG chart layout
  const svgW = 280;
  const svgH = 112;
  const padL = 34;
  const padR = 12;
  const padT = 12;
  const padB = 20;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const coordLimit = axisTab === 'x' ? FIELD_X_LIMIT_M : FIELD_Y_LIMIT_M;
  const toX = (c: number) =>
    padL + ((Math.max(-coordLimit, Math.min(coordLimit, c)) + coordLimit) / (2 * coordLimit)) * plotW;

  // E-chart Y scale (0 .. eMax kN/C)
  const eMax = axisTab === 'x' ? 40 : 20;
  const toEY = (eVal: number) =>
    padT + plotH - (Math.min(eMax, Math.max(0, eVal)) / eMax) * plotH;

  // Phi-chart Y scale (-phiMax .. +phiMax kV for opposite; 0 .. phiMax for like)
  const phiMax = axisTab === 'x' ? 32 : 24;
  const phiMin = isOpposite ? -phiMax : -4;
  const toPhiY = (phiVal: number) => {
    const clamped = Math.max(phiMin, Math.min(phiMax, phiVal));
    return padT + plotH - ((clamped - phiMin) / (phiMax - phiMin)) * plotH;
  };
  const phiZeroY = toPhiY(0);

  // Build segmented SVG paths (breaking cleanly across charge singularities on x-axis)
  const { ePath, phiPath } = useMemo(() => {
    const eSegs: string[] = [];
    const pSegs: string[] = [];
    let drawing = false;

    for (const s of samples) {
      if (s.nearCharge) {
        drawing = false;
        continue;
      }
      const cmd = drawing ? 'L' : 'M';
      eSegs.push(`${cmd} ${toX(s.coord).toFixed(1)} ${toEY(s.eMag).toFixed(1)}`);
      pSegs.push(`${cmd} ${toX(s.coord).toFixed(1)} ${toPhiY(s.phi).toFixed(1)}`);
      drawing = true;
    }

    return {
      ePath: eSegs.join(' '),
      phiPath: pSegs.join(' '),
    };
  }, [samples, coordLimit, eMax, phiMin, phiMax]);

  const probeCoord = axisTab === 'x' ? telemetry.x : telemetry.y;
  const offAxisDist = axisTab === 'x' ? Math.abs(telemetry.y) : Math.abs(telemetry.x);
  const onActiveAxis = offAxisDist < 0.08;

  const liveX = toX(probeCoord);
  const liveEY = toEY(telemetry.eMag);
  const livePhiY = toPhiY(telemetry.phi);

  const extY = a / Math.SQRT2;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">场强与电势分布</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isOpposite ? '等量异种' : '等量同种'}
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

      {/* Live Probe Telemetry Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-emerald-700">探针场强 |E|</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.eMag.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">kN/C</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            方向 {telemetry.eMag > 0.08 ? `${telemetry.eAngleDeg.toFixed(0)}°` : '0'}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-rose-700">探针电势 φ</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.phi >= 0 ? '+' : ''}
              {telemetry.phi.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">kV</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            ({telemetry.x.toFixed(2)}, {telemetry.y.toFixed(2)}) m
          </div>
        </div>
      </div>

      {/* Axis Segmented Tabs */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex flex-1 rounded-full bg-slate-900/[0.05] p-0.5 text-[12px] font-medium">
          <button
            type="button"
            onClick={() => setAxisTab('x')}
            className={`flex-1 rounded-full py-1.5 transition cursor-pointer ${
              axisTab === 'x'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            连线 (x 轴)
          </button>
          <button
            type="button"
            onClick={() => setAxisTab('y')}
            className={`flex-1 rounded-full py-1.5 transition cursor-pointer ${
              axisTab === 'y'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            中垂线 (y 轴)
          </button>
        </div>

        {!onActiveAxis && (
          <button
            type="button"
            onClick={() =>
              axisTab === 'x' ? onSnapProbe(telemetry.x, 0) : onSnapProbe(0, telemetry.y)
            }
            className="shrink-0 rounded-full bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20 transition hover:bg-white cursor-pointer"
          >
            吸附轴上
          </button>
        )}
      </div>

      {/* E - x / E - y Curve */}
      <div className="mb-2.5 rounded-[18px] bg-white/58 p-3 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span className="font-semibold text-slate-700">
            场强分布 |E| - {axisTab}
          </span>
          <span>
            {axisTab === 'x'
              ? isOpposite
                ? '中点 O 场强最小且非零'
                : '中点 O 场强为零'
              : isOpposite
                ? '中点 O 场强最大'
                : `y = ±a/√2 (±${extY.toFixed(2)} m) 取极大值`}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal grid */}
          {[0.5, 1].map((f) => {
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
            x1={toX(0)}
            y1={padT}
            x2={toX(0)}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="1.1"
          />

          {/* Charge asymptotes on x-axis or extrema on y-axis */}
          {axisTab === 'x' && (
            <>
              <line
                x1={toX(-a)}
                y1={padT}
                x2={toX(-a)}
                y2={padT + plotH}
                stroke="#e11d48"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.55"
              />
              <line
                x1={toX(a)}
                y1={padT}
                x2={toX(a)}
                y2={padT + plotH}
                stroke={isOpposite ? '#2563eb' : '#e11d48'}
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.55"
              />
              <text x={toX(-a)} y={padT + plotH + 13} textAnchor="middle" fontSize="9" fill="#be123c">
                -a
              </text>
              <text
                x={toX(a)}
                y={padT + plotH + 13}
                textAnchor="middle"
                fontSize="9"
                fill={isOpposite ? '#1d4ed8' : '#be123c'}
              >
                +a
              </text>
            </>
          )}

          {axisTab === 'y' && !isOpposite && extY < FIELD_Y_LIMIT_M && (
            <>
              <line
                x1={toX(-extY)}
                y1={padT}
                x2={toX(-extY)}
                y2={padT + plotH}
                stroke="#059669"
                strokeWidth="1"
                strokeDasharray="2 2.5"
                opacity="0.45"
              />
              <line
                x1={toX(extY)}
                y1={padT}
                x2={toX(extY)}
                y2={padT + plotH}
                stroke="#059669"
                strokeWidth="1"
                strokeDasharray="2 2.5"
                opacity="0.45"
              />
            </>
          )}

          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {eMax}
          </text>
          <text x={toX(0)} y={padT + plotH + 13} textAnchor="middle" fontSize="9" fill="#475569">
            O
          </text>

          <path
            d={ePath}
            fill="none"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Live probe tracking dot */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2 2.5"
            opacity="0.28"
          />
          <circle
            cx={liveX}
            cy={liveEY}
            r={onActiveAxis ? 6.5 : 5}
            fill="#10b981"
            opacity={onActiveAxis ? 0.22 : 0.12}
          />
          <circle
            cx={liveX}
            cy={liveEY}
            r={3.5}
            fill="#059669"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Phi - x / Phi - y Curve */}
      <div className="mb-3 rounded-[18px] bg-white/58 p-3 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span className="font-semibold text-slate-700">
            电势分布 φ - {axisTab}
          </span>
          <span>
            {axisTab === 'x'
              ? isOpposite
                ? '由 +Q 至 -Q 单调降低'
                : '中点 O 电势极小且为正'
              : isOpposite
                ? '中垂线为等势面 φ = 0'
                : '中点 O 电势最高'}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Zero potential baseline */}
          <line
            x1={padL}
            y1={phiZeroY}
            x2={padL + plotW}
            y2={phiZeroY}
            stroke="rgba(15,23,42,0.32)"
            strokeWidth="1.2"
          />
          <line
            x1={toX(0)}
            y1={padT}
            x2={toX(0)}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="1.1"
          />

          {axisTab === 'x' && (
            <>
              <line
                x1={toX(-a)}
                y1={padT}
                x2={toX(-a)}
                y2={padT + plotH}
                stroke="#e11d48"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.55"
              />
              <line
                x1={toX(a)}
                y1={padT}
                x2={toX(a)}
                y2={padT + plotH}
                stroke={isOpposite ? '#2563eb' : '#e11d48'}
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.55"
              />
            </>
          )}

          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#be123c">
            +{phiMax}
          </text>
          <text x={padL - 5} y={phiZeroY + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          {isOpposite && (
            <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#1d4ed8">
              -{phiMax}
            </text>
          )}
          <text x={toX(0)} y={padT + plotH + 13} textAnchor="middle" fontSize="9" fill="#475569">
            O
          </text>

          <path
            d={phiPath}
            fill="none"
            stroke="#e11d48"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Live probe tracking dot */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2 2.5"
            opacity="0.28"
          />
          <circle
            cx={liveX}
            cy={livePhiY}
            r={onActiveAxis ? 6.5 : 5}
            fill="#e11d48"
            opacity={onActiveAxis ? 0.2 : 0.1}
          />
          <circle
            cx={liveX}
            cy={livePhiY}
            r={3.5}
            fill="#e11d48"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Concise Core Law Summary */}
      <div className="space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[11.5px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        {isOpposite ? (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">连线中点 O</span>
              <span className="font-medium text-emerald-700">E 最小非零   φ = 0</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">中垂线特性</span>
              <span className="font-medium text-slate-800">等势面 φ = 0   E 垂直于中垂线</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">连线中点 O</span>
              <span className="font-medium text-emerald-700">E = 0   电势鞍点 φ &gt; 0</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">中垂线极值</span>
              <span className="font-medium text-slate-800">y = ±a/√2 处场强最大</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
