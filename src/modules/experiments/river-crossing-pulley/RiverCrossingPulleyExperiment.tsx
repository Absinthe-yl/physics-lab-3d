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
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  buildTelemetry,
  computeMinDispHeadingDeg,
  getModeDuration,
  HEADING_MAX_DEG,
  HEADING_MIN_DEG,
} from './physics';
import { RiverCrossingPulleyScene } from './RiverCrossingPulleyScene';
import {
  INITIAL_RIVER_PULLEY_CONFIG,
  RIVER_PULLEY_CAMERA_PRESETS,
  RiverPulleyConfig,
  RiverPulleyLabels,
  RiverPulleyMode,
  RiverPulleyPresetId,
  RiverPulleyTelemetry,
} from './types';

const INITIAL_TELEMETRY: RiverPulleyTelemetry = buildTelemetry(
  INITIAL_RIVER_PULLEY_CONFIG,
  getModeDuration(INITIAL_RIVER_PULLEY_CONFIG) * 0.36,
  false
);

interface RiverCrossingPulleyExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const RiverCrossingPulleyExperiment: React.FC<
  RiverCrossingPulleyExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RiverCrossingPulleyScene | null>(null);

  // 60fps imperative DOM pill refs (Tailwind opacity-0, no inline opacity conflict)
  const vBoatRef = useRef<HTMLDivElement | null>(null);
  const vWaterRef = useRef<HTMLDivElement | null>(null);
  const vResultRef = useRef<HTMLDivElement | null>(null);
  const driftXRef = useRef<HTMLDivElement | null>(null);
  const riverDRef = useRef<HTMLDivElement | null>(null);
  const pVBoatRef = useRef<HTMLDivElement | null>(null);
  const pVRopeRef = useRef<HTMLDivElement | null>(null);
  const pVPerpRef = useRef<HTMLDivElement | null>(null);
  const pThetaRef = useRef<HTMLDivElement | null>(null);
  const pShorePullRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<RiverPulleyConfig>(INITIAL_RIVER_PULLEY_CONFIG);
  const [telemetry, setTelemetry] = useState<RiverPulleyTelemetry>(INITIAL_TELEMETRY);
  const [speed, setSpeed] = useState<number>(0.5);
  const [activePreset, setActivePreset] = useState<RiverPulleyPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  const patchConfig = useCallback((patch: Partial<RiverPulleyConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const instance = new RiverCrossingPulleyScene(container, INITIAL_RIVER_PULLEY_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: RiverPulleyLabels) => {
        applyProjectedStyle(vBoatRef.current, labels.vBoat);
        applyProjectedStyle(vWaterRef.current, labels.vWater);
        applyProjectedStyle(vResultRef.current, labels.vResult);
        applyProjectedStyle(driftXRef.current, labels.driftX);
        applyProjectedStyle(riverDRef.current, labels.riverD);
        applyProjectedStyle(pVBoatRef.current, labels.pVBoat);
        applyProjectedStyle(pVRopeRef.current, labels.pVRope);
        applyProjectedStyle(pVPerpRef.current, labels.pVPerp);
        applyProjectedStyle(pThetaRef.current, labels.pTheta);
        applyProjectedStyle(pShorePullRef.current, labels.pShorePull);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
    });

    sceneRef.current = instance;
    return () => {
      instance.dispose();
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
    const id = presetId as RiverPulleyPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({
      ...INITIAL_RIVER_PULLEY_CONFIG,
      mode: prev.mode,
    }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const applyMinTime = useCallback(() => {
    patchConfig({ headingDeg: 90 });
  }, [patchConfig]);

  const applyMinDisplacement = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      headingDeg: Math.round(computeMinDispHeadingDeg(prev.vBoat, prev.vWater) * 2) / 2,
    }));
  }, []);

  const applyFastBoatCase = useCallback(() => {
    const vBoat = 4.0;
    const vWater = 2.5;
    const headingDeg = Math.round(computeMinDispHeadingDeg(vBoat, vWater) * 2) / 2;
    setConfig((prev) => ({
      ...prev,
      mode: 'river',
      vBoat,
      vWater,
      headingDeg,
    }));
  }, []);

  const applyEqualSpeedCase = useCallback(() => {
    const vBoat = 3.5;
    const vWater = 3.5;
    setConfig((prev) => ({
      ...prev,
      mode: 'river',
      vBoat,
      vWater,
      headingDeg: 45,
    }));
  }, []);

  const applySlowBoatCase = useCallback(() => {
    const vBoat = 2.4;
    const vWater = 4.0;
    const headingDeg = Math.round(computeMinDispHeadingDeg(vBoat, vWater) * 2) / 2;
    setConfig((prev) => ({
      ...prev,
      mode: 'river',
      vBoat,
      vWater,
      headingDeg,
    }));
  }, []);

  const rSnap = telemetry.river;
  const pSnap = telemetry.pulley;

  // Live SVG curve points for River mode: crossing time t(θ) vs heading angle θ
  const riverCurve = useMemo(() => {
    const w = 280;
    const h = 92;
    const padL = 26;
    const padR = 12;
    const padT = 10;
    const padB = 18;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const tMin = config.riverWidthM / config.vBoat;
    const tMax = tMin * 3.1;

    const toX = (deg: number) =>
      padL + ((deg - HEADING_MIN_DEG) / (HEADING_MAX_DEG - HEADING_MIN_DEG)) * plotW;
    const toY = (tVal: number) =>
      padT + plotH - (Math.min(tVal, tMax) / tMax) * plotH;

    const pts: string[] = [];
    for (let deg = HEADING_MIN_DEG; deg <= HEADING_MAX_DEG; deg += 3) {
      const tVal = config.riverWidthM / (config.vBoat * Math.sin((deg * Math.PI) / 180));
      pts.push(`${toX(deg).toFixed(1)},${toY(tVal).toFixed(1)}`);
    }
    return {
      w,
      h,
      padL,
      padT,
      plotW,
      plotH,
      path: `M ${pts.join(' L ')}`,
      curX: toX(rSnap.headingDeg),
      curY: toY(rSnap.tCross),
      minTimeX: toX(90),
      minTimeY: toY(tMin),
      minDispX: toX(rSnap.minDispHeadingDeg),
      minDispY: toY(
        config.riverWidthM /
          (config.vBoat * Math.sin((rSnap.minDispHeadingDeg * Math.PI) / 180))
      ),
    };
  }, [config.riverWidthM, config.vBoat, rSnap.headingDeg, rSnap.tCross, rSnap.minDispHeadingDeg]);

  // Live SVG curve points for Pulley mode: v船(θ) = v绳 / cosθ
  const pulleyCurve = useMemo(() => {
    const w = 280;
    const h = 92;
    const padL = 26;
    const padR = 12;
    const padT = 10;
    const padB = 18;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const thetaMin = 15;
    const thetaMax = 76;
    const vMax = config.vRope / Math.cos((thetaMax * Math.PI) / 180);

    const toX = (deg: number) =>
      padL + ((Math.max(thetaMin, Math.min(thetaMax, deg)) - thetaMin) / (thetaMax - thetaMin)) * plotW;
    const toY = (vVal: number) =>
      padT + plotH - (Math.min(vVal, vMax) / vMax) * plotH;

    const pts: string[] = [];
    for (let deg = thetaMin; deg <= thetaMax; deg += 2) {
      const vVal = config.vRope / Math.cos((deg * Math.PI) / 180);
      pts.push(`${toX(deg).toFixed(1)},${toY(vVal).toFixed(1)}`);
    }
    return {
      w,
      h,
      padL,
      padT,
      plotW,
      plotH,
      path: `M ${pts.join(' L ')}`,
      curX: toX(pSnap.thetaDeg),
      curY: toY(pSnap.vBoatActual),
      vRopeY: toY(config.vRope),
    };
  }, [config.vRope, pSnap.thetaDeg, pSnap.vBoatActual]);

  const centerTimeline = (
    <TimelineBar
      time={telemetry.timeS}
      duration={telemetry.durationS}
      playing={telemetry.playing}
      speed={speed}
      speeds={[0.25, 0.5, 1, 2]}
      onTogglePlay={() => sceneRef.current?.togglePlay()}
      onSeek={(t) => sceneRef.current?.seekTime(t)}
      onSpeedChange={handleSpeedChange}
      onRestart={() => sceneRef.current?.restartPlayback()}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Floating Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        {/* River Mode Labels */}
        <div
          ref={vBoatRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v船 {config.vBoat.toFixed(1)} m/s
        </div>

        <div
          ref={vWaterRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-cyan-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v水 {config.vWater.toFixed(1)} m/s
        </div>

        <div
          ref={vResultRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v合 {rSnap.vResult.toFixed(2)} m/s
        </div>

        <div
          ref={driftXRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          漂移 x {rSnap.totalDriftM >= 0 ? '+' : ''}
          {rSnap.totalDriftM.toFixed(1)} m
        </div>

        <div
          ref={riverDRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          河宽 d {config.riverWidthM.toFixed(0)} m
        </div>

        {/* Pulley Mode Labels */}
        <div
          ref={pVBoatRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v船 {pSnap.vBoatActual.toFixed(2)} m/s
        </div>

        <div
          ref={pVRopeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v绳 {pSnap.vAlongRope.toFixed(2)} m/s
        </div>

        <div
          ref={pVPerpRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v⊥ {pSnap.vPerpRope.toFixed(2)} m/s
        </div>

        <div
          ref={pThetaRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          θ {pSnap.thetaDeg.toFixed(1)}°
        </div>

        <div
          ref={pShorePullRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 tabular-nums opacity-0"
        >
          恒速收绳 v绳 {config.vRope.toFixed(1)} m/s
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Capsules (top-left clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'river' as RiverPulleyMode, label: '小船渡河' },
                { id: 'pulley' as RiverPulleyMode, label: '岸边拉船' },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => patchConfig({ mode: m.id })}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.mode === m.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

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
            <BarChart3 className="h-3.5 w-3.5" />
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
            <SlidersHorizontal className="h-3.5 w-3.5" />
            参数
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
            <NotebookPen className="h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置默认参数"
            aria-label="重置默认参数"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Popover Sheet: Data */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-115px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                {config.mode === 'river' ? '小船渡河实时数据' : '绳端关联速度数据'}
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

            {config.mode === 'river' ? (
              <div className="space-y-3">
                {/* Primary Hero Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">渡河时间 t</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-blue-600 tabular-nums">
                      {rSnap.tCross.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">s</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">下游漂移 x</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-amber-600 tabular-nums">
                      {rSnap.totalDriftM >= 0 ? '+' : ''}
                      {rSnap.totalDriftM.toFixed(1)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">合速度 v合</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-rose-600 tabular-nums">
                      {rSnap.vResult.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m/s</div>
                  </div>
                </div>

                {/* Live t - θ Curve */}
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="font-semibold text-slate-700">渡河时间 t 与航向角 θ</span>
                    <span className="font-semibold text-blue-700 tabular-nums">
                      θ = {rSnap.headingDeg.toFixed(1)}°
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${riverCurve.w} ${riverCurve.h}`}
                    className="h-[92px] w-full overflow-visible"
                  >
                    <line
                      x1={riverCurve.padL}
                      y1={riverCurve.padT + riverCurve.plotH}
                      x2={riverCurve.padL + riverCurve.plotW}
                      y2={riverCurve.padT + riverCurve.plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                    />
                    <line
                      x1={riverCurve.padL}
                      y1={riverCurve.padT}
                      x2={riverCurve.padL}
                      y2={riverCurve.padT + riverCurve.plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                    />
                    <line
                      x1={riverCurve.minTimeX}
                      y1={riverCurve.padT}
                      x2={riverCurve.minTimeX}
                      y2={riverCurve.padT + riverCurve.plotH}
                      stroke="#94a3b8"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <path
                      d={riverCurve.path}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="2"
                    />
                    <circle
                      cx={riverCurve.minDispX}
                      cy={riverCurve.minDispY}
                      r="3.2"
                      fill="#059669"
                    />
                    <circle
                      cx={riverCurve.curX}
                      cy={riverCurve.curY}
                      r="4.5"
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <text
                      x={riverCurve.minTimeX}
                      y={riverCurve.h - 3}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#64748b"
                    >
                      90° 最短时间
                    </text>
                    <text
                      x={riverCurve.padL - 4}
                      y={riverCurve.padT + 8}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="#64748b"
                    >
                      t
                    </text>
                  </svg>
                </div>

                {/* Critical Strategy Summary */}
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85 text-[12px] text-slate-600 tabular-nums space-y-1.5">
                  <div className="flex justify-between">
                    <span>实际总位移 s</span>
                    <span className="font-semibold text-slate-900">
                      {rSnap.totalDispM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>最短时间 tmin = d / v船</span>
                    <span className="font-semibold text-blue-700">
                      {rSnap.minTimeS.toFixed(2)} s
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-900/[0.06] pt-1.5">
                    <span>
                      {rSnap.speedRegime === 'faster'
                        ? 'v船 > v水（可垂直渡河）'
                        : rSnap.speedRegime === 'equal'
                          ? 'v船 = v水（不可垂直渡河）'
                          : 'v船 < v水（圆切线最短）'}
                    </span>
                    <span className="font-semibold text-emerald-700">
                      {rSnap.speedRegime === 'faster'
                        ? `smin = ${rSnap.minDispM.toFixed(1)} m`
                        : rSnap.speedRegime === 'equal'
                          ? 's > d（θ→0° 逼近 d）'
                          : `smin = ${rSnap.minDispM.toFixed(1)} m`}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Pulley Hero Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">船实速 v船</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-rose-600 tabular-nums">
                      {pSnap.vBoatActual.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m/s</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">绳倾角 θ</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-amber-600 tabular-nums">
                      {pSnap.thetaDeg.toFixed(1)}°
                    </div>
                    <div className="text-[10.5px] text-slate-400">靠岸增大</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">加速度 a船</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-emerald-600 tabular-nums">
                      {pSnap.accelBoat.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m/s²</div>
                  </div>
                </div>

                {/* Live v船 - θ Curve */}
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="font-semibold text-slate-700">v船 = v绳 / cosθ 变化曲线</span>
                    <span className="font-semibold text-rose-600 tabular-nums">
                      cosθ = {Math.cos((pSnap.thetaDeg * Math.PI) / 180).toFixed(3)}
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${pulleyCurve.w} ${pulleyCurve.h}`}
                    className="h-[92px] w-full overflow-visible"
                  >
                    <line
                      x1={pulleyCurve.padL}
                      y1={pulleyCurve.padT + pulleyCurve.plotH}
                      x2={pulleyCurve.padL + pulleyCurve.plotW}
                      y2={pulleyCurve.padT + pulleyCurve.plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                    />
                    <line
                      x1={pulleyCurve.padL}
                      y1={pulleyCurve.padT}
                      x2={pulleyCurve.padL}
                      y2={pulleyCurve.padT + pulleyCurve.plotH}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                    />
                    <line
                      x1={pulleyCurve.padL}
                      y1={pulleyCurve.vRopeY}
                      x2={pulleyCurve.padL + pulleyCurve.plotW}
                      y2={pulleyCurve.vRopeY}
                      stroke="#93c5fd"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <path
                      d={pulleyCurve.path}
                      fill="none"
                      stroke="#e11d48"
                      strokeWidth="2"
                    />
                    <circle
                      cx={pulleyCurve.curX}
                      cy={pulleyCurve.curY}
                      r="4.5"
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <text
                      x={pulleyCurve.padL + pulleyCurve.plotW}
                      y={pulleyCurve.h - 3}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="#64748b"
                    >
                      θ 增大 → 变加速靠岸
                    </text>
                    <text
                      x={pulleyCurve.padL - 4}
                      y={pulleyCurve.padT + 8}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="#64748b"
                    >
                      v船
                    </text>
                  </svg>
                </div>

                {/* Velocity Decomposition Breakdown */}
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85 text-[12px] text-slate-600 tabular-nums space-y-1.5">
                  <div className="flex justify-between">
                    <span>沿绳分速度 v绳 = v船 cosθ</span>
                    <span className="font-semibold text-blue-700">
                      {pSnap.vAlongRope.toFixed(2)} m/s
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>垂直绳分速度 v⊥ = v船 sinθ</span>
                    <span className="font-semibold text-emerald-700">
                      {pSnap.vPerpRope.toFixed(2)} m/s
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-900/[0.06] pt-1.5">
                    <span>船距岸水平距离 x</span>
                    <span className="font-semibold text-slate-900">
                      {pSnap.xM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>当前绳长 L</span>
                    <span className="font-semibold text-slate-900">
                      {pSnap.ropeLengthM.toFixed(2)} m
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Popover Sheet: Params */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[344px] sm:w-[336px] max-h-[calc(100dvh-115px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                实验参数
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

            <div className="space-y-4">
              {config.mode === 'river' ? (
                <>
                  {/* Quick Exam Presets */}
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      考点一键预设
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={applyMinTime}
                        className={`rounded-xl px-2.5 py-2 text-[12px] font-medium transition cursor-pointer ${
                          rSnap.strategy === 'min-time'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.09]'
                        }`}
                      >
                        最短时间 θ=90°
                      </button>
                      <button
                        type="button"
                        onClick={applyMinDisplacement}
                        className={`rounded-xl px-2.5 py-2 text-[12px] font-medium transition cursor-pointer ${
                          rSnap.strategy === 'min-displacement'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.09]'
                        }`}
                      >
                        最短位移
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={applyFastBoatCase}
                        className={`rounded-xl px-2 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          rSnap.speedRegime === 'faster'
                            ? 'bg-emerald-600/15 text-emerald-800 ring-1 ring-emerald-500/40'
                            : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.09]'
                        }`}
                      >
                        v船 &gt; v水
                      </button>
                      <button
                        type="button"
                        onClick={applyEqualSpeedCase}
                        className={`rounded-xl px-2 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          rSnap.speedRegime === 'equal'
                            ? 'bg-violet-600/15 text-violet-800 ring-1 ring-violet-500/40'
                            : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.09]'
                        }`}
                      >
                        v船 = v水
                      </button>
                      <button
                        type="button"
                        onClick={applySlowBoatCase}
                        className={`rounded-xl px-2 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          rSnap.speedRegime === 'slower'
                            ? 'bg-amber-500/18 text-amber-900 ring-1 ring-amber-500/40'
                            : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.09]'
                        }`}
                      >
                        v船 &lt; v水
                      </button>
                    </div>
                  </div>

                  {/* Sliders */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">船头与上游岸夹角 θ</span>
                      <span className="font-semibold text-blue-700 tabular-nums">
                        {config.headingDeg.toFixed(1)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={HEADING_MIN_DEG}
                      max={HEADING_MAX_DEG}
                      step={0.5}
                      value={config.headingDeg}
                      onChange={(e) =>
                        patchConfig({ headingDeg: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">静水船速 v船</span>
                      <span className="font-semibold text-blue-700 tabular-nums">
                        {config.vBoat.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.0}
                      max={8.0}
                      step={0.1}
                      value={config.vBoat}
                      onChange={(e) =>
                        patchConfig({ vBoat: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">水流速度 v水</span>
                      <span className="font-semibold text-cyan-700 tabular-nums">
                        {config.vWater.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.5}
                      max={7.0}
                      step={0.1}
                      value={config.vWater}
                      onChange={(e) =>
                        patchConfig({ vWater: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">河道宽度 d</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {config.riverWidthM.toFixed(0)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={20}
                      max={60}
                      step={2}
                      value={config.riverWidthM}
                      onChange={(e) =>
                        patchConfig({ riverWidthM: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">岸上恒定收绳速率 v绳</span>
                      <span className="font-semibold text-blue-700 tabular-nums">
                        {config.vRope.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      value={config.vRope}
                      onChange={(e) =>
                        patchConfig({ vRope: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">滑轮离水面高度 H</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {config.pulleyHeightM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={2.0}
                      max={6.0}
                      step={0.1}
                      value={config.pulleyHeightM}
                      onChange={(e) =>
                        patchConfig({ pulleyHeightM: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                </>
              )}

              {/* Visual Layer Toggles */}
              <div className="space-y-2 border-t border-slate-900/[0.07] pt-3">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  辅助显示
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchConfig({ showVectors: !config.showVectors })}
                    className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                      config.showVectors
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    速度矢量
                  </button>
                  <button
                    type="button"
                    onClick={() => patchConfig({ showGuides: !config.showGuides })}
                    className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                      config.showGuides
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    辅助参考线
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Popover Sheet: Notes */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="river-crossing-pulley"
            moduleTitle="小船渡河与绳端关联速度"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Floating Camera Presets + Precision Timeline Bar */}
      <BottomStageBar
        presets={RIVER_PULLEY_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerTimeline}
      />
    </div>
  );
};
