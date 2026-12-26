import React from 'react';
import { X } from 'lucide-react';
import { CloudChamberDerived, CloudChamberParams, CloudChamberSimState } from '../types';

interface DataSheetProps {
  params: CloudChamberParams;
  derived: CloudChamberDerived;
  state: CloudChamberSimState;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  params,
  derived,
  state,
  onClose,
}) => {
  const { spec, displayRatio, theoreticalRatio } = derived;
  const isAlpha = params.mode === 'alpha';
  const lightLabel = isAlpha ? 'R_α' : 'R_β';
  const progressDeg = Math.round((state.light.angleRad * 180) / Math.PI);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[368px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            衰变双圆数据
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {spec.modeLabel} {spec.tangentLabel}
          </div>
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

      <div className="lab-scroll flex-1 space-y-3 overflow-y-auto pr-0.5">
        {/* Primary Visual Focus: Radius Ratio */}
        <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
          <div className="flex items-baseline justify-between">
            <span className="text-[11.5px] font-medium text-slate-500">
              理论半径比 {lightLabel} : R_新
            </span>
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              {params.scaleMode === 'schematic'
                ? `画面示意 ${displayRatio} : 1`
                : '画面线性 1 : 1'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[30px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {theoreticalRatio} : 1
            </span>
            <span className="text-[12px] font-medium text-sky-700">
              {isAlpha ? 'α 粒子半径大' : 'β 粒子半径大'}
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600 tabular-nums">
            <span>磁感应强度 B = {params.bField.toFixed(2)} B₀</span>
            <span>回旋角 {progressDeg}°</span>
          </div>
        </div>

        {/* Nuclear Reaction & Conservation Formula */}
        <div className="rounded-[20px] bg-white/65 p-3.5 ring-1 ring-white/85 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>核反应方程</span>
            <span>{isAlpha ? '电荷同号' : '电荷异号'}</span>
          </div>
          <div className="text-[14px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {spec.equation}
          </div>
          {spec.essenceNote && (
            <div className="text-[11.5px] font-medium text-slate-500 tabular-nums">
              本质 {spec.essenceNote}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 border-t border-slate-900/[0.06] pt-2.5 text-[11.5px] tabular-nums">
            <div>
              <div className="text-slate-400">动量守恒</div>
              <div className="mt-0.5 font-semibold text-slate-800">p₁ = p₂ = p</div>
            </div>
            <div>
              <div className="text-slate-400">半径反比电荷</div>
              <div className="mt-0.5 font-semibold text-slate-800">
                R_轻 / R_重 = |q_重 / q_轻|
              </div>
            </div>
          </div>
        </div>

        {/* Top-Down SVG Comparison Schematic: 外切圆 vs 内切圆 */}
        <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[11.5px] font-medium text-slate-600">
            <span>俯视轨迹对照（B ⊗ 垂直向下）</span>
            <span className="text-[10.5px] text-slate-400">大圆恒为轻粒子</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Alpha: Externally Tangent Circles */}
            <div
              className={`rounded-2xl p-2.5 transition ${
                isAlpha
                  ? 'bg-sky-50/90 ring-1.5 ring-sky-500/50'
                  : 'bg-slate-900/[0.03] ring-1 ring-slate-900/[0.06]'
              }`}
            >
              <svg viewBox="0 0 140 94" className="h-[78px] w-full">
                {/* B field cross */}
                <g stroke="#0284c7" strokeWidth="1.2" opacity="0.55">
                  <circle cx="122" cy="14" r="6" fill="none" />
                  <line x1="118.5" y1="10.5" x2="125.5" y2="17.5" />
                  <line x1="125.5" y1="10.5" x2="118.5" y2="17.5" />
                </g>
                {/* Daughter small circle (left) */}
                <circle
                  cx="36"
                  cy="49"
                  r="14"
                  fill="rgba(225,29,72,0.08)"
                  stroke="#e11d48"
                  strokeWidth="2"
                />
                {/* Alpha big circle (right) */}
                <circle
                  cx="82"
                  cy="49"
                  r="32"
                  fill="rgba(2,132,199,0.08)"
                  stroke="#0284c7"
                  strokeWidth="2"
                />
                {/* Tangent decay point O */}
                <circle cx="50" cy="49" r="3" fill="#f59e0b" />
                {/* Opposite Lorentz force arrows at O */}
                <line x1="50" y1="49" x2="39" y2="49" stroke="#ea580c" strokeWidth="1.8" />
                <line x1="50" y1="49" x2="65" y2="49" stroke="#ea580c" strokeWidth="1.8" />
                {/* Labels */}
                <text x="36" y="76" textAnchor="middle" fontSize="9.5" fill="#be123c" fontWeight="600">
                  新核
                </text>
                <text x="82" y="52" textAnchor="middle" fontSize="10" fill="#0369a1" fontWeight="600">
                  α (+2e)
                </text>
              </svg>
              <div className="mt-1 text-center text-[11px] font-semibold text-slate-800">
                α 衰变 外切圆
              </div>
              <div className="text-center text-[10px] text-slate-500">
                洛伦兹力反向
              </div>
            </div>

            {/* Beta: Internally Tangent Circles */}
            <div
              className={`rounded-2xl p-2.5 transition ${
                !isAlpha
                  ? 'bg-cyan-50/90 ring-1.5 ring-cyan-500/55'
                  : 'bg-slate-900/[0.03] ring-1 ring-slate-900/[0.06]'
              }`}
            >
              <svg viewBox="0 0 140 94" className="h-[78px] w-full">
                {/* B field cross */}
                <g stroke="#0284c7" strokeWidth="1.2" opacity="0.55">
                  <circle cx="122" cy="14" r="6" fill="none" />
                  <line x1="118.5" y1="10.5" x2="125.5" y2="17.5" />
                  <line x1="125.5" y1="10.5" x2="118.5" y2="17.5" />
                </g>
                {/* Beta big circle (right) */}
                <circle
                  cx="72"
                  cy="49"
                  r="34"
                  fill="rgba(8,145,178,0.08)"
                  stroke="#0891b2"
                  strokeWidth="2"
                />
                {/* Daughter small circle (inside right) */}
                <circle
                  cx="51"
                  cy="49"
                  r="13"
                  fill="rgba(225,29,72,0.10)"
                  stroke="#e11d48"
                  strokeWidth="2"
                />
                {/* Tangent decay point O */}
                <circle cx="38" cy="49" r="3" fill="#f59e0b" />
                {/* Same-direction Lorentz force arrow at O */}
                <line x1="38" y1="49" x2="54" y2="49" stroke="#ea580c" strokeWidth="1.8" />
                {/* Labels */}
                <text x="51" y="52" textAnchor="middle" fontSize="9" fill="#be123c" fontWeight="600">
                  新核
                </text>
                <text x="84" y="52" textAnchor="middle" fontSize="10" fill="#0e7490" fontWeight="600">
                  β (-e)
                </text>
              </svg>
              <div className="mt-1 text-center text-[11px] font-semibold text-slate-800">
                β 衰变 内切圆
              </div>
              <div className="text-center text-[10px] text-slate-500">
                洛伦兹力同向
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
