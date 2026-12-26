import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { computeMechanicalPressurePa } from '../physics';
import {
  CylinderTelemetry,
  NR_CONSTANT,
  PISTON_AREA,
  T_INITIAL,
} from '../types';

interface DataSheetProps {
  telemetry: CylinderTelemetry;
  onClose: () => void;
}

const SVG_W = 290;
const SVG_H = 186;
const PAD_L = 38;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

// p - V plot domain: V in [50, 400] cm^3, p in [40, 320] kPa
const V_MIN = 50;
const V_MAX = 400;
const P_MIN = 40;
const P_MAX = 320;

function vToX(vCm3: number): number {
  const clamped = Math.max(V_MIN, Math.min(V_MAX, vCm3));
  return PAD_L + ((clamped - V_MIN) / (V_MAX - V_MIN)) * PLOT_W;
}

function pToY(pKpa: number): number {
  const clamped = Math.max(P_MIN, Math.min(P_MAX, pKpa));
  return PAD_T + PLOT_H - ((clamped - P_MIN) / (P_MAX - P_MIN)) * PLOT_H;
}

/** Builds a smooth hyperbola p = nR T / V (in kPa vs cm^3: pKpa = nR T * 1000 / vCm3) */
function buildIsothermPath(tempK: number, vStart = V_MIN, vEnd = V_MAX): string {
  const steps = 64;
  const parts: string[] = [];
  let penDown = false;
  for (let i = 0; i <= steps; i++) {
    const v = vStart + (i / steps) * (vEnd - vStart);
    const pKpa = (NR_CONSTANT * tempK * 1000) / v;
    if (pKpa < P_MIN || pKpa > P_MAX) {
      penDown = false;
      continue;
    }
    parts.push(`${penDown ? 'L' : 'M'} ${vToX(v).toFixed(1)} ${pToY(pKpa).toFixed(1)}`);
    penDown = true;
  }
  return parts.join(' ');
}

function formatSigned(val: number, digits = 2): string {
  if (Math.abs(val) < 0.005) return '0.00';
  return `${val > 0 ? '+' : '−'}${Math.abs(val).toFixed(digits)}`;
}

export const DataSheet: React.FC<DataSheetProps> = ({ telemetry, onClose }) => {
  // Static reference isotherms for T = 200 K, 300 K, 450 K, 600 K
  const isotherms = useMemo(
    () => [
      { temp: 200, path: buildIsothermPath(200) },
      { temp: 300, path: buildIsothermPath(300) },
      { temp: 450, path: buildIsothermPath(450) },
      { temp: 600, path: buildIsothermPath(600) },
    ],
    []
  );

  // Process path and shaded work area between reference state 1 and current state 2
  const { processPath, areaPath, accentStroke, accentFill } = useMemo(() => {
    const v1 = telemetry.refVolumeCm3;
    const v2 = telemetry.volumeCm3;
    const p1 = telemetry.refPressureKpa;
    const p2 = telemetry.pressureKpa;
    const baseY = pToY(P_MIN);

    if (telemetry.mode === 'isothermal') {
      const steps = 40;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const v = v1 + (i / steps) * (v2 - v1);
        const p = (NR_CONSTANT * T_INITIAL * 1000) / v;
        pts.push({ x: vToX(v), y: pToY(p) });
      }
      const line = pts
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');
      const area =
        Math.abs(v2 - v1) > 0.5
          ? `${line} L ${vToX(v2).toFixed(1)} ${baseY.toFixed(1)} L ${vToX(v1).toFixed(1)} ${baseY.toFixed(1)} Z`
          : '';
      return {
        processPath: line,
        areaPath: area,
        accentStroke: '#059669',
        accentFill: 'rgba(5, 150, 105, 0.16)',
      };
    }

    // Isobaric or Spring: mechanical line p_mech(V) from V1 to V2, plus vertical isochoric leg if stopper clamped
    const h1 = v1 * 1e-6 / PISTON_AREA;
    const h2 = v2 * 1e-6 / PISTON_AREA;
    const pMech1 = computeMechanicalPressurePa(h1, telemetry.extraMass, telemetry.springK) / 1000;
    const pMech2 = computeMechanicalPressurePa(h2, telemetry.extraMass, telemetry.springK) / 1000;

    const x1 = vToX(v1);
    const y1 = pToY(p1);
    const x2 = vToX(v2);
    const yMech1 = pToY(pMech1);
    const yMech2 = pToY(pMech2);
    const y2 = pToY(p2);

    const line =
      Math.abs(p2 - pMech2) > 1.2
        ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x1.toFixed(1)} ${yMech1.toFixed(1)} L ${x2.toFixed(1)} ${yMech2.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`
        : `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;

    const area =
      Math.abs(v2 - v1) > 0.5
        ? `M ${x1.toFixed(1)} ${yMech1.toFixed(1)} L ${x2.toFixed(1)} ${yMech2.toFixed(1)} L ${x2.toFixed(1)} ${baseY.toFixed(1)} L ${x1.toFixed(1)} ${baseY.toFixed(1)} Z`
        : '';

    return {
      processPath: line,
      areaPath: area,
      accentStroke: telemetry.mode === 'spring' ? '#4f46e5' : '#ea580c',
      accentFill:
        telemetry.mode === 'spring'
          ? 'rgba(79, 70, 229, 0.16)'
          : 'rgba(234, 88, 12, 0.15)',
    };
  }, [telemetry]);

  const modeTitle =
    telemetry.mode === 'isothermal'
      ? '等温过程 pV = C'
      : telemetry.mode === 'isobaric'
        ? telemetry.stopper !== 'none'
          ? '卡位等容 p / T = C'
          : '等压过程 V / T = C'
        : '弹簧联动 线性 p - V';

  const modeColor =
    telemetry.mode === 'isothermal'
      ? 'text-emerald-700'
      : telemetry.mode === 'isobaric'
        ? 'text-orange-700'
        : 'text-indigo-700';

  const x1 = vToX(telemetry.refVolumeCm3);
  const y1 = pToY(telemetry.refPressureKpa);
  const x2 = vToX(telemetry.volumeCm3);
  const y2 = pToY(telemetry.pressureKpa);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">状态数据</span>
          <span className={`ml-2 text-[11.5px] font-semibold ${modeColor}`}>
            {modeTitle}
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

      {/* Primary State Readouts: p, V, T */}
      <div className="mb-3 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="grid grid-cols-3 divide-x divide-slate-900/[0.08]">
          <div className="pr-2">
            <div className="text-[10.5px] font-semibold text-emerald-700">气体压强 p</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.pressureKpa.toFixed(1)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-500">kPa</span>
            </div>
          </div>

          <div className="px-2.5">
            <div className="text-[10.5px] font-semibold text-sky-700">气体体积 V</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.volumeCm3.toFixed(0)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-500">cm³</span>
            </div>
          </div>

          <div className="pl-2.5 text-right">
            <div className="text-[10.5px] font-semibold text-amber-700">温度 T</div>
            <div className="mt-1 flex items-baseline justify-end gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {Math.round(telemetry.temperatureK)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-500">K</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11px] font-medium text-slate-500">
          <span>气柱高 h {telemetry.heightCm.toFixed(1)} cm</span>
          <span>摄氏 {Math.round(telemetry.temperatureC)} ℃</span>
          <span>
            {telemetry.stopper === 'upper'
              ? '触顶限位'
              : telemetry.stopper === 'lower'
                ? '触底限位'
                : telemetry.isDragging
                  ? '手动拖拽'
                  : '力学平衡'}
          </span>
        </div>
      </div>

      {/* Live SVG p - V State Diagram */}
      <div className="mb-3 rounded-[20px] bg-white/58 p-3 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[10.5px] text-slate-500">
          <span className="font-semibold text-slate-700">p - V 状态图像</span>
          <span className="text-slate-500">阴影面积即 |W|</span>
        </div>

        <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-full overflow-visible">
          {/* Grid lines */}
          {[100, 200, 300].map((pTick) => (
            <line
              key={`pg-${pTick}`}
              x1={PAD_L}
              y1={pToY(pTick)}
              x2={PAD_L + PLOT_W}
              y2={pToY(pTick)}
              stroke="rgba(15,23,42,0.08)"
              strokeWidth="1"
            />
          ))}
          {[100, 200, 300, 400].map((vTick) => (
            <line
              key={`vg-${vTick}`}
              x1={vToX(vTick)}
              y1={PAD_T}
              x2={vToX(vTick)}
              y2={PAD_T + PLOT_H}
              stroke="rgba(15,23,42,0.08)"
              strokeWidth="1"
            />
          ))}

          {/* Reference Isotherms */}
          {isotherms.map((iso) => (
            <path
              key={iso.temp}
              d={iso.path}
              fill="none"
              stroke={iso.temp === 300 ? 'rgba(15,23,42,0.22)' : 'rgba(100,116,139,0.18)'}
              strokeWidth={iso.temp === 300 ? '1.15' : '0.95'}
              strokeDasharray="3 3"
            />
          ))}

          {/* Shaded Work Area under process curve */}
          {areaPath && <path d={areaPath} fill={accentFill} />}

          {/* Process Curve */}
          <path
            d={processPath}
            fill="none"
            stroke={accentStroke}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Axes */}
          <line
            x1={PAD_L}
            y1={PAD_T}
            x2={PAD_L}
            y2={PAD_T + PLOT_H}
            stroke="rgba(15,23,42,0.42)"
            strokeWidth="1.2"
          />
          <line
            x1={PAD_L}
            y1={PAD_T + PLOT_H}
            x2={PAD_L + PLOT_W}
            y2={PAD_T + PLOT_H}
            stroke="rgba(15,23,42,0.42)"
            strokeWidth="1.2"
          />

          {/* Y axis labels (kPa) */}
          <text x={PAD_L - 5} y={PAD_T + 3} textAnchor="end" fontSize="8.5" fill="#475569">
            p/kPa
          </text>
          {[100, 200, 300].map((pTick) => (
            <text
              key={`pt-${pTick}`}
              x={PAD_L - 5}
              y={pToY(pTick) + 3}
              textAnchor="end"
              fontSize="8.5"
              fill="#64748b"
            >
              {pTick}
            </text>
          ))}

          {/* X axis labels (cm^3) */}
          {[100, 200, 300, 400].map((vTick) => (
            <text
              key={`vt-${vTick}`}
              x={vToX(vTick)}
              y={PAD_T + PLOT_H + 13}
              textAnchor={vTick === 400 ? 'end' : 'middle'}
              fontSize="8.5"
              fill="#64748b"
            >
              {vTick}
            </text>
          ))}
          <text
            x={PAD_L + PLOT_W}
            y={PAD_T + PLOT_H + 23}
            textAnchor="end"
            fontSize="8.5"
            fill="#475569"
          >
            V / cm³
          </text>

          {/* Reference initial state 1 hollow ring */}
          <circle
            cx={x1}
            cy={y1}
            r={3.5}
            fill="#ffffff"
            stroke={accentStroke}
            strokeWidth="1.7"
          />

          {/* Live current state 2 glowing point */}
          <circle cx={x2} cy={y2} r={7} fill={accentStroke} opacity="0.22" />
          <circle
            cx={x2}
            cy={y2}
            r={3.8}
            fill={accentStroke}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* First Law of Thermodynamics Breakdown: ΔU = Q + W */}
      <div className="rounded-[20px] bg-white/62 p-3.5 ring-1 ring-white/85 tabular-nums">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-700">热力学第一定律</span>
          <span className="font-medium text-slate-500">ΔU = Q + W</span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-900/[0.04] px-2 py-2">
            <div className="text-[10px] font-medium text-slate-500">内能变化 ΔU</div>
            <div className="mt-0.5 text-[14px] font-semibold text-slate-900">
              {formatSigned(telemetry.deltaU)} J
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/[0.04] px-2 py-2">
            <div className="text-[10px] font-medium text-slate-500">吸放热 Q</div>
            <div className="mt-0.5 text-[14px] font-semibold text-amber-700">
              {formatSigned(telemetry.heatQ)} J
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/[0.04] px-2 py-2">
            <div className="text-[10px] font-medium text-slate-500">外界做功 W</div>
            <div className="mt-0.5 text-[14px] font-semibold text-emerald-700">
              {formatSigned(telemetry.workOnGas)} J
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11px] font-medium text-slate-500">
          <span>气体对外做功 W对外 {formatSigned(telemetry.workByGas)} J</span>
          <span>
            {telemetry.mode === 'spring'
              ? `k = ${telemetry.springK} N/m`
              : `p₀ = 100 kPa`}
          </span>
        </div>
      </div>
    </div>
  );
};
