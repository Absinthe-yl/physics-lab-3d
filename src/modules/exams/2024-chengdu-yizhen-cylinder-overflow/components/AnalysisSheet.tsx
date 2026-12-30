import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  computeOverflowTempK,
  sampleTempParabolaPoints,
  timeFromOverflowX,
} from '../solver';
import {
  OverflowCameraPresetId,
  OverflowSimState,
  T_ALL_DRAINED,
  T_INIT,
  T_PEAK_TEMP,
  T_PHASE2_END,
} from '../types';

interface AnalysisSheetProps {
  state: OverflowSimState;
  onJumpToMoment: (
    time: number,
    camera?: OverflowCameraPresetId,
    autoPlay?: boolean
  ) => void;
  onClose: () => void;
}

type SubTab = 1 | 2 | 3;

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  state,
  onJumpToMoment,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(3);

  const parabolaPts = useMemo(() => sampleTempParabolaPoints(44), []);

  // SVG plot geometry for T - x parabola (x: 20 -> 0 cm left-to-right as liquid overflows, or 0 -> 20 cm)
  // Plotting x from 0 to 20 cm on horizontal axis makes the textbook parabola symmetric around x = 10 cm
  const svgW = 304;
  const svgH = 148;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const tMin = 659.6;
  const tMax = 661.9;

  const mapX = (xCm: number) => padL + (xCm / 20) * plotW;
  const mapY = (tK: number) => padT + ((tMax - tK) / (tMax - tMin)) * plotH;

  const curvePath = useMemo(() => {
    return parabolaPts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.xCm).toFixed(1)} ${mapY(pt.tK).toFixed(1)}`)
      .join(' ');
  }, [parabolaPts]);

  const peakSvgX = mapX(10);
  const peakSvgY = mapY(661.5);

  const isOverflowPhase = state.phase === 'overflow';
  const curSvgX = mapX(state.x);
  const curSvgY = mapY(computeOverflowTempK(state.x));

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const xCm = Math.max(0, Math.min(20, ((relX - padL) / plotW) * 20));
    const targetT = timeFromOverflowX(xCm);
    onJumpToMoment(targetT, 'beaker', false);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[388px] sm:w-[376px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">分步解析</div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            成都市2024级高中毕业班第一次诊断性检测 第14题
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

      {/* Live Telemetry Strip */}
      <div className="mb-3 grid grid-cols-3 gap-2 tabular-nums">
        <div className="rounded-[16px] bg-white/68 px-2.5 py-2 ring-1 ring-white/85">
          <div className="text-[10.5px] font-medium text-slate-500">B 气压 pB</div>
          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">
            {state.pB.toFixed(1)} <span className="text-[10.5px] font-normal text-slate-500">kPa</span>
          </div>
        </div>
        <div className="rounded-[16px] bg-white/68 px-2.5 py-2 ring-1 ring-white/85">
          <div className="text-[10.5px] font-medium text-slate-500">B 温度 TB</div>
          <div
            className={`mt-0.5 text-[15px] font-semibold ${
              state.atPeakTemp ? 'text-rose-600' : 'text-amber-700'
            }`}
          >
            {state.tB.toFixed(1)} <span className="text-[10.5px] font-normal text-slate-500">K</span>
          </div>
        </div>
        <div className="rounded-[16px] bg-white/68 px-2.5 py-2 ring-1 ring-white/85">
          <div className="text-[10.5px] font-medium text-slate-500">余液柱 x</div>
          <div className="mt-0.5 text-[15px] font-semibold text-teal-700">
            {state.x.toFixed(1)} <span className="text-[10.5px] font-normal text-slate-500">cm</span>
          </div>
        </div>
      </div>

      {/* One-Click Stage Jump Chips */}
      <div className="mb-3 grid grid-cols-2 gap-1.5 text-[11.5px] font-medium">
        <button
          type="button"
          onClick={() => onJumpToMoment(T_INIT, 'overview', false)}
          className={`rounded-full px-2.5 py-1.5 transition cursor-pointer ${
            state.phase === 'init'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
          }`}
        >
          (1) 初态
        </button>
        <button
          type="button"
          onClick={() => onJumpToMoment(T_PHASE2_END, 'piston', false)}
          className={`rounded-full px-2.5 py-1.5 transition cursor-pointer ${
            state.phase === 'drop'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
          }`}
        >
          (2) 下降 10 cm
        </button>
        <button
          type="button"
          onClick={() => onJumpToMoment(T_PEAK_TEMP, 'beaker', false)}
          className={`rounded-full px-2.5 py-1.5 transition cursor-pointer ${
            state.atPeakTemp
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-white/70 text-rose-700 ring-1 ring-rose-500/20 hover:bg-white'
          }`}
        >
          (3) 最高温 661.5 K
        </button>
        <button
          type="button"
          onClick={() => onJumpToMoment(T_ALL_DRAINED, 'overview', false)}
          className={`rounded-full px-2.5 py-1.5 transition cursor-pointer ${
            state.t >= T_ALL_DRAINED - 0.05
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
          }`}
        >
          全部流出
        </button>
      </div>

      {/* Sub-Question Tabs */}
      <div className="mb-3 grid grid-cols-3 gap-0.5 rounded-full bg-slate-900/[0.06] p-1 text-[12px] font-medium">
        {(
          [
            { id: 1 as SubTab, label: '(1) 求 pB0' },
            { id: 2 as SubTab, label: '(2) 求 Δh' },
            { id: 3 as SubTab, label: '(3) 最高温 Tm' },
          ]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full py-1.5 text-center transition cursor-pointer ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1 */}
      {tab === 1 && (
        <div className="space-y-2.5">
          <div className="rounded-[20px] bg-white/72 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold text-teal-700">初始 B 气体压强 pB0</div>
            <div className="mt-1 text-[23px] font-semibold leading-tight tracking-tight text-slate-900">
              1.1 × 10⁵ Pa
            </div>
            <div className="mt-1 text-[11.5px] text-slate-500">
              即 110 kPa（液柱静压 ρgh₀ = 1.0 × 10⁴ Pa）
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 阀门状态与平衡方程</div>
              <div className="mt-0.5 text-slate-600">
                初始 K₁ 打开、K₂ 关闭，A 气体与大气相通，pA0 = p₀ = 1.0 × 10⁵ Pa
              </div>
              <div className="font-medium text-slate-800">
                pB0 = p₀ + ρgh₀
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 代入数值求解</div>
              <div className="mt-0.5 text-slate-600">
                ρgh₀ = 5 × 10³ × 10 × 0.2 Pa = 1.0 × 10⁴ Pa
              </div>
              <div className="font-medium text-slate-800">
                pB0 = 1.0 × 10⁵ + 1.0 × 10⁴ = 1.1 × 10⁵ Pa
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2 */}
      {tab === 2 && (
        <div className="space-y-2.5">
          <div className="rounded-[20px] bg-white/72 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold text-blue-700">液柱下降高度 Δh</div>
            <div className="mt-1 text-[23px] font-semibold leading-tight tracking-tight text-slate-900">
              10 cm
            </div>
            <div className="mt-1 text-[11.5px] text-slate-500">
              hA 由 90 cm 增至 100 cm，hB 由 110 cm 降至 100 cm
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 末态受力平衡求 pA1</div>
              <div className="mt-0.5 text-slate-600">
                关 K₁ 开 K₂ 后，B 气体与大气相通，pB1 = p₀ = 1.0 × 10⁵ Pa
              </div>
              <div className="font-medium text-slate-800">
                pA1 + ρgh₀ = p₀ → pA1 = 9.0 × 10⁴ Pa
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 对封闭气体 A 用玻意耳定律</div>
              <div className="mt-0.5 text-slate-600">
                导热良好且环境恒温：p₀ h₁ S = pA1 (h₁ + Δh) S
              </div>
              <div className="font-medium text-slate-800">
                1.0 × 10⁵ × 90 = 9.0 × 10⁴ × (90 + Δh) → Δh = 10 cm
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3 + Interactive T - x Parabola Chart */}
      {tab === 3 && (
        <div className="space-y-2.5">
          <div className="rounded-[20px] bg-white/72 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold text-rose-700">
              B 气体最高温度 Tm（余液柱 x = 10 cm 时取得）
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[24px] font-semibold leading-tight tracking-tight text-slate-900">
                661.5 K
              </span>
              <span className="text-[12px] font-medium text-slate-500">
                高于抵顶与排空时的 660 K
              </span>
            </div>
          </div>

          {/* Interactive SVG T - x Parabola Extremum Plot */}
          <div className="rounded-[20px] bg-white/72 p-3 ring-1 ring-white/85">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800">T - x 抛物线极值图</span>
              <span className="text-slate-500 tabular-nums">点击曲线定位余液柱 x</span>
            </div>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              onClick={handleSvgClick}
              className="w-full cursor-pointer select-none overflow-visible"
            >
              {/* Grid lines */}
              {[660.0, 660.5, 661.0, 661.5].map((tk) => {
                const y = mapY(tk);
                return (
                  <g key={tk}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="rgba(148, 163, 184, 0.28)"
                      strokeDasharray={tk === 661.5 ? '3 3' : undefined}
                      strokeWidth={1}
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[9.5px] tabular-nums"
                    >
                      {tk.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* X-axis ticks */}
              {[0, 5, 10, 15, 20].map((xc) => {
                const x = mapX(xc);
                return (
                  <g key={xc}>
                    <line
                      x1={x}
                      y1={svgH - padB}
                      x2={x}
                      y2={svgH - padB + 4}
                      stroke="#64748b"
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9.5px] tabular-nums"
                    >
                      {xc}
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line
                x1={padL}
                y1={padT}
                x2={padL}
                y2={svgH - padB}
                stroke="#475569"
                strokeWidth={1.2}
              />
              <line
                x1={padL}
                y1={svgH - padB}
                x2={svgW - padR}
                y2={svgH - padB}
                stroke="#475569"
                strokeWidth={1.2}
              />

              {/* Axis unit labels */}
              <text x={padL + 4} y={padT - 5} className="fill-slate-600 text-[9.5px] font-medium">
                TB / K
              </text>
              <text
                x={svgW - padR}
                y={svgH - padB - 6}
                textAnchor="end"
                className="fill-slate-600 text-[9.5px] font-medium"
              >
                x / cm
              </text>

              {/* Peak guide line */}
              <line
                x1={peakSvgX}
                y1={peakSvgY}
                x2={peakSvgX}
                y2={svgH - padB}
                stroke="rgba(225, 29, 72, 0.45)"
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />

              {/* Parabola curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="#ea580c"
                strokeWidth={2.4}
                strokeLinecap="round"
              />

              {/* Peak point */}
              <circle
                cx={peakSvgX}
                cy={peakSvgY}
                r={3.8}
                fill="#ffffff"
                stroke="#e11d48"
                strokeWidth={2}
              />
              <text
                x={peakSvgX}
                y={peakSvgY - 8}
                textAnchor="middle"
                className="fill-rose-600 text-[9.5px] font-semibold tabular-nums"
              >
                (10 cm, 661.5 K)
              </text>

              {/* Live marker dot during overflow */}
              {isOverflowPhase && (
                <circle
                  cx={curSvgX}
                  cy={curSvgY}
                  r={5}
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              )}
            </svg>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 设管内剩余液柱长度为 x</div>
              <div className="mt-0.5 text-slate-600">
                初态（关 K₂ 后）：pB1 = p₀，hB1 = 1.0 m，T₀ = 300 K
              </div>
              <div className="text-slate-600">
                溢出过程：pB = p₀ + ρgx，hB = 2.2 - x（单位 m）
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 理想气体状态方程配方法求极值</div>
              <div className="mt-0.5 text-slate-600">
                pB hB / TB = p₀ hB1 / T₀
              </div>
              <div className="text-slate-600">
                TB = (1 + 0.5x)(2.2 - x) × 300 = [-0.5(x - 0.1)² + 2.205] × 300 K
              </div>
              <div className="font-medium text-rose-700">
                当 x = 0.1 m = 10 cm 时，Tm = 2.205 × 300 = 661.5 K
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
