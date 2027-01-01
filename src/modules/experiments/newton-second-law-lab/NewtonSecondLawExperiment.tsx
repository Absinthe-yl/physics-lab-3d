import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { NewtonLabLabels, NewtonSecondLawScene } from './NewtonSecondLawScene';
import { sampleAFCurve, sampleAInvMCurve, solveNewtonLabAtTime } from './physics';
import {
  CART_MASS_MAX,
  CART_MASS_MIN,
  EXAM_PRESETS,
  ExamPresetId,
  getExactBalanceDeg,
  HANGER_MASS_MAX,
  HANGER_MASS_MIN,
  INITIAL_NEWTON_LAB_CONFIG,
  MU_MAX,
  MU_MIN,
  NEWTON_LAB_CAMERA_PRESETS,
  NewtonLabCameraPresetId,
  NewtonLabConfig,
  NewtonLabTelemetry,
  TILT_MAX_DEG,
  TILT_MIN_DEG,
} from './types';

const INITIAL_TELEMETRY = solveNewtonLabAtTime(INITIAL_NEWTON_LAB_CONFIG, 0);

interface NewtonSecondLawExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

type ChartMode = 'a-F' | 'a-invM';

export const NewtonSecondLawExperiment: React.FC<NewtonSecondLawExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NewtonSecondLawScene | null>(null);

  // 60fps imperative 3D projected label refs (zero React re-renders during orbit/drag)
  const cartLabelRef = useRef<HTMLDivElement | null>(null);
  const hangerLabelRef = useRef<HTMLDivElement | null>(null);
  const wedgeLabelRef = useRef<HTMLDivElement | null>(null);
  const tapeLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<NewtonLabConfig>(INITIAL_NEWTON_LAB_CONFIG);
  const [telemetry, setTelemetry] = useState<NewtonLabTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<NewtonLabCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');
  const [chartMode, setChartMode] = useState<ChartMode>('a-F');
  const [activeExamPreset, setActiveExamPreset] = useState<ExamPresetId | null>('standard');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new NewtonSecondLawScene(container, INITIAL_NEWTON_LAB_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: NewtonLabLabels) => {
        applyProjectedStyle(cartLabelRef.current, labels.cart);
        applyProjectedStyle(hangerLabelRef.current, labels.hanger);
        applyProjectedStyle(wedgeLabelRef.current, labels.wedge);
        applyProjectedStyle(tapeLabelRef.current, labels.tape);
      },
      onTiltDrag: (tiltDeg) => {
        setActiveExamPreset(null);
        setConfig((prev) => ({ ...prev, tiltDeg }));
      },
      onCartClick: () => {
        sceneRef.current?.seekTime(0);
        setPlaying(true);
        sceneRef.current?.setPlayback(true, speedRef.current);
      },
      onPlaybackEnd: () => {
        setPlaying(false);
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
      sceneRef.current?.setPlayback(next, speedRef.current);
      return next;
    });
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seekTime(t);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    setPlaying((currPlaying) => {
      sceneRef.current?.setPlayback(currPlaying, nextSpeed);
      return currPlaying;
    });
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seekTime(0);
    setPlaying(true);
    sceneRef.current?.setPlayback(true, speedRef.current);
  }, []);

  const handleSelectCameraPreset = useCallback((presetId: string) => {
    const id = presetId as NewtonLabCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleApplyExamPreset = useCallback((presetId: ExamPresetId, autoPlay = true) => {
    const found = EXAM_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActiveExamPreset(presetId);
    setConfig((prev) => ({ ...prev, ...found.patch }));
    sceneRef.current?.seekTime(0);
    if (autoPlay) {
      setPlaying(true);
      sceneRef.current?.setPlayback(true, speedRef.current);
    }
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setActiveExamPreset('standard');
    setConfig(INITIAL_NEWTON_LAB_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const updateConfigPatch = useCallback((patch: Partial<NewtonLabConfig>) => {
    setActiveExamPreset(null);
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // SVG Chart data
  const afCurve = useMemo(() => sampleAFCurve(config, 5.0, 56), [config]);
  const aInvMCurve = useMemo(() => sampleAInvMCurve(config, 5.5, 56), [config]);

  const svgChart = useMemo(() => {
    const W = 316;
    const H = 164;
    const padL = 34;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (chartMode === 'a-F') {
      const maxX = 5.0;
      const maxY = 8.0;
      const toX = (f: number) => padL + (Math.min(maxX, Math.max(0, f)) / maxX) * plotW;
      const toY = (a: number) => padT + plotH - (Math.min(maxY, Math.max(0, a)) / maxY) * plotH;

      const actualPath = afCurve
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.fN).toFixed(1)} ${toY(p.actualA).toFixed(1)}`)
        .join(' ');
      const idealPath = afCurve
        .filter((p) => p.idealA <= maxY * 1.05)
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.fN).toFixed(1)} ${toY(p.idealA).toFixed(1)}`)
        .join(' ');

      const currX = toX(telemetry.mgN);
      const currY = toY(telemetry.accel);
      const idealY = toY(telemetry.idealAccel);

      return {
        W,
        H,
        padL,
        padR,
        padT,
        padB,
        xLabel: 'F = mg (N)',
        yLabel: 'a (m/s²)',
        xTicks: [0, 1, 2, 3, 4, 5],
        yTicks: [0, 2, 4, 6, 8],
        toX,
        toY,
        actualPath,
        idealPath,
        currX,
        currY,
        idealY,
      };
    }

    const maxX = 5.5;
    const maxY = 6.0;
    const toX = (invM: number) => padL + (Math.min(maxX, Math.max(0, invM)) / maxX) * plotW;
    const toY = (a: number) => padT + plotH - (Math.min(maxY, Math.max(0, a)) / maxY) * plotH;

    const actualPath = aInvMCurve
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.invM).toFixed(1)} ${toY(p.actualA).toFixed(1)}`)
      .join(' ');
    const idealPath = aInvMCurve
      .filter((p) => p.idealA <= maxY * 1.05)
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.invM).toFixed(1)} ${toY(p.idealA).toFixed(1)}`)
      .join(' ');

    const currInvM = 1 / config.cartMassKg;
    const currX = toX(currInvM);
    const currY = toY(telemetry.accel);
    const idealY = toY(telemetry.idealAccel);

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      xLabel: '1/M (kg⁻¹)',
      yLabel: 'a (m/s²)',
      xTicks: [0, 1, 2, 3, 4, 5],
      yTicks: [0, 2, 4, 6],
      toX,
      toY,
      actualPath,
      idealPath,
      currX,
      currY,
      idealY,
    };
  }, [chartMode, afCurve, aInvMCurve, config.cartMassKg, telemetry]);

  const centerDock = (
    <div className="flex flex-col md:flex-row items-center justify-center gap-2">
      <TimelineBar
        time={telemetry.time}
        duration={telemetry.duration}
        playing={playing}
        speed={speed}
        speeds={[0.25, 0.5, 1]}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onSpeedChange={handleSpeedChange}
        onRestart={handleRestart}
      />

      <div className="liquid-glass flex items-center gap-2.5 rounded-full px-3.5 py-2 text-slate-900">
        <span className="shrink-0 text-[12px] font-semibold text-slate-800">槽码 m</span>
        <input
          type="range"
          className="ios-slider w-24 sm:w-28"
          min={HANGER_MASS_MIN}
          max={HANGER_MASS_MAX}
          step={0.01}
          value={config.hangerMassKg}
          onChange={(e) => updateConfigPatch({ hangerMassKg: parseFloat(e.target.value) })}
          aria-label="槽码质量"
        />
        <span className="w-12 shrink-0 text-right text-[12px] font-semibold text-slate-700 tabular-nums">
          {(config.hangerMassKg * 1000).toFixed(0)} g
        </span>
      </div>
    </div>
  );

  const balanceTone =
    telemetry.balanceRegime === 'balanced'
      ? 'text-emerald-700'
      : telemetry.balanceRegime === 'under'
        ? 'text-amber-700'
        : 'text-rose-700';

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Floating Labels (opacity-0 avoids inline style clash) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={cartLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          M {config.cartMassKg.toFixed(2)} kg / a {telemetry.accel.toFixed(2)} m/s²
        </div>

        <div
          ref={hangerLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          m {(config.hangerMassKg * 1000).toFixed(0)} g / T {telemetry.tensionN.toFixed(2)} N
        </div>

        <div
          ref={wedgeLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${balanceTone}`}
        >
          θ {config.tiltDeg.toFixed(1)}° {telemetry.balanceLabel}
        </div>

        <div
          ref={tapeLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/88 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          Δx = aT² = {telemetry.deltaXCm.toFixed(2)} cm
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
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
            onClick={() => updateConfigPatch({ showVectors: !config.showVectors })}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showVectors
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <MoveHorizontal className="hidden sm:block h-3.5 w-3.5" />
            受力
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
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
            onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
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
              moduleId="newton-second-law-lab"
              moduleTitle="探究加速度与力、质量的关系"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data & Real-Time SVG Chart Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[380px] sm:w-[368px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  实验数据与误差图像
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

              {/* Primary Hero Readouts */}
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85">
                  <div className="text-[11px] font-medium text-slate-500">实测加速度 a</div>
                  <div className="mt-0.5 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.accel.toFixed(2)}
                    <span className="ml-1 text-[11px] font-medium text-slate-500">m/s²</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    理想 mg/M = {telemetry.idealAccel.toFixed(2)}
                  </div>
                </div>

                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85">
                  <div className="text-[11px] font-medium text-slate-500">细绳真实拉力 T</div>
                  <div className="mt-0.5 text-[22px] font-bold tracking-tight text-blue-700 tabular-nums">
                    {telemetry.tensionN.toFixed(2)}
                    <span className="ml-1 text-[11px] font-medium text-slate-500">N</span>
                  </div>
                  <div
                    className={`mt-0.5 text-[10.5px] font-medium tabular-nums ${
                      telemetry.heavyHanger ? 'text-rose-600' : 'text-slate-500'
                    }`}
                  >
                    mg = {telemetry.mgN.toFixed(2)} N（误差 {telemetry.tensionErrorPct.toFixed(1)}%）
                  </div>
                </div>
              </div>

              {/* 4 High-Frequency Gaokao Comparison Presets */}
              <div className="mb-3">
                <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                  高考高频误差预设
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EXAM_PRESETS.map((p) => {
                    const active = activeExamPreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleApplyExamPreset(p.id, true)}
                        className={`rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-white/65 text-slate-800 ring-1 ring-slate-900/[0.06] hover:bg-white'
                        }`}
                      >
                        <div className="text-[12px] font-semibold leading-tight">{p.label}</div>
                        <div
                          className={`mt-0.5 text-[10px] leading-tight ${
                            active ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {p.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live SVG a-F / a-1/M Chart */}
              <div className="mb-3 rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <SegmentedControl<ChartMode>
                    size="sm"
                    value={chartMode}
                    onChange={setChartMode}
                    options={[
                      { value: 'a-F', label: 'a - F 图像' },
                      { value: 'a-invM', label: 'a - 1/M 图像' },
                    ]}
                  />
                  <div className="flex items-center gap-2 text-[10px] font-medium">
                    <span className="text-slate-400">虚线 理想</span>
                    <span className="text-rose-600">实线 真实</span>
                  </div>
                </div>

                <svg
                  viewBox={`0 0 ${svgChart.W} ${svgChart.H}`}
                  className="h-auto w-full overflow-visible"
                >
                  {/* Grid lines */}
                  {svgChart.yTicks.map((yt) => {
                    const y = svgChart.toY(yt);
                    return (
                      <g key={`y-${yt}`}>
                        <line
                          x1={svgChart.padL}
                          y1={y}
                          x2={svgChart.W - svgChart.padR}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth={1}
                        />
                        <text
                          x={svgChart.padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 text-[9px] tabular-nums"
                        >
                          {yt}
                        </text>
                      </g>
                    );
                  })}
                  {svgChart.xTicks.map((xt) => {
                    const x = svgChart.toX(xt);
                    return (
                      <g key={`x-${xt}`}>
                        <line
                          x1={x}
                          y1={svgChart.padT}
                          x2={x}
                          y2={svgChart.H - svgChart.padB}
                          stroke="#e2e8f0"
                          strokeWidth={1}
                        />
                        <text
                          x={x}
                          y={svgChart.H - svgChart.padB + 12}
                          textAnchor="middle"
                          className="fill-slate-400 text-[9px] tabular-nums"
                        >
                          {xt}
                        </text>
                      </g>
                    );
                  })}

                  {/* Axes */}
                  <line
                    x1={svgChart.padL}
                    y1={svgChart.H - svgChart.padB}
                    x2={svgChart.W - svgChart.padR}
                    y2={svgChart.H - svgChart.padB}
                    stroke="#475569"
                    strokeWidth={1.2}
                  />
                  <line
                    x1={svgChart.padL}
                    y1={svgChart.padT}
                    x2={svgChart.padL}
                    y2={svgChart.H - svgChart.padB}
                    stroke="#475569"
                    strokeWidth={1.2}
                  />

                  {/* Axis labels */}
                  <text
                    x={svgChart.W - svgChart.padR}
                    y={svgChart.H - 2}
                    textAnchor="end"
                    className="fill-slate-600 text-[9.5px] font-semibold"
                  >
                    {svgChart.xLabel}
                  </text>
                  <text
                    x={svgChart.padL + 4}
                    y={svgChart.padT - 3}
                    textAnchor="start"
                    className="fill-slate-600 text-[9.5px] font-semibold"
                  >
                    {svgChart.yLabel}
                  </text>

                  {/* Ideal straight line */}
                  <path
                    d={svgChart.idealPath}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.4}
                    strokeDasharray="4 3"
                  />

                  {/* Actual curve (intercepts + downward bending) */}
                  <path
                    d={svgChart.actualPath}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />

                  {/* Vertical error gap connector at current operating point */}
                  <line
                    x1={svgChart.currX}
                    y1={svgChart.currY}
                    x2={svgChart.currX}
                    y2={svgChart.idealY}
                    stroke="#f43f5e"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                  <circle cx={svgChart.currX} cy={svgChart.idealY} r={3} fill="#94a3b8" />
                  <circle
                    cx={svgChart.currX}
                    cy={svgChart.currY}
                    r={4.2}
                    fill="#e11d48"
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                </svg>
              </div>

              {/* Paper Tape 逐差法 Readout */}
              <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-slate-800">
                    纸带逐差法（T = 0.10 s）
                  </span>
                  <span className="text-[11px] font-semibold text-rose-600 tabular-nums">
                    Δx = {telemetry.deltaXCm.toFixed(2)} cm
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1 text-center">
                  {telemetry.countingDots.slice(1).map((d) => (
                    <div
                      key={d.index}
                      className={`rounded-lg py-1.5 tabular-nums ${
                        d.stamped ? 'bg-slate-900/[0.05]' : 'bg-slate-900/[0.02] opacity-45'
                      }`}
                    >
                      <div className="text-[9.5px] font-medium text-slate-500">
                        x{['₁', '₂', '₃', '₄', '₅'][d.index - 1]}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-800">
                        {(d.segM * 100).toFixed(1)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5 text-[11px] text-slate-600 tabular-nums">
                  <span>a = [(x₃ + x₄) - (x₁ + x₂)] / 4T²</span>
                  <span className="font-semibold text-slate-900">
                    {telemetry.tapeAccel.toFixed(2)} m/s²
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[360px] sm:w-[344px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  实验参数调节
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

              <div className="space-y-3.5">
                {/* Cart mass M */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">小车与配重质量 M</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.cartMassKg.toFixed(2)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={CART_MASS_MIN}
                    max={CART_MASS_MAX}
                    step={0.05}
                    value={config.cartMassKg}
                    onChange={(e) => updateConfigPatch({ cartMassKg: parseFloat(e.target.value) })}
                  />
                </div>

                {/* Hanger mass m */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">槽码总质量 m</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {(config.hangerMassKg * 1000).toFixed(0)} g（m/M ={' '}
                      {(config.hangerMassKg / config.cartMassKg).toFixed(2)}）
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={HANGER_MASS_MIN}
                    max={HANGER_MASS_MAX}
                    step={0.01}
                    value={config.hangerMassKg}
                    onChange={(e) =>
                      updateConfigPatch({ hangerMassKg: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Board tilt angle θ */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">木板倾角 θ（可拖拽木块）</span>
                    <span className={`font-semibold tabular-nums ${balanceTone}`}>
                      {config.tiltDeg.toFixed(1)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={TILT_MIN_DEG}
                    max={TILT_MAX_DEG}
                    step={0.1}
                    value={config.tiltDeg}
                    onChange={(e) => updateConfigPatch({ tiltDeg: parseFloat(e.target.value) })}
                  />
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] text-slate-500 tabular-nums">
                      理想平衡角 arctan μ = {telemetry.balanceDeg.toFixed(1)}°
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfigPatch({ tiltDeg: getExactBalanceDeg(config.mu) })
                      }
                      className="rounded-full bg-slate-900/[0.06] px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-800 transition hover:bg-slate-900/[0.12] cursor-pointer"
                    >
                      一键平衡阻力
                    </button>
                  </div>
                </div>

                {/* Friction coefficient μ */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">动摩擦因数 μ</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.mu.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MU_MIN}
                    max={MU_MAX}
                    step={0.01}
                    value={config.mu}
                    onChange={(e) => updateConfigPatch({ mu: parseFloat(e.target.value) })}
                  />
                </div>

                {/* Gravity g */}
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="text-[12px] font-medium text-slate-700">重力加速度 g</span>
                  <SegmentedControl<9.8 | 10>
                    size="sm"
                    value={config.gravity}
                    onChange={(gravity) => updateConfigPatch({ gravity })}
                    options={[
                      { value: 9.8, label: '9.8 m/s²' },
                      { value: 10, label: '10 m/s²' },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline / Quick Mass Dock */}
      <BottomStageBar
        presets={NEWTON_LAB_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectCameraPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
