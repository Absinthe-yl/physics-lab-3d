import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  BrickClampingLabels,
  BrickClampingScene,
  CLAMP_FORCE_MAX_N,
  CLAMP_FORCE_MIN_N,
} from './BrickClampingScene';
import { solveBrickClamping } from './physics';
import {
  BRICK_CLAMPING_CAMERA_PRESETS,
  BrickClampingCameraPresetId,
  BrickClampingConfig,
  BrickClampingTelemetry,
  BrickCount,
  INITIAL_BRICK_CLAMPING_CONFIG,
} from './types';

const INITIAL_TELEMETRY = solveBrickClamping(INITIAL_BRICK_CLAMPING_CONFIG);

function formatSignedFriction(val: number): string {
  if (Math.abs(val) < 1e-3) return '0';
  const dir = val > 0 ? '向上' : '向下';
  return `${Math.abs(val).toFixed(2)} N ${dir}`;
}

function formatMgRatio(ratio: number): string {
  if (Math.abs(ratio) < 1e-4) return '0';
  if (Math.abs(ratio - 1) < 1e-4) return 'mg';
  if (Math.abs(ratio - Math.round(ratio)) < 1e-4) return `${Math.round(ratio)}mg`;
  return `${ratio.toFixed(1)}mg`;
}

interface BrickClampingExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BrickClampingExperiment: React.FC<BrickClampingExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BrickClampingScene | null>(null);

  // 60fps imperative DOM pill refs
  const forceLeftRef = useRef<HTMLDivElement | null>(null);
  const forceRightRef = useRef<HTMLDivElement | null>(null);
  const centerHintRef = useRef<HTMLDivElement | null>(null);
  const outerFLeftRef = useRef<HTMLDivElement | null>(null);
  const outerFRightRef = useRef<HTMLDivElement | null>(null);
  const selectedMgRef = useRef<HTMLDivElement | null>(null);
  const selectedFLeftRef = useRef<HTMLDivElement | null>(null);
  const selectedFRightRef = useRef<HTMLDivElement | null>(null);
  const selectedFNRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BrickClampingConfig>(INITIAL_BRICK_CLAMPING_CONFIG);
  const [telemetry, setTelemetry] = useState<BrickClampingTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<BrickClampingCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BrickClampingScene(container, INITIAL_BRICK_CLAMPING_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: BrickClampingLabels) => {
        applyProjectedStyle(forceLeftRef.current, labels.forceLeft);
        applyProjectedStyle(forceRightRef.current, labels.forceRight);
        applyProjectedStyle(centerHintRef.current, labels.centerHint);
        applyProjectedStyle(outerFLeftRef.current, labels.outerFLeft);
        applyProjectedStyle(outerFRightRef.current, labels.outerFRight);
        applyProjectedStyle(selectedMgRef.current, labels.selectedMg);
        applyProjectedStyle(selectedFLeftRef.current, labels.selectedFLeft);
        applyProjectedStyle(selectedFRightRef.current, labels.selectedFRight);
        applyProjectedStyle(selectedFNRef.current, labels.selectedFN);
      },
      onClampForceChange: (clampForceN) => {
        setConfig((prev) => ({ ...prev, clampForceN }));
      },
      onSelectBrick: (selectedBrick) => {
        setConfig((prev) => ({ ...prev, selectedBrick }));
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BrickClampingCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_BRICK_CLAMPING_CONFIG);
    setActivePreset('front');
    sceneRef.current?.liftBricks();
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleBrickCountChange = useCallback((brickCount: BrickCount) => {
    setConfig((prev) => ({
      ...prev,
      brickCount,
      selectedBrick:
        prev.selectedBrick !== null && prev.selectedBrick > brickCount
          ? null
          : prev.selectedBrick,
    }));
  }, []);

  const isEven = config.brickCount % 2 === 0;
  const centerBrickNum = Math.ceil(config.brickCount / 2);
  const sel = telemetry.selectedForces;
  const maxSeamN = Math.max(
    telemetry.seams[0]?.equilibriumN ?? 1,
    0.001
  );

  // Bottom center dock: odd/even N selector + live clamping force F slider
  const centerDock = (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
      <div className="liquid-glass flex items-center gap-1 rounded-full p-1 text-[12px] font-medium">
        {([6, 7, 8] as BrickCount[]).map((n) => {
          const active = config.brickCount === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => handleBrickCountChange(n)}
              className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {n}块{n % 2 === 0 ? '偶' : '奇'}
            </button>
          );
        })}
      </div>

      <div className="liquid-glass flex items-center gap-2.5 rounded-full px-3.5 py-2 text-slate-900">
        <span className="shrink-0 text-[12px] font-semibold text-slate-800">夹紧力 F</span>
        <input
          type="range"
          className="ios-slider w-24 sm:w-28"
          min={CLAMP_FORCE_MIN_N}
          max={CLAMP_FORCE_MAX_N}
          step={0.5}
          value={config.clampForceN}
          onChange={(e) =>
            setConfig((prev) => ({ ...prev, clampForceN: parseFloat(e.target.value) }))
          }
          aria-label="水平夹紧力"
        />
        <span
          className={`w-12 shrink-0 text-right text-[12px] font-semibold tabular-nums ${
            telemetry.regime === 'held' ? 'text-slate-800' : 'text-rose-600'
          }`}
        >
          {config.clampForceN.toFixed(1)} N
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={forceLeftRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {config.clampForceN.toFixed(1)} N
        </div>

        <div
          ref={forceRightRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {config.clampForceN.toFixed(1)} N
        </div>

        <div
          ref={centerHintRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          {isEven
            ? `中心缝 f${config.brickCount / 2}${config.brickCount / 2 + 1} = 0`
            : `中心砖 ${centerBrickNum} 两侧各 0.5mg`}
        </div>

        <div
          ref={outerFLeftRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          f₀₁ {telemetry.seams[0]?.actualN.toFixed(2)} N
        </div>

        <div
          ref={outerFRightRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {telemetry.seams[config.brickCount]?.label}{' '}
          {telemetry.seams[config.brickCount]?.actualN.toFixed(2)} N
        </div>

        {/* Isolated Brick FBD Pills */}
        <div
          ref={selectedFNRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          {sel ? `砖 ${sel.brickIndex}  FN = ${sel.normalForceN.toFixed(1)} N` : ''}
        </div>

        <div
          ref={selectedMgRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {sel ? `mg ${sel.weightN.toFixed(2)} N` : ''}
        </div>

        <div
          ref={selectedFLeftRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {sel ? `f左 ${formatSignedFriction(sel.leftFrictionN)}` : ''}
        </div>

        <div
          ref={selectedFRightRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-violet-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {sel ? `f右 ${formatSignedFriction(sel.rightFrictionN)}` : ''}
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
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
                setConfig((prev) => ({ ...prev, showForces: !prev.showForces }))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showForces
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveHorizontal className="hidden sm:block h-3.5 w-3.5" />
              受力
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
                moduleId="brick-clamping"
                moduleTitle="夹砖块模型（奇偶数块）"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {/* Data & Seam-Friction Breakdown Sheet */}
          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[380px] sm:w-[366px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-[15px] font-semibold tracking-tight">
                    界面摩擦与临界夹紧力
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePopover('none')}
                    aria-label="关闭"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Primary Metric: F_min vs F */}
                <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11.5px] font-medium text-slate-500">
                      最小夹紧力 F<sub>min</sub>
                    </span>
                    <span
                      className={`text-[11.5px] font-semibold ${
                        telemetry.regime === 'held'
                          ? 'text-emerald-700'
                          : 'text-rose-600'
                      }`}
                    >
                      {telemetry.regime === 'held'
                        ? '静止夹紧'
                        : telemetry.regime === 'inner-slip'
                          ? '中间层滑落'
                          : '整体滑落'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-[28px] font-bold tracking-tight text-slate-900">
                      {telemetry.fMinN.toFixed(1)}
                    </span>
                    <span className="text-[13px] font-medium text-slate-500">N</span>
                    <span className="ml-auto text-[12px] font-medium text-slate-500">
                      当前 F = {config.clampForceN.toFixed(1)} N
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-900/[0.06] pt-2.5 text-[11.5px] tabular-nums">
                    <div>
                      <div className="text-slate-500">整体临界 F₁</div>
                      <div className="mt-0.5 font-semibold text-slate-800">
                        {telemetry.fWholeMinN.toFixed(1)} N
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Nmg / (2μ₁)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">内层临界 F₂</div>
                      <div className="mt-0.5 font-semibold text-slate-800">
                        {telemetry.fInnerMinN.toFixed(1)} N
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        (N-2)mg / (2μ₂)
                      </div>
                    </div>
                  </div>
                </div>

                {/* Isolated Brick Selector & FBD */}
                <div className="mt-3 rounded-[20px] bg-white/65 p-3.5 ring-1 ring-white/85">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-slate-800">
                      隔离法单砖受力
                    </span>
                    {config.selectedBrick !== null && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({ ...prev, selectedBrick: null }))
                        }
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        取消选中
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: config.brickCount }, (_, i) => i + 1).map(
                      (idx) => {
                        const active = config.selectedBrick === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                selectedBrick: prev.selectedBrick === idx ? null : idx,
                              }))
                            }
                            className={`h-7 min-w-[28px] rounded-full px-2 text-[11.5px] font-semibold tabular-nums transition cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-900/[0.06] text-slate-700 hover:bg-slate-900/[0.12]'
                            }`}
                          >
                            {idx}
                          </button>
                        );
                      }
                    )}
                  </div>

                  {sel && (
                    <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-900/[0.06] pt-2.5 text-[11.5px] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-rose-600 font-medium">重力 mg</span>
                        <span className="font-semibold text-slate-800">
                          {sel.weightN.toFixed(2)} N
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sky-700 font-medium">水平弹力 FN</span>
                        <span className="font-semibold text-slate-800">
                          {sel.normalForceN.toFixed(1)} N
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-amber-700 font-medium">左面 f左</span>
                        <span className="font-semibold text-slate-800">
                          {formatSignedFriction(sel.leftFrictionN)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-violet-700 font-medium">右面 f右</span>
                        <span className="font-semibold text-slate-800">
                          {formatSignedFriction(sel.rightFrictionN)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Seam-by-seam distribution */}
                <div className="mt-3 rounded-[20px] bg-white/65 p-3.5 ring-1 ring-white/85">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-slate-800">
                      各界面静摩擦分布
                    </span>
                    <span className="text-[11px] font-medium text-sky-700 tabular-nums">
                      f<sub>k</sub> = |N/2 - k| mg
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {telemetry.seams.map((seam) => {
                      const pct = Math.min(100, (seam.actualN / maxSeamN) * 100);
                      return (
                        <div
                          key={seam.index}
                          className={`flex items-center gap-2 rounded-lg px-2 py-1 text-[11.5px] tabular-nums ${
                            seam.isCenter
                              ? 'bg-sky-500/[0.1] text-sky-900'
                              : seam.isSlipping
                                ? 'bg-rose-500/[0.08] text-rose-900'
                                : 'text-slate-700'
                          }`}
                        >
                          <span className="w-8 shrink-0 font-semibold">
                            {seam.label}
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900/[0.08]">
                            <div
                              className={`h-full rounded-full transition-all duration-150 ${
                                seam.isSlipping
                                  ? 'bg-rose-500'
                                  : seam.isCenter
                                    ? 'bg-sky-600'
                                    : seam.isBoardContact
                                      ? 'bg-amber-600'
                                      : 'bg-slate-700'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-11 shrink-0 text-right font-medium text-slate-500">
                            {formatMgRatio(seam.equilibriumMgRatio)}
                          </span>
                          <span className="w-12 shrink-0 text-right font-semibold">
                            {seam.actualN.toFixed(2)} N
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Scenario Presets */}
                <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11.5px] font-medium">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        brickCount: 8,
                        clampForceN: 16,
                        selectedBrick: 4,
                      }))
                    }
                    className="rounded-xl bg-slate-900/[0.05] px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-900/[0.1] cursor-pointer"
                  >
                    8块偶数 中心缝 f=0
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        brickCount: 7,
                        clampForceN: 14,
                        selectedBrick: 4,
                      }))
                    }
                    className="rounded-xl bg-slate-900/[0.05] px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-900/[0.1] cursor-pointer"
                  >
                    7块奇数 中心砖 0.5mg
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        clampForceN: Math.max(
                          0,
                          Math.round(
                            ((telemetry.fWholeMinN + telemetry.fInnerMinN) / 2) * 2
                          ) / 2
                        ),
                        selectedBrick: null,
                      }))
                    }
                    className="rounded-xl bg-slate-900/[0.05] px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-900/[0.1] cursor-pointer"
                  >
                    内层滑落 F₁ &lt; F &lt; F₂
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        clampForceN: Math.max(
                          0,
                          Math.round(telemetry.fWholeMinN * 0.6 * 2) / 2
                        ),
                        selectedBrick: null,
                      }))
                    }
                    className="rounded-xl bg-slate-900/[0.05] px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-900/[0.1] cursor-pointer"
                  >
                    整体滑落 F &lt; F₁
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Parameters Popover */}
          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[340px] sm:w-[320px] rounded-[26px] p-4 sm:p-5 text-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-[15px] font-semibold tracking-tight">实验参数</div>
                  <button
                    type="button"
                    onClick={() => setActivePopover('none')}
                    aria-label="关闭"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-3.5 text-[12.5px]">
                  {/* Brick Count */}
                  <div>
                    <div className="mb-1.5 flex justify-between font-medium text-slate-700">
                      <span>砖块数量 N</span>
                      <span className="tabular-nums text-slate-900">
                        {config.brickCount} 块
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-full bg-slate-900/[0.06] p-1">
                      {([6, 7, 8] as BrickCount[]).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handleBrickCountChange(n)}
                          className={`rounded-full py-1 text-[12px] font-medium transition cursor-pointer ${
                            config.brickCount === n
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {n} 块（{n % 2 === 0 ? '偶' : '奇'}）
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Single brick mass m */}
                  <div>
                    <div className="mb-1 flex justify-between font-medium text-slate-700">
                      <span>单砖质量 m</span>
                      <span className="tabular-nums text-slate-900">
                        {config.massKg.toFixed(2)} kg
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.05}
                      max={0.5}
                      step={0.05}
                      value={config.massKg}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          massKg: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  {/* Board-brick friction mu1 */}
                  <div>
                    <div className="mb-1 flex justify-between font-medium text-slate-700">
                      <span>板砖摩擦因数 μ₁</span>
                      <span className="tabular-nums text-slate-900">
                        {config.muBoard.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.1}
                      max={0.9}
                      step={0.05}
                      value={config.muBoard}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          muBoard: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  {/* Brick-brick friction mu2 */}
                  <div>
                    <div className="mb-1 flex justify-between font-medium text-slate-700">
                      <span>砖间摩擦因数 μ₂</span>
                      <span className="tabular-nums text-slate-900">
                        {config.muBrick.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.1}
                      max={0.8}
                      step={0.05}
                      value={config.muBrick}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          muBrick: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  {/* Gravity g */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-medium text-slate-700">重力加速度 g</span>
                    <div className="flex gap-1 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px]">
                      {([9.8, 10] as const).map((gVal) => (
                        <button
                          key={gVal}
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({ ...prev, gravity: gVal }))
                          }
                          className={`rounded-full px-2.5 py-0.5 font-medium tabular-nums transition cursor-pointer ${
                            config.gravity === gVal
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {gVal} m/s²
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Odd/Even + Clamping Force Dock */}
      <BottomStageBar
        presets={BRICK_CLAMPING_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
