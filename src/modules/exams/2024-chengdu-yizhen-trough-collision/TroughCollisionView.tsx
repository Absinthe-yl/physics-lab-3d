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
import { SolutionSheet } from './components/SolutionSheet';
import { TelemetrySheet } from './components/TelemetrySheet';
import { TroughCollisionSolver } from './solver';
import {
  TroughCollisionScene,
  TroughLabelAnchors,
} from './TroughCollisionScene';
import {
  DEFAULT_TROUGH_PARAMS,
  TROUGH_CAMERA_PRESETS,
  TroughCameraPresetId,
  TroughExamParams,
  TroughSimState,
  TroughSubMode,
} from './types';

const CHENGDU_YIZHEN_QUESTION: ExamQuestionContent = {
  paperTitle: '成都市2024级高中毕业班第一次诊断性检测 第15题',
  stem: [
    '如图所示，横截面为半圆的圆弧凹槽竖直固定在水平地面上，其半径为 R，O₁、O₂ 分别为圆弧 A₁G₁B₁ 和 A₂G₂B₂ 的圆心，G₁、G₂ 分别为上、下圆弧的中点。空间中存在方向沿 O₁G₁、大小恒为 E₀ 的匀强电场和方向竖直向上、大小 Ey 可调的匀强电场（图中未画出）。现调整 Ey 为某一值 Ey0，将质量为 m、电荷量为 q 的带正电小球甲（可视为质点）从 A₁ 点由静止释放，经过时间 t₀ 后，小球甲恰好第一次沿圆弧 A₁G₁B₁ 运动到 B₁ 点。已知重力加速度大小为 g，圆弧槽高度 H = 40 g t₀²，不计一切阻力。',
  ],
  subQuestions: [
    '(1) 求 Ey0 大小；',
    '(2) 若调整 Ey = ½ Ey0，将小球甲从 A₁ 点由静止释放，求小球甲到达水平地面前，第 5 次通过 G₁G₂ 连线时的动能 Ek；',
    '(3) 若调整 Ey = ½ Ey0，将小球甲从 A₁ 点由静止释放，同时在 B₁ 点正上方某处静止释放质量为 m 的不带电绝缘小球乙（可视为质点）。当小球甲第 1 次沿圆弧面运动到 B₁B₂ 连线时，小球乙刚好与小球甲相碰。所有碰撞均视为弹性碰撞，碰撞时间极短，碰撞过程中小球甲电荷量保持不变，小球落地后均不反弹。求小球乙落地前瞬间的速度大小 v乙。',
  ],
};

interface TroughCollisionViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const TroughCollisionView: React.FC<TroughCollisionViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TroughCollisionScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const ballATagRef = useRef<HTMLDivElement | null>(null);
  const ballBTagRef = useRef<HTMLDivElement | null>(null);
  const a1TagRef = useRef<HTMLDivElement | null>(null);
  const g1TagRef = useRef<HTMLDivElement | null>(null);
  const b1TagRef = useRef<HTMLDivElement | null>(null);
  const e0TagRef = useRef<HTMLDivElement | null>(null);
  const eyTagRef = useRef<HTMLDivElement | null>(null);
  const collisionTagRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [params, setParams] = useState<TroughExamParams>(DEFAULT_TROUGH_PARAMS);
  const solver = useMemo(() => new TroughCollisionSolver(params), [params]);

  const [simState, setSimState] = useState<TroughSimState>(() => solver.sample(0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [showVectors, setShowVectors] = useState(false);
  const [activePreset, setActivePreset] = useState<TroughCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'notes' | 'solution' | 'telemetry'
  >('none');

  // Keep refs for toggle callback inside 3D scene
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new TroughCollisionScene(container, DEFAULT_TROUGH_PARAMS, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        const dur = sceneRef.current?.getSolver().summary.totalDuration;
        if (dur !== undefined && nextState.t >= dur - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: TroughLabelAnchors) => {
        applyProjectedStyle(ballATagRef.current, anchors.ballATag);
        applyProjectedStyle(ballBTagRef.current, anchors.ballBTag);
        applyProjectedStyle(a1TagRef.current, anchors.a1Tag);
        applyProjectedStyle(g1TagRef.current, anchors.g1Tag);
        applyProjectedStyle(b1TagRef.current, anchors.b1Tag);
        applyProjectedStyle(e0TagRef.current, anchors.e0Tag);
        applyProjectedStyle(eyTagRef.current, anchors.eyTag);
        anchors.collisionTags.forEach((pt, idx) => {
          applyProjectedStyle(collisionTagRefs.current[idx] ?? null, pt);
        });
      },
      onTogglePlay: () => {
        const inst = sceneRef.current;
        if (!inst) return;
        const next = !playingRef.current;
        if (next) {
          const dur = inst.getSolver().summary.totalDuration;
          // If at end, restart from 0
          setSimState((cur) => {
            if (cur.t >= dur - 0.01) {
              inst.seek(0);
            }
            return cur;
          });
        }
        setPlaying(next);
        inst.setPlaying(next);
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
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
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
      if (next && simState.t >= solver.summary.totalDuration - 0.01) {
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
    const id = presetId as TroughCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSwitchMode = useCallback((mode: TroughSubMode) => {
    setParams({ mode });
  }, []);

  const handleJumpToMoment = useCallback(
    (
      mode: TroughSubMode,
      time: number,
      camera: TroughCameraPresetId,
      autoPlay = false
    ) => {
      if (params.mode !== mode) {
        setParams({ mode });
        sceneRef.current?.updateParams({ mode });
      }
      setActivePreset(camera);
      sceneRef.current?.setCameraPreset(camera);
      sceneRef.current?.seek(time);
      setPlaying(autoPlay);
      sceneRef.current?.setPlaying(autoPlay);
    },
    [params.mode]
  );

  const handleResetAll = useCallback(() => {
    setPlaying(false);
    setParams(DEFAULT_TROUGH_PARAMS);
    setSpeed(1.0);
    setShowVectors(false);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setShowVectors(false);
    sceneRef.current?.updateParams(DEFAULT_TROUGH_PARAMS);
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

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={ballATagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          甲 +q
        </div>

        <div
          ref={ballBTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          乙（不带电）
        </div>

        <div
          ref={a1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 opacity-0"
        >
          A₁
        </div>

        <div
          ref={g1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 opacity-0"
        >
          G₁
        </div>

        <div
          ref={b1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 opacity-0"
        >
          B₁
        </div>

        <div
          ref={e0TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-700 opacity-0"
        >
          E₀（沿 O₁G₁）
        </div>

        <div
          ref={eyTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-700 opacity-0"
        >
          {params.mode === 'q1' ? 'Ey = Ey0 ↑' : 'Ey = ½ Ey0 ↑'}
        </div>

        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            ref={(el) => {
              collisionTagRefs.current[idx] = el;
            }}
            className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
              params.mode === 'q3'
                ? 'bg-amber-600/92'
                : idx === 4
                  ? 'bg-amber-600/92'
                  : 'bg-emerald-600/90'
            }`}
          >
            {params.mode === 'q3' ? `碰${idx + 1}` : `过G ${idx + 1}`}
          </div>
        ))}
      </div>

      {/* Top-Right Floating Glass Controls (Mobile + Desktop responsive) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Sub-question mode pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center rounded-full p-0.5 text-[11px] sm:text-[12px] font-medium">
            {([
              { id: 'q1' as TroughSubMode, label: '(1)' },
              { id: 'q2' as TroughSubMode, label: '(2)' },
              { id: 'q3' as TroughSubMode, label: '(3)' },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchMode(item.id)}
                className={`h-8 sm:h-9 rounded-full px-2 sm:px-2.5 transition cursor-pointer ${
                  params.mode === item.id
                    ? 'bg-slate-900 text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
              </button>
            ))}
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
            笔记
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
            解析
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
            图像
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
              question={CHENGDU_YIZHEN_QUESTION}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="2024-chengdu-yizhen-trough-collision"
              moduleTitle="成都市2024级高中毕业班第一次诊断性检测 第15题"
              isExam
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'solution' && (
          <div className="flex w-full justify-center sm:justify-end">
            <SolutionSheet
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
      </div>

      {/* Bottom Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={TROUGH_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
