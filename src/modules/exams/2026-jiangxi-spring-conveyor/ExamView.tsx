import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  FileText,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  ExamQuestionContent,
  QuestionSheet,
} from '../../../core/ui/QuestionSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { ExamPhysicsSolver } from './solver';
import { SceneLabelAnchors, SpringConveyorScene } from './SpringConveyorScene';
import {
  DEFAULT_EXAM_PARAMS,
  EXAM_CAMERA_PRESETS,
  ExamCameraPresetId,
  ExamParams,
  SimulationState,
} from './types';
import { ParamsPopover } from './components/ParamsPopover';
import { SolutionSheet } from './components/SolutionSheet';
import { TelemetrySheet } from './components/TelemetrySheet';

const SPRING_CONVEYOR_QUESTION: ExamQuestionContent = {
  paperTitle: '2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第15题',
  stem: [
    '15. 如图所示，一高 H = 0.8 m 的水平高台上放置有两个质量分别为 m₁ = 1 kg 和 m₂ = 2 kg 的小物块 a、b，两者通过一长 l = 4.9 cm 的细线压缩一弹簧（弹簧与 a、b 不拴接），高台左侧嵌入一顺时针匀速转动的足够长水平传送带，其滚轮半径 r = 5 cm。现烧断细线，弹簧恢复原长时立即将其撤走，此时 a 恰好向左滑上传送带，b 恰好向右离开高台。a 最终恰停在高台最右端，b 每次与水平地面碰撞过程中竖直方向上的速度大小均减半。',
    '已知 a 与高台和传送带间的动摩擦因数均为 μ₁ = 0.5，b 与高台间的动摩擦因数为 μ₂ = 0.25，与水平地面间的动摩擦因数为 μ₃ = 0.1，弹簧初始储存的弹性势能为 Ep = 4.2 J，b 第一次与地面碰撞的位置距离高台右端的水平距离 d₁ = 0.4 m，重力加速度 g 取 10 m/s²，a、b 均可视为质点，b 与地面碰撞时间极短，不计空气阻力。求：',
  ],
  subQuestions: [
    '(1) a 滑上传送带时的速度大小 va；',
    '(2) 弹簧的原长 L 及传送带滚轮转动的角速度大小 ω；',
    '(3) b 最终停止运动时距离高台右端的水平距离 d₀。',
  ],
};

interface ExamViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const ExamView: React.FC<ExamViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SpringConveyorScene | null>(null);

  // 3D-tracked DOM pill refs (60fps imperative updates, zero React re-renders)
  const blockATagRef = useRef<HTMLDivElement | null>(null);
  const blockBTagRef = useRef<HTMLDivElement | null>(null);
  const springHintRef = useRef<HTMLDivElement | null>(null);
  const impact1TagRef = useRef<HTMLDivElement | null>(null);
  const impact3TagRef = useRef<HTMLDivElement | null>(null);
  const rollerTagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<ExamParams>(DEFAULT_EXAM_PARAMS);
  const solver = useMemo(() => new ExamPhysicsSolver(params), [params]);

  const [simState, setSimState] = useState<SimulationState>(() => solver.sample(0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.25);
  const [showVectors, setShowVectors] = useState(false);
  const [activePreset, setActivePreset] = useState<ExamCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'question' | 'notes' | 'solution' | 'telemetry' | 'params'>('none');

  const isCustomParams =
    Math.abs(params.Ep - DEFAULT_EXAM_PARAMS.Ep) > 1e-4 ||
    Math.abs(params.omega - DEFAULT_EXAM_PARAMS.omega) > 1e-4 ||
    Math.abs(params.mu3 - DEFAULT_EXAM_PARAMS.mu3) > 1e-4 ||
    Math.abs(params.H - DEFAULT_EXAM_PARAMS.H) > 1e-4;

  // Initialize Three.js scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SpringConveyorScene(container, DEFAULT_EXAM_PARAMS, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        const dur = sceneRef.current?.getSolver().summary.totalDuration;
        if (dur !== undefined && nextState.t >= dur - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: SceneLabelAnchors) => {
        applyProjectedStyle(blockATagRef.current, anchors.blockA);
        applyProjectedStyle(blockBTagRef.current, anchors.blockB);
        applyProjectedStyle(springHintRef.current, anchors.springHint);
        applyProjectedStyle(impact1TagRef.current, anchors.impact1);
        applyProjectedStyle(impact3TagRef.current, anchors.impact3);
        applyProjectedStyle(rollerTagRef.current, anchors.rollerInfo);
      },
      onBurnString: () => {
        setPlaying(true);
        sceneRef.current?.setPlaying(true);
      },
      onFocusPreset: (preset) => {
        setActivePreset(preset);
        sceneRef.current?.setCameraPreset(preset);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync params to 3D scene
  const isFirstMountRef = useRef(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    sceneRef.current?.updateParams(params);
  }, [params]);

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
      if (next && simState.t >= solver.summary.totalDuration - 0.005) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t, solver.summary.totalDuration]);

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
    const id = presetId as ExamCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleJumpToMoment = useCallback(
    (time: number, camera: ExamCameraPresetId, autoPlay = false) => {
      setActivePreset(camera);
      sceneRef.current?.setCameraPreset(camera);
      sceneRef.current?.seek(time);
      setPlaying(autoPlay);
      sceneRef.current?.setPlaying(autoPlay);
    },
    []
  );

  const handleResetAll = useCallback(() => {
    setPlaying(false);
    setParams(DEFAULT_EXAM_PARAMS);
    setSpeed(0.25);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const timelineDock = (
    <TimelineBar
      time={simState.t}
      duration={solver.summary.totalDuration}
      playing={playing}
      speed={speed}
      speeds={[0.1, 0.25, 0.5, 1]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
      onRestart={handleRestart}
    />
  );

  const bSpeed = Math.hypot(simState.bvx, simState.bvy);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-bleed 3D Laboratory Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (zero React style opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={blockATagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-rose-700 tabular-nums opacity-0 transition-opacity duration-150"
        >
          a {Math.abs(simState.avx).toFixed(2)} m/s
        </div>

        <div
          ref={blockBTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-blue-700 tabular-nums opacity-0 transition-opacity duration-150"
        >
          b {bSpeed.toFixed(2)} m/s
        </div>

        <div
          ref={springHintRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          点击烧断细线
        </div>

        <div
          ref={impact1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          d₁ {solver.summary.d1.toFixed(2)} m
        </div>

        <div
          ref={impact3TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          d₀ {solver.summary.d0.toFixed(2)} m
        </div>

        <div
          ref={rollerTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0"
        >
          r 5 cm  ω {params.omega.toFixed(0)} rad/s
        </div>
      </div>

      {/* Top-Right Minimal iOS 26 Liquid Glass Controls */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'question' ? 'none' : 'question'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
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
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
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
            onClick={() => setShowVectors((v) => !v)}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              showVectors
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Compass className="hidden sm:block h-3.5 w-3.5" />
            矢量
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'solution' ? 'none' : 'solution'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'solution'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BookOpen className="hidden sm:block h-3.5 w-3.5" />
            解析
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'telemetry' ? 'none' : 'telemetry'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'telemetry'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Activity className="hidden sm:block h-3.5 w-3.5" />
            图像
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'params' ? 'none' : 'params'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
            参数
            {isCustomParams && (
              <span className="text-[10px] font-semibold text-amber-600">改</span>
            )}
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
              question={SPRING_CONVEYOR_QUESTION}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="2026-jiangxi-spring-conveyor"
              moduleTitle="2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第15题"
              isExam
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'solution' && (
          <div className="flex w-full justify-center sm:justify-end">
            <SolutionSheet
              params={params}
              summary={solver.summary}
              currentTime={simState.t}
              onJumpToMoment={handleJumpToMoment}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'telemetry' && (
          <div className="flex w-full justify-center sm:justify-end">
            <TelemetrySheet
              solver={solver}
              state={simState}
              onSeek={handleSeek}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsPopover
              params={params}
              onChange={(patch) => setParams((prev) => ({ ...prev, ...patch }))}
              onResetExamDefaults={() => setParams(DEFAULT_EXAM_PARAMS)}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={EXAM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
