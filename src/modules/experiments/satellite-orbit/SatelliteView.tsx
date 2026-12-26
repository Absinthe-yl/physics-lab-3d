import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  clampHohmannR1,
  clampHohmannR2,
  clampRRatio,
  evaluateSatelliteState,
  GEO_SPEED_KMS,
  getSimulationDuration,
  circularSpeedKmS,
} from './physics';
import { SatelliteLabelAnchors, SatelliteScene } from './SatelliteScene';
import {
  GEO_REF_RATIO,
  INITIAL_SATELLITE_CONFIG,
  LEO_REF_RATIO,
  MAX_HOHMANN_R1,
  MAX_HOHMANN_R2,
  MAX_R_RATIO,
  MIN_HOHMANN_R1,
  MIN_HOHMANN_R2,
  MIN_R_RATIO,
  SATELLITE_CAMERA_PRESETS,
  SATELLITE_MODE_LABELS,
  SatelliteCameraPresetId,
  SatelliteConfig,
  SatelliteMode,
  SatelliteTelemetry,
} from './types';

interface SatelliteViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const MODE_ORDER: SatelliteMode[] = ['circular', 'hohmann'];
const LEO_SPEED_KMS = circularSpeedKmS(LEO_REF_RATIO);

export const SatelliteView: React.FC<SatelliteViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SatelliteScene | null>(null);

  // 60fps imperative 3D label refs (Tailwind opacity-0 avoids inline style overrides)
  const activeSatTagRef = useRef<HTMLDivElement | null>(null);
  const velVecTagRef = useRef<HTMLDivElement | null>(null);
  const gravVecTagRef = useRef<HTMLDivElement | null>(null);
  const leoRefTagRef = useRef<HTMLDivElement | null>(null);
  const geoRefTagRef = useRef<HTMLDivElement | null>(null);
  const perigeeTagRef = useRef<HTMLDivElement | null>(null);
  const apogeeTagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SatelliteConfig>(INITIAL_SATELLITE_CONFIG);
  const [telemetry, setTelemetry] = useState<SatelliteTelemetry>(
    () => evaluateSatelliteState(INITIAL_SATELLITE_CONFIG, 0).telemetry
  );
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] = useState<SatelliteCameraPresetId>('iso');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  const duration = getSimulationDuration(config);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const createdScene = new SatelliteScene(container, INITIAL_SATELLITE_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: SatelliteLabelAnchors) => {
        applyProjectedStyle(activeSatTagRef.current, labels.activeSat);
        applyProjectedStyle(velVecTagRef.current, labels.velVec);
        applyProjectedStyle(gravVecTagRef.current, labels.gravVec);
        applyProjectedStyle(leoRefTagRef.current, labels.leoRef);
        applyProjectedStyle(geoRefTagRef.current, labels.geoRef);
        applyProjectedStyle(perigeeTagRef.current, labels.perigee);
        applyProjectedStyle(apogeeTagRef.current, labels.apogee);
      },
      onConfigPatch: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      onSeekBurn: () => {
        setPlaying(false);
      },
      onTogglePlay: () => {
        setPlaying((prev) => !prev);
      },
    });

    sceneRef.current = createdScene;
    return () => {
      sceneRef.current?.dispose();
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

  useEffect(() => {
    sceneRef.current?.setPlayback(playing, speed);
  }, [playing, speed]);

  const applyPatch = useCallback((patch: Partial<SatelliteConfig>) => {
    setConfig((prev) => {
      const nextR1 =
        patch.hohmannR1 !== undefined ? clampHohmannR1(patch.hohmannR1) : prev.hohmannR1;
      const nextR2 =
        patch.hohmannR2 !== undefined
          ? Math.max(nextR1 + 0.5, clampHohmannR2(patch.hohmannR2))
          : Math.max(nextR1 + 0.5, prev.hohmannR2);
      return {
        ...prev,
        ...patch,
        rRatio: patch.rRatio !== undefined ? clampRRatio(patch.rRatio) : prev.rRatio,
        hohmannR1: nextR1,
        hohmannR2: nextR2,
      };
    });
  }, []);

  const handleModeChange = useCallback((mode: SatelliteMode) => {
    setConfig((prev) => ({ ...prev, mode }));
    sceneRef.current?.seekTime(0);
    setPlaying(true);
  }, []);

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.seekTime(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seekTime(0);
    setPlaying(true);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_SATELLITE_CONFIG);
    setSpeed(0.5);
    setPlaying(true);
    setActivePreset('iso');
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('iso');
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SatelliteCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const formatPeriod = (min: number, hour: number) =>
    hour >= 2.0 ? `${hour.toFixed(2)} h` : `${min.toFixed(1)} min`;

  const timelineDock = (
    <TimelineBar
      time={telemetry.t}
      duration={duration}
      playing={playing}
      speed={speed}
      speeds={[0.25, 0.5, 1]}
      onTogglePlay={() => setPlaying((p) => !p)}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
      onRestart={handleRestart}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={activeSatTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          r {telemetry.rRatio.toFixed(2)} R地  v {telemetry.speedKmS.toFixed(2)} km/s
        </div>

        <div
          ref={velVecTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          v
        </div>

        <div
          ref={gravVecTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          F引
        </div>

        <div
          ref={leoRefTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          近地 {LEO_SPEED_KMS.toFixed(2)} km/s
        </div>

        <div
          ref={geoRefTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          同步 {GEO_SPEED_KMS.toFixed(2)} km/s
        </div>

        <div
          ref={perigeeTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-orange-700 opacity-0"
        >
          近地点 A
        </div>

        <div
          ref={apogeeTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 opacity-0"
        >
          远地点 B
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Capsules (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* Action Capsule Row */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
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
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* 2-Mode Liquid Glass Segmented Pill */}
        <div className="liquid-glass pointer-events-auto inline-flex items-center rounded-full p-1 text-[11.5px] sm:text-[12px] font-medium">
          {MODE_ORDER.map((mode) => {
            const active = config.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => handleModeChange(mode)}
                className={`rounded-full px-3 py-1 transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900/90 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {SATELLITE_MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>

        {/* Data Sheet Popover */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-150px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                    轨道运行数据
                  </div>
                  <div className="text-[11px] font-medium text-blue-700">
                    {telemetry.stageLabel}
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

              {/* Primary Hero Telemetry */}
              <div className="grid grid-cols-2 gap-2.5 rounded-[18px] bg-white/70 p-3.5 ring-1 ring-white/85">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">运行线速度 v</div>
                  <div className="mt-0.5 text-[22px] font-bold tracking-tight text-blue-700 tabular-nums">
                    {telemetry.speedKmS.toFixed(2)}
                    <span className="ml-1 text-[11.5px] font-medium text-slate-500">km/s</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">轨道周期 T</div>
                  <div className="mt-0.5 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                    {formatPeriod(telemetry.periodMin, telemetry.periodHour)}
                  </div>
                </div>
              </div>

              {/* Secondary Orbital Parameters */}
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px]">
                <div className="rounded-[14px] bg-white/55 px-3 py-2 ring-1 ring-white/80">
                  <div className="text-[10.5px] text-slate-500">轨道半径 r / R地</div>
                  <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                    {telemetry.rRatio.toFixed(2)} R地
                  </div>
                </div>
                <div className="rounded-[14px] bg-white/55 px-3 py-2 ring-1 ring-white/80">
                  <div className="text-[10.5px] text-slate-500">离地高度 h</div>
                  <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                    {Math.round(telemetry.altitudeKm).toLocaleString()} km
                  </div>
                </div>
                <div className="rounded-[14px] bg-white/55 px-3 py-2 ring-1 ring-white/80">
                  <div className="text-[10.5px] text-slate-500">向心加速度 a</div>
                  <div className="mt-0.5 font-semibold text-rose-700 tabular-nums">
                    {telemetry.accelMS2.toFixed(2)} m/s²
                  </div>
                </div>
                <div className="rounded-[14px] bg-white/55 px-3 py-2 ring-1 ring-white/80">
                  <div className="text-[10.5px] text-slate-500">角速度 ω</div>
                  <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                    {telemetry.omegaDegPerH.toFixed(1)} °/h
                  </div>
                </div>
              </div>

              {/* Hohmann Burn Summary */}
              {config.mode === 'hohmann' && (
                <div className="mt-3 rounded-[16px] bg-white/65 p-3 ring-1 ring-white/85">
                  <div className="mb-2 text-[11.5px] font-semibold text-slate-800">
                    霍曼变轨两次点火摘要
                  </div>
                  <div className="space-y-1.5 text-[11.5px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-orange-700 font-medium">近地点 Δv₁</span>
                      <span className="font-semibold text-slate-800">
                        +{telemetry.deltaV1.toFixed(2)} km/s ({telemetry.v1Circular.toFixed(2)} → {telemetry.vPerigee.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-blue-700 font-medium">远地点 Δv₂</span>
                      <span className="font-semibold text-slate-800">
                        +{telemetry.deltaV2.toFixed(2)} km/s ({telemetry.vApogee.toFixed(2)} → {telemetry.v2Circular.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
                      <span className="text-slate-500">转移半周期 T转 / 2</span>
                      <span className="font-semibold text-slate-800">
                        {formatPeriod(telemetry.transferHalfMin, telemetry.transferHalfMin / 60)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Mechanical Energy Comparison */}
              <div className="mt-3 rounded-[16px] bg-white/60 p-3 ring-1 ring-white/80">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">机械能比值 (以 GM/R地 为 1)</span>
                  <span className="tabular-nums">E总 = Ek + Ep</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[12px] tabular-nums">
                  <div>
                    <div className="text-[10.5px] text-slate-500">动能 Ek</div>
                    <div className="font-semibold text-blue-700">
                      +{telemetry.ekNorm.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">势能 Ep</div>
                    <div className="font-semibold text-rose-700">
                      {telemetry.epNorm.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500">总能 E总</div>
                    <div className="font-semibold text-slate-900">
                      {telemetry.eTotalNorm.toFixed(3)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Parameters Sheet Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[340px] max-h-[calc(100dvh-150px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                  轨道参数设置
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

              {config.mode === 'circular' ? (
                <div className="space-y-3.5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">卫星轨道半径 r</span>
                      <span className="font-semibold text-blue-700 tabular-nums">
                        {config.rRatio.toFixed(2)} R地
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={MIN_R_RATIO}
                      max={MAX_R_RATIO}
                      step={0.01}
                      value={config.rRatio}
                      onChange={(e) => applyPatch({ rRatio: parseFloat(e.target.value) })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: '近地 1.08 R地', r: LEO_REF_RATIO },
                      { label: '中轨 2.20 R地', r: 2.2 },
                      { label: '高轨 4.00 R地', r: 4.0 },
                      { label: '同步 6.62 R地', r: GEO_REF_RATIO },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => applyPatch({ rRatio: item.r })}
                        className={`rounded-xl px-2.5 py-1.5 text-[11.5px] font-medium transition cursor-pointer tabular-nums ${
                          Math.abs(config.rRatio - item.r) < 0.05
                            ? 'bg-slate-900 text-white'
                            : 'bg-white/70 text-slate-700 hover:bg-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-emerald-700">初始低轨半径 r₁</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.hohmannR1.toFixed(2)} R地
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={MIN_HOHMANN_R1}
                      max={MAX_HOHMANN_R1}
                      step={0.05}
                      value={config.hohmannR1}
                      onChange={(e) => applyPatch({ hohmannR1: parseFloat(e.target.value) })}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-blue-700">目标高轨半径 r₂</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.hohmannR2.toFixed(2)} R地
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={MIN_HOHMANN_R2}
                      max={MAX_HOHMANN_R2}
                      step={0.02}
                      value={config.hohmannR2}
                      onChange={(e) => applyPatch({ hohmannR2: parseFloat(e.target.value) })}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSeek(telemetry.tBurn1)}
                      className="rounded-xl bg-white/75 px-2 py-1.5 text-[11px] font-medium text-orange-700 transition hover:bg-white cursor-pointer"
                    >
                      近地点点火
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSeek((telemetry.tBurn1 + telemetry.tBurn2) / 2)}
                      className="rounded-xl bg-white/75 px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-white cursor-pointer"
                    >
                      椭圆转移中
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSeek(telemetry.tBurn2)}
                      className="rounded-xl bg-white/75 px-2 py-1.5 text-[11px] font-medium text-blue-700 transition hover:bg-white cursor-pointer"
                    >
                      远地点圆化
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3.5 flex items-center justify-between border-t border-slate-900/[0.08] pt-3">
                <span className="text-[12px] font-medium text-slate-700">显示速度与引力矢量</span>
                <button
                  type="button"
                  onClick={() => applyPatch({ showVectors: !config.showVectors })}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                    config.showVectors
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.08] text-slate-600'
                  }`}
                >
                  {config.showVectors ? '已开启' : '已隐藏'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet Popover */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="satellite-orbit"
              moduleTitle="万有引力与卫星变轨"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline Bar */}
      <BottomStageBar
        presets={SATELLITE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
