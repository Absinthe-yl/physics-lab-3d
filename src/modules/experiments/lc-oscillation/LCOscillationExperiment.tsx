import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  Pause,
  Play,
  Power,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { LCLabels, LCOscillationScene } from './LCOscillationScene';
import { evaluateLCState } from './physics';
import {
  INITIAL_LC_CONFIG,
  LC_CAMERA_PRESETS,
  LCCameraPresetId,
  LCConfig,
  LCQuarterKey,
  LCTelemetry,
} from './types';

const INITIAL_TELEMETRY = evaluateLCState(INITIAL_LC_CONFIG, 0);

const LC_PRESETS: { id: string; label: string; patch: Partial<LCConfig> }[] = [
  {
    id: 'standard',
    label: '标准组',
    patch: { inductanceMH: 40, capacitanceUF: 40, initialVoltageV: 6.0, switchClosed: true },
  },
  {
    id: 'slow',
    label: '大电感慢振',
    patch: { inductanceMH: 100, capacitanceUF: 64, initialVoltageV: 6.0, switchClosed: true },
  },
  {
    id: 'fast',
    label: '小电容快振',
    patch: { inductanceMH: 16, capacitanceUF: 10, initialVoltageV: 6.0, switchClosed: true },
  },
  {
    id: 'high-u',
    label: '高电压强能',
    patch: { inductanceMH: 40, capacitanceUF: 40, initialVoltageV: 10.0, switchClosed: true },
  },
];

const QUARTER_NODES: { key: LCQuarterKey; frac: number }[] = [
  { key: '0', frac: 0 },
  { key: 'T/4', frac: 0.25 },
  { key: 'T/2', frac: 0.5 },
  { key: '3T/4', frac: 0.75 },
];

const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 2];

function formatSigned(val: number, decimals: number): string {
  if (Math.abs(val) < Math.pow(10, -(decimals + 1))) {
    return (0).toFixed(decimals);
  }
  return val > 0 ? `+${val.toFixed(decimals)}` : `−${Math.abs(val).toFixed(decimals)}`;
}

function formatSpeed(s: number): string {
  if (s === 0.25) return '1/4';
  if (s === 0.5) return '1/2';
  return `${s}×`;
}

interface LCOscillationExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const LCOscillationExperiment: React.FC<LCOscillationExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LCOscillationScene | null>(null);
  const miniSvgRef = useRef<SVGSVGElement | null>(null);
  const scrubbingRef = useRef(false);

  // 60fps imperative 3D label refs
  const capacitorLabelRef = useRef<HTMLDivElement | null>(null);
  const inductorLabelRef = useRef<HTMLDivElement | null>(null);
  const switchLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<LCConfig>(INITIAL_LC_CONFIG);
  const [telemetry, setTelemetry] = useState<LCTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<LCCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new LCOscillationScene(container, INITIAL_LC_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onSwitchToggle: (closed) => {
        setConfig((prev) =>
          prev.switchClosed === closed ? prev : { ...prev, switchClosed: closed }
        );
      },
      onLabels: (labels: LCLabels) => {
        applyProjectedStyle(capacitorLabelRef.current, labels.capacitorLabel);
        applyProjectedStyle(inductorLabelRef.current, labels.inductorLabel);
        applyProjectedStyle(switchLabelRef.current, labels.switchLabel);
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

  const handlePatchConfig = useCallback((patch: Partial<LCConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleSeekPhase = useCallback((frac: number, pause = false) => {
    const clamped = Math.max(0, Math.min(0.999, frac));
    if (pause) {
      setPlaying(false);
      sceneRef.current?.setPlaying(false);
    }
    sceneRef.current?.setPhaseFrac(clamped);
  }, []);

  const handleJumpQuarter = useCallback((frac: number) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setPhaseFrac(frac);
  }, []);

  const handleToggleSwitch = useCallback(() => {
    setConfig((prev) => ({ ...prev, switchClosed: !prev.switchClosed }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as LCCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_LC_CONFIG);
    setPlaying(true);
    setSpeed(1);
    setActivePreset('front');
    sceneRef.current?.setPlaying(true);
    sceneRef.current?.setSpeed(1);
    sceneRef.current?.setPhaseFrac(0);
    sceneRef.current?.resetInstrumentPositions();
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Precomputed q-t (cos) and i-t (sin) normalized curves for the always-visible mini chart
  const miniChart = useMemo(() => {
    const svgW = 230;
    const svgH = 104;
    const padL = 10;
    const padR = 10;
    const padT = 12;
    const padB = 18;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const midY = padT + plotH * 0.5;
    const ampY = plotH * 0.42;

    const samples = 96;
    const qParts: string[] = [];
    const iParts: string[] = [];
    for (let k = 0; k <= samples; k++) {
      const f = k / samples;
      const rad = f * Math.PI * 2;
      const x = (padL + f * plotW).toFixed(1);
      const yq = (midY - Math.cos(rad) * ampY).toFixed(1);
      const yi = (midY - Math.sin(rad) * ampY).toFixed(1);
      qParts.push(`${k === 0 ? 'M' : 'L'}${x},${yq}`);
      iParts.push(`${k === 0 ? 'M' : 'L'}${x},${yi}`);
    }

    return {
      svgW,
      svgH,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      midY,
      ampY,
      qPath: qParts.join(' '),
      iPath: iParts.join(' '),
    };
  }, []);

  const scrubFromClientX = useCallback(
    (clientX: number) => {
      const svg = miniSvgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const relX = ((clientX - rect.left) / rect.width) * miniChart.svgW;
      const frac = (relX - miniChart.padL) / miniChart.plotW;
      handleSeekPhase(frac, true);
    },
    [miniChart.padL, miniChart.plotW, miniChart.svgW, handleSeekPhase]
  );

  const handleMiniPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      scrubbingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubFromClientX(e.clientX);
    },
    [scrubFromClientX]
  );

  const handleMiniPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!scrubbingRef.current) return;
      scrubFromClientX(e.clientX);
    },
    [scrubFromClientX]
  );

  const handleMiniPointerUp = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  }, []);

  const cursorX = miniChart.padL + telemetry.phaseFrac * miniChart.plotW;
  const cursorQY = miniChart.midY - Math.cos(telemetry.phaseRad) * miniChart.ampY;
  const cursorIY = miniChart.midY - Math.sin(telemetry.phaseRad) * miniChart.ampY;
  const eePct = Math.round(telemetry.eElectricRatio * 100);
  const ebPct = 100 - eePct;

  const togglePopover = (target: 'notes' | 'data' | 'params') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* 3D WebGL Stage */}
      <div ref={stageRef} className="h-full w-full" />

      {/* 3D Floating DOM Labels (hidden only when focusMode is active) */}
      <div
        className={
          focusMode
            ? 'hidden'
            : 'pointer-events-none fixed inset-0 z-10 overflow-hidden'
        }
      >
        <div
          ref={capacitorLabelRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-800 opacity-0 whitespace-nowrap"
        >
          <span className="font-semibold text-rose-600">C</span>
          <span className="ml-1.5 tabular-nums">
            u = {formatSigned(telemetry.uV, 1)} V
          </span>
          <span className="ml-1.5 text-slate-500 tabular-nums">
            q = {formatSigned(telemetry.qUC, 0)} μC
          </span>
        </div>

        <div
          ref={inductorLabelRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-800 opacity-0 whitespace-nowrap"
        >
          <span className="font-semibold text-blue-600">L</span>
          <span className="ml-1.5 tabular-nums">
            i = {formatSigned(config.switchClosed ? telemetry.iMa : 0, 1)} mA
          </span>
          <span className="ml-1.5 text-slate-500 tabular-nums">
            EB = {(config.switchClosed ? telemetry.eMagneticUJ : 0).toFixed(0)} μJ
          </span>
        </div>

        <div
          ref={switchLabelRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-800 opacity-0 whitespace-nowrap"
        >
          <span className="font-semibold text-slate-900">S</span>
          <span
            className={`ml-1.5 ${
              config.switchClosed ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {config.switchClosed ? '闭合振荡' : '断开保持'}
          </span>
        </div>
      </div>

      {/* Always-Visible Desktop Mini Waveform & Energy Swap Card */}
      <div className="hidden sm:block fixed left-6 top-[72px] z-20 w-[258px]">
        <div className="liquid-glass-sheet rounded-[22px] p-3.5 text-slate-900">
          {/* Phase Title & Trend */}
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-semibold tracking-tight text-slate-900">
              {config.switchClosed ? telemetry.phaseTitle : '开关断开'}
            </span>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              T = {telemetry.periodMs.toFixed(2)} ms
            </span>
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
            {config.switchClosed ? telemetry.phaseDetail : '点击开关 S 闭合继续振荡'}
          </div>

          {/* Scrubbable q - t & i - t Synchronized Waveform */}
          <div className="mt-2.5 rounded-2xl bg-white/72 p-2 ring-1 ring-slate-900/[0.06]">
            <div className="mb-1 flex items-center justify-between px-0.5 text-[10.5px] font-semibold">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 text-rose-600">
                  <span className="inline-block h-[2px] w-3 rounded-full bg-rose-600" />
                  q - t
                </span>
                <span className="inline-flex items-center gap-1 text-blue-600">
                  <span className="inline-block h-[2px] w-3 rounded-full bg-blue-600" />
                  i - t
                </span>
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                可拖动定位
              </span>
            </div>

            <svg
              ref={miniSvgRef}
              viewBox={`0 0 ${miniChart.svgW} ${miniChart.svgH}`}
              onPointerDown={handleMiniPointerDown}
              onPointerMove={handleMiniPointerMove}
              onPointerUp={handleMiniPointerUp}
              className="block h-[104px] w-full cursor-ew-resize touch-none"
            >
              {/* Zero axis */}
              <line
                x1={miniChart.padL}
                y1={miniChart.midY}
                x2={miniChart.padL + miniChart.plotW}
                y2={miniChart.midY}
                stroke="#cbd5e1"
                strokeWidth="1"
              />

              {/* Quarter-period vertical guide lines */}
              {[0.25, 0.5, 0.75].map((q) => {
                const gx = miniChart.padL + q * miniChart.plotW;
                return (
                  <line
                    key={q}
                    x1={gx}
                    y1={miniChart.padT}
                    x2={gx}
                    y2={miniChart.padT + miniChart.plotH}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray="2.5 2.5"
                  />
                );
              })}

              {/* q - t curve (crimson) */}
              <path
                d={miniChart.qPath}
                fill="none"
                stroke="#e11d48"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* i - t curve (blue) */}
              <path
                d={miniChart.iPath}
                fill="none"
                stroke="#2563eb"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Live phase cursor */}
              <line
                x1={cursorX}
                y1={miniChart.padT - 2}
                x2={cursorX}
                y2={miniChart.padT + miniChart.plotH + 2}
                stroke="#0f172a"
                strokeWidth="1.2"
                strokeOpacity="0.45"
              />
              <circle
                cx={cursorX}
                cy={cursorQY}
                r="3.8"
                fill="#e11d48"
                stroke="#ffffff"
                strokeWidth="1.4"
              />
              <circle
                cx={cursorX}
                cy={cursorIY}
                r="3.8"
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.4"
              />

              {/* Bottom tick labels */}
              {[
                { label: '0', frac: 0 },
                { label: 'T/4', frac: 0.25 },
                { label: 'T/2', frac: 0.5 },
                { label: '3T/4', frac: 0.75 },
                { label: 'T', frac: 1 },
              ].map((tk) => (
                <text
                  key={tk.label}
                  x={miniChart.padL + tk.frac * miniChart.plotW}
                  y={miniChart.svgH - 3}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#64748b"
                  fontWeight="600"
                >
                  {tk.label}
                </text>
              ))}
            </svg>
          </div>

          {/* Live Horizontal EE vs EB Energy Swap Bar */}
          <div className="mt-2.5">
            <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold tabular-nums">
              <span className="text-rose-600">
                EE {telemetry.eElectricUJ.toFixed(0)} μJ ({eePct}%)
              </span>
              <span className="text-blue-600">
                EB {telemetry.eMagneticUJ.toFixed(0)} μJ ({ebPct}%)
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 ring-1 ring-slate-900/[0.06]">
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-rose-400 transition-[width] duration-75"
                style={{ width: `${eePct}%` }}
              />
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-[width] duration-75"
                style={{ width: `${ebPct}%` }}
              />
            </div>
          </div>

          {/* 4 Quarter-Period Quick Jump Buttons */}
          <div className="mt-2.5 grid grid-cols-4 gap-1">
            {QUARTER_NODES.map((node) => {
              const active = telemetry.activeQuarter === node.key;
              return (
                <button
                  key={node.key}
                  type="button"
                  onClick={() => handleJumpQuarter(node.frac)}
                  className={`rounded-full py-1 text-[11px] font-semibold tabular-nums transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-900/[0.05] text-slate-600 hover:bg-slate-900/[0.1] hover:text-slate-900'
                  }`}
                >
                  {node.key}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top-Right Floating Glass Action Bar & Popovers */}
      <div className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => togglePopover('notes')}
            className={`flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition cursor-pointer ${
              activePopover === 'notes'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={() => togglePopover('data')}
            className={`flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            数据
          </button>

          <button
            type="button"
            onClick={() => togglePopover('params')}
            className={`flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900 text-white shadow-md'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            参数
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置实验"
            aria-label="重置实验"
            className="liquid-glass flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="lc-oscillation"
            moduleTitle="LC 电磁振荡电路"
            onClose={() => setActivePopover('none')}
          />
        )}

        {/* Data Telemetry Sheet */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  振荡实时数据
                </div>
                <div className="text-[11px] font-medium text-slate-500">
                  {telemetry.phaseTitle}
                </div>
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

            {/* Hero Period & Frequency */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-slate-900/[0.06]">
                <div className="text-[11px] font-medium text-slate-500">固有周期 T</div>
                <div className="mt-0.5 text-[20px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {telemetry.periodMs.toFixed(2)}
                  <span className="ml-1 text-[12px] font-medium text-slate-500">ms</span>
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">
                  T = 2π√(LC)
                </div>
              </div>

              <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-slate-900/[0.06]">
                <div className="text-[11px] font-medium text-slate-500">固有频率 f</div>
                <div className="mt-0.5 text-[20px] font-bold tracking-tight text-slate-900 tabular-nums">
                  {telemetry.freqHz.toFixed(1)}
                  <span className="ml-1 text-[12px] font-medium text-slate-500">Hz</span>
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">
                  f = 1 / T
                </div>
              </div>
            </div>

            {/* Instantaneous Electrical Quantities */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-slate-900/[0.06]">
                <div className="text-[11px] font-medium text-rose-600">极板电荷量 q</div>
                <div className="mt-0.5 text-[16px] font-bold text-slate-900 tabular-nums">
                  {formatSigned(telemetry.qUC, 1)} μC
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  Qm = {telemetry.qMaxUC.toFixed(0)} μC
                </div>
              </div>

              <div className="rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-slate-900/[0.06]">
                <div className="text-[11px] font-medium text-blue-600">回路电流 i</div>
                <div className="mt-0.5 text-[16px] font-bold text-slate-900 tabular-nums">
                  {formatSigned(config.switchClosed ? telemetry.iMa : 0, 1)} mA
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  Im = {telemetry.iMaxMa.toFixed(1)} mA
                </div>
              </div>
            </div>

            {/* Energy Conservation Breakdown */}
            <div className="mt-2.5 rounded-2xl bg-white/75 p-3 ring-1 ring-slate-900/[0.06]">
              <div className="flex items-center justify-between text-[11.5px] font-semibold">
                <span className="text-slate-700">电磁能量守恒</span>
                <span className="text-slate-900 tabular-nums">
                  Em = {telemetry.eTotalUJ.toFixed(0)} μJ
                </span>
              </div>
              <div className="mt-2 space-y-1.5 text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-rose-600 font-medium">电场能 EE = ½Cu²</span>
                  <span className="font-semibold text-slate-900">
                    {telemetry.eElectricUJ.toFixed(1)} μJ
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-blue-600 font-medium">磁场能 EB = ½Li²</span>
                  <span className="font-semibold text-slate-900">
                    {telemetry.eMagneticUJ.toFixed(1)} μJ
                  </span>
                </div>
              </div>
            </div>

            {/* Quarter-period Jump Row for Mobile / Quick Access */}
            <div className="mt-3">
              <div className="mb-1.5 text-[11px] font-medium text-slate-500">
                四分之一周期临界态定位
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {QUARTER_NODES.map((node) => (
                  <button
                    key={node.key}
                    type="button"
                    onClick={() => handleJumpQuarter(node.frac)}
                    className={`rounded-full py-1.5 text-[11.5px] font-semibold tabular-nums transition cursor-pointer ${
                      telemetry.activeQuarter === node.key
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:bg-slate-900/[0.1]'
                    }`}
                  >
                    {node.key}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                电路参数调节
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

            {/* Quick Presets */}
            <div className="mb-3.5 grid grid-cols-2 gap-1.5">
              {LC_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePatchConfig(preset.patch)}
                  className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.07] transition hover:bg-white hover:text-slate-950 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="space-y-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-slate-700">自感系数 L</span>
                  <span className="font-semibold text-blue-700 tabular-nums">
                    {config.inductanceMH.toFixed(0)} mH
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={10}
                  max={100}
                  step={2}
                  value={config.inductanceMH}
                  onChange={(e) =>
                    handlePatchConfig({ inductanceMH: parseFloat(e.target.value) })
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-slate-700">电容器电容 C</span>
                  <span className="font-semibold text-rose-700 tabular-nums">
                    {config.capacitanceUF.toFixed(0)} μF
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={10}
                  max={100}
                  step={2}
                  value={config.capacitanceUF}
                  onChange={(e) =>
                    handlePatchConfig({ capacitanceUF: parseFloat(e.target.value) })
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-slate-700">初始充电电压 U₀</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.initialVoltageV.toFixed(1)} V
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={2}
                  max={10}
                  step={0.5}
                  value={config.initialVoltageV}
                  onChange={(e) =>
                    handlePatchConfig({ initialVoltageV: parseFloat(e.target.value) })
                  }
                />
              </div>
            </div>

            {/* Switch S Control */}
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/75 px-3 py-2.5 ring-1 ring-slate-900/[0.06]">
              <div className="text-[12px] font-medium text-slate-700">
                回路开关 S
              </div>
              <button
                type="button"
                onClick={handleToggleSwitch}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                  config.switchClosed
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Power className="h-3 w-3" />
                {config.switchClosed ? '已闭合' : '已断开'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Bar with Camera Presets, Playback Timeline & Focus Mode */}
      <BottomStageBar
        presets={LC_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-2 rounded-[20px] px-3 py-2 sm:flex-nowrap sm:gap-3 sm:rounded-full sm:px-4">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? '暂停' : '播放'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 cursor-pointer"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSeekPhase(0, false)}
              aria-label="回到零时刻"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <span className="w-16 shrink-0 text-right text-[12px] font-medium text-slate-600 tabular-nums">
              {telemetry.timeMs.toFixed(2)} ms
            </span>

            <input
              type="range"
              className="ios-slider w-28 sm:w-40 md:w-48"
              min={0}
              max={0.999}
              step={0.002}
              value={telemetry.phaseFrac}
              onChange={(e) => handleSeekPhase(parseFloat(e.target.value), true)}
            />

            <div className="flex shrink-0 items-center gap-0.5 border-l border-slate-900/10 pl-2">
              {PLAYBACK_SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSpeedChange(s)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums transition cursor-pointer ${
                    speed === s
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-800'
                  }`}
                >
                  {formatSpeed(s)}
                </button>
              ))}
            </div>
          </div>
        }
      />
    </div>
  );
};
