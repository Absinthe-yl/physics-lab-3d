import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  MoveUpRight,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  buildFrictionCurve,
  computeZeroFrictionOmegaYi,
  solveTurntableBowl,
} from './physics';
import {
  ECCENTRIC_RATIO_MAX,
  ECCENTRIC_RATIO_MIN,
  INITIAL_TURNTABLE_CONFIG,
  MU_MAX,
  MU_MIN,
  OMEGA_MAX,
  OMEGA_MIN,
  THETA_MAX_DEG,
  THETA_MIN_DEG,
  TURNTABLE_CAMERA_PRESETS,
  TurntableBowlConfig,
  TurntableBowlTelemetry,
  TurntableCameraPresetId,
} from './types';
import {
  TurntableBowlLabels,
  TurntableBowlScene,
} from './TurntableBowlScene';

const INITIAL_TELEMETRY = solveTurntableBowl(INITIAL_TURNTABLE_CONFIG);

interface TurntableBowlViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const FrictionOmegaChart: React.FC<{
  config: TurntableBowlConfig;
  telemetry: TurntableBowlTelemetry;
}> = ({ config, telemetry }) => {
  const samples = useMemo(() => buildFrictionCurve(config, 64), [config]);

  const W = 296;
  const H = 148;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yMin = -1.0;
  const yMax = 3.2;

  const mapX = (w: number) => padL + (Math.min(OMEGA_MAX, Math.max(0, w)) / OMEGA_MAX) * plotW;
  const mapY = (val: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, val));
    return padT + ((yMax - clamped) / (yMax - yMin)) * plotH;
  };

  const pathJia = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${mapX(s.omega).toFixed(1)} ${mapY(s.fJiaOverMg).toFixed(1)}`)
    .join(' ');

  const pathYi = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${mapX(s.omega).toFixed(1)} ${mapY(s.fYiOverMg).toFixed(1)}`)
    .join(' ');

  const yZero = mapY(0);
  const xW0 = mapX(telemetry.omegaZeroYi);
  const xCurr = mapX(telemetry.omega);
  const yCurrJia = mapY(telemetry.blockJia.frictionOverMg);
  const yCurrYi = mapY(telemetry.blockYi.frictionOverMg);

  return (
    <div className="rounded-2xl bg-white/60 p-2.5">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700">静摩擦力 f/mg 随角速度 ω 变化</span>
        <div className="flex items-center gap-2.5 font-semibold">
          <span className="text-rose-600">甲 内侧</span>
          <span className="text-blue-600">乙 外侧</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="静摩擦力随角速度变化曲线"
      >
        {/* Horizontal grid lines */}
        {[-0.5, 0, 1, 2, 3].map((v) => {
          const y = mapY(v);
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={v === 0 ? '#64748b' : 'rgba(100,116,139,0.22)'}
                strokeWidth={v === 0 ? 1.1 : 0.75}
                strokeDasharray={v === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 5}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 text-[9px] tabular-nums"
              >
                {v === 0 ? '0' : `${v}`}
              </text>
            </g>
          );
        })}

        {/* Vertical axis */}
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={H - padB}
          stroke="#94a3b8"
          strokeWidth={1}
        />

        {/* Critical ω₀ marker */}
        {telemetry.omegaZeroYi <= OMEGA_MAX && (
          <g>
            <line
              x1={xW0}
              y1={padT}
              x2={xW0}
              y2={H - padB}
              stroke="#059669"
              strokeWidth={1.1}
              strokeDasharray="3 3"
            />
            <circle
              cx={xW0}
              cy={yZero}
              r={3.5}
              fill="#ffffff"
              stroke="#059669"
              strokeWidth={1.6}
            />
            <text
              x={xW0}
              y={H - padB + 12}
              textAnchor="middle"
              className="fill-emerald-700 text-[9.5px] font-semibold"
            >
              ω₀
            </text>
          </g>
        )}

        {/* Current ω cursor */}
        <line
          x1={xCurr}
          y1={padT}
          x2={xCurr}
          y2={H - padB}
          stroke="#0f172a"
          strokeOpacity={0.35}
          strokeWidth={1}
        />

        {/* Curves */}
        <path
          d={pathJia}
          fill="none"
          stroke="#e11d48"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path
          d={pathYi}
          fill="none"
          stroke="#2563eb"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Live points */}
        <circle cx={xCurr} cy={yCurrJia} r={3.6} fill="#e11d48" stroke="#fff" strokeWidth={1.2} />
        <circle cx={xCurr} cy={yCurrYi} r={3.6} fill="#2563eb" stroke="#fff" strokeWidth={1.2} />

        {/* X-axis ticks */}
        <text x={padL} y={H - 5} textAnchor="middle" className="fill-slate-400 text-[9px]">
          0
        </text>
        <text x={W - padR} y={H - 5} textAnchor="end" className="fill-slate-400 text-[9px]">
          ω (rad/s)
        </text>
      </svg>
    </div>
  );
};

export const TurntableBowlView: React.FC<TurntableBowlViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TurntableBowlScene | null>(null);

  // 60fps imperative DOM label refs
  const jiaLabelRef = useRef<HTMLDivElement | null>(null);
  const yiLabelRef = useRef<HTMLDivElement | null>(null);
  const axisLabelRef = useRef<HTMLDivElement | null>(null);
  const centerLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<TurntableBowlConfig>(INITIAL_TURNTABLE_CONFIG);
  const [telemetry, setTelemetry] = useState<TurntableBowlTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [activePreset, setActivePreset] = useState<TurntableCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>(
    'none'
  );
  const [highlightedBlock, setHighlightedBlock] = useState<'none' | 'jia' | 'yi'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new TurntableBowlScene(container, INITIAL_TURNTABLE_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: TurntableBowlLabels) => {
        applyProjectedStyle(jiaLabelRef.current, labels.blockJia);
        applyProjectedStyle(yiLabelRef.current, labels.blockYi);
        applyProjectedStyle(axisLabelRef.current, labels.axisTop);
        applyProjectedStyle(centerLabelRef.current, labels.bowlCenter);
      },
      onDragOmega: (omega) => {
        setConfig((prev) =>
          Math.abs(prev.omega - omega) < 0.005 ? prev : { ...prev, omega }
        );
      },
      onClickBlock: (block) => {
        setHighlightedBlock(block);
        setActivePopover('data');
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
    sceneRef.current?.updateConfig(config);
  }, [config]);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as TurntableCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleJumpToOmegaZero = useCallback(() => {
    setConfig((prev) => {
      const w0 = Number(computeZeroFrictionOmegaYi(prev).toFixed(2));
      return { ...prev, omega: w0 };
    });
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(true);
    setConfig(INITIAL_TURNTABLE_CONFIG);
    setActivePreset('overview');
    setHighlightedBlock('none');
    sceneRef.current?.setPlaying(true);
    sceneRef.current?.resetRotation();
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const { blockJia, blockYi, atCriticalZeroYi, omegaZeroYi } = telemetry;

  const yiBadgeClass = blockYi.slipping
    ? 'bg-amber-600/92 text-white'
    : atCriticalZeroYi
      ? 'bg-emerald-600/92 text-white'
      : 'bg-blue-600/90 text-white';

  const yiBadgeText = blockYi.slipping
    ? `乙 打滑 f乙 ${blockYi.frictionMagN.toFixed(2)} N`
    : atCriticalZeroYi
      ? '乙 f乙 = 0 (临界零摩擦)'
      : `乙 f乙 ${blockYi.frictionMagN.toFixed(2)} N ${blockYi.frictionSignedN > 0 ? '向下内' : '向上外'}`;

  const jiaBadgeClass = blockJia.slipping
    ? 'bg-amber-600/92 text-white'
    : 'bg-rose-600/90 text-white';

  const jiaBadgeText = blockJia.liftedOff
    ? '甲 离壁 N甲 = 0'
    : blockJia.slipping
      ? `甲 先打滑 f甲 ${blockJia.frictionMagN.toFixed(2)} N`
      : `甲 f甲 ${blockJia.frictionMagN.toFixed(2)} N`;

  const centerDock = (
    <div className="liquid-glass flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-full px-3 sm:px-4 py-1.5">
      <button
        type="button"
        onClick={handleTogglePlay}
        aria-label={playing ? '暂停旋转' : '开始旋转'}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
      </button>

      <div className="flex items-center gap-2 min-w-[168px] sm:min-w-[200px]">
        <span className="text-[11.5px] font-semibold text-slate-700 whitespace-nowrap">
          角速度 ω
        </span>
        <input
          type="range"
          className="ios-slider w-24 sm:w-28"
          min={OMEGA_MIN}
          max={OMEGA_MAX}
          step={0.01}
          value={config.omega}
          onChange={(e) =>
            setConfig((prev) => ({
              ...prev,
              omega: parseFloat(e.target.value),
            }))
          }
        />
        <span className="w-[62px] text-right text-[11.5px] font-bold text-slate-900 tabular-nums whitespace-nowrap">
          {config.omega.toFixed(2)} rad/s
        </span>
      </div>

      <button
        type="button"
        onClick={handleJumpToOmegaZero}
        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap ${
          atCriticalZeroYi
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'bg-slate-900/[0.07] text-slate-700 hover:bg-slate-900/[0.12] hover:text-slate-950'
        }`}
      >
        <Target className="h-3 w-3" />
        一键至乙零摩擦 ω₀
      </button>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Imperative 2D Labels (hidden only in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={jiaLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${jiaBadgeClass}`}
        >
          {jiaBadgeText}
        </div>

        <div
          ref={yiLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${yiBadgeClass}`}
        >
          {yiBadgeText}
        </div>

        <div
          ref={axisLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 opacity-0"
        >
          转轴 OO&apos;
        </div>

        <div
          ref={centerLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 opacity-0"
        >
          球心 O₁ (θ {config.thetaDeg}°)
        </div>
      </div>

      {/* Top-Right Floating Liquid-Glass Controls */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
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
              setConfig((prev) => ({ ...prev, showVectors: !prev.showVectors }))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showVectors
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <MoveUpRight className="hidden sm:block h-3.5 w-3.5" />
            矢量
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'data' ? 'none' : 'data'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="hidden sm:block h-3.5 w-3.5" />
            数据
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'params' ? 'none' : 'params'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
            参数
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="turntable-bowl-blocks"
              moduleTitle="旋转转台与偏心半球碗"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Sheet */}
        {activePopover === 'data' && (
          <div className="pointer-events-auto w-full max-w-[360px] max-h-[calc(100dvh-120px)] overflow-y-auto lab-scroll liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                甲乙受力对比与 f-ω 曲线
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭数据面板"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Symmetrical 甲 vs 乙 Comparison Cards */}
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              {/* Block 甲 */}
              <div
                className={`rounded-2xl bg-white/60 p-3 transition ${
                  highlightedBlock === 'jia' ? 'ring-1.5 ring-rose-500/60' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-rose-600">甲 (内侧)</span>
                  <span
                    className={`text-[10.5px] font-semibold ${
                      blockJia.slipping ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {blockJia.liftedOff
                      ? '离壁'
                      : blockJia.slipping
                        ? '已打滑'
                        : '相对静止'}
                  </span>
                </div>

                <div className="mt-1.5 text-[19px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {blockJia.frictionMagN.toFixed(2)}
                  <span className="ml-1 text-[11px] font-medium text-slate-500">N</span>
                </div>
                <div className="text-[10.5px] font-medium text-rose-600">
                  f甲 {blockJia.directionLabel}
                </div>

                <div className="mt-2 space-y-1 border-t border-slate-900/[0.06] pt-1.5 text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">f甲 / mg</span>
                    <span className="font-semibold text-slate-800">
                      {blockJia.frictionOverMg.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">支持力 N甲</span>
                    <span className="font-semibold text-slate-800">
                      {blockJia.normalN.toFixed(2)} N
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">半径 r甲</span>
                    <span className="font-semibold text-slate-800">
                      {blockJia.radiusM.toFixed(2)} m
                    </span>
                  </div>
                </div>
              </div>

              {/* Block 乙 */}
              <div
                className={`rounded-2xl bg-white/60 p-3 transition ${
                  highlightedBlock === 'yi' ? 'ring-1.5 ring-blue-500/60' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-blue-600">乙 (外侧)</span>
                  <span
                    className={`text-[10.5px] font-semibold ${
                      blockYi.slipping
                        ? 'text-amber-600'
                        : atCriticalZeroYi
                          ? 'text-emerald-600'
                          : 'text-emerald-600'
                    }`}
                  >
                    {blockYi.slipping ? '已打滑' : atCriticalZeroYi ? '零摩擦态' : '相对静止'}
                  </span>
                </div>

                <div className="mt-1.5 text-[19px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {blockYi.frictionMagN.toFixed(2)}
                  <span className="ml-1 text-[11px] font-medium text-slate-500">N</span>
                </div>
                <div
                  className={`text-[10.5px] font-medium ${
                    atCriticalZeroYi
                      ? 'text-emerald-600'
                      : blockYi.frictionSignedN > 0
                        ? 'text-blue-600'
                        : 'text-amber-600'
                  }`}
                >
                  f乙 {blockYi.directionLabel}
                </div>

                <div className="mt-2 space-y-1 border-t border-slate-900/[0.06] pt-1.5 text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">f乙 / mg</span>
                    <span className="font-semibold text-slate-800">
                      {blockYi.frictionOverMg >= 0 ? '+' : ''}
                      {blockYi.frictionOverMg.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">支持力 N乙</span>
                    <span className="font-semibold text-slate-800">
                      {blockYi.normalN.toFixed(2)} N
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">半径 r乙</span>
                    <span className="font-semibold text-slate-800">
                      {blockYi.radiusM.toFixed(2)} m
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Key Critical Speeds Summary */}
            <div className="mb-3 space-y-1 text-[11.5px] tabular-nums">
              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">乙零摩擦临界角速度 ω₀</span>
                <span className="font-semibold text-emerald-700">
                  {omegaZeroYi.toFixed(2)} rad/s
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">甲临界打滑角速度</span>
                <span className="font-semibold text-rose-600">
                  {telemetry.omegaSlipJia === null
                    ? '静止即滑'
                    : `${telemetry.omegaSlipJia.toFixed(2)} rad/s`}
                </span>
              </div>
            </div>

            {/* Live f - ω Chart */}
            <FrictionOmegaChart config={config} telemetry={telemetry} />
          </div>
        )}

        {/* Params Sheet */}
        {activePopover === 'params' && (
          <div className="pointer-events-auto w-full max-w-[340px] liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                实验参数与临界预设
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭参数面板"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3 text-[12px]">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">偏心距 d/R</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.eccentricRatio.toFixed(2)} (d = {(config.eccentricRatio * config.bowlRadiusM).toFixed(2)} m)
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={ECCENTRIC_RATIO_MIN}
                  max={ECCENTRIC_RATIO_MAX}
                  step={0.05}
                  value={config.eccentricRatio}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      eccentricRatio: parseFloat(e.target.value),
                    }))
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">张角 θ (α = θ/2)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.thetaDeg}° (α = {(config.thetaDeg / 2).toFixed(0)}°)
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={THETA_MIN_DEG}
                  max={THETA_MAX_DEG}
                  step={2}
                  value={config.thetaDeg}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      thetaDeg: parseFloat(e.target.value),
                    }))
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">静摩擦因数 μ</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.mu.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={MU_MIN}
                  max={MU_MAX}
                  step={0.05}
                  value={config.mu}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      mu: parseFloat(e.target.value),
                    }))
                  }
                />
              </div>

              {/* Force vector toggle */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-900/[0.06]">
                <span className="font-medium text-slate-700">3D 受力矢量 (mg N f)</span>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, showVectors: !prev.showVectors }))
                  }
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                    config.showVectors
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.07] text-slate-600'
                  }`}
                >
                  {config.showVectors ? '已开启' : '已隐藏'}
                </button>
              </div>

              {/* Quick Teaching Presets */}
              <div className="pt-2 border-t border-slate-900/[0.06]">
                <div className="mb-2 text-[11px] font-medium text-slate-500">
                  考点临界对比预设
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextBase = {
                        ...INITIAL_TURNTABLE_CONFIG,
                        showVectors: config.showVectors,
                      };
                      const w0 = Number(computeZeroFrictionOmegaYi(nextBase).toFixed(2));
                      setConfig({ ...nextBase, omega: w0 });
                    }}
                    className="rounded-xl bg-white/70 px-2.5 py-1.5 text-[11.5px] font-semibold text-emerald-700 transition hover:bg-white cursor-pointer"
                  >
                    乙零摩擦 ω₀
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, omega: 1.1 }))
                    }
                    className="rounded-xl bg-white/70 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-700 transition hover:bg-white cursor-pointer"
                  >
                    低速 f乙向上外
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, omega: 3.4, mu: 1.5 }))
                    }
                    className="rounded-xl bg-white/70 px-2.5 py-1.5 text-[11.5px] font-semibold text-blue-700 transition hover:bg-white cursor-pointer"
                  >
                    高速 f乙向下内
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, omega: 2.6, mu: 0.9 }))
                    }
                    className="rounded-xl bg-white/70 px-2.5 py-1.5 text-[11.5px] font-semibold text-rose-600 transition hover:bg-white cursor-pointer"
                  >
                    低摩擦 甲先打滑
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Bar */}
      <BottomStageBar
        presets={TURNTABLE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
