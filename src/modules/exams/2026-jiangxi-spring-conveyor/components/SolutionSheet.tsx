import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import { ExamCameraPresetId, ExamParams, SolvedExamSummary } from '../types';

interface SolutionSheetProps {
  params: ExamParams;
  summary: SolvedExamSummary;
  currentTime: number;
  onJumpToMoment: (time: number, camera: ExamCameraPresetId, autoPlay?: boolean) => void;
  onClose: () => void;
}

type SubTab = 1 | 2 | 3;

export const SolutionSheet: React.FC<SolutionSheetProps> = ({
  params,
  summary,
  currentTime,
  onJumpToMoment,
  onClose,
}) => {
  const [tab, setTab] = useState<SubTab>(1);

  const b1 = summary.bounces[0];
  const b2 = summary.bounces[1];
  const b3 = summary.bounces[2];

  const f1 = params.mu1 * params.m1 * params.g;
  const f2 = params.mu2 * params.m2 * params.g;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">分步解析</div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第15题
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
          { id: 1 as SubTab, label: '(1) 动量初速' },
          { id: 2 as SubTab, label: '(2) 原长与 ω' },
          { id: 3 as SubTab, label: '(3) 碰地总距' },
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

      {/* Tab 1: Sub-question (1) */}
      {tab === 1 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold leading-normal text-rose-700">
              滑上传送带速度 v<sub>a</sub>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-900">
                {summary.va.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-400">m/s</span>
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
              v<sub>b</sub> = {summary.vb.toFixed(2)} m/s   t₁ = {summary.tDrop.toFixed(2)} s
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 平抛求 b 离开高台速度</div>
              <div className="mt-0.5 text-slate-600">
                H = ½ g t₁² → t₁ = {summary.tDrop.toFixed(2)} s
              </div>
              <div className="text-slate-600">
                v<sub>b</sub> = d₁ / t₁ = {summary.d1.toFixed(2)} / {summary.tDrop.toFixed(2)} = {summary.vb.toFixed(2)} m/s
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 弹开过程合外力为零</div>
              <div className="mt-0.5 text-slate-600">
                μ₁m₁g = {f1.toFixed(1)} N，μ₂m₂g = {f2.toFixed(1)} N（等大反向）
              </div>
              <div className="text-slate-600">
                m₁v<sub>a</sub> = m₂v<sub>b</sub> → v<sub>a</sub> = {summary.va.toFixed(2)} m/s
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onJumpToMoment(0, 'platform', true)}
              className="flex items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              演示弹开过程
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tSpring, 'platform', false)}
              className={`rounded-full py-2 text-[12px] font-medium transition cursor-pointer ${
                Math.abs(currentTime - summary.tSpring) < 0.02
                  ? 'bg-rose-600 text-white'
                  : 'bg-white/75 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
              }`}
            >
              定格分离瞬间
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Sub-question (2) */}
      {tab === 2 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-slate-600">弹簧原长 L</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {summary.L.toFixed(3)}
                </span>
                <span className="text-[11px] font-medium text-slate-400">m</span>
              </div>
            </div>
            <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-rose-700">滚轮角速度 ω</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {params.omega.toFixed(1)}
                </span>
                <span className="text-[11px] font-medium text-slate-400">rad/s</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-[20px] bg-white/52 p-3.5 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/75 tabular-nums">
            <div className="border-b border-slate-900/[0.06] pb-2">
              <div className="font-semibold text-slate-900">① 能量守恒求弹簧原长</div>
              <div className="mt-0.5 text-slate-600">
                m₁x₁ = m₂x₂ → x₁ = {(summary.x1 * 100).toFixed(0)} cm，x₂ = {(summary.x2 * 100).toFixed(0)} cm
              </div>
              <div className="text-slate-600">
                L = l + x₁ + x₂ = {summary.L.toFixed(3)} m
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">② 传送带返程与高台减速</div>
              <div className="mt-0.5 text-slate-600">
                a 最左距高台 {summary.aMaxBeltDist.toFixed(2)} m，共速 v₀ = {summary.v0.toFixed(2)} m/s
              </div>
              <div className="text-slate-600">
                μ₁m₁gL = ½ m₁v₀² → ω = v₀ / r = {params.omega.toFixed(1)} rad/s
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tATurn, 'conveyor', false)}
              className="rounded-full bg-white/75 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              最左折返
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tASync, 'conveyor', false)}
              className="rounded-full bg-white/75 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              带面共速
            </button>
            <button
              type="button"
              onClick={() => onJumpToMoment(summary.tAStop, 'platform', false)}
              className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              恰停右端
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Sub-question (3) */}
      {tab === 3 && (
        <div className="space-y-3">
          <div className="rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 tabular-nums">
            <div className="text-[11px] font-semibold text-blue-700">
              b 最终静止水平距离 d₀
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-900">
                {summary.d0.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-400">m</span>
            </div>
            <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
              碰撞冲量 I<sub>f</sub> = μ₃ Δp<sub>y</sub> → Δv<sub>x</sub> = μ₃(v<sub>y前</sub> + v<sub>y后</sub>)
            </div>
          </div>

          <div className="space-y-1.5 rounded-[20px] bg-white/52 p-3 text-[11.5px] text-slate-700 ring-1 ring-white/75 tabular-nums">
            {[b1, b2, b3].map((ev) => {
              if (!ev) return null;
              const active = Math.abs(currentTime - ev.time) < 0.04;
              const stoppedHoriz = ev.vxAfter <= 1e-5;
              return (
                <button
                  key={ev.index}
                  type="button"
                  onClick={() => onJumpToMoment(ev.time, 'bounce', false)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white/70 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="font-semibold">
                      第 {ev.index} 次碰地 ({ev.dFromEdge.toFixed(2)} m)
                    </div>
                    <div className={active ? 'text-blue-100' : 'text-slate-500'}>
                      v<sub>y</sub> {ev.vyBefore.toFixed(1)}→{ev.vyAfter.toFixed(1)} m/s，
                      {stoppedHoriz
                        ? <>v<sub>x</sub> 减至 0</>
                        : <>v<sub>x</sub>→{ev.vxAfter.toFixed(2)} m/s</>}
                    </div>
                  </div>
                  <div className="text-right font-semibold">
                    {stoppedHoriz ? '水平停' : `+${ev.nextDeltaX.toFixed(2)} m`}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onJumpToMoment(summary.tSpring, 'bounce', true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            慢放平抛与三次碰地
          </button>
        </div>
      )}
    </div>
  );
};
