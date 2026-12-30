import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import {
  SolvedTroughSummary,
  TroughCameraPresetId,
  TroughSubMode,
} from '../types';

interface SolutionSheetProps {
  summary: SolvedTroughSummary;
  onJumpToMoment: (
    mode: TroughSubMode,
    time: number,
    camera: TroughCameraPresetId,
    autoPlay?: boolean
  ) => void;
  onClose: () => void;
}

type SubTab = 1 | 2 | 3;

export const SolutionSheet: React.FC<SolutionSheetProps> = ({
  summary,
  onJumpToMoment,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(
    summary.mode === 'q1' ? 1 : summary.mode === 'q2' ? 2 : 3
  );

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[376px] sm:w-[364px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">分步解析</div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            成都市2024级高中毕业班第一次诊断性检测 第15题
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

      {/* Sub-question segmented control */}
      <div className="mb-3.5 grid grid-cols-3 gap-0.5 rounded-full bg-slate-900/[0.06] p-1 text-[12px] font-medium">
        {([
          { id: 1 as SubTab, label: '(1) 场强 Ey0' },
          { id: 2 as SubTab, label: '(2) 第 5 次过 G' },
          { id: 3 as SubTab, label: '(3) 碰撞 v乙' },
        ]).map((item) => (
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

      {/* Tab 1: Vertical equilibrium */}
      {tab === 1 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
            <div className="text-[11px] font-semibold text-sky-700">
              竖直匀强电场强度 Ey0
            </div>
            <div className="mt-1.5 text-[24px] font-semibold leading-none tracking-tight text-slate-900">
              mg / q
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
              小球甲沿上缘圆弧 A₁G₁B₁ 做水平面往复运动，竖直合力为零
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/80">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 竖直方向受力平衡</div>
              <div className="mt-0.5 text-slate-600">
                qEy0 = mg → Ey0 = mg / q
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 水平圆弧往复周期</div>
              <div className="mt-0.5 text-slate-600">
                沿 O₁G₁ 方向的电场力 qE₀ 提供对称回复切向力，从 A₁ 到 B₁ 用时 t₀，一次完整往返周期为 2t₀
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToMoment('q1', 0, 'topRim', true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            俯视演示第 (1) 问水平往复
          </button>
        </div>
      )}

      {/* Tab 2: 5th crossing of G1G2 */}
      {tab === 2 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
            <div className="text-[11px] font-semibold text-emerald-700">
              第 5 次通过 G₁G₂ 连线时动能 Ek
            </div>
            <div className="mt-1.5 text-[21px] font-semibold leading-tight tracking-tight text-slate-900">
              (81 / 32) m g² t₀² + q E₀ R
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500 tabular-nums">
              时刻 t₅ = 4.5 t₀，下落深度 y₅ = 81/16 g t₀² = 5.06 g t₀² &lt; H
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/80 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 运动独立性与等时性</div>
              <div className="mt-0.5 text-slate-600">
                水平运动不受竖直电场影响，通过 G₁G₂ 的时刻为 t = 0.5t₀、1.5t₀、2.5t₀、3.5t₀、4.5t₀
              </div>
            </div>
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">② 竖直匀加速下落</div>
              <div className="mt-0.5 text-slate-600">
                a甲 = (mg − ½ qEy0) / m = g / 2，第 5 次过 G₁G₂ 时 vy = a甲 t₅ = 9 g t₀ / 4
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">③ 动能定理求合动能</div>
              <div className="mt-0.5 text-slate-600">
                Ek = ½ m vy² + q E₀ R = (81 / 32) m g² t₀² + q E₀ R
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToMoment('q2', 4.5, 'overview', false)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            定位第 5 次通过 G₁G₂（t = 4.5 t₀）
          </button>
        </div>
      )}

      {/* Tab 3: 5 elastic collisions & ball B landing speed */}
      {tab === 3 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
            <div className="text-[11px] font-semibold text-blue-700">
              小球乙落地前瞬间速度大小 v乙
            </div>
            <div className="mt-1.5 text-[23px] font-semibold leading-tight tracking-tight text-slate-900">
              (√247 / 2) g t₀
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500 tabular-nums">
              约 7.86 g t₀，落地前在 B₁B₂ 线上共发生 5 次弹性碰撞
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/55 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/80 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 等质量弹性碰撞交换竖直速度</div>
              <div className="mt-0.5 text-slate-600">
                甲到 B₁B₂ 时水平速度为零，两球沿竖直方向发生弹性碰撞后直接互换竖直速度
              </div>
            </div>
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">② 每隔 2t₀ 必然再次在 B₁B₂ 相碰</div>
              <div className="mt-0.5 text-slate-600">
                碰后甲初速比乙大 ½ g t₀，但加速度比乙小 ½ g，经 Δt = 2t₀ 竖直位移恰好再次相等
              </div>
            </div>
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">③ 判定碰撞总次数（5 次）</div>
              <div className="mt-0.5 text-slate-600">
                第 k 碰深度 yk = 0.25 + 1.5k(k − 1) g t₀²，y₅ = 30.25 &lt; 40，y₆ = 45.25 &gt; 40
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">④ 第 5 碰后乙自由加速落地</div>
              <div className="mt-0.5 text-slate-600">
                v乙5 = 13 g t₀ / 2，余高 Δh = 9.75 g t₀²，由 v乙² − v乙5² = 2gΔh 得 v乙 = √247 g t₀ / 2
              </div>
            </div>
          </div>

          {/* Quick jump buttons for key collision moments */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onJumpToMoment('q3', 1.0, 'bLine', false)}
              className="rounded-full bg-slate-900/[0.07] py-1.5 text-[11.5px] font-semibold text-slate-800 transition hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              第1碰 1t₀
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment('q3', 5.0, 'bLine', false)}
              className="rounded-full bg-slate-900/[0.07] py-1.5 text-[11.5px] font-semibold text-slate-800 transition hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              第3碰 5t₀
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment('q3', 9.0, 'bLine', false)}
              className="rounded-full bg-slate-900/[0.07] py-1.5 text-[11.5px] font-semibold text-slate-800 transition hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              第5碰 9t₀
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment('q3', summary.tLandB, 'overview', false)}
              className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
            >
              乙落地
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
