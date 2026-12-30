import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  NotebookPen,
  RotateCcw,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  ExamQuestionContent,
  QuestionSheet,
} from '../../../core/ui/QuestionSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  OverflowCylinderScene,
  OverflowLabelAnchors,
} from './OverflowCylinderScene';
import { sampleOverflowState } from './solver';
import {
  OVERFLOW_CAMERA_PRESETS,
  OverflowCameraPresetId,
  OverflowSimState,
  T_PEAK_TEMP,
  T_PHASE2_END,
  T_PHASE2_START,
  TOTAL_DURATION_S,
} from './types';
import { AnalysisSheet } from './components/AnalysisSheet';

const CHENGDU_EXAM_QUESTION: ExamQuestionContent = {
  paperTitle: '成都市2024级高中毕业班第一次诊断性检测 第14题',
  stem: [
    '圆柱形导热性良好的光滑气缸竖直固定在水平地面上，纵截面如图所示。气缸右上角和右下角各有一个阀门 K₁ 和 K₂。气缸内长度 h₀ = 20 cm 的液柱及绝热轻质薄活塞将气缸分为 A、B 两部分。初始时，K₁ 打开，K₂ 关闭，液柱稳定后，A、B 气柱长度分别为 h₁ = 90 cm，h₂ = 110 cm，连接阀门的细管及活塞的体积均可忽略，环境初始温度 T₀ = 300 K 且保持不变，液柱密度 ρ = 5 × 10³ kg/m³，大气压强 p₀ = 1.0 × 10⁵ Pa，重力加速度 g 取 10 m/s²。',
  ],
  subQuestions: [
    '(1) 求此时 B 部分气体的压强 pB0；',
    '(2) 现将阀门 K₁ 关闭，K₂ 打开，液柱稳定后，求该过程液柱下降的高度 Δh；',
    '(3) 在 (2) 问操作后，关闭阀门 K₂，再缓慢打开阀门 K₁，同时缓慢改变 B 部分气体的温度，使液柱能从 K₁ 口全部缓慢流出（不计液体流出过程中气缸顶部对液柱的作用力），求 B 部分气体在该过程中温度的最大值 Tm。',
  ],
};

interface OverflowExamViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const OverflowExamView: React.FC<OverflowExamViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OverflowCylinderScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const k1BadgeRef = useRef<HTMLDivElement | null>(null);
  const k2BadgeRef = useRef<HTMLDivElement | null>(null);
  const chamberABadgeRef = useRef<HTMLDivElement | null>(null);
  const liquidBadgeRef = useRef<HTMLDivElement | null>(null);
  const chamberBBadgeRef = useRef<HTMLDivElement | null>(null);
  const beakerBadgeRef = useRef<HTMLDivElement | null>(null);

  const [simState, setSimState] = useState<OverflowSimState>(() =>
    sampleOverflowState(0)
  );
  const simStateRef = useRef<OverflowSimState>(simState);
  simStateRef.current = simState;

  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const [speed, setSpeed] = useState(1.0);
  const [activePreset, setActivePreset] =
    useState<OverflowCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'notes' | 'analysis'
  >('none');

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new OverflowCylinderScene(container, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        if (nextState.t >= TOTAL_DURATION_S - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: OverflowLabelAnchors) => {
        applyProjectedStyle(k1BadgeRef.current, anchors.k1Badge);
        applyProjectedStyle(k2BadgeRef.current, anchors.k2Badge);
        applyProjectedStyle(chamberABadgeRef.current, anchors.chamberABadge);
        applyProjectedStyle(liquidBadgeRef.current, anchors.liquidBadge);
        applyProjectedStyle(chamberBBadgeRef.current, anchors.chamberBBadge);
        applyProjectedStyle(beakerBadgeRef.current, anchors.beakerBadge);
      },
      onClickValveK1: () => {
        const cur = simStateRef.current;
        if (cur.t < T_PHASE2_END - 0.1) {
          sceneRef.current?.seek(T_PHASE2_END);
          setPlaying(true);
          sceneRef.current?.setPlaying(true);
        } else {
          sceneRef.current?.seek(T_PEAK_TEMP);
          setPlaying(false);
          sceneRef.current?.setPlaying(false);
        }
      },
      onClickValveK2: () => {
        sceneRef.current?.seek(T_PHASE2_START);
        setPlaying(true);
        sceneRef.current?.setPlaying(true);
      },
      onClickCylinder: () => {
        const nextPlay = !playingRef.current;
        if (nextPlay && simStateRef.current.t >= TOTAL_DURATION_S - 0.02) {
          sceneRef.current?.seek(0);
        }
        setPlaying(nextPlay);
        sceneRef.current?.setPlaying(nextPlay);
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

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (next && simState.t >= TOTAL_DURATION_S - 0.02) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t]);

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seek(0);
    setPlaying(true);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as OverflowCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleJumpToMoment = useCallback(
    (time: number, camera?: OverflowCameraPresetId, autoPlay = false) => {
      if (camera) {
        setActivePreset(camera);
        sceneRef.current?.setCameraPreset(camera);
      }
      sceneRef.current?.seek(time);
      setPlaying(autoPlay);
      sceneRef.current?.setPlaying(autoPlay);
    },
    []
  );

  const handleResetAll = useCallback(() => {
    setPlaying(false);
    setSpeed(1.0);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const timelineDock = (
    <TimelineBar
      time={simState.t}
      duration={TOTAL_DURATION_S}
      playing={playing}
      speed={speed}
      speeds={[0.25, 0.5, 1, 2]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
      onRestart={handleRestart}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-bleed 3D Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Hidden ONLY when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={k1BadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md opacity-0 ${
            simState.k1Open
              ? 'bg-emerald-600/90 text-white'
              : 'liquid-glass text-slate-600'
          }`}
        >
          K₁ {simState.k1Open ? '开' : '关'}
        </div>

        <div
          ref={k2BadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md opacity-0 ${
            simState.k2Open
              ? 'bg-emerald-600/90 text-white'
              : 'liquid-glass text-slate-600'
          }`}
        >
          K₂ {simState.k2Open ? '开' : '关'}
        </div>

        <div
          ref={chamberABadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          A {simState.hA.toFixed(0)} cm | {simState.pA.toFixed(0)} kPa
        </div>

        <div
          ref={liquidBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          液柱 x = {simState.x.toFixed(1)} cm
        </div>

        <div
          ref={chamberBBadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            simState.atPeakTemp
              ? 'bg-rose-600/92 text-white'
              : 'liquid-glass text-slate-800'
          }`}
        >
          B {simState.hB.toFixed(0)} cm | {simState.pB.toFixed(1)} kPa | {simState.tB.toFixed(1)} K
        </div>

        <div
          ref={beakerBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          已溢出 {simState.drained.toFixed(1)} cm
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (Mobile + Desktop Responsive) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'question' ? 'none' : 'question'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'question'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <FileText className="hidden sm:block h-3.5 w-3.5" />
            题目
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'notes'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <NotebookPen className="hidden sm:block h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'analysis' ? 'none' : 'analysis'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'analysis'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BookOpen className="hidden sm:block h-3.5 w-3.5" />
            解析
          </button>

          <button
            type="button"
            onClick={handleResetAll}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {activePopover === 'question' && (
          <div className="flex w-full justify-center sm:justify-end">
            <QuestionSheet
              question={CHENGDU_EXAM_QUESTION}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="2024-chengdu-yizhen-cylinder-overflow"
              moduleTitle="成都市2024级高中毕业班第一次诊断性检测 第14题"
              isExam
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'analysis' && (
          <div className="flex w-full justify-center sm:justify-end">
            <AnalysisSheet
              state={simState}
              onJumpToMoment={handleJumpToMoment}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={OVERFLOW_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
