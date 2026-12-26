import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import { KeplerCameraPresetId, KeplerSimMode } from '../types';

interface SolutionSheetProps {
  onJumpToScenario: (
    mode: KeplerSimMode,
    time: number,
    camera: KeplerCameraPresetId,
    autoPlay?: boolean,
    forceVectors?: boolean
  ) => void;
  onClose: () => void;
}

type SubTab = 1 | 2 | 3;

export const SolutionSheet: React.FC<SolutionSheetProps> = ({
  onJumpToScenario,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(1);

  const tArcCombined = Math.PI / 9;
  const t2Combined = (2 * Math.sqrt(3) * Math.PI) / 3;
  const tTotalCombined = tArcCombined + t2Combined;
  const t1MagOnly = Math.PI / 3;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header with full official paper name & question number */}
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">分步解析</div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            2025年黑龙江、吉林、辽宁、内蒙古高考真题 第15题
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

      {/* 3 Sub-question tabs */}
      <div className="mb-3.5 grid grid-cols-3 gap-0.5 rounded-full bg-slate-900/[0.06] p-1 text-[11.5px] font-medium">
        {([
          { id: 1 as SubTab, label: '(1) v₁与t₁' },
          { id: 2 as SubTab, label: '(2) 负电荷与v₂' },
          { id: 3 as SubTab, label: '(3) 椭圆与t₂' },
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

      {/* Tab 1: Pure magnetic field v₁ and t₁ */}
      {tab === 1 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-rose-700">入射速率 v₁</div>
              <div className="mt-1.5 text-[19px] font-semibold leading-tight tracking-tight text-slate-900">
                2kq / (By₀²)
              </div>
            </div>
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-blue-700">圆弧时间 t₁</div>
              <div className="mt-1.5 text-[19px] font-semibold leading-tight tracking-tight text-slate-900">
                πBy₀³ / (3kq)
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 几何定圆心与半径</div>
              <div className="mt-0.5 text-slate-600">
                M(0, -y₀) 与 N(0, y₀) 关于 x 轴对称，圆心 O₁ 在 x 轴负半轴
              </div>
              <div className="font-medium text-slate-800">
                R = y₀ / sin30° = 2y₀，圆心 O₁(-√3 y₀, 0)，圆心角 60°
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 洛伦兹力提供向心力</div>
              <div className="mt-0.5 text-slate-600">
                qv₁B = mv₁² / R，代入 m = B²y₀³ / k 得 v₁ = 2kq / (By₀²)
              </div>
              <div className="text-slate-600">
                t₁ = (π / 3) (R / v₁) = πBy₀³ / (3kq)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onJumpToScenario('magnetic-only', 0, 'arc', true, true)}
              className="flex items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              演示纯磁场圆弧
            </button>
            <button
              type="button"
              onClick={() =>
                onJumpToScenario('magnetic-only', t1MagOnly, 'overview', false, true)
              }
              className="rounded-full bg-white/75 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              定格出射点 N
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Fixed negative charge -48q & speed v₂ */}
      {tab === 2 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-indigo-700">固定负电荷 Q</div>
              <div className="mt-1.5 text-[20px] font-semibold leading-tight tracking-tight text-slate-900">
                -48q
              </div>
              <div className="mt-1 text-[11px] text-slate-500">置于 O₁(-√3 y₀, 0)</div>
            </div>
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-rose-700">复合场速率 v₂</div>
              <div className="mt-1.5 text-[19px] font-semibold leading-tight tracking-tight text-slate-900">
                6kq / (By₀²)
              </div>
              <div className="mt-1 text-[11px] text-slate-500">即 v₂ = 3v₁</div>
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 同轨圆弧与径向合力</div>
              <div className="mt-0.5 text-slate-600">
                在圆心 O₁ 放置负电荷 -48q，库仑引力 FE 与洛伦兹力 FB 均指向 O₁
              </div>
              <div className="font-medium text-slate-800">
                qv₂B + k(48q)q / (2y₀)² = mv₂² / (2y₀)
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 求解速率与受力比例</div>
              <div className="mt-0.5 text-slate-600">
                化简得 v₂² - 2v₀v₂ - 24v₀² = 0，取正根 v₂ = 6v₀ = 3v₁
              </div>
              <div className="text-slate-600">
                弧上始终有 FB = 6F₀，FE = 12F₀，合力 18F₀ 维持匀速圆周
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onJumpToScenario('combined', tArcCombined * 0.5, 'arc', false, true)
              }
              className="rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              定格看 FB 与 FE
            </button>
            <button
              type="button"
              onClick={() => onJumpToScenario('combined', 0, 'arc', true, true)}
              className="rounded-full bg-white/75 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              播放复合场圆弧
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Kepler ellipse & half-period t₂ */}
      {tab === 3 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold leading-normal text-emerald-700">
              从 N 到速度首次反向（远点 A）用时 t₂
            </div>
            <div className="mt-1.5 text-[21px] font-semibold leading-tight tracking-tight text-slate-900">
              2√3πBy₀³ / (3kq)
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
              半长轴 a = 4y₀，偏心率 e = 1/2，远点速率 vA = vN / 3
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 机械能守恒求半长轴 a</div>
              <div className="mt-0.5 text-slate-600">
                越过 y 轴进入 x &lt; 0 后磁场消失，仅受 O₁ 处 -48q 库仑引力，N 为椭圆近点
              </div>
              <div className="font-medium text-slate-800">
                ½mv₂² - k(48q)q / (2y₀) = -k(48q)q / (2a) → a = 4y₀
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 开普勒第三定律求半周期</div>
              <div className="mt-0.5 text-slate-600">
                速度首次与 vN 反向位于远点 A(-4√3 y₀, -3y₀)，恰经半个周期
              </div>
              <div className="text-slate-600">
                t₂ = π √(m a³ / (48kq²)) = 2√3πBy₀³ / (3kq)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onJumpToScenario('combined', tTotalCombined, 'ellipse', false, true)
              }
              className="rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              定格远点 A 反向
            </button>
            <button
              type="button"
              onClick={() =>
                onJumpToScenario('combined', tArcCombined, 'overview', true, true)
              }
              className="rounded-full bg-white/75 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              从 N 播放椭圆
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
