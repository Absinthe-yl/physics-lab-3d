import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  FileText,
  NotebookPen,
  RotateCcw,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { ExamQuestionContent, QuestionSheet } from '../../../core/ui/QuestionSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { FrameBounceLabelAnchors, FrameBounceScene } from './FrameBounceScene';
import {
  ENTRY_CHARGE_C,
  evaluateFrameBounce,
  FRAME_MILESTONES,
  Q1_HEAT_J,
  Q2_HEAT_J,
  Q_TOTAL_J,
  T3_BOUNCE,
  T_TOTAL,
} from './solver';
import {
  FRAME_BOUNCE_CAMERA_PRESETS,
  FrameBounceCameraPresetId,
  FrameBounceState,
} from './types';

const FRAME_BOUNCE_QUESTION: ExamQuestionContent = {
  paperTitle: '2027届高三T8联考（八省12月联考）物理试卷（JM01） 第15题',
  stem: [
    '15.（18分）如图所示，水平地面上方有一个竖直截面为矩形 MNPQ 的匀强磁场，磁场 MN 长为 4.3 m，MQ 长为 2.9 m，磁场方向垂直纸面向里。边长 l = 0.5 m 的单匝匀质正方形刚性导线框 abcd 位于磁场上方，线框的 cd 边到磁场上边界 MN 的距离 h = 0.8 m，ad 边与磁场的左边界 MQ 在同一条竖直线上，线框质量为 m = 1 kg，电阻 R = 0.1 Ω。',
    '将线框以水平方向的初速度 v₀ = 4 m/s 抛出，线框恰好能匀速进入磁场。线框与地面间的动摩擦因数 μ = 0.1，当线框与地面碰撞时，相互作用时间极短，相互作用力极大，碰撞后竖直方向的分速度大小变为碰前的 0.75。线框在运动的全过程中始终处于同一竖直平面，且 ab 边始终与地面保持平行，空气阻力不计，忽略电磁辐射，g 取 10 m/s²。',
  ],
  subQuestions: [
    '(1) 求线框进入磁场过程中通过线框的电荷量；',
    '(2) 求线框第一次落地弹起时竖直方向的速度大小；',
    '(3) 求线框将要进入磁场到完全离开磁场的过程中线框上产生的焦耳热。',
  ],
};

interface FrameBounceViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const FrameBounceView: React.FC<FrameBounceViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FrameBounceScene | null>(null);

  const mTagRef = useRef<HTMLDivElement | null>(null);
  const nTagRef = useRef<HTMLDivElement | null>(null);
  const pTagRef = useRef<HTMLDivElement | null>(null);
  const qTagRef = useRef<HTMLDivElement | null>(null);
  const fieldBTagRef = useRef<HTMLDivElement | null>(null);
  const frameTagRef = useRef<HTMLDivElement | null>(null);
  const velTagRef = useRef<HTMLDivElement | null>(null);
  const forceTagRef = useRef<HTMLDivElement | null>(null);
  const bounceTagRef = useRef<HTMLDivElement | null>(null);

  const [simState, setSimState] = useState<FrameBounceState>(() =>
    evaluateFrameBounce(0)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [showVectors, setShowVectors] = useState(true);
  const [activePreset, setActivePreset] = useState<FrameBounceCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'solution' | 'notes'
  >('none');

  // Precompute vx(t) & Q(t) SVG polyline paths for the Solution sheet
  const chartPaths = useMemo(() => {
    const W = 280;
    const H = 88;
    const samples = 120;
    const vxPts: string[] = [];
    const qPts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = (T_TOTAL * i) / samples;
      const st = evaluateFrameBounce(t);
      const x = (t / T_TOTAL) * W;
      const yVx = H - (st.vx / 4.5) * (H - 12) - 6;
      const yQ = H - (st.jouleHeatJ / 8.2) * (H - 12) - 6;
      vxPts.push(`${x.toFixed(1)},${yVx.toFixed(1)}`);
      qPts.push(`${x.toFixed(1)},${yQ.toFixed(1)}`);
    }
    return { W, H, vxLine: vxPts.join(' '), qLine: qPts.join(' ') };
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new FrameBounceScene(container, {
      onStateChange: (next) => {
        setSimState(next);
        if (next.t >= T_TOTAL - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: FrameBounceLabelAnchors) => {
        applyProjectedStyle(mTagRef.current, anchors.mTag);
        applyProjectedStyle(nTagRef.current, anchors.nTag);
        applyProjectedStyle(pTagRef.current, anchors.pTag);
        applyProjectedStyle(qTagRef.current, anchors.qTag);
        applyProjectedStyle(fieldBTagRef.current, anchors.fieldBTag);
        applyProjectedStyle(frameTagRef.current, anchors.frameTag);
        applyProjectedStyle(velTagRef.current, anchors.velTag);
        applyProjectedStyle(forceTagRef.current, anchors.forceTag);
        applyProjectedStyle(bounceTagRef.current, anchors.bounceTag);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    sceneRef.current?.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    sceneRef.current?.setShowVectors(showVectors);
  }, [showVectors]);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (next && simState.t >= T_TOTAL - 0.02) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t]);

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seek(0);
    setPlaying(true);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(0.5);
    setShowVectors(true);
    setActivePreset('front');
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const preset = id as FrameBounceCameraPresetId;
    setActivePreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const cursorX = (simState.t / T_TOTAL) * chartPaths.W;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* 3D WebGL Canvas */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D Floating Glass Labels (hidden when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {[
          { ref: mTagRef, text: 'M' },
          { ref: nTagRef, text: 'N' },
          { ref: pTagRef, text: 'P' },
          { ref: qTagRef, text: 'Q' },
        ].map((item) => (
          <div
            key={item.text}
            ref={item.ref}
            className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/78 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md ring-1 ring-white/80"
          >
            {item.text}
          </div>
        ))}

        <div
          ref={fieldBTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/12 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 backdrop-blur-md ring-1 ring-blue-500/20"
        >
          匀强磁场 B = 1 T（向里）
        </div>

        <div
          ref={frameTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/82 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-sm backdrop-blur-md tabular-nums"
        >
          线框 abcd{simState.currentA > 0.2 ? ` I = ${simState.currentA.toFixed(1)} A` : ''}
        </div>

        <div
          ref={velTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          vx={simState.vx.toFixed(2)} vy={simState.vy.toFixed(2)}
        </div>

        <div
          ref={forceTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          F安 = {Math.hypot(simState.fax, simState.fay).toFixed(1)} N
        </div>

        <div
          ref={bounceTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-50/92 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 shadow-sm ring-1 ring-rose-300/60 tabular-nums"
        >
          触地反弹 vx: 4 → 2.6 m/s
        </div>
      </div>

      {/* Top-Right Floating Action Bar */}
      <div className="pointer-events-none fixed right-3 sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2">
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'question' ? 'none' : 'question'))
            }
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'question'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>题目</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'solution' ? 'none' : 'solution'))
            }
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'solution'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>解析</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))
            }
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'notes'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            <span>笔记</span>
          </button>

          <button
            type="button"
            onClick={() => setShowVectors((v) => !v)}
            title="显示速度与安培力矢量"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              showVectors
                ? 'liquid-glass-active text-blue-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">矢量</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Popover Sheets */}
        {activePopover === 'question' && (
          <QuestionSheet
            question={FRAME_BOUNCE_QUESTION}
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="2026-t8-jm01-frame-bounce"
            moduleTitle="线框平抛入磁场触地反弹"
            isExam
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'solution' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[388px] sm:w-[376px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
              <div>
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  分步解析与图像
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                  2027届高三T8联考（八省12月联考）物理试卷（JM01） 第15题
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="lab-scroll flex-1 space-y-3 overflow-y-auto pr-0.5">
              {/* Primary Telemetry + Synced vx-t / Q-t Graph */}
              <div className="rounded-[20px] bg-white/74 p-3.5 ring-1 ring-white/85">
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">累计焦耳热 Q</div>
                    <div className="text-[22px] font-semibold tracking-tight text-slate-900">
                      {simState.jouleHeatJ.toFixed(2)}
                      <span className="ml-1 text-[12px] font-medium text-slate-500">J</span>
                    </div>
                  </div>
                  <div className="text-right text-[12px] font-medium text-slate-700">
                    <div>vx = {simState.vx.toFixed(2)} m/s</div>
                    <div>vy = {simState.vy.toFixed(2)} m/s</div>
                  </div>
                </div>
                <div className="mt-1 text-[11.5px] font-medium text-blue-700">
                  {simState.stageLabel}
                </div>

                {/* Live vx-t & Q-t Curve */}
                <div className="mt-2.5 rounded-xl bg-slate-50/90 p-2 ring-1 ring-slate-900/[0.05]">
                  <div className="mb-1 flex items-center justify-between text-[10.5px] font-medium">
                    <span className="text-emerald-700">水平速度 vx(t)</span>
                    <span className="text-amber-700">累计焦耳热 Q(t)</span>
                  </div>
                  <svg
                    viewBox={`0 0 ${chartPaths.W} ${chartPaths.H}`}
                    className="h-[84px] w-full overflow-visible"
                  >
                    <line
                      x1={(T3_BOUNCE / T_TOTAL) * chartPaths.W}
                      y1={4}
                      x2={(T3_BOUNCE / T_TOTAL) * chartPaths.W}
                      y2={chartPaths.H - 4}
                      stroke="#fda4af"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2"
                      points={chartPaths.vxLine}
                    />
                    <polyline
                      fill="none"
                      stroke="#d97706"
                      strokeWidth="2"
                      points={chartPaths.qLine}
                    />
                    <line
                      x1={cursorX}
                      y1={2}
                      x2={cursorX}
                      y2={chartPaths.H - 2}
                      stroke="#0f172a"
                      strokeWidth="1.3"
                    />
                  </svg>
                </div>
              </div>

              {/* Sub-question derivations */}
              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (1) 匀速进入电荷量 q = {ENTRY_CHARGE_C.toFixed(1)} C
                </div>
                <div>
                  下落 h = 0.8 m 得 vy₁ = √(2gh) = 4 m/s；匀速进入时 B²l²vy₁ / R = mg，解得 B = 1 T。
                </div>
                <div className="font-medium text-slate-900">
                  q = ΔΦ / R = Bl² / R = 2.5 C
                </div>
              </div>

              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (2) 首次触地弹起竖直速度 vy₃ = 6 m/s
                </div>
                <div>
                  完全进入磁场后 cd 距地 2.4 m，磁通量不变无感应电流，触地前 vy₂ = √(4² + 2×10×2.4) = 8 m/s。
                </div>
                <div className="font-medium text-slate-900">
                  弹起竖直速度 vy₃ = 0.75 × 8 = 6 m/s
                </div>
              </div>

              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (3) 全过程总焦耳热 Q = {Q_TOTAL_J.toFixed(2)} J（239/32 J）
                </div>
                <div>进入阶段：Q₁ = mgl = {Q1_HEAT_J.toFixed(0)} J。</div>
                <div>
                  触地瞬间 xbc = 4.2 m &lt; 4.3 m，仍在磁场内！摩擦冲量 If = μm(vy₃ + vy₂) = 1.4 N s，故弹起水平速度 vx₁ = 4 - 1.4 = 2.6 m/s。
                </div>
                <div>
                  在空中穿出右边界 NP：-B²l³ / R = m(vx₂ - vx₁) ⇒ vx₂ = 1.35 m/s，Q₂ = ½m(2.6² - 1.35²) ={' '}
                  {Q2_HEAT_J.toFixed(5)} J。
                </div>
                <div className="mt-0.5 font-semibold text-emerald-700">
                  总焦耳热 Q = Q₁ + Q₂ = 239/32 J ≈ {Q_TOTAL_J.toFixed(2)} J
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Bar */}
      <BottomStageBar
        presets={FRAME_BOUNCE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="flex flex-col items-center gap-2">
            <div className="liquid-glass flex flex-wrap items-center justify-center gap-1 rounded-full p-1">
              {FRAME_MILESTONES.map((m) => {
                const active = Math.abs(simState.t - m.time) < 0.03;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSeek(m.time)}
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      active
                        ? 'liquid-glass-active text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <TimelineBar
              time={simState.t}
              duration={T_TOTAL}
              playing={playing}
              speed={speed}
              speeds={[0.1, 0.25, 0.5, 1]}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onSpeedChange={setSpeed}
              onRestart={handleRestart}
            />
          </div>
        }
      />
    </div>
  );
};
