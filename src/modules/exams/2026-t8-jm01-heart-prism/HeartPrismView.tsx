import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { HeartPrismLabelAnchors, HeartPrismScene } from './HeartPrismScene';
import {
  CRITICAL_ANGLE_DEG,
  evaluateHeartPrism,
  HEART_PRISM_MILESTONES,
  REFRACTIVE_INDEX,
  T_TOTAL,
  TOTAL_PATH_R,
  TOTAL_TIME_RC,
} from './solver';
import {
  HEART_PRISM_CAMERA_PRESETS,
  HeartPrismCameraPresetId,
  HeartPrismState,
} from './types';

const HEART_PRISM_QUESTION: ExamQuestionContent = {
  paperTitle: '2027届高三T8联考（八省12月联考）物理试卷（JM01） 第13题',
  stem: [
    '13.（10分）如图所示，一透明材料做成的工件的截面 abcd 由两个半圆形与一个等边三角形组合而成，两个半圆形的半径均为 R，圆心分别为 O₁、O₂。e 为圆弧 ad 上一点，eO₁ 与 aO₁ 的夹角为 θ₁ = 60°。一束光线沿截面从 e 点射入，入射角为 45°，经 e 点折射后的光线与 aO₁ 垂直，已知光在真空中的传播速率为 c。',
  ],
  subQuestions: [
    '(1) 求该透明材料的折射率 n；',
    '(2) 求此束光线在该透明材料中传播所用的时间 t（不考虑光线在 bc 边上的反射）。',
  ],
};

interface HeartPrismViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const HeartPrismView: React.FC<HeartPrismViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HeartPrismScene | null>(null);

  const aTagRef = useRef<HTMLDivElement | null>(null);
  const bTagRef = useRef<HTMLDivElement | null>(null);
  const cTagRef = useRef<HTMLDivElement | null>(null);
  const dTagRef = useRef<HTMLDivElement | null>(null);
  const o1TagRef = useRef<HTMLDivElement | null>(null);
  const o2TagRef = useRef<HTMLDivElement | null>(null);
  const eTagRef = useRef<HTMLDivElement | null>(null);
  const fTagRef = useRef<HTMLDivElement | null>(null);
  const gTagRef = useRef<HTMLDivElement | null>(null);
  const angle45TagRef = useRef<HTMLDivElement | null>(null);
  const angle30TagRef = useRef<HTMLDivElement | null>(null);
  const angle60TagRef = useRef<HTMLDivElement | null>(null);
  const angle90TagRef = useRef<HTMLDivElement | null>(null);

  const [simState, setSimState] = useState<HeartPrismState>(() =>
    evaluateHeartPrism(T_TOTAL)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showGeometry, setShowGeometry] = useState(true);
  const [activePreset, setActivePreset] = useState<HeartPrismCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'solution' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new HeartPrismScene(container, {
      onStateChange: (next) => {
        setSimState(next);
        if (next.t >= T_TOTAL - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: HeartPrismLabelAnchors) => {
        applyProjectedStyle(aTagRef.current, anchors.aTag);
        applyProjectedStyle(bTagRef.current, anchors.bTag);
        applyProjectedStyle(cTagRef.current, anchors.cTag);
        applyProjectedStyle(dTagRef.current, anchors.dTag);
        applyProjectedStyle(o1TagRef.current, anchors.o1Tag);
        applyProjectedStyle(o2TagRef.current, anchors.o2Tag);
        applyProjectedStyle(eTagRef.current, anchors.eTag);
        applyProjectedStyle(fTagRef.current, anchors.fTag);
        applyProjectedStyle(gTagRef.current, anchors.gTag);
        applyProjectedStyle(angle45TagRef.current, anchors.angle45Tag);
        applyProjectedStyle(angle30TagRef.current, anchors.angle30Tag);
        applyProjectedStyle(angle60TagRef.current, anchors.angle60Tag);
        applyProjectedStyle(angle90TagRef.current, anchors.angle90Tag);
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
    sceneRef.current?.setShowGeometry(showGeometry);
  }, [showGeometry]);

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
    setSpeed(1);
    setShowGeometry(true);
    setActivePreset('front');
    sceneRef.current?.seek(T_TOTAL);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const preset = id as HeartPrismCameraPresetId;
    setActivePreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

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
          { ref: aTagRef, text: 'a' },
          { ref: bTagRef, text: 'b' },
          { ref: cTagRef, text: 'c' },
          { ref: dTagRef, text: 'd' },
          { ref: o1TagRef, text: 'O₁' },
          { ref: o2TagRef, text: 'O₂' },
        ].map((item) => (
          <div
            key={item.text}
            ref={item.ref}
            className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/75 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md ring-1 ring-white/80"
          >
            {item.text}
          </div>
        ))}

        <div
          ref={eTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
        >
          e 入射
        </div>
        <div
          ref={fTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500/92 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
        >
          f 全反射
        </div>
        <div
          ref={gTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600/92 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
        >
          g 垂直出射
        </div>

        <div
          ref={angle45TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-rose-600 shadow-sm backdrop-blur-md tabular-nums"
        >
          i₁ = 45°
        </div>
        <div
          ref={angle30TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-blue-600 shadow-sm backdrop-blur-md tabular-nums"
        >
          r = 30°
        </div>
        <div
          ref={angle60TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/88 px-2 py-0.5 text-[11px] font-semibold text-amber-700 shadow-sm backdrop-blur-md tabular-nums"
        >
          i₂ = 60° &gt; 45°
        </div>
        <div
          ref={angle90TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/88 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-sm backdrop-blur-md tabular-nums"
        >
          90° 垂直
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
            onClick={() => setShowGeometry((v) => !v)}
            title="法线与角度辅助线"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              showGeometry
                ? 'liquid-glass-active text-blue-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">辅助线</span>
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
            question={HEART_PRISM_QUESTION}
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="2026-t8-jm01-heart-prism"
            moduleTitle="心形透明工件全反射光路"
            isExam
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'solution' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[380px] sm:w-[368px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
              <div>
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  分步解析
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                   2027届高三T8联考（八省12月联考）物理试卷（JM01） 第13题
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
              {/* Live Telemetry Card */}
              <div className="rounded-[20px] bg-white/74 p-3.5 ring-1 ring-white/85">
                <div className="text-[11px] font-medium text-slate-500">当前光程与耗时</div>
                <div className="mt-1 flex items-baseline justify-between gap-3 tabular-nums">
                  <div>
                    <span className="text-[22px] font-semibold tracking-tight text-slate-900">
                      {simState.glassTimeRC.toFixed(2)}
                    </span>
                    <span className="ml-1 text-[12px] font-medium text-slate-500">R / c</span>
                  </div>
                  <div className="text-right text-[12px] font-medium text-slate-600">
                    光程 {simState.glassPathR.toFixed(2)} R
                  </div>
                </div>
                <div className="mt-1.5 text-[11.5px] font-medium text-blue-700">
                  {simState.stageLabel}
                </div>
              </div>

              {/* Step 1 */}
              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (1) 求折射率 n 与临界角 C
                </div>
                <div>法线为半径 O₁e，因折射光线垂直 aO₁，故折射角 r = 90° - 60° = 30°。</div>
                <div className="mt-1 font-medium text-slate-900">
                  n = sin 45° / sin 30° = √2 ≈ {REFRACTIVE_INDEX.toFixed(3)}
                </div>
                <div className="text-slate-600">
                  sin C = 1 / n = √2 / 2，临界角 C = {CRITICAL_ANGLE_DEG}°
                </div>
              </div>

              {/* Step 2 */}
              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (2) ab 边全反射与 bc 边垂直出射
                </div>
                <div>
                  光束由 e 竖直向下射至 ab 边 f 点，等边三角形底角 60°，故入射角 i₂ = 60° &gt; 45° 发生全反射。
                </div>
                <div className="mt-1">
                  第一段光程 s₁ = R sin 60° + (R - R cos 60°) tan 60° = √3 R。
                </div>
                <div>
                  全反射光线恰垂直射向 bc 边 g 点，s₂ = (3√3 / 2) R，总光程 s = (5√3 / 2) R ≈{' '}
                  {TOTAL_PATH_R.toFixed(2)} R。
                </div>
                <div className="mt-1 font-semibold text-emerald-700">
                  v = c / √2，总时间 t = s / v = 5√6 R / (2c) ≈ {TOTAL_TIME_RC.toFixed(2)} R / c
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Bar with Stage Jump Pills + TimelineBar */}
      <BottomStageBar
        presets={HEART_PRISM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="flex flex-col items-center gap-2">
            {/* Key Stage 1-Click Jump Pills */}
            <div className="liquid-glass flex flex-wrap items-center justify-center gap-1 rounded-full p-1">
              {HEART_PRISM_MILESTONES.map((m) => {
                const active = Math.abs(simState.t - m.time) < 0.08;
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
              speeds={[0.25, 0.5, 1]}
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
