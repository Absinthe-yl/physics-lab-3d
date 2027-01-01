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
import { TroughLaunchLabelAnchors, TroughLaunchScene } from './TroughLaunchScene';
import {
  evaluateTroughLaunch,
  R_M,
  T_C,
  T_D,
  T_TOTAL,
  TROUGH_MILESTONES,
} from './solver';
import {
  TROUGH_LAUNCH_CAMERA_PRESETS,
  TroughLaunchCameraPresetId,
  TroughLaunchState,
} from './types';

const TROUGH_LAUNCH_QUESTION: ExamQuestionContent = {
  paperTitle: '2027届高三T8联考（八省12月联考）物理试卷（JM01） 第14题',
  stem: [
    '14.（14分）如图所示，水平面上放有一个带有凹坑的“L”型滑板，质量为 M，其中 BCD 是以 O 点为圆心、半径为 R 的圆弧，C 点为圆弧最低点。OB 连线水平，AB 之间的距离为 R，∠BOD=135°。一个质量为 m=2M 的小球（可视为质点）从图中 A 处紧贴侧壁无初速度释放，重力加速度为 g，不计一切摩擦。',
  ],
  subQuestions: [
    '(1) 求小球运动到 C 点时的速度大小；',
    '(2) 求小球运动到 C 点时滑板的位移大小；',
    '(3) 求小球从 D 点飞出后上升到最高点时距离 D 点的竖直高度。',
  ],
};

interface TroughLaunchViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

interface ChartPaths {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  ballVx: string;
  ballVy: string;
  boardVx: string;
  zeroY: number;
  xOf: (t: number) => number;
}

export const TroughLaunchView: React.FC<TroughLaunchViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TroughLaunchScene | null>(null);

  const aTagRef = useRef<HTMLDivElement | null>(null);
  const bTagRef = useRef<HTMLDivElement | null>(null);
  const cTagRef = useRef<HTMLDivElement | null>(null);
  const dTagRef = useRef<HTMLDivElement | null>(null);
  const oTagRef = useRef<HTMLDivElement | null>(null);
  const angleTagRef = useRef<HTMLDivElement | null>(null);
  const ballSpeedTagRef = useRef<HTMLDivElement | null>(null);
  const boardSpeedTagRef = useRef<HTMLDivElement | null>(null);
  const relTagRef = useRef<HTMLDivElement | null>(null);
  const heightTagRef = useRef<HTMLDivElement | null>(null);
  const apexTagRef = useRef<HTMLDivElement | null>(null);

  const [simState, setSimState] = useState<TroughLaunchState>(() =>
    evaluateTroughLaunch(0)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.25);
  const [showVectors, setShowVectors] = useState(true);
  const [activePreset, setActivePreset] =
    useState<TroughLaunchCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'question' | 'solution' | 'notes'
  >('none');

  const chart = useMemo<ChartPaths>(() => {
    const width = 300;
    const height = 72;
    const padLeft = 7;
    const padRight = 7;
    const padTop = 6;
    const padBottom = 9;
    const yMin = -2.45;
    const yMax = 1.85;
    const xOf = (t: number) =>
      padLeft + (t / T_TOTAL) * (width - padLeft - padRight);
    const yOf = (v: number) =>
      padTop + ((yMax - v) / (yMax - yMin)) * (height - padTop - padBottom);

    const ballVx: string[] = [];
    const ballVy: string[] = [];
    const boardVx: string[] = [];
    const samples = 260;
    for (let i = 0; i <= samples; i += 1) {
      const t = (T_TOTAL * i) / samples;
      const st = evaluateTroughLaunch(t);
      const x = xOf(t).toFixed(2);
      ballVx.push(`${x},${yOf(st.vx / Math.sqrt(10)).toFixed(2)}`);
      ballVy.push(`${x},${yOf(st.vy / Math.sqrt(10)).toFixed(2)}`);
      boardVx.push(`${x},${yOf(st.boardVx / Math.sqrt(10)).toFixed(2)}`);
    }
    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      ballVx: ballVx.join(' '),
      ballVy: ballVy.join(' '),
      boardVx: boardVx.join(' '),
      zeroY: yOf(0),
      xOf,
    };
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new TroughLaunchScene(container, {
      onStateChange: (next) => {
        setSimState(next);
        if (next.t >= T_TOTAL - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: TroughLaunchLabelAnchors) => {
        applyProjectedStyle(aTagRef.current, anchors.aTag);
        applyProjectedStyle(bTagRef.current, anchors.bTag);
        applyProjectedStyle(cTagRef.current, anchors.cTag);
        applyProjectedStyle(dTagRef.current, anchors.dTag);
        applyProjectedStyle(oTagRef.current, anchors.oTag);
        applyProjectedStyle(angleTagRef.current, anchors.angleTag);
        applyProjectedStyle(ballSpeedTagRef.current, anchors.ballSpeedTag);
        applyProjectedStyle(boardSpeedTagRef.current, anchors.boardSpeedTag);
        applyProjectedStyle(relTagRef.current, anchors.relTag);
        applyProjectedStyle(heightTagRef.current, anchors.heightTag);
        applyProjectedStyle(apexTagRef.current, anchors.apexTag);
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
    setSpeed(0.25);
    setShowVectors(true);
    setActivePreset('front');
    setActivePopover('none');
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('front', true);
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const preset = id as TroughLaunchCameraPresetId;
    setActivePreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const cursorX = chart.xOf(simState.t);
  const ballSpeedText = simState.ballSpeedUnit.toFixed(2);
  const boardSpeedText = simState.boardSpeedUnit.toFixed(2);
  const heightText = simState.t >= T_D ? (simState.heightAboveD / R_M).toFixed(2) : '—';

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      data-testid="trough-launch-view"
    >
      <div
        ref={stageRef}
        className="absolute inset-0 h-full w-full"
        aria-label="L形滑板与小球三维演示"
      />

      {/* 3D labels are hidden by the eye button; top/bottom controls remain. */}
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
        data-testid="trough-3d-labels"
      >
        <div
          ref={aTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-white/85 backdrop-blur-lg"
        >
          A
        </div>
        <div
          ref={bTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-white/85 backdrop-blur-lg"
        >
          B
        </div>
        <div
          ref={cTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-white/85 backdrop-blur-lg"
        >
          C
        </div>
        <div
          ref={dTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/84 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-white/85 backdrop-blur-lg"
        >
          D
        </div>
        <div
          ref={oTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-50/88 px-1.5 py-0.5 text-[10.5px] font-semibold text-blue-700 shadow-sm ring-1 ring-blue-100/90 backdrop-blur-lg"
        >
          O
        </div>
        <div
          ref={angleTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/72 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-white/80 backdrop-blur-lg"
        >
          135°
        </div>
        <div
          ref={ballSpeedTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          小球 v = {ballSpeedText}√(gR)
        </div>
        <div
          ref={boardSpeedTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-600/92 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          滑板 v = {boardSpeedText}√(gR)
        </div>
        <div
          ref={relTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-50/94 px-2.5 py-0.5 text-[10.5px] font-semibold text-orange-700 shadow-sm ring-1 ring-orange-300/70 tabular-nums"
        >
          D 点相对速度与水平成 45°
        </div>
        <div
          ref={heightTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-50/94 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-700 shadow-sm ring-1 ring-amber-300/60 tabular-nums"
        >
          h = (6+3√2)R/8
        </div>
        <div
          ref={apexTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/86 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          最高点 vy = 0
        </div>
      </div>

      {/* Persistent live velocity graph: always visible on desktop unless a sheet is open. */}
      {activePopover === 'none' && (
        <div
          className="pointer-events-auto absolute right-3 top-[68px] z-10 hidden w-[318px] sm:right-6 sm:top-[76px] lg:block"
          data-testid="trough-live-card"
        >
          <div className="liquid-glass rounded-[22px] p-3">
            <div className="flex items-center justify-between px-0.5">
              <div className="text-[11.5px] font-semibold tracking-tight text-slate-800">
                实时速度图像
              </div>
              <div className="text-[10px] font-medium text-slate-500">
                v / √(gR)
              </div>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 px-0.5 text-[10px] font-semibold">
              <span className="text-emerald-700">小球 vx</span>
              <span className="text-amber-700">小球 vy</span>
              <span className="text-rose-700">滑板 vx</span>
              <span className="ml-auto font-medium text-slate-400">向左为负</span>
            </div>

            <svg
              viewBox={`0 0 ${chart.width} ${chart.height}`}
              className="mt-1 h-[76px] w-full overflow-visible"
              data-testid="trough-live-chart"
              role="img"
              aria-label="小球水平速度、竖直速度与滑板水平速度随时间变化"
            >
              <line
                x1={chart.padLeft}
                y1={chart.zeroY}
                x2={chart.width - chart.padRight}
                y2={chart.zeroY}
                stroke="#cbd5e1"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <line
                x1={chart.xOf(T_C)}
                y1={chart.padTop}
                x2={chart.xOf(T_C)}
                y2={chart.height - chart.padBottom}
                stroke="#94a3b8"
                strokeWidth="0.9"
                strokeDasharray="3 3"
              />
              <line
                x1={chart.xOf(T_D)}
                y1={chart.padTop}
                x2={chart.xOf(T_D)}
                y2={chart.height - chart.padBottom}
                stroke="#f59e0b"
                strokeWidth="0.9"
                strokeDasharray="3 3"
              />
              <text
                x={chart.xOf(T_C) - 4}
                y={chart.height - 1}
                textAnchor="end"
                fontSize="7.5"
                fontWeight="600"
                fill="#64748b"
              >
                C
              </text>
              <text
                x={chart.xOf(T_D) + 4}
                y={chart.height - 1}
                fontSize="7.5"
                fontWeight="600"
                fill="#b45309"
              >
                D
              </text>
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="1.8"
                strokeLinejoin="round"
                points={chart.ballVx}
                data-testid="chart-ball-vx"
              />
              <polyline
                fill="none"
                stroke="#d97706"
                strokeWidth="1.8"
                strokeLinejoin="round"
                points={chart.ballVy}
                data-testid="chart-ball-vy"
              />
              <polyline
                fill="none"
                stroke="#e11d48"
                strokeWidth="1.8"
                strokeLinejoin="round"
                points={chart.boardVx}
                data-testid="chart-board-vx"
              />
              <line
                x1={cursorX}
                y1={2}
                x2={cursorX}
                y2={chart.height - 2}
                stroke="#0f172a"
                strokeWidth="1.2"
                data-testid="chart-cursor"
              />
            </svg>

            <div className="mt-1.5 grid grid-cols-3 gap-1.5 border-t border-slate-900/[0.07] pt-2 tabular-nums">
              <div className="rounded-xl bg-emerald-50/70 px-2 py-1.5 ring-1 ring-emerald-100/80">
                <div className="text-[9.5px] font-medium text-emerald-700">
                  小球速度
                </div>
                <div
                  className="text-[16px] font-semibold leading-tight text-slate-900"
                  data-testid="ball-speed"
                >
                  {ballSpeedText}
                </div>
                <div className="text-[9px] font-medium text-slate-500">√(gR)</div>
              </div>
              <div className="rounded-xl bg-rose-50/70 px-2 py-1.5 ring-1 ring-rose-100/80">
                <div className="text-[9.5px] font-medium text-rose-700">滑板速度</div>
                <div
                  className="text-[16px] font-semibold leading-tight text-slate-900"
                  data-testid="board-speed"
                >
                  {boardSpeedText}
                </div>
                <div className="text-[9px] font-medium text-slate-500">√(gR)</div>
              </div>
              <div className="rounded-xl bg-amber-50/70 px-2 py-1.5 ring-1 ring-amber-100/80">
                <div className="text-[9.5px] font-medium text-amber-700">离 D 高度</div>
                <div
                  className="text-[16px] font-semibold leading-tight text-slate-900"
                  data-testid="height-above-d"
                >
                  {heightText}
                </div>
                <div className="text-[9px] font-medium text-slate-500">R</div>
              </div>
            </div>

            <div className="mt-2 px-0.5 text-[10px] font-medium leading-snug text-slate-500">
              <span data-testid="stage-label">{simState.stageLabel}</span>
            </div>
            <div className="mt-0.5 px-0.5 text-right text-[9px] font-medium text-slate-400">
              动画取 R = 1 m，g = 10 m/s²
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Floating Action Bar */}
      <div className="pointer-events-none fixed right-3 top-3 z-20 flex flex-col items-end gap-2 sm:right-6 sm:top-5">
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
            title="显示或隐藏速度矢量"
            aria-label="显示或隐藏速度矢量"
            aria-pressed={showVectors}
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

        {activePopover === 'question' && (
          <QuestionSheet
            question={TROUGH_LAUNCH_QUESTION}
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="2027-t8-jm01-trough-launch"
            moduleTitle="L形滑板凹弧与小球斜抛"
            isExam
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'solution' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex max-h-[calc(100dvh-116px)] w-full max-w-[388px] flex-col overflow-hidden rounded-[26px] p-4 text-slate-900 sm:w-[376px] sm:p-5">
            <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
              <div>
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  分步解析
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                  2027届高三T8联考（八省12月联考）物理试卷（JM01） 第14题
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
              <div className="rounded-[20px] bg-white/72 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/85 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (1) C 点速度 vC = 2√(gR/3)
                </div>
                <div>
                  A→C：系统机械能守恒，水平方向动量守恒。降到 C 点共下降 2R，取向右为正：
                </div>
                <div className="mt-1 space-y-0.5 font-medium text-slate-800">
                  <div>mg(2R) = ½mvC² + ½Mv板²</div>
                  <div>0 = mvC - Mv板</div>
                </div>
                <div className="mt-1">
                  代入 m = 2M，解得 vC = 2√(gR/3) = √(4gR/3)，此时滑板向左的速度为 4√(gR/3)。
                </div>
              </div>

              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/85 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (2) 滑板位移 x板 = 2R/3，方向向左
                </div>
                <div>
                  A→C 小球相对滑板向右移动 R，系统水平方向质心位置不变：
                </div>
                <div className="mt-1 space-y-0.5 font-medium text-slate-800">
                  <div>mx球 = Mx板</div>
                  <div>x球 + x板 = R</div>
                </div>
                <div className="mt-1">
                  代入 m = 2M，得 x球 = R/3，x板 = 2R/3。滑板的位移方向向左。
                </div>
              </div>

              <div className="rounded-[20px] bg-white/64 p-3.5 text-[12.5px] leading-[1.7] text-slate-700 ring-1 ring-white/85 tabular-nums">
                <div className="mb-1 text-[13px] font-semibold text-slate-900">
                  (3) 最高点距 D 的高度 h = (6+3√2)R/8
                </div>
                <div>
                  D 点相对速度沿圆弧切线，与水平方向成 45°。设飞出时小球对地速度为 vx、vy，滑板速度为 v₁，则：
                </div>
                <div className="mt-1 space-y-0.5 font-medium text-slate-800">
                  <div>0 = mvx - Mv₁ ⇒ v₁ = 2vx</div>
                  <div>tan45° = vy/(vx + v₁) ⇒ vy = 3vx</div>
                  <div>mg(R + √2R/2) = ½m(vx² + vy²) + ½Mv₁²</div>
                </div>
                <div className="mt-1">
                  解得 vx² = (2+√2)gR/12，vy² = 3(2+√2)gR/4。
                </div>
                <div className="mt-1">
                  飞出后水平分速度不变，竖直分速度匀减速到 0 时到达最高点：
                </div>
                <div className="mt-1 font-semibold text-amber-700">
                  h = vy²/(2g) = (6+3√2)R/8
                </div>
              </div>

              <div className="rounded-[20px] bg-white/56 p-3 text-[11.5px] leading-[1.65] text-slate-600 ring-1 ring-white/80">
                关键：速度都相对地面；D 点飞出条件要用小球相对滑板的速度。D 后滑板仍以 2vx 向左匀速运动。
              </div>
            </div>
          </div>
        )}
      </div>

      <BottomStageBar
        presets={TROUGH_LAUNCH_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="flex flex-col items-center gap-2">
            <div className="liquid-glass flex flex-wrap items-center justify-center gap-1 rounded-full p-1">
              {TROUGH_MILESTONES.map((m) => {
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
