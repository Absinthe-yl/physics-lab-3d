import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Crosshair,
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
import { computeSeparationMetrics, evaluateSpringPhysics } from './physics';
import { MiniSeparationChart } from './components/MiniSeparationChart';
import {
  buildInitialSpringTelemetry,
  SpringSeparationScene,
} from './SpringSeparationScene';
import {
  GRAVITY_G,
  INITIAL_SPRING_CONFIG,
  SeparationSubMode,
  SPRING_CAMERA_PRESETS,
  SpringCameraPresetId,
  SpringLabels,
  SpringModuleMode,
  SpringSeparationConfig,
  SpringTelemetry,
} from './types';

const INITIAL_TELEMETRY = buildInitialSpringTelemetry(INITIAL_SPRING_CONFIG);

interface SpringSeparationExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const SpringSeparationExperiment: React.FC<SpringSeparationExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SpringSeparationScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders)
  const fSpringRef = useRef<HTMLDivElement | null>(null);
  const fNormalRef = useRef<HTMLDivElement | null>(null);
  const fPullRef = useRef<HTMLDivElement | null>(null);
  const fRestoringRef = useRef<HTMLDivElement | null>(null);
  const sepMarkRef = useRef<HTMLDivElement | null>(null);
  const eqMarkRef = useRef<HTMLDivElement | null>(null);
  const natMarkRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SpringSeparationConfig>(INITIAL_SPRING_CONFIG);
  const [telemetry, setTelemetry] = useState<SpringTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<SpringCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SpringSeparationScene(container, INITIAL_SPRING_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: SpringLabels) => {
        applyProjectedStyle(fSpringRef.current, labels.fSpring);
        applyProjectedStyle(fNormalRef.current, labels.fNormal);
        applyProjectedStyle(fPullRef.current, labels.fPull);
        applyProjectedStyle(fRestoringRef.current, labels.fRestoring);
        applyProjectedStyle(sepMarkRef.current, labels.sepMark);
        applyProjectedStyle(eqMarkRef.current, labels.eqMark);
        applyProjectedStyle(natMarkRef.current, labels.natMark);
      },
      onDragParamChange: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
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

  const updateConfig = useCallback((patch: Partial<SpringSeparationConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SpringCameraPresetId;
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

  const handleJumpSeparation = useCallback(() => {
    sceneRef.current?.jumpToSeparation();
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_SPRING_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setSpeed(0.25);
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.restart();
  }, []);

  // Precompute SVG curve data for real-time graphs inside Data popover
  const svgGraph = useMemo(() => {
    const W = 280;
    const H = 122;
    const padL = 32;
    const padR = 12;
    const padT = 12;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (config.mode === 'oscillator') {
      const sampleCount = 72;
      const dur = telemetry.duration;
      const maxAmp = Math.max(0.08, Math.abs(config.oscAmplitudeM));
      const omega = Math.sqrt(config.stiffnessK / config.oscMass);
      const maxV = Math.max(0.2, maxAmp * omega);

      const xPts: string[] = [];
      const vPts: string[] = [];
      for (let i = 0; i <= sampleCount; i++) {
        const ti = (i / sampleCount) * dur;
        const st = evaluateSpringPhysics(config, ti);
        const px = padL + (ti / dur) * plotW;
        const pyX = padT + plotH * 0.5 - (st.dispFromEq / maxAmp) * (plotH * 0.42);
        const pyV = padT + plotH * 0.5 - (st.vB / maxV) * (plotH * 0.42);
        xPts.push(`${px.toFixed(1)},${pyX.toFixed(1)}`);
        vPts.push(`${px.toFixed(1)},${pyV.toFixed(1)}`);
      }
      const curPx = padL + (telemetry.t / Math.max(dur, 0.01)) * plotW;
      const curPyX = padT + plotH * 0.5 - (telemetry.dispFromEq / maxAmp) * (plotH * 0.42);
      const curPyV = padT + plotH * 0.5 - (telemetry.vB / maxV) * (plotH * 0.42);

      return {
        kind: 'oscillator' as const,
        W,
        H,
        padL,
        padT,
        plotW,
        plotH,
        midY: padT + plotH * 0.5,
        pathA: `M ${xPts.join(' L ')}`,
        pathB: `M ${vPts.join(' L ')}`,
        curPx,
        curPyA: curPyX,
        curPyB: curPyV,
      };
    }

    // Separation mode: N-s & F拉-s (pull-up) OR N-y & F弹-y (compress-release)
    const metrics = computeSeparationMetrics(config);
    const sampleCount = 60;
    const isPullUp = config.separationSubMode === 'pull-up';

    if (isPullUp) {
      const sSep = Math.max(0.01, (metrics.ySep ?? metrics.yEq) - metrics.yEq);
      const sMax = sSep * 1.45;
      const fMax = Math.max(metrics.fPullMax, metrics.normalInit, 10) * 1.15;

      const nPts: string[] = [];
      const fPts: string[] = [];
      for (let i = 0; i <= sampleCount; i++) {
        const s = (i / sampleCount) * sMax;
        const nVal = Math.max(0, metrics.normalInit - config.stiffnessK * s);
        const fVal = s <= sSep ? metrics.fPullMin + config.stiffnessK * s : metrics.fPullMax;
        const px = padL + (s / sMax) * plotW;
        const pyN = padT + plotH - (nVal / fMax) * plotH;
        const pyF = padT + plotH - (fVal / fMax) * plotH;
        nPts.push(`${px.toFixed(1)},${pyN.toFixed(1)}`);
        fPts.push(`${px.toFixed(1)},${pyF.toFixed(1)}`);
      }
      const sepPx = padL + (sSep / sMax) * plotW;
      const curS = Math.max(0, Math.min(sMax, telemetry.dispFromInit));
      const curPx = padL + (curS / sMax) * plotW;
      const curPyN = padT + plotH - (telemetry.normalForceN / fMax) * plotH;
      const curPyF = padT + plotH - (telemetry.pullForceN / fMax) * plotH;

      return {
        kind: 'pull-up' as const,
        W,
        H,
        padL,
        padT,
        plotW,
        plotH,
        sepPx,
        pathA: `M ${nPts.join(' L ')}`,
        pathB: `M ${fPts.join(' L ')}`,
        curPx,
        curPyA: curPyN,
        curPyB: curPyF,
      };
    }

    // Compress-release: plot N and F弹 vs compression x = -y (from xInit down to 0)
    const xInit = Math.max(0.05, -metrics.yInit);
    const fMax = Math.max(config.stiffnessK * xInit, 15) * 1.12;
    const totalM = config.massA + config.massB;
    const nPts: string[] = [];
    const fPts: string[] = [];
    for (let i = 0; i <= sampleCount; i++) {
      // Horizontal axis: upward travel s = xInit - x (from 0 to xInit)
      const s = (i / sampleCount) * xInit;
      const comp = Math.max(0, xInit - s);
      const fSpring = config.stiffnessK * comp;
      const nVal = (config.massA / totalM) * fSpring;
      const px = padL + (s / xInit) * plotW;
      const pyN = padT + plotH - (nVal / fMax) * plotH;
      const pyF = padT + plotH - (fSpring / fMax) * plotH;
      nPts.push(`${px.toFixed(1)},${pyN.toFixed(1)}`);
      fPts.push(`${px.toFixed(1)},${pyF.toFixed(1)}`);
    }
    const curS = Math.max(0, Math.min(xInit, telemetry.yB - metrics.yInit));
    const curPx = padL + (curS / xInit) * plotW;
    const curPyN = padT + plotH - (Math.max(0, telemetry.normalForceN) / fMax) * plotH;
    const curPyF = padT + plotH - (Math.max(0, telemetry.springForceN) / fMax) * plotH;

    return {
      kind: 'compress-release' as const,
      W,
      H,
      padL,
      padT,
      plotW,
      plotH,
      sepPx: metrics.willSeparate ? padL + plotW : null,
      pathA: `M ${nPts.join(' L ')}`,
      pathB: `M ${fPts.join(' L ')}`,
      curPx,
      curPyA: curPyN,
      curPyB: curPyF,
    };
  }, [config, telemetry.t, telemetry.dispFromEq, telemetry.dispFromInit, telemetry.duration, telemetry.normalForceN, telemetry.pullForceN, telemetry.springForceN, telemetry.vB, telemetry.yB]);

  const isOsc = config.mode === 'oscillator';
  const totalMassSep = config.massA + config.massB;
  const xEqSep = (totalMassSep * GRAVITY_G) / config.stiffnessK;
  const mgTotal = totalMassSep * GRAVITY_G;
  const nearSep = telemetry.atSeparationInstant || telemetry.isFreezeHighlighting;
  const showSepNormalPill = telemetry.isSeparated || nearSep;

  const totalE = Math.max(telemetry.totalEnergyJ, 0.001);
  const ekPct = Math.min(100, (telemetry.kineticEnergyJ / totalE) * 100);
  const egPct = Math.min(100, (telemetry.gravPotentialJ / totalE) * 100);
  const eePct = Math.min(100, (telemetry.elasticPotentialJ / totalE) * 100);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* Always-Visible Desktop Compact Mini-Graph Card (Scrubbable) */}
      <div className="pointer-events-none hidden sm:block fixed left-6 top-[72px] z-20 w-[256px]">
        <MiniSeparationChart
          config={config}
          telemetry={telemetry}
          onSeek={handleSeek}
        />
      </div>

      {/* 3D-Tracked 60fps DOM Labels (Left: ruler reference heights; Right: 3 key force pills) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={fPullRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F拉 {telemetry.pullForceN.toFixed(1)} N
        </div>

        <div
          ref={fNormalRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums transition-colors opacity-0 ${
            showSepNormalPill ? 'bg-amber-500/95' : 'bg-rose-700/92'
          }`}
        >
          {showSepNormalPill ? 'N = 0 分离!' : `N ${telemetry.normalForceN.toFixed(1)} N`}
        </div>

        <div
          ref={fSpringRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F弹 {Math.abs(telemetry.springForceN).toFixed(1)} N
        </div>

        <div
          ref={fRestoringRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-700/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F回 {Math.abs(telemetry.restoringForceN).toFixed(1)} N
        </div>

        <div
          ref={natMarkRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold text-emerald-700 opacity-0"
        >
          原长 y=0
        </div>

        <div
          ref={sepMarkRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur-md transition-colors opacity-0 ${
            nearSep
              ? 'bg-amber-500 text-white'
              : 'liquid-glass text-amber-800'
          }`}
        >
          分离位
        </div>

        <div
          ref={eqMarkRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold text-blue-700 opacity-0"
        >
          平衡位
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

        {/* Data & Real-Time Curve Sheet */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[348px] sm:w-[340px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                  {isOsc ? '简谐振动实时数据' : '分离临界实时数据'}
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

            {/* Primary Numeric Focus */}
            {!isOsc ? (
              <div className="mb-3 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11.5px] font-medium text-slate-500">
                    A B 间支持力 N
                  </span>
                  <span
                    className={`text-[24px] font-bold tracking-tight tabular-nums ${
                      telemetry.normalForceN < 0.05 ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  >
                    {telemetry.normalForceN.toFixed(2)} N
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-900/[0.07] pt-2.5 text-[11.5px] tabular-nums">
                  <div>
                    <div className="text-slate-400">弹簧弹力 F弹</div>
                    <div className="font-semibold text-emerald-700">
                      {telemetry.springForceN.toFixed(1)} N
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">加速度 aA</div>
                    <div className="font-semibold text-slate-800">
                      {telemetry.aA.toFixed(2)} m/s²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">加速度 aB</div>
                    <div className="font-semibold text-blue-700">
                      {telemetry.aB.toFixed(2)} m/s²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">总重力 G</div>
                    <div className="font-semibold text-slate-700">
                      {mgTotal.toFixed(1)} N
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">速度 vA</div>
                    <div className="font-semibold text-sky-700">
                      {telemetry.vA.toFixed(2)} m/s
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">速度 vB</div>
                    <div className="font-semibold text-sky-700">
                      {telemetry.vB.toFixed(2)} m/s
                    </div>
                  </div>
                </div>

                {telemetry.tSep !== null && (
                  <button
                    type="button"
                    onClick={handleJumpSeparation}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-1.5 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    定格分离瞬间 (t = {telemetry.tSep.toFixed(2)} s)
                  </button>
                )}
              </div>
            ) : (
              <div className="mb-3 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11.5px] font-medium text-slate-500">
                    回复力 F回 = -kx
                  </span>
                  <span className="text-[24px] font-bold tracking-tight text-rose-600 tabular-nums">
                    {telemetry.restoringForceN >= 0 ? '+' : ''}
                    {telemetry.restoringForceN.toFixed(2)} N
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-900/[0.07] pt-2.5 text-[11.5px] tabular-nums">
                  <div>
                    <div className="text-slate-400">位移 x</div>
                    <div className="font-semibold text-slate-800">
                      {(telemetry.dispFromEq * 100).toFixed(1)} cm
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">速度 v</div>
                    <div className="font-semibold text-sky-700">
                      {telemetry.vB.toFixed(2)} m/s
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">周期 T</div>
                    <div className="font-semibold text-indigo-700">
                      {telemetry.periodS.toFixed(2)} s
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Real-Time SVG Curve */}
            <div className="rounded-[18px] bg-white/75 p-3 ring-1 ring-white/90">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-slate-600">
                  {svgGraph.kind === 'oscillator'
                    ? '简谐波形 x-t 与 v-t'
                    : svgGraph.kind === 'pull-up'
                      ? '临界曲线 N-s 与 F拉-s'
                      : '弹起曲线 N-s 与 F弹-s'}
                </span>
                <div className="flex items-center gap-2.5">
                  <span className={svgGraph.kind === 'oscillator' ? 'text-indigo-600' : 'text-amber-600'}>
                    {svgGraph.kind === 'oscillator' ? 'x' : 'N'}
                  </span>
                  <span className={svgGraph.kind === 'oscillator' ? 'text-sky-600' : svgGraph.kind === 'pull-up' ? 'text-rose-600' : 'text-emerald-600'}>
                    {svgGraph.kind === 'oscillator' ? 'v' : svgGraph.kind === 'pull-up' ? 'F拉' : 'F弹'}
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${svgGraph.W} ${svgGraph.H}`}
                className="h-auto w-full overflow-visible"
              >
                {/* Axes */}
                <line
                  x1={svgGraph.padL}
                  y1={svgGraph.padT}
                  x2={svgGraph.padL}
                  y2={svgGraph.padT + svgGraph.plotH}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
                <line
                  x1={svgGraph.padL}
                  y1={
                    svgGraph.kind === 'oscillator'
                      ? svgGraph.midY
                      : svgGraph.padT + svgGraph.plotH
                  }
                  x2={svgGraph.padL + svgGraph.plotW}
                  y2={
                    svgGraph.kind === 'oscillator'
                      ? svgGraph.midY
                      : svgGraph.padT + svgGraph.plotH
                  }
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />

                {/* Separation Vertical Dashed Line */}
                {svgGraph.kind !== 'oscillator' && svgGraph.sepPx !== null && (
                  <g>
                    <line
                      x1={svgGraph.sepPx}
                      y1={svgGraph.padT}
                      x2={svgGraph.sepPx}
                      y2={svgGraph.padT + svgGraph.plotH}
                      stroke="#e11d48"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={svgGraph.sepPx}
                      y={svgGraph.padT + svgGraph.plotH + 14}
                      textAnchor="middle"
                      fill="#e11d48"
                      fontSize="9.5"
                      fontWeight="600"
                    >
                      分离点
                    </text>
                  </g>
                )}

                {/* Curves */}
                <path
                  d={svgGraph.pathB}
                  fill="none"
                  stroke={
                    svgGraph.kind === 'oscillator'
                      ? '#0284c7'
                      : svgGraph.kind === 'pull-up'
                        ? '#e11d48'
                        : '#059669'
                  }
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d={svgGraph.pathA}
                  fill="none"
                  stroke={svgGraph.kind === 'oscillator' ? '#4f46e5' : '#d97706'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                {/* Live Playhead */}
                <line
                  x1={svgGraph.curPx}
                  y1={svgGraph.padT}
                  x2={svgGraph.curPx}
                  y2={svgGraph.padT + svgGraph.plotH}
                  stroke="#0f172a"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                />
                <circle
                  cx={svgGraph.curPx}
                  cy={svgGraph.curPyB}
                  r="3.2"
                  fill={
                    svgGraph.kind === 'oscillator'
                      ? '#0284c7'
                      : svgGraph.kind === 'pull-up'
                        ? '#e11d48'
                        : '#059669'
                  }
                />
                <circle
                  cx={svgGraph.curPx}
                  cy={svgGraph.curPyA}
                  r="3.6"
                  fill={svgGraph.kind === 'oscillator' ? '#4f46e5' : '#d97706'}
                />

                <text
                  x={svgGraph.padL - 5}
                  y={svgGraph.padT + 6}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                >
                  {svgGraph.kind === 'oscillator' ? '+' : 'F'}
                </text>
                <text
                  x={svgGraph.padL + svgGraph.plotW}
                  y={svgGraph.padT + svgGraph.plotH + 14}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                >
                  {svgGraph.kind === 'oscillator' ? 't' : 's'}
                </text>
              </svg>
            </div>

            {/* Energy Bars (Oscillator Mode) */}
            {isOsc && (
              <div className="mt-3 space-y-2 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90 text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between font-semibold text-slate-700">
                  <span>实时机械能分配</span>
                  <span className="text-slate-500">E总 {telemetry.totalEnergyJ.toFixed(2)} J</span>
                </div>
                <div className="space-y-1.5">
                  <div>
                    <div className="mb-0.5 flex justify-between text-slate-600">
                      <span>动能 Ek</span>
                      <span>{telemetry.kineticEnergyJ.toFixed(2)} J</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-sky-500"
                        style={{ width: `${ekPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-slate-600">
                      <span>重力势能 Ep重</span>
                      <span>{telemetry.gravPotentialJ.toFixed(2)} J</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${egPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-slate-600">
                      <span>弹性势能 Ep弹</span>
                      <span>{telemetry.elasticPotentialJ.toFixed(2)} J</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${eePct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[348px] sm:w-[340px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                实验模式与参数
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
              {/* Mode Switch */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11.5px] font-medium text-slate-500">实验模式</span>
                <SegmentedControl<SpringModuleMode>
                  options={[
                    { value: 'separation', label: '叠块分离临界' },
                    { value: 'oscillator', label: '竖直弹簧振子' },
                  ]}
                  value={config.mode}
                  onChange={(mode) => updateConfig({ mode })}
                />
              </div>

              {/* Sub-mode for separation */}
              {!isOsc && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] font-medium text-slate-500">考法切换</span>
                  <SegmentedControl<SeparationSubMode>
                    options={[
                      { value: 'pull-up', label: '向上匀加速拉 A' },
                      { value: 'compress-release', label: '下压静止弹起' },
                    ]}
                    value={config.separationSubMode}
                    onChange={(separationSubMode) => updateConfig({ separationSubMode })}
                  />
                </div>
              )}

              {/* Sliders */}
              <div className="space-y-3 rounded-[18px] bg-white/75 p-3.5 ring-1 ring-white/90 text-[12px]">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-700">劲度系数 k</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.stiffnessK} N/m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={40}
                    max={140}
                    step={5}
                    value={config.stiffnessK}
                    onChange={(e) => updateConfig({ stiffnessK: Number(e.target.value) })}
                  />
                </div>

                {!isOsc ? (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-700">物块 A 质量 mA</span>
                        <span className="font-semibold text-orange-700 tabular-nums">
                          {config.massA.toFixed(1)} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0.5}
                        max={2.5}
                        step={0.1}
                        value={config.massA}
                        onChange={(e) => updateConfig({ massA: Number(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-700">物块 B 质量 mB</span>
                        <span className="font-semibold text-blue-700 tabular-nums">
                          {config.massB.toFixed(1)} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0.5}
                        max={2.5}
                        step={0.1}
                        value={config.massB}
                        onChange={(e) => updateConfig({ massB: Number(e.target.value) })}
                      />
                    </div>

                    {config.separationSubMode === 'pull-up' ? (
                      <div>
                        <div className="mb-1 flex justify-between">
                          <span className="font-medium text-slate-700">向上加速度 a</span>
                          <span className="font-semibold text-rose-700 tabular-nums">
                            {config.pullAccel.toFixed(1)} m/s²
                          </span>
                        </div>
                        <input
                          type="range"
                          className="ios-slider w-full"
                          min={0.5}
                          max={6.0}
                          step={0.5}
                          value={config.pullAccel}
                          onChange={(e) => updateConfig({ pullAccel: Number(e.target.value) })}
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="mb-1 flex justify-between">
                          <span className="font-medium text-slate-700">初始压缩量 x₀</span>
                          <span className="font-semibold text-amber-700 tabular-nums">
                            {(config.initialCompressionM * 100).toFixed(0)} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          className="ios-slider w-full"
                          min={Math.round((xEqSep + 0.04) * 100) / 100}
                          max={0.64}
                          step={0.01}
                          value={config.initialCompressionM}
                          onChange={(e) =>
                            updateConfig({ initialCompressionM: Number(e.target.value) })
                          }
                        />
                        <div className="mt-1 flex justify-between text-[10.5px] text-slate-500 tabular-nums">
                          <span>平衡压缩 {(xEqSep * 100).toFixed(1)} cm</span>
                          <span>分离阈值 2x平衡 {(xEqSep * 200).toFixed(1)} cm</span>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-700">振子质量 m</span>
                        <span className="font-semibold text-indigo-700 tabular-nums">
                          {config.oscMass.toFixed(1)} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0.5}
                        max={3.0}
                        step={0.1}
                        value={config.oscMass}
                        onChange={(e) => updateConfig({ oscMass: Number(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-700">初始偏离位移 x₀</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {(config.oscAmplitudeM * 100).toFixed(0)} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={-0.34}
                        max={0.34}
                        step={0.02}
                        value={config.oscAmplitudeM}
                        onChange={(e) => updateConfig({ oscAmplitudeM: Number(e.target.value) })}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Quick Critical Comparison Presets */}
              <div className="grid grid-cols-2 gap-1.5 text-[11.5px] font-medium">
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      mode: 'separation',
                      separationSubMode: 'pull-up',
                      massA: 1.2,
                      massB: 1.0,
                      stiffnessK: 80,
                      pullAccel: 2.0,
                    })
                  }
                  className="rounded-xl bg-white/75 px-2.5 py-2 text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                >
                  标准上拉分离
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      mode: 'separation',
                      separationSubMode: 'compress-release',
                      massA: 1.0,
                      massB: 1.0,
                      stiffnessK: 100,
                      initialCompressionM: 0.48,
                    })
                  }
                  className="rounded-xl bg-white/75 px-2.5 py-2 text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                >
                  弹起原长分离
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      mode: 'separation',
                      separationSubMode: 'compress-release',
                      massA: 1.0,
                      massB: 1.0,
                      stiffnessK: 100,
                      initialCompressionM: 0.34,
                    })
                  }
                  className="rounded-xl bg-white/75 px-2.5 py-2 text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                >
                  压缩不足不分离
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      mode: 'oscillator',
                      oscMass: 1.5,
                      stiffnessK: 80,
                      oscAmplitudeM: -0.24,
                    })
                  }
                  className="rounded-xl bg-white/75 px-2.5 py-2 text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                >
                  竖直简谐振子
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="spring-separation"
            moduleTitle="弹簧振子与物块分离临界"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Camera Presets + Precision Timeline + Critical Actions + Focus Toggle */}
      <BottomStageBar
        presets={SPRING_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <TimelineBar
              time={telemetry.t}
              duration={telemetry.duration}
              playing={telemetry.playing}
              speed={telemetry.speed}
              speeds={[0.15, 0.25, 0.5, 1]}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onSpeedChange={handleSpeedChange}
              onRestart={handleRestart}
            />

            {!isOsc && telemetry.tSep !== null && (
              <button
                type="button"
                onClick={handleJumpSeparation}
                className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-semibold transition active:scale-95 cursor-pointer ${
                  nearSep
                    ? 'bg-amber-500 text-white shadow-md'
                    : 'liquid-glass text-amber-800 hover:text-amber-950'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                跳至分离临界
              </button>
            )}

            {!isOsc && config.separationSubMode === 'compress-release' && (
              <div className="liquid-glass flex items-center gap-1 rounded-full p-1 text-[11.5px] font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      initialCompressionM: Math.max(
                        Math.round((xEqSep + 0.05) * 100) / 100,
                        Math.round(xEqSep * 1.45 * 100) / 100
                      ),
                    })
                  }
                  className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                    !telemetry.willSeparate
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  压不够(不分离)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      initialCompressionM: Math.min(
                        0.64,
                        Math.round(xEqSep * 2.25 * 100) / 100
                      ),
                    })
                  }
                  className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                    telemetry.willSeparate
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  压够(原长分离)
                </button>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
};
