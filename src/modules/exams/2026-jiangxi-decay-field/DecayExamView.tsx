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
import { DecayFieldScene, DecayLabelAnchors } from './DecayFieldScene';
import { DecayFieldSolver } from './solver';
import {
  DECAY_CAMERA_PRESETS,
  DecayCameraPresetId,
  DecayExamParams,
  DecaySimState,
  DEFAULT_DECAY_PARAMS,
} from './types';
import { ParamsPopover } from './components/ParamsPopover';
import { SolutionSheet } from './components/SolutionSheet';
import { TelemetrySheet } from './components/TelemetrySheet';

const DECAY_EXAM_QUESTION: ExamQuestionContent = {
  paperTitle: '2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第14题',
  stem: [
    '14. 如图所示，一薄壁圆筒与一平行板电容器左右紧挨水平放置，圆筒底面直径与平行板电容器间距均为 d，圆筒和电容器的中心线共线，圆筒中存在方向水平向左、大小为 B 的匀强磁场，电容器中存在方向竖直向下的匀强电场。现有一静止的铀-238（²³⁸₉₂U）核在圆筒和电容器交界处的中心线上发生 α 衰变，产生的 α 粒子沿与中心线成 θ 角的方向射入电场中，产生的新核射入磁场中，α 粒子在竖直面内运动且运动轨迹恰与上极板相切，新核的运动轨迹与圆筒内侧壁相切。已知单位质量数的质量为 m，元电荷为 e，不计所有粒子重力和粒子间的相互作用，忽略边界效应，求：',
  ],
  subQuestions: [
    '(1) 新核的质量和电荷量；',
    '(2) 衰变后瞬间新核的速度大小 v₁；',
    '(3) 电容器极板间的场强大小 E。',
  ],
};

interface DecayExamViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DecayExamView: React.FC<DecayExamViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DecayFieldScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const decayHintRef = useRef<HTMLDivElement | null>(null);
  const thTagRef = useRef<HTMLDivElement | null>(null);
  const alphaTagRef = useRef<HTMLDivElement | null>(null);
  const wallTanTagRef = useRef<HTMLDivElement | null>(null);
  const plateTanTagRef = useRef<HTMLDivElement | null>(null);
  const fieldBTagRef = useRef<HTMLDivElement | null>(null);
  const fieldETagRef = useRef<HTMLDivElement | null>(null);
  const radiusHelperTagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<DecayExamParams>(DEFAULT_DECAY_PARAMS);
  const solver = useMemo(() => new DecayFieldSolver(params), [params]);

  const [simState, setSimState] = useState<DecaySimState>(() => solver.sample(0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [showVectors, setShowVectors] = useState(false);
  const [activePreset, setActivePreset] = useState<DecayCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'notes' | 'solution' | 'telemetry' | 'params'
  >('none');

  const isCustomParams =
    params.thetaDeg !== DEFAULT_DECAY_PARAMS.thetaDeg ||
    Math.abs(params.bRatio - DEFAULT_DECAY_PARAMS.bRatio) > 1e-3 ||
    Math.abs(params.eRatio - DEFAULT_DECAY_PARAMS.eRatio) > 1e-3 ||
    params.timeMode !== DEFAULT_DECAY_PARAMS.timeMode;

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new DecayFieldScene(container, DEFAULT_DECAY_PARAMS, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        const dur = sceneRef.current?.getSolver().summary.totalDuration;
        if (dur !== undefined && nextState.t >= dur - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: DecayLabelAnchors) => {
        applyProjectedStyle(decayHintRef.current, anchors.decayHint);
        applyProjectedStyle(thTagRef.current, anchors.thTag);
        applyProjectedStyle(alphaTagRef.current, anchors.alphaTag);
        applyProjectedStyle(wallTanTagRef.current, anchors.wallTanTag);
        applyProjectedStyle(plateTanTagRef.current, anchors.plateTanTag);
        applyProjectedStyle(fieldBTagRef.current, anchors.fieldBTag);
        applyProjectedStyle(fieldETagRef.current, anchors.fieldETag);
        applyProjectedStyle(radiusHelperTagRef.current, anchors.radiusHelperTag);
      },
      onTriggerDecay: () => {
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
    const id = presetId as DecayCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleJumpToMoment = useCallback(
    (
      time: number,
      camera: DecayCameraPresetId,
      autoPlay = false,
      forceVectors?: boolean
    ) => {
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
    setParams(DEFAULT_DECAY_PARAMS);
    setSpeed(1.0);
    setShowVectors(false);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setShowVectors(false);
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

  const wallTagText =
    solver.summary.thStatus === 'hit-wall'
      ? '撞击筒壁'
      : solver.summary.thStatus === 'tangent'
        ? '与筒壁相切 2R = d/2'
        : `最远距 ${(solver.summary.thMaxRadialD).toFixed(2)} d`;

  const plateTagText =
    solver.summary.alphaStatus === 'hit-plate'
      ? '撞击上极板'
      : solver.summary.alphaStatus === 'tangent'
        ? '与上极板相切 y = d/2'
        : `最高点 ${solver.summary.alphaPeakYD.toFixed(2)} d`;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-bleed 3D Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={decayHintRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-3 py-1 text-[11.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          点击 ²³⁸U 触发 α 衰变
        </div>

        <div
          ref={thTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          新核 ²³⁴Th
        </div>

        <div
          ref={alphaTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          α 粒子 ⁴He
        </div>

        <div
          ref={wallTanTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {wallTagText}
        </div>

        <div
          ref={plateTanTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {plateTagText}
        </div>

        <div
          ref={fieldBTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0"
        >
          匀强磁场 B ←
        </div>

        <div
          ref={fieldETagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0"
        >
          匀强电场 E ↓
        </div>

        <div
          ref={radiusHelperTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          R = {solver.summary.thRadiusD.toFixed(2)} d
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls */}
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
              question={DECAY_EXAM_QUESTION}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="2026-jiangxi-decay-field"
              moduleTitle="2026届江西省名校联盟高三阶段性教学质量监测卷(一) 第14题"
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
              onResetDefaults={() => setParams(DEFAULT_DECAY_PARAMS)}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={DECAY_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
