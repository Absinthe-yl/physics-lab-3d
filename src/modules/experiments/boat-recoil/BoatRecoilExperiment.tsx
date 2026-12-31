import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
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
import { BoatRecoilLabels, BoatRecoilScene } from './BoatRecoilScene';
import { buildSimulation, computeRecoilState } from './physics';
import {
  BALLOON_CAMERA_PRESETS,
  BOAT_CAMERA_PRESETS,
  BoatCameraPresetId,
  BoatRecoilConfig,
  BoatRecoilTelemetry,
  INITIAL_BOAT_RECOIL_CONFIG,
  RecoilMode,
  WalkProfile,
} from './types';

const INITIAL_TELEMETRY = computeRecoilState(
  buildSimulation(INITIAL_BOAT_RECOIL_CONFIG),
  0
);

interface BoatRecoilExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BoatRecoilExperiment: React.FC<BoatRecoilExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BoatRecoilScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during animation/drag)
  const personPillRef = useRef<HTMLDivElement | null>(null);
  const carrierPillRef = useRef<HTMLDivElement | null>(null);
  const cmPillRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BoatRecoilConfig>(
    INITIAL_BOAT_RECOIL_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<BoatRecoilTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] =
    useState<BoatCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BoatRecoilScene(container, INITIAL_BOAT_RECOIL_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: BoatRecoilLabels) => {
        applyProjectedStyle(personPillRef.current, labels.person);
        applyProjectedStyle(carrierPillRef.current, labels.carrier);
        applyProjectedStyle(cmPillRef.current, labels.cm);
      },
      onPlayingChange: setPlaying,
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

  const handleModeChange = useCallback((mode: RecoilMode) => {
    setConfig((prev) => (prev.mode === mode ? prev : { ...prev, mode }));
  }, []);

  const handleConfigPatch = useCallback((patch: Partial<BoatRecoilConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleDemoPreset = useCallback((patch: Partial<BoatRecoilConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    requestAnimationFrame(() => {
      sceneRef.current?.restart(true);
    });
  }, []);

  const handleTogglePlay = useCallback(() => {
    sceneRef.current?.togglePlay();
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart(true);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BoatCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_BOAT_RECOIL_CONFIG);
    setSpeed(1);
    sceneRef.current?.setPlaybackSpeed(1);
    sceneRef.current?.restart(false);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const isBoat = config.mode === 'boat';
  const carrierName = isBoat ? '船' : '球';
  const cameraPresets = isBoat ? BOAT_CAMERA_PRESETS : BALLOON_CAMERA_PRESETS;

  // Live x - t SVG graph data
  const svgW = 276;
  const svgH = 132;
  const padL = 36;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { yMin, yMax, pathPerson, pathCarrier } = useMemo(() => {
    const maxPos = Math.max(1, telemetry.xPersonMax);
    const maxNeg = Math.max(1, telemetry.xCarrierMax);
    const lo = -Math.ceil(maxNeg * 1.15);
    const hi = Math.ceil(maxPos * 1.15);
    const span = Math.max(2, hi - lo);
    const dur = Math.max(0.01, telemetry.duration);

    const toX = (tVal: number) => padL + (tVal / dur) * plotW;
    const toY = (xVal: number) => padT + plotH - ((xVal - lo) / span) * plotH;

    const p1 = telemetry.curveSamples
      .map(
        (s, i) =>
          `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.xPerson).toFixed(1)}`
      )
      .join(' ');
    const p2 = telemetry.curveSamples
      .map(
        (s, i) =>
          `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.xCarrier).toFixed(1)}`
      )
      .join(' ');

    return { yMin: lo, yMax: hi, pathPerson: p1, pathCarrier: p2 };
  }, [
    telemetry.curveSamples,
    telemetry.duration,
    telemetry.xPersonMax,
    telemetry.xCarrierMax,
    plotW,
    plotH,
  ]);

  const toX = (tVal: number) =>
    padL + (tVal / Math.max(0.01, telemetry.duration)) * plotW;
  const toY = (xVal: number) =>
    padT + plotH - ((xVal - yMin) / Math.max(1, yMax - yMin)) * plotH;

  const zeroY = toY(0);
  const liveX = toX(telemetry.time);
  const liveYPerson = toY(telemetry.xPersonDisp);
  const liveYCarrier = toY(-telemetry.xCarrierDisp);

  const ratioText =
    telemetry.ratioMtoM >= 1
      ? `${telemetry.ratioMtoM.toFixed(1)} : 1`
      : `1 : ${(1 / telemetry.ratioMtoM).toFixed(1)}`;

  const personSharePct =
    (config.carrierMassKg /
      (config.personMassKg + config.carrierMassKg)) *
    100;
  const carrierSharePct = 100 - personSharePct;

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
          ref={personPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          x人 {telemetry.xPersonDisp.toFixed(2)} m
        </div>

        <div
          ref={carrierPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          x{carrierName} {telemetry.xCarrierDisp.toFixed(2)} m
        </div>

        <div
          ref={cmPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          质心 CM 不动
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'boat' as RecoilMode, label: '人走船退' },
                { id: 'balloon' as RecoilMode, label: '气球爬梯' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleModeChange(item.id)}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.mode === item.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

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
              handleConfigPatch({ showVectors: !config.showVectors })
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showVectors
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <ArrowRight className="hidden sm:block h-3.5 w-3.5" />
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
              moduleId="boat-recoil"
              moduleTitle="人船模型与反冲运动"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <span className="text-[15px] font-semibold tracking-tight">
                    位移与动量守恒
                  </span>
                  <span className="ml-2 text-[11.5px] font-medium text-slate-500">
                    {telemetry.phaseLabel}
                  </span>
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

              {/* Symmetrical Displacement Readout */}
              <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
                <div className="flex flex-col items-start pr-4">
                  <div className="text-[11px] font-semibold text-rose-700">
                    人位移 x人
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                      {telemetry.xPersonDisp.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      m
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                    终点 {telemetry.xPersonMax.toFixed(2)} m
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
                  <div className="h-full w-px bg-slate-900/[0.08]" />
                  <span className="absolute rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-700 shadow-xs ring-1 ring-slate-200/90">
                    {ratioText}
                  </span>
                </div>

                <div className="flex flex-col items-end pl-4 text-right">
                  <div className="text-[11px] font-semibold text-blue-700">
                    {isBoat ? '船退位移 x船' : '气球降位移 x球'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                      {telemetry.xCarrierDisp.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      m
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                    终点 {telemetry.xCarrierMax.toFixed(2)} m
                  </div>
                </div>
              </div>

              {/* Inverse Mass Ratio Bar & Conservation Check */}
              <div className="mb-3 rounded-[18px] bg-white/58 px-3.5 py-2.5 ring-1 ring-white/80 tabular-nums">
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="font-semibold text-slate-800">
                    x人 : x{carrierName} = M : m
                  </span>
                  <span className="font-semibold text-emerald-700">
                    x人 + x{carrierName} = {telemetry.sRel.toFixed(2)} m
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
                  <div
                    className="h-full bg-rose-500 transition-[width] duration-150"
                    style={{ width: `${personSharePct}%` }}
                  />
                  <div
                    className="h-full bg-blue-500 transition-[width] duration-150"
                    style={{ width: `${carrierSharePct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                  <span>
                    m x人 = {telemetry.mxPerson.toFixed(1)} kg m
                  </span>
                  <span>
                    M x{carrierName} = {telemetry.MxCarrier.toFixed(1)} kg m
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between border-t border-slate-900/[0.06] pt-1 text-[11px] text-slate-500">
                  <span className="text-rose-700">
                    v人 {telemetry.vPerson >= 0 ? '+' : ''}
                    {telemetry.vPerson.toFixed(2)} m/s
                  </span>
                  <span className="text-blue-700">
                    v{carrierName} {telemetry.vCarrier >= 0 ? '+' : ''}
                    {telemetry.vCarrier.toFixed(2)} m/s
                  </span>
                  <span className="font-medium text-emerald-700">
                    p总 = 0
                  </span>
                </div>
              </div>

              {/* Live x - t Displacement Graph */}
              <div className="mb-3 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>地面参考系位移 x - t 图像</span>
                  <span className="font-medium text-emerald-700">
                    质心 xCM 恒定为 0
                  </span>
                </div>

                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full overflow-visible"
                >
                  {/* Zero / CM line */}
                  <line
                    x1={padL}
                    y1={zeroY}
                    x2={padL + plotW}
                    y2={zeroY}
                    stroke="#059669"
                    strokeWidth="1.3"
                    strokeDasharray="4 3"
                  />
                  {/* Y axis */}
                  <line
                    x1={padL}
                    y1={padT}
                    x2={padL}
                    y2={padT + plotH}
                    stroke="rgba(15,23,42,0.28)"
                    strokeWidth="1.2"
                  />

                  {/* Axis labels */}
                  <text
                    x={padL - 5}
                    y={padT + 4}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    +{yMax}
                  </text>
                  <text
                    x={padL - 5}
                    y={zeroY + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#047857"
                    fontWeight="600"
                  >
                    0
                  </text>
                  <text
                    x={padL - 5}
                    y={padT + plotH + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {yMin}
                  </text>
                  <text
                    x={padL + plotW}
                    y={padT + plotH + 14}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {telemetry.duration.toFixed(1)} s
                  </text>

                  {/* Curves */}
                  <path
                    d={pathPerson}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={pathCarrier}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Playhead */}
                  <line
                    x1={liveX}
                    y1={padT}
                    x2={liveX}
                    y2={padT + plotH}
                    stroke="#0f172a"
                    strokeWidth="1"
                    strokeDasharray="2.5 2.5"
                    opacity="0.35"
                  />
                  <circle
                    cx={liveX}
                    cy={liveYPerson}
                    r={3.8}
                    fill="#e11d48"
                    stroke="#ffffff"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={liveX}
                    cy={liveYCarrier}
                    r={3.8}
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth="1.4"
                  />
                </svg>
              </div>

              {/* Quick Mass-Ratio Comparison Presets */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleDemoPreset({
                      personMassKg: 60,
                      carrierMassKg: 60,
                      relativeLengthM: 4.0,
                    })
                  }
                  className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                    config.personMassKg === config.carrierMassKg
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/78 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                  }`}
                >
                  等质量 m=M
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDemoPreset({
                      personMassKg: 40,
                      carrierMassKg: 240,
                      relativeLengthM: 4.0,
                    })
                  }
                  className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                    config.carrierMassKg >= config.personMassKg * 4
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/78 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                  }`}
                >
                  轻人重{carrierName}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDemoPreset({
                      personMassKg: 100,
                      carrierMassKg: 50,
                      relativeLengthM: 4.0,
                    })
                  }
                  className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                    config.personMassKg > config.carrierMassKg
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/78 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                  }`}
                >
                  重人轻{carrierName}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Params Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[318px] rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight">
                  实验参数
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

              <div className="space-y-3.5 tabular-nums">
                {/* Person Mass m */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">
                      人的质量 m
                    </span>
                    <span className="font-semibold text-rose-700">
                      {config.personMassKg.toFixed(0)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={20}
                    max={120}
                    step={5}
                    value={config.personMassKg}
                    onChange={(e) =>
                      handleConfigPatch({
                        personMassKg: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Boat / Balloon Mass M */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">
                      {isBoat ? '船的质量 M' : '气球质量 M'}
                    </span>
                    <span className="font-semibold text-blue-700">
                      {config.carrierMassKg.toFixed(0)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={40}
                    max={300}
                    step={10}
                    value={config.carrierMassKg}
                    onChange={(e) =>
                      handleConfigPatch({
                        carrierMassKg: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Relative Length L */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">
                      {isBoat ? '相对位移 船长 L' : '软梯长度 L'}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {config.relativeLengthM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={2.0}
                    max={6.0}
                    step={0.2}
                    value={config.relativeLengthM}
                    onChange={(e) =>
                      handleConfigPatch({
                        relativeLengthM: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Walk Profile */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] font-medium text-slate-700">
                    运动方式
                  </span>
                  <SegmentedControl<WalkProfile>
                    size="sm"
                    value={config.walkProfile}
                    onChange={(walkProfile) =>
                      handleConfigPatch({ walkProfile })
                    }
                    options={[
                      { value: 'uniform', label: '匀速运动' },
                      { value: 'variable', label: '变速停走' },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={cameraPresets}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.time}
            duration={telemetry.duration}
            playing={playing}
            speed={speed}
            speeds={[0.25, 0.5, 1, 2]}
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
