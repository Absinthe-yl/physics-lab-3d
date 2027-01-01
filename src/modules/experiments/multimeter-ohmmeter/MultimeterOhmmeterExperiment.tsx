import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Cpu,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { MultimeterSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  MultimeterLabels,
  MultimeterOhmmeterScene,
} from './MultimeterOhmmeterScene';
import {
  computeIdealZeroOffset,
  computeRangeSwitchZeroOffset,
  formatCurrentMa,
  formatDialScale,
  formatResistance,
  OPTIMAL_DEFLECTION_MAX,
  OPTIMAL_DEFLECTION_MIN,
  sampleDeflectionCurve,
  solveMultimeter,
} from './physics';
import {
  INITIAL_MULTIMETER_CONFIG,
  MULTIMETER_CAMERA_PRESETS,
  MultimeterCameraPresetId,
  MultimeterConfig,
  MultimeterTelemetry,
  OHM_RANGE_SPECS,
  OhmRangeId,
  ProbeConnectionMode,
  RESISTOR_PRESETS,
} from './types';

const INITIAL_TELEMETRY = solveMultimeter(INITIAL_MULTIMETER_CONFIG);
const CURVE_SAMPLES = sampleDeflectionCurve(72);

// Log-scale slider helpers for Rx in [2 Ω, 50 kΩ]
const RX_LOG_MIN = Math.log10(2);
const RX_LOG_MAX = Math.log10(50000);

function rxToSlider(rxOhm: number): number {
  const clamped = Math.max(2, Math.min(50000, rxOhm));
  return (Math.log10(clamped) - RX_LOG_MIN) / (RX_LOG_MAX - RX_LOG_MIN);
}

function sliderToRx(t: number): number {
  const val = Math.pow(10, RX_LOG_MIN + t * (RX_LOG_MAX - RX_LOG_MIN));
  if (val < 20) return Math.round(val * 2) / 2;
  if (val < 200) return Math.round(val);
  if (val < 2000) return Math.round(val / 10) * 10;
  return Math.round(val / 100) * 100;
}

interface MultimeterOhmmeterExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const MultimeterOhmmeterExperiment: React.FC<
  MultimeterOhmmeterExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MultimeterOhmmeterScene | null>(null);

  // 60fps imperative DOM pill refs
  const dialLabelRef = useRef<HTMLDivElement | null>(null);
  const rangeLabelRef = useRef<HTMLDivElement | null>(null);
  const zeroLabelRef = useRef<HTMLDivElement | null>(null);
  const rxLabelRef = useRef<HTMLDivElement | null>(null);
  const internalLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MultimeterConfig>(
    INITIAL_MULTIMETER_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<MultimeterTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<MultimeterCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  const handleSelectRange = useCallback((nextRange: OhmRangeId) => {
    setConfig((prev) => {
      if (prev.range === nextRange) return prev;
      return {
        ...prev,
        range: nextRange,
        zeroOffset: computeRangeSwitchZeroOffset(
          prev.range,
          nextRange,
          prev.batteryEmfV
        ),
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MultimeterOhmmeterScene(
      container,
      INITIAL_MULTIMETER_CONFIG,
      {
        onTelemetry: (next) => {
          setTelemetry(next);
        },
        onLabels: (labels: MultimeterLabels) => {
          applyProjectedStyle(dialLabelRef.current, labels.dialLabel);
          applyProjectedStyle(rangeLabelRef.current, labels.rangeLabel);
          applyProjectedStyle(zeroLabelRef.current, labels.zeroLabel);
          applyProjectedStyle(rxLabelRef.current, labels.rxLabel);
          applyProjectedStyle(internalLabelRef.current, labels.internalLabel);
        },
        onRangeClick: (nextRange) => {
          setConfig((prev) => ({
            ...prev,
            range: nextRange,
            zeroOffset: computeRangeSwitchZeroOffset(
              prev.range,
              nextRange,
              prev.batteryEmfV
            ),
          }));
        },
        onZeroOffsetChange: (zeroOffset) => {
          setConfig((prev) =>
            Math.abs(prev.zeroOffset - zeroOffset) > 0.0005
              ? { ...prev, zeroOffset }
              : prev
          );
        },
        onConnectionToggle: (nextConnection) => {
          setConfig((prev) => ({ ...prev, connection: nextConnection }));
        },
        onResistorCycle: (nextRxOhm) => {
          setConfig((prev) => ({
            ...prev,
            connection: 'measure',
            rxOhm: nextRxOhm,
          }));
        },
      }
    );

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
    const id = presetId as MultimeterCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleToggleInternal = useCallback(() => {
    setConfig((prev) => {
      const nextShow = !prev.showInternalCutaway;
      if (nextShow) {
        setActivePreset('internal');
        sceneRef.current?.setCameraPreset('internal');
      }
      return { ...prev, showInternalCutaway: nextShow };
    });
  }, []);

  const handleAutoZero = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      connection: 'short',
      zeroOffset: computeIdealZeroOffset(prev.batteryEmfV),
    }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_MULTIMETER_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Precompute SVG polyline for α/α满 vs Rx/R中 curve
  const svgCurveData = useMemo(() => {
    const w = 296;
    const h = 132;
    const padL = 34;
    const padR = 12;
    const padT = 12;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxRatio = 6.0;

    const toX = (r: number) => padL + (Math.min(maxRatio, Math.max(0, r)) / maxRatio) * plotW;
    const toY = (d: number) => padT + (1 - Math.min(1.05, Math.max(0, d))) * plotH;

    const points = CURVE_SAMPLES.map(
      (p) => `${toX(p.ratioRxToMid).toFixed(1)},${toY(p.deflection).toFixed(1)}`
    ).join(' ');

    const optYTop = toY(OPTIMAL_DEFLECTION_MAX);
    const optYBot = toY(OPTIMAL_DEFLECTION_MIN);
    const midX = toX(1.0);
    const midY = toY(0.5);

    const activeRatio =
      config.connection === 'open'
        ? maxRatio
        : config.connection === 'short'
          ? 0
          : config.rxOhm / telemetry.rangeSpec.rMidOhm;
    const curX = toX(activeRatio);
    const curY = toY(Math.min(1, telemetry.deflectionRatio));

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      points,
      optYTop,
      optYBot,
      midX,
      midY,
      curX,
      curY,
    };
  }, [config.connection, config.rxOhm, telemetry.deflectionRatio, telemetry.rangeSpec.rMidOhm]);

  const zoneToneClass =
    telemetry.needsZeroing
      ? 'text-amber-700'
      : telemetry.zone === 'optimal' || telemetry.zone === 'short'
        ? 'text-emerald-700'
        : telemetry.zone === 'too-small' || telemetry.zone === 'too-large'
          ? 'text-rose-700'
          : 'text-slate-700';

  const dialBadgeText = useMemo(() => {
    if (config.connection === 'open') return '开路 示数 ∞';
    if (config.connection === 'short') {
      return telemetry.needsZeroing
        ? `短接偏离 0 Ω 需调零`
        : '短接指 0 Ω 已调零';
    }
    const scaleStr = formatDialScale(telemetry.dialReading);
    const measStr = formatResistance(telemetry.measuredOhm);
    return `示数 ${scaleStr} × ${telemetry.rangeSpec.multiplier} = ${measStr}`;
  }, [config.connection, telemetry]);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Liquid Glass Labels (hidden ONLY when focusMode is true) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={dialLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] font-semibold tabular-nums opacity-0 ${zoneToneClass}`}
        >
          {dialBadgeText}
        </div>

        <div
          ref={rangeLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums opacity-0"
        >
          倍率 {telemetry.rangeSpec.label} R中 = {formatResistance(telemetry.rangeSpec.rMidOhm)}
        </div>

        <div
          ref={zeroLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            telemetry.needsZeroing ? 'text-amber-700' : 'text-slate-700'
          }`}
        >
          {telemetry.needsZeroing ? 'Ω ADJ 需重新调零' : 'Ω ADJ 已调零'}
        </div>

        <div
          ref={rxLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {config.connection === 'short'
            ? '表笔短接调零'
            : config.testComponent === 'diode-fwd'
              ? '二极管正接（银环负极在左 导通）'
              : config.testComponent === 'diode-rev'
                ? '二极管反接（银环负极在右 截止）'
                : config.connection === 'open'
                  ? `待测 Rx = ${formatResistance(config.rxOhm)} 未接入`
                  : `待测 Rx = ${formatResistance(config.rxOhm)}`}
        </div>

        <div
          ref={internalLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0"
        >
          黑表笔接内电源正极 电流红进黑出
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Probe Connection Mode Segmented Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'short' as ProbeConnectionMode, label: '短接调零' },
                { id: 'measure' as ProbeConnectionMode, label: '测 Rx' },
                { id: 'open' as ProbeConnectionMode, label: '断开' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, connection: m.id }))
                }
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.connection === m.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Internal Principle Cutaway Toggle */}
          <button
            type="button"
            onClick={handleToggleInternal}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showInternalCutaway
                ? 'bg-emerald-700/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Cpu className="hidden sm:block h-3.5 w-3.5" />
            内部原理
          </button>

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

        {/* Concise Operational Alert Pill (only when range switch needs zeroing or deflection is out of optimal zone) */}
        {(telemetry.needsZeroing || telemetry.suggestedRange) &&
          activePopover === 'none' && (
            <div className="liquid-glass pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-medium text-slate-800">
              <span className={zoneToneClass}>{telemetry.guidanceText}</span>
              {telemetry.needsZeroing ? (
                <button
                  type="button"
                  onClick={handleAutoZero}
                  className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-amber-700 cursor-pointer"
                >
                  短接调零
                </button>
              ) : (
                telemetry.suggestedRange && (
                  <button
                    type="button"
                    onClick={() => handleSelectRange(telemetry.suggestedRange!)}
                    className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
                  >
                    换至{' '}
                    {
                      OHM_RANGE_SPECS.find(
                        (r) => r.id === telemetry.suggestedRange
                      )?.label
                    }
                  </button>
                )
              )}
            </div>
          )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="multimeter-ohmmeter"
              moduleTitle="多用电表与欧姆表原理"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Sheet Popover */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-112px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                欧姆表读数与偏转特性
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Primary Reading Hero */}
            <div className="rounded-[20px] bg-white/75 p-3.5 ring-1 ring-white/90">
              <div className="flex items-baseline justify-between">
                <span className="text-[11.5px] font-medium text-slate-500">
                  表盘读数 示数 × 倍率
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                  当前挡位 {telemetry.rangeSpec.label}
                </span>
              </div>
              <div className="mt-1 text-[28px] font-bold tracking-tight text-slate-950 tabular-nums">
                {config.connection === 'open'
                  ? '∞'
                  : formatResistance(telemetry.measuredOhm)}
              </div>
              <div className={`mt-1 text-[11.5px] font-medium ${zoneToneClass}`}>
                {telemetry.guidanceText}
              </div>
            </div>

            {/* Formula Breakdown */}
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-2xl bg-white/65 px-3 py-2 ring-1 ring-white/80">
                <div className="text-slate-500">回路电流 I</div>
                <div className="mt-0.5 text-[14px] font-semibold text-slate-900 tabular-nums">
                  {formatCurrentMa(telemetry.currentMa)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/65 px-3 py-2 ring-1 ring-white/80">
                <div className="text-slate-500">实际内阻 R内</div>
                <div className="mt-0.5 text-[14px] font-semibold text-slate-900 tabular-nums">
                  {formatResistance(telemetry.rInternalOhm)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/65 px-3 py-2 ring-1 ring-white/80">
                <div className="text-slate-500">满偏电流 Ig</div>
                <div className="mt-0.5 text-[14px] font-semibold text-slate-900 tabular-nums">
                  {formatCurrentMa(telemetry.fullScaleCurrentMa)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/65 px-3 py-2 ring-1 ring-white/80">
                <div className="text-slate-500">指针偏转比 α / α满</div>
                <div className="mt-0.5 text-[14px] font-semibold text-slate-900 tabular-nums">
                  {(telemetry.deflectionRatio * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Non-Linear Deflection Curve SVG */}
            <div className="mt-3 rounded-[20px] bg-white/75 p-3 ring-1 ring-white/90">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>非线性偏转曲线 α/α满 = R中 / (R中 + Rx)</span>
                <span className="text-emerald-700">绿带 1/3 至 2/3</span>
              </div>
              <svg
                viewBox={`0 0 ${svgCurveData.w} ${svgCurveData.h}`}
                className="w-full overflow-visible"
              >
                {/* Optimal 1/3 to 2/3 band */}
                <rect
                  x={svgCurveData.padL}
                  y={svgCurveData.optYTop}
                  width={svgCurveData.plotW}
                  height={svgCurveData.optYBot - svgCurveData.optYTop}
                  fill="rgba(16, 185, 129, 0.16)"
                />
                {/* Axes */}
                <line
                  x1={svgCurveData.padL}
                  y1={svgCurveData.padT}
                  x2={svgCurveData.padL}
                  y2={svgCurveData.padT + svgCurveData.plotH}
                  stroke="#94a3b8"
                  strokeWidth="1"
                />
                <line
                  x1={svgCurveData.padL}
                  y1={svgCurveData.padT + svgCurveData.plotH}
                  x2={svgCurveData.padL + svgCurveData.plotW}
                  y2={svgCurveData.padT + svgCurveData.plotH}
                  stroke="#94a3b8"
                  strokeWidth="1"
                />
                {/* Midpoint reference dashed lines (Rx = R中, deflection = 0.5) */}
                <line
                  x1={svgCurveData.midX}
                  y1={svgCurveData.midY}
                  x2={svgCurveData.midX}
                  y2={svgCurveData.padT + svgCurveData.plotH}
                  stroke="#059669"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <line
                  x1={svgCurveData.padL}
                  y1={svgCurveData.midY}
                  x2={svgCurveData.midX}
                  y2={svgCurveData.midY}
                  stroke="#059669"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                {/* Curve */}
                <polyline
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2"
                  points={svgCurveData.points}
                />
                {/* Midpoint dot */}
                <circle
                  cx={svgCurveData.midX}
                  cy={svgCurveData.midY}
                  r="3"
                  fill="#059669"
                />
                {/* Current live operating dot */}
                <circle
                  cx={svgCurveData.curX}
                  cy={svgCurveData.curY}
                  r="4.5"
                  fill="#dc2626"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                {/* Labels */}
                <text
                  x={svgCurveData.padL - 5}
                  y={svgCurveData.padT + 4}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                >
                  1.0
                </text>
                <text
                  x={svgCurveData.padL - 5}
                  y={svgCurveData.midY + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#059669"
                >
                  0.5
                </text>
                <text
                  x={svgCurveData.midX}
                  y={svgCurveData.padT + svgCurveData.plotH + 14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#059669"
                >
                  R中
                </text>
                <text
                  x={svgCurveData.padL + svgCurveData.plotW}
                  y={svgCurveData.padT + svgCurveData.plotH + 14}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#64748b"
                >
                  Rx / R中
                </text>
              </svg>
            </div>
          </div>
        )}

        {/* Params Sheet Popover */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-112px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                挡位与电阻参数
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Range Selector */}
            <div className="mb-3.5">
              <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-slate-600">
                <span>欧姆倍率挡位</span>
                <span className="tabular-nums text-emerald-700">
                  R中 = {formatResistance(telemetry.rangeSpec.rMidOhm)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {OHM_RANGE_SPECS.map((spec) => {
                  const active = config.range === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => handleSelectRange(spec.id)}
                      className={`rounded-xl py-1.5 text-[12px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.07] hover:bg-white'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ohm Zero-Adjust Knob Control */}
            <div className="mb-3.5 rounded-2xl bg-white/70 p-3 ring-1 ring-white/85">
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  欧姆调零旋钮 Ω ADJ
                </span>
                <button
                  type="button"
                  onClick={handleAutoZero}
                  className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700 cursor-pointer"
                >
                  一键短接调零
                </button>
              </div>
              <input
                type="range"
                min={-0.24}
                max={0.24}
                step={0.002}
                value={config.zeroOffset}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    zeroOffset: parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-amber-600 cursor-pointer"
              />
              <div className="mt-1 flex justify-between text-[10.5px] text-slate-500 tabular-nums">
                <span>R内 偏大</span>
                <span className={telemetry.needsZeroing ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                  {telemetry.needsZeroing ? '未指零' : '已指 0 Ω'}
                </span>
                <span>R内 偏小</span>
              </div>
            </div>

            {/* Standard Rx Presets & Continuous Slider */}
            <div className="mb-3.5">
              <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-slate-600">
                <span>待测电阻 Rx</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatResistance(config.rxOhm)}
                </span>
              </div>
              <div className="mb-2 grid grid-cols-4 gap-1.5">
                {RESISTOR_PRESETS.map((p) => {
                  const active =
                    config.testComponent === 'resistor' &&
                    Math.abs(config.rxOhm - p.resistanceOhm) < 0.5;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          connection: 'measure',
                          testComponent: 'resistor',
                          rxOhm: p.resistanceOhm,
                        }))
                      }
                      className={`rounded-xl py-1.5 text-[11.5px] font-semibold tabular-nums transition cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.07] hover:bg-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      connection: 'measure',
                      testComponent: 'diode-fwd',
                      rxOhm: 120,
                    }))
                  }
                  className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    config.testComponent === 'diode-fwd'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.07] hover:bg-white'
                  }`}
                >
                  二极管正接（黑正红负）
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      connection: 'measure',
                      testComponent: 'diode-rev',
                      rxOhm: 150000,
                    }))
                  }
                  className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    config.testComponent === 'diode-rev'
                      ? 'bg-rose-700 text-white shadow-xs'
                      : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.07] hover:bg-white'
                  }`}
                >
                  二极管反接（红正黑负）
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.002}
                value={rxToSlider(config.rxOhm)}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    connection: 'measure',
                    testComponent: 'resistor',
                    rxOhm: sliderToRx(parseFloat(e.target.value)),
                  }))
                }
                className="w-full accent-slate-900 cursor-pointer"
              />
              <div className="mt-0.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
                <span>2 Ω</span>
                <span>150 Ω</span>
                <span>50 kΩ</span>
              </div>
            </div>

            {/* Mechanical Zero Screw */}
            <div className="mb-3.5 rounded-2xl bg-white/62 p-3 ring-1 ring-white/80">
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">机械调零螺丝（左端 0 / ∞）</span>
                {Math.abs(config.mechZeroOffset) > 0.004 && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, mechZeroOffset: 0 }))
                    }
                    className="rounded-full bg-slate-900/10 px-2 py-0.5 text-[10.5px] font-semibold text-slate-800 cursor-pointer"
                  >
                    归零
                  </button>
                )}
              </div>
              <input
                type="range"
                min={-0.06}
                max={0.06}
                step={0.004}
                value={config.mechZeroOffset}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    mechZeroOffset: parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-slate-700 cursor-pointer"
              />
            </div>

            {/* Internal Battery EMF Slider (for battery aging exploration) */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px] font-medium text-slate-600">
                <span>内部电池电动势 E</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {config.batteryEmfV.toFixed(2)} V
                </span>
              </div>
              <input
                type="range"
                min={1.2}
                max={1.6}
                step={0.02}
                value={config.batteryEmfV}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    batteryEmfV: parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="mt-0.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
                <span>1.20 V 旧电池</span>
                <span>1.50 V 标准</span>
                <span>1.60 V</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top-Left Live Equivalent Circuit Schematic */}
      <CircuitSchematicCard
        title="欧姆表等效电路"
        subtitle={
          config.connection === 'short'
            ? '红黑表笔短接调零'
            : config.connection === 'open'
              ? '表笔断开（断路）'
              : config.testComponent === 'diode-fwd'
                ? '二极管正接（黑正红负）'
                : config.testComponent === 'diode-rev'
                  ? '二极管反接（红正黑负）'
                  : '黑正红负 测待测电阻 Rx'
        }
      >
        <MultimeterSchematic
          connection={config.connection}
          testComponent={config.testComponent}
        />
      </CircuitSchematicCard>

      {/* Bottom Floating Camera Presets & Focus Mode Toggle */}
      <BottomStageBar
        presets={MULTIMETER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
