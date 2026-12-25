import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import {
  DecayCameraPresetId,
  DecayExamParams,
  SolvedDecaySummary,
} from '../types';

interface SolutionSheetProps {
  params: DecayExamParams;
  summary: SolvedDecaySummary;
  onJumpToMoment: (
    time: number,
    camera: DecayCameraPresetId,
    autoPlay?: boolean,
    forceVectors?: boolean
  ) => void;
  onClose: () => void;
}

type SubTab = 1 | 2 | 3;

export const SolutionSheet: React.FC<SolutionSheetProps> = ({
  params,
  summary,
  onJumpToMoment,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(1);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">分步解析</div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第14题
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

      {/* Sub-question segmented control */}
      <div className="mb-3.5 grid grid-cols-3 gap-0.5 rounded-full bg-slate-900/[0.06] p-1 text-[12px] font-medium">
        {([
          { id: 1 as SubTab, label: '(1) 核反应' },
          { id: 2 as SubTab, label: '(2) 螺旋 v₁' },
          { id: 3 as SubTab, label: '(3) 场强 E' },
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

      {/* Tab 1: Nuclear reaction & momentum conservation */}
      {tab === 1 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-rose-700">新核质量 m&apos;</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  234m
                </span>
              </div>
            </div>
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-blue-700">新核电荷量 q&apos;</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  90e
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① α 衰变核反应方程</div>
              <div className="mt-1 font-medium text-slate-800">
                <sup>238</sup><sub>92</sub>U → <sup>234</sup><sub>90</sub>Th + <sup>4</sup><sub>2</sub>He
              </div>
              <div className="mt-0.5 text-slate-600">
                质量数守恒 238 = 234 + 4，电荷数守恒 92 = 90 + 2
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 衰变瞬间动量守恒</div>
              <div className="mt-0.5 text-slate-600">
                234m v₁ = 4m v<sub>α</sub> → v<sub>α</sub> / v₁ = 117 / 2 = 58.5
              </div>
              <div className="text-slate-600">
                动能比 E<sub>k新</sub> / E<sub>kα</sub> = m<sub>α</sub> / m&apos; = 2 / 117
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToMoment(0, 'decay', true, true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            近景演示 α 衰变分裂
          </button>
        </div>
      )}

      {/* Tab 2: Helical motion & cylinder tangency */}
      {tab === 2 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
            <div className="text-[11px] font-semibold leading-normal text-rose-700">
              衰变瞬间新核速度 v₁
            </div>
            <div className="mt-1.5 text-[22px] font-semibold leading-tight tracking-tight text-slate-900">
              5eBd / (52m sinθ)
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500 tabular-nums">
              当前 R = {summary.thRadiusD.toFixed(2)} d，螺距 {summary.thPitchD.toFixed(2)} d（θ = {params.thetaDeg}°）
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 垂直磁场分运动与相切几何</div>
              <div className="mt-0.5 text-slate-600">
                新核做等距螺旋运动，截面投影圆过中心轴并与筒壁相切
              </div>
              <div className="font-medium text-slate-800">
                2R = d / 2 → 回旋半径 R = d / 4
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 洛伦兹力提供向心力</div>
              <div className="mt-0.5 text-slate-600">
                q&apos; (v₁ sinθ) B = m&apos; (v₁ sinθ)² / R
              </div>
              <div className="text-slate-600">
                代入 q&apos; = 90e，m&apos; = 234m，R = d / 4 得 v₁ = 5eBd / (52m sinθ)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tThKey, 'axial', false, true)}
              className="rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              筒内截面看相切
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(0, 'overview', true, false)}
              className="rounded-full bg-white/75 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              全景播放螺旋
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Electric field strength E */}
      {tab === 3 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
            <div className="text-[11px] font-semibold leading-normal text-blue-700">
              电容器极板间场强 E
            </div>
            <div className="mt-1.5 text-[22px] font-semibold leading-tight tracking-tight text-slate-900">
              2025eB²d / (32m)
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500 tabular-nums">
              最高点 y<sub>max</sub> = {summary.alphaPeakYD.toFixed(2)} d（相切条件 0.50 d）
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① α 粒子与上极板相切</div>
              <div className="mt-0.5 text-slate-600">
                竖直加速度 a<sub>α</sub> = q<sub>α</sub>E / m<sub>α</sub> = eE / (2m)
              </div>
              <div className="text-slate-600">
                (v<sub>α</sub> sinθ)² = 2 a<sub>α</sub> (d / 2) → E<sub>kα</sub> = eEd / sin²θ
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 联立动能比消去 θ</div>
              <div className="mt-0.5 text-slate-600">
                ½ (234m) v₁² = (2 / 117) E<sub>kα</sub>
              </div>
              <div className="text-slate-600">
                代入 v₁ 得 E = 2025eB²d / (32m)（结果与 θ 无关）
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tAlphaKey, 'capacitor', false, true)}
              className="rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              定格上极板相切
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(0, 'capacitor', true, false)}
              className="rounded-full bg-white/75 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              慢放电场抛物
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
