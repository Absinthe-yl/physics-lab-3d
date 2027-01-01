import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  buildInitialMETelemetry,
  MechanicalEnergyScene,
} from './MechanicalEnergyScene';
import {
  GRAVITY_G,
  INITIAL_ME_CONFIG,
  MAX_FALL_H,
  ME_CAMERA_PRESETS,
  ME_EXPERIMENT_PRESETS,
  MechanicalEnergyCameraId,
  MechanicalEnergyConfig,
  MechanicalEnergyLabels,
  MechanicalEnergyTelemetry,
  TickerTimerType,
} from './types';

const INITIAL_TELEMETRY = buildInitialMETelemetry(INITIAL_ME_CONFIG);

interface MechanicalEnergyExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const MechanicalEnergyExperiment: React.FC<MechanicalEnergyExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MechanicalEnergyScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders)
  const mgRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<HTMLDivElement | null>(null);
  const velRef = useRef<HTMLDivElement | null>(null);
  const vernierRef = useRef<HTMLDivElement | null>(null);
  const timerBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MechanicalEnergyConfig>(INITIAL_ME_CONFIG);
  const [telemetry, setTelemetry] =
    useState<MechanicalEnergyTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<MechanicalEnergyCameraId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MechanicalEnergyScene(container, INITIAL_ME_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: MechanicalEnergyLabels) => {
        applyProjectedStyle(mgRef.current, labels.mg);
        applyProjectedStyle(dragRef.current, labels.drag);
        applyProjectedStyle(velRef.current, labels.vel);
        applyProjectedStyle(vernierRef.current, labels.vernier);
        applyProjectedStyle(timerBadgeRef.current, labels.timerBadge);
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

  const updateConfig = useCallback((patch: Partial<MechanicalEnergyConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCamera = useCallback((presetId: string) => {
    const id = presetId as MechanicalEnergyCameraId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleTogglePlay = useCallback(() => {
    sceneRef.current?.togglePlay();
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleSpeedChange = useCallback((speed: number) => {
    sceneRef.current?.setSpeed(speed);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart();
  }, []);

  const handleJumpPoint = useCallback((idx: number) => {
    sceneRef.current?.jumpToCountingPoint(idx);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_ME_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.restart();
  }, []);

  // Precompute SVG coordinates for the real-time ½v² - h graph
  const graph = useMemo(() => {
    const W = 284;
    const H = 132;
    const padL = 36;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxH = MAX_FALL_H;
    const maxY = GRAVITY_G * maxH * 1.05; // ~9.47 m²/s²

    const toX = (h: number) => padL + (Math.min(maxH, Math.max(0, h)) / maxH) * plotW;
    const toY = (halfV2: number) =>
      padT + plotH - (Math.min(maxY, Math.max(0, halfV2)) / maxY) * plotH;

    const idealEndX = toX(maxH);
    const idealEndY = toY(GRAVITY_G * maxH);

    const actualEndX = toX(maxH);
    const actualEndY = toY(telemetry.effectiveG * maxH);

    const curX = toX(telemetry.h);
    const curY = toY(telemetry.halfV2);

    const pointCoords = telemetry.countingPoints
      .filter((pt) => pt.index > 0)
      .map((pt) => ({
        index: pt.index,
        label: pt.label,
        cx: toX(pt.h),
        cy: toY(pt.halfV2),
        punched: pt.punched,
      }));

    return {
      W,
      H,
      padL,
      padT,
      plotW,
      plotH,
      originX: padL,
      originY: padT + plotH,
      idealEndX,
      idealEndY,
      actualEndX,
      actualEndY,
      curX,
      curY,
      pointCoords,
    };
  }, [telemetry.effectiveG, telemetry.h, telemetry.halfV2, telemetry.countingPoints]);

  // Energy comparison bar percentages (normalized against max possible ΔEp at MAX_FALL_H)
  const maxEpRef = Math.max(0.01, config.massKg * GRAVITY_G * MAX_FALL_H);
  const epBarPct = Math.min(100, (telemetry.deltaEp / maxEpRef) * 100);
  const ekBarPct = Math.min(100, (telemetry.deltaEk / maxEpRef) * 100);

  const activePoint =
    telemetry.countingPoints[telemetry.nearestPointIndex] ??
    telemetry.countingPoints[0];

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked 60fps DOM Labels (opacity-0 avoids inline override) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={mgRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {telemetry.gravityN.toFixed(2)} N
        </div>

        <div
          ref={dragRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          阻力 f {telemetry.dragN.toFixed(3)} N
        </div>

        <div
          ref={velRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {telemetry.v.toFixed(2)} m/s
        </div>

        <div
          ref={vernierRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          h {(telemetry.h * 100).toFixed(1)} cm
        </div>

        <div
          ref={timerBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          {telemetry.t > 0.005
            ? `已打点至 ${activePoint.label}  g测 ${telemetry.effectiveG.toFixed(2)} m/s²`
            : '50 Hz 打点计时器'}
        </div>
      </div>

      {/* Top-Right Floating Liquid-Glass Controls & Popovers */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-800 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            数据
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-800 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            参数
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
              activePopover === 'notes'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-800 hover:text-slate-950'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置实验"
            aria-label="重置实验"
            className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Data & ½v²-h Graph Sheet */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                  能量对比与 ½v²-h 图像
                </div>
                <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                  {telemetry.phaseLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Primary Numeric Comparison: ΔEp vs ΔEk */}
            <div className="mb-3 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90 tabular-nums">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    重力势能减少量 ΔEp
                  </div>
                  <div className="mt-0.5 text-[21px] font-bold tracking-tight text-amber-600">
                    {telemetry.deltaEp.toFixed(3)} J
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    动能增加量 ΔEk
                  </div>
                  <div className="mt-0.5 text-[21px] font-bold tracking-tight text-sky-600">
                    {telemetry.deltaEk.toFixed(3)} J
                  </div>
                </div>
              </div>

              {/* Dual-Bar Energy Comparison */}
              <div className="mt-3 space-y-2 border-t border-slate-900/[0.07] pt-2.5 text-[11px]">
                <div>
                  <div className="mb-0.5 flex justify-between text-slate-600">
                    <span>ΔEp = mgh</span>
                    <span className="font-semibold text-amber-700">
                      {telemetry.deltaEp.toFixed(3)} J
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-[width] duration-75"
                      style={{ width: `${epBarPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-slate-600">
                    <span>ΔEk = ½mv²</span>
                    <span className="font-semibold text-sky-700">
                      {telemetry.deltaEk.toFixed(3)} J
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-[width] duration-75"
                      style={{ width: `${ekBarPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5 text-[11px]">
                  <span className="text-slate-500">
                    阻力损耗 Q = ΔEp - ΔEk
                  </span>
                  <span
                    className={`font-semibold ${
                      telemetry.relativeErrorPct < 0.05
                        ? 'text-emerald-700'
                        : telemetry.relativeErrorPct > 4
                          ? 'text-rose-600'
                          : 'text-slate-700'
                    }`}
                  >
                    {telemetry.energyLossQ.toFixed(3)} J ({telemetry.relativeErrorPct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-900/[0.07] pt-2.5 text-[11px]">
                <div>
                  <div className="text-slate-400">下落高度 h</div>
                  <div className="font-semibold text-slate-800">
                    {(telemetry.h * 100).toFixed(1)} cm
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">瞬时速度 v</div>
                  <div className="font-semibold text-sky-700">
                    {telemetry.v.toFixed(2)} m/s
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">实测斜率 g测</div>
                  <div className="font-semibold text-indigo-700">
                    {telemetry.effectiveG.toFixed(2)} m/s²
                  </div>
                </div>
              </div>
            </div>

            {/* Real-Time SVG ½v² - h Graph */}
            <div className="mb-3 rounded-[18px] bg-white/75 p-3 ring-1 ring-white/90">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-slate-700">½v² - h 线性验证图像</span>
                <div className="flex items-center gap-2.5 text-[10.5px]">
                  <span className="text-slate-400">理想 g = 9.80</span>
                  <span className="text-sky-600">
                    实测 {telemetry.effectiveG.toFixed(2)}
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${graph.W} ${graph.H}`}
                className="h-auto w-full overflow-visible"
              >
                {/* Axes */}
                <line
                  x1={graph.originX}
                  y1={graph.padT}
                  x2={graph.originX}
                  y2={graph.originY}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
                <line
                  x1={graph.originX}
                  y1={graph.originY}
                  x2={graph.originX + graph.plotW}
                  y2={graph.originY}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />

                {/* Ideal slope g = 9.80 m/s² dashed reference line */}
                <line
                  x1={graph.originX}
                  y1={graph.originY}
                  x2={graph.idealEndX}
                  y2={graph.idealEndY}
                  stroke="#94a3b8"
                  strokeWidth="1.4"
                  strokeDasharray="4 3"
                />

                {/* Measured slope g测 = g - f/m solid line */}
                <line
                  x1={graph.originX}
                  y1={graph.originY}
                  x2={graph.actualEndX}
                  y2={graph.actualEndY}
                  stroke="#0284c7"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />

                {/* Punched counting points 1..5 on the line */}
                {graph.pointCoords.map((pt) => (
                  <g key={pt.index}>
                    <circle
                      cx={pt.cx}
                      cy={pt.cy}
                      r={pt.punched ? 3.1 : 2.1}
                      fill={pt.punched ? '#2563eb' : '#cbd5e1'}
                    />
                  </g>
                ))}

                {/* Live cursor dot */}
                <line
                  x1={graph.curX}
                  y1={graph.curY}
                  x2={graph.curX}
                  y2={graph.originY}
                  stroke="#0284c7"
                  strokeOpacity="0.3"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={graph.curX}
                  cy={graph.curY}
                  r="4.2"
                  fill="#dc2626"
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />

                {/* Axis labels */}
                <text
                  x={graph.padL - 5}
                  y={graph.padT + 5}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                >
                  ½v²
                </text>
                <text
                  x={graph.padL + graph.plotW}
                  y={graph.originY + 15}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                >
                  h / m
                </text>
                <text
                  x={graph.originX - 4}
                  y={graph.originY + 12}
                  textAnchor="end"
                  fill="#94a3b8"
                  fontSize="9"
                >
                  O
                </text>
              </svg>
            </div>

            {/* Counting Point Quick Inspector (average-velocity method vₙ = (hₙ₊₁ - hₙ₋₁) / 2T) */}
            <div className="rounded-[18px] bg-white/75 p-3 ring-1 ring-white/90 text-[11px] tabular-nums">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  纸带计数点（点击定格测量）
                </span>
                <span className="text-[10.5px] text-slate-500">
                  vₙ = (hₙ₊₁ - hₙ₋₁) / 2T
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {telemetry.countingPoints.map((pt) => {
                  const isActive = pt.index === telemetry.nearestPointIndex;
                  return (
                    <button
                      key={pt.index}
                      type="button"
                      onClick={() => handleJumpPoint(pt.index)}
                      className={`rounded-lg py-1.5 text-[11.5px] font-semibold transition cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : pt.punched
                            ? 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200/80'
                      }`}
                    >
                      {pt.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[10.5px] text-slate-600">
                <span>
                  点 {activePoint.label}：h = {(activePoint.h * 100).toFixed(1)} cm
                </span>
                <span>
                  v = {activePoint.vMeasured.toFixed(2)} m/s
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Parameters & Presets Sheet */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[348px] sm:w-[340px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                实验条件与误差预设
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* 3 Exam Comparison Presets */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11.5px] font-medium text-slate-500">
                  考点对比预设
                </span>
                <div className="flex flex-col gap-1.5">
                  {ME_EXPERIMENT_PRESETS.map((preset) => {
                    const active = config.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateConfig({
                            massKg: preset.massKg,
                            dragAccel: preset.dragAccel,
                            presetId: preset.id,
                          })
                        }
                        className={`rounded-xl px-3 py-2 text-left text-[12px] font-medium transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-white/75 text-slate-700 ring-1 ring-slate-900/[0.06] hover:bg-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Adjustable Physical Variables */}
              <div className="space-y-3 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90 text-[12px]">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-700">
                      空气与纸带阻力系数 f/m
                    </span>
                    <span className="font-semibold text-rose-600 tabular-nums">
                      {config.dragAccel.toFixed(2)} m/s²
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={0.8}
                    step={0.02}
                    value={config.dragAccel}
                    onChange={(e) =>
                      updateConfig({
                        dragAccel: Number(e.target.value),
                        presetId: 'custom',
                      })
                    }
                  />
                  <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
                    <span>0（无阻力）</span>
                    <span>g测 = {(GRAVITY_G - config.dragAccel).toFixed(2)} m/s²</span>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-700">重锤质量 m</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {Math.round(config.massKg * 1000)} g ({config.massKg.toFixed(2)} kg)
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.1}
                    max={0.5}
                    step={0.05}
                    value={config.massKg}
                    onChange={(e) =>
                      updateConfig({
                        massKg: Number(e.target.value),
                        presetId: 'custom',
                      })
                    }
                  />
                </div>
              </div>

              {/* Timer Type Toggle */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11.5px] font-medium text-slate-500">
                  打点计时器类型
                </span>
                <SegmentedControl<TickerTimerType>
                  options={[
                    { value: 'spark', label: '电火花计时器' },
                    { value: 'electromagnetic', label: '电磁打点计时器' },
                  ]}
                  value={config.timerType}
                  onChange={(timerType) => updateConfig({ timerType })}
                />
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="mechanical-energy-conservation"
            moduleTitle="验证机械能守恒定律"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Camera Presets + Precision Timeline + Focus Toggle */}
      <BottomStageBar
        presets={ME_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectCamera}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.t}
            duration={telemetry.duration}
            playing={telemetry.playing}
            speed={telemetry.speed}
            speeds={[0.1, 0.25, 0.5, 1]}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onSpeedChange={handleSpeedChange}
            onRestart={handleRestart}
          />
        }
      />
    </div>
  );
};
