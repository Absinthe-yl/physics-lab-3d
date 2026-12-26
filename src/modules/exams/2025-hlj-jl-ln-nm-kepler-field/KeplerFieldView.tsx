import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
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
import { KeplerFieldScene, KeplerLabelAnchors } from './KeplerFieldScene';
import { KeplerFieldSolver } from './solver';
import {
  DEFAULT_KEPLER_PARAMS,
  KEPLER_CAMERA_PRESETS,
  KeplerCameraPresetId,
  KeplerFieldParams,
  KeplerSimMode,
  KeplerSimState,
} from './types';
import { SolutionSheet } from './components/SolutionSheet';
import { TelemetrySheet } from './components/TelemetrySheet';

const KEPLER_EXAM_QUESTION: ExamQuestionContent = {
  paperTitle: '2025年黑龙江、吉林、辽宁、内蒙古高考真题 第15题',
  stem: [
    '15. 如图，在 xOy 平面第一、四象限内存在垂直平面向里的匀强磁场，磁感应强度大小为 B，一带正电的粒子从 M(0, -y₀) 点射入磁场，速度方向与 y 轴正方向夹角 θ = 30°，从 N(0, y₀) 点射出磁场。已知粒子的电荷量为 q（q > 0），质量为 m，忽略粒子重力及磁场边缘效应。',
  ],
  subQuestions: [
    '(1) 求粒子射入磁场的速度大小 v₁ 和在磁场中运动的时间 t₁。',
    '(2) 若在 xOy 平面内某点固定一负点电荷，电荷量为 48q，粒子质量取 m = B²y₀³ / k（k 为静电力常量），粒子仍沿 (1) 中的轨迹从 M 点运动到 N 点，求射入磁场的速度大小 v₂。',
    '(3) 在 (2) 问条件下，粒子从 N 点射出磁场开始，经时间 t₂ 速度方向首次与 N 点速度方向相反，求 t₂（电荷量为 Q 的点电荷产生的电场中，取无限远处的电势为 0 时，与该点电荷距离为 r 处的电势 φ = kQ / r）。',
  ],
};

interface KeplerFieldViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const KeplerFieldView: React.FC<KeplerFieldViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<KeplerFieldScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const particleTagRef = useRef<HTMLDivElement | null>(null);
  const chargeQTagRef = useRef<HTMLDivElement | null>(null);
  const landmarkMTagRef = useRef<HTMLDivElement | null>(null);
  const landmarkNTagRef = useRef<HTMLDivElement | null>(null);
  const landmarkATagRef = useRef<HTMLDivElement | null>(null);
  const fieldBTagRef = useRef<HTMLDivElement | null>(null);
  const vNTagRef = useRef<HTMLDivElement | null>(null);
  const vATagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<KeplerFieldParams>(DEFAULT_KEPLER_PARAMS);
  const solver = useMemo(() => new KeplerFieldSolver(params), [params]);

  const [simState, setSimState] = useState<KeplerSimState>(() => solver.sample(0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [showVectors, setShowVectors] = useState(false);
  const [activePreset, setActivePreset] = useState<KeplerCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'notes' | 'solution' | 'telemetry'
  >('none');

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new KeplerFieldScene(container, DEFAULT_KEPLER_PARAMS, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        const dur = sceneRef.current?.getSolver().summary.totalDuration;
        if (dur !== undefined && nextState.t >= dur - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: KeplerLabelAnchors) => {
        applyProjectedStyle(particleTagRef.current, anchors.particleTag);
        applyProjectedStyle(chargeQTagRef.current, anchors.chargeQTag);
        applyProjectedStyle(landmarkMTagRef.current, anchors.landmarkMTag);
        applyProjectedStyle(landmarkNTagRef.current, anchors.landmarkNTag);
        applyProjectedStyle(landmarkATagRef.current, anchors.landmarkATag);
        applyProjectedStyle(fieldBTagRef.current, anchors.fieldBTag);
        applyProjectedStyle(vNTagRef.current, anchors.vNTag);
        applyProjectedStyle(vATagRef.current, anchors.vATag);
      },
      onTogglePlay: () => {
        setPlaying((prev) => {
          const next = !prev;
          const activeSolver = sceneRef.current?.getSolver();
          if (next && activeSolver) {
            sceneRef.current?.setPlaying(true);
          } else {
            sceneRef.current?.setPlaying(false);
          }
          return next;
        });
      },
      onJumpToLandmark: (landmark) => {
        const activeSolver = sceneRef.current?.getSolver();
        if (!activeSolver) return;
        const { tArc, totalDuration } = activeSolver.summary;
        const targetTime =
          landmark === 'M' ? 0 : landmark === 'N' ? tArc : totalDuration;
        setPlaying(false);
        sceneRef.current?.setPlaying(false);
        sceneRef.current?.seek(targetTime);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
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

  const handleModeChange = useCallback((mode: KeplerSimMode) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    setParams({ mode });
  }, []);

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
    const id = presetId as KeplerCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleJumpToScenario = useCallback(
    (
      mode: KeplerSimMode,
      time: number,
      camera: KeplerCameraPresetId,
      autoPlay = false,
      forceVectors?: boolean
    ) => {
      setParams({ mode });
      sceneRef.current?.updateParams({ mode });
      if (forceVectors !== undefined) {
        setShowVectors(forceVectors);
        sceneRef.current?.setShowVectors(forceVectors);
      }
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
    setParams(DEFAULT_KEPLER_PARAMS);
    setSpeed(1.0);
    setShowVectors(false);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setShowVectors(false);
    sceneRef.current?.updateParams(DEFAULT_KEPLER_PARAMS);
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const timelineDock = (
    <TimelineBar
      time={simState.t}
      duration={solver.summary.totalDuration}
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

      {/* 3D-Tracked Floating Glass Badges (hidden only in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={particleTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          +q 粒子
        </div>

        <div
          ref={chargeQTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 tabular-nums opacity-0"
        >
          -48q 固定电荷
        </div>

        <div
          ref={landmarkMTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 opacity-0"
        >
          M 入口
        </div>

        <div
          ref={landmarkNTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 opacity-0"
        >
          {params.mode === 'combined' ? 'N 近点' : 'N 出射'}
        </div>

        <div
          ref={landmarkATagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          A 远点
        </div>

        <div
          ref={fieldBTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0"
        >
          匀强磁场 B ⊗
        </div>

        <div
          ref={vNTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 opacity-0"
        >
          vN
        </div>

        <div
          ref={vATagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          vA = -vN / 3
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Controls (ALWAYS visible) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1 sm:gap-2">
          {/* Mode segmented toggle */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center rounded-full p-0.5 text-[11px] sm:text-[12px] font-medium">
            <button
              type="button"
              onClick={() => handleModeChange('magnetic-only')}
              className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                params.mode === 'magnetic-only'
                  ? 'liquid-glass-active text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              第(1)问 纯磁场
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('combined')}
              className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                params.mode === 'combined'
                  ? 'liquid-glass-active text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              第(2)(3)问 复合场
            </button>
          </div>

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
            答案笔记
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'solution' ? 'none' : 'solution'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'solution'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BookOpen className="hidden sm:block h-3.5 w-3.5" />
            分步解析
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'telemetry' ? 'none' : 'telemetry'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'telemetry'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Activity className="hidden sm:block h-3.5 w-3.5" />
            数据
          </button>

          <button
            type="button"
            onClick={() => setShowVectors((v) => !v)}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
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
              question={KEPLER_EXAM_QUESTION}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="2025-hlj-jl-ln-nm-kepler-field"
              moduleTitle="2025年黑龙江、吉林、辽宁、内蒙古高考真题 第15题"
              isExam
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'solution' && (
          <div className="flex w-full justify-center sm:justify-end">
            <SolutionSheet
              onJumpToScenario={handleJumpToScenario}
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
      </div>

      {/* Bottom Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={KEPLER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
