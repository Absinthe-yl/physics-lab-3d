import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  MoveVertical,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { FluidImpulseLabels, FluidImpulseScene } from './FluidImpulseScene';
import {
  BETZ_LIMIT_PCT,
  CollisionMode,
  FOUNTAIN_CAMERA_PRESETS,
  FOUNTAIN_LIMITS,
  FluidCameraPresetId,
  FluidImpulseConfig,
  FluidImpulseTelemetry,
  FluidMode,
  INITIAL_FLUID_CONFIG,
  WIND_CAMERA_PRESETS,
  WIND_LIMITS,
  computeFountainForceAtHeight,
  computeWindElectricPowerKW,
  solveFluidImpulse,
} from './physics';

const INITIAL_TELEMETRY = solveFluidImpulse(INITIAL_FLUID_CONFIG);

interface FluidImpulseExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const FluidImpulseExperiment: React.FC<FluidImpulseExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FluidImpulseScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const fImpactRef = useRef<HTMLDivElement | null>(null);
  const gravityRef = useRef<HTMLDivElement | null>(null);
  const trayHeightRef = useRef<HTMLDivElement | null>(null);
  const eqHeightRef = useRef<HTMLDivElement | null>(null);
  const nozzleSpeedRef = useRef<HTMLDivElement | null>(null);
  const windSpeedRef = useRef<HTMLDivElement | null>(null);
  const sweptRadiusRef = useRef<HTMLDivElement | null>(null);
  const powerMeterRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<FluidImpulseConfig>(INITIAL_FLUID_CONFIG);
  const [telemetry, setTelemetry] = useState<FluidImpulseTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<FluidCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const patchConfig = useCallback((patch: Partial<FluidImpulseConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new FluidImpulseScene(container, INITIAL_FLUID_CONFIG, {
      onTelemetry: (nextTel) => {
        setTelemetry(nextTel);
      },
      onLabels: (labels: FluidImpulseLabels) => {
        applyProjectedStyle(fImpactRef.current, labels.fImpact);
        applyProjectedStyle(gravityRef.current, labels.gravity);
        applyProjectedStyle(trayHeightRef.current, labels.trayHeight);
        applyProjectedStyle(eqHeightRef.current, labels.eqHeight);
        applyProjectedStyle(nozzleSpeedRef.current, labels.nozzleSpeed);
        applyProjectedStyle(windSpeedRef.current, labels.windSpeed);
        applyProjectedStyle(sweptRadiusRef.current, labels.sweptRadius);
        applyProjectedStyle(powerMeterRef.current, labels.powerMeter);
      },
      onConfigChange: (patch) => {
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

  const handleModeSwitch = useCallback((mode: FluidMode) => {
    setConfig((prev) => ({ ...prev, mode }));
    setActivePreset('front');
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as FluidCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({ ...INITIAL_FLUID_CONFIG, mode: prev.mode }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    requestAnimationFrame(() => {
      sceneRef.current?.resetToEquilibrium();
    });
  }, []);

  const isFountain = config.mode === 'fountain';
  const cameraPresets = isFountain ? FOUNTAIN_CAMERA_PRESETS : WIND_CAMERA_PRESETS;

  // Compact SVG P - v cubic curve (wind-turbine mode)
  const windCurve = useMemo(() => {
    const svgW = 268;
    const svgH = 138;
    const padL = 38;
    const padR = 12;
    const padT = 14;
    const padB = 22;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const vMin = WIND_LIMITS.vMin;
    const vMax = WIND_LIMITS.vMax;
    const maxP = Math.max(
      20,
      Math.ceil(computeWindElectricPowerKW(vMax, config.bladeRadius, config.efficiencyPct) / 20) * 20
    );

    const toX = (v: number) => padL + ((v - vMin) / (vMax - vMin)) * plotW;
    const toY = (p: number) => padT + plotH - (Math.min(maxP, Math.max(0, p)) / maxP) * plotH;

    const pts: string[] = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const v = vMin + (i / steps) * (vMax - vMin);
      const p = computeWindElectricPowerKW(v, config.bladeRadius, config.efficiencyPct);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(v).toFixed(1)} ${toY(p).toFixed(1)}`);
    }

    const liveX = toX(config.windSpeed);
    const liveY = toY(telemetry.wind.electricPowerKW);
    return {
      svgW,
      svgH,
      padL,
      padT,
      plotW,
      plotH,
      vMin,
      vMax,
      maxP,
      path: pts.join(' '),
      liveX,
      liveY,
    };
  }, [config.bladeRadius, config.efficiencyPct, config.windSpeed, telemetry.wind.electricPowerKW]);

  // Compact SVG F_冲 - h curve (fountain mode)
  const fountainCurve = useMemo(() => {
    const svgW = 268;
    const svgH = 138;
    const padL = 36;
    const padR = 12;
    const padT = 14;
    const padB = 22;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const hMax = Math.max(1, telemetry.fountain.hMaxM);
    const fMax = Math.max(
      30,
      Math.ceil((Math.max(telemetry.fountain.maxForceN, telemetry.fountain.weightN) + 5) / 10) * 10
    );

    const toX = (h: number) => padL + (Math.min(hMax, Math.max(0, h)) / hMax) * plotW;
    const toY = (f: number) => padT + plotH - (Math.min(fMax, Math.max(0, f)) / fMax) * plotH;

    const pts: string[] = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const h = (i / steps) * hMax;
      const f = computeFountainForceAtHeight(
        config.v0,
        config.areaCm2,
        config.collisionMode,
        h
      );
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(h).toFixed(1)} ${toY(f).toFixed(1)}`);
    }

    return {
      svgW,
      svgH,
      padL,
      padT,
      plotW,
      plotH,
      hMax,
      fMax,
      path: pts.join(' '),
      weightY: toY(telemetry.fountain.weightN),
      liveX: toX(telemetry.fountain.trayHeightM),
      liveY: toY(telemetry.fountain.impactForceN),
      eqX: toX(telemetry.fountain.hEqM),
      eqY: toY(telemetry.fountain.weightN),
    };
  }, [
    config.v0,
    config.areaCm2,
    config.collisionMode,
    telemetry.fountain.hMaxM,
    telemetry.fountain.maxForceN,
    telemetry.fountain.weightN,
    telemetry.fountain.trayHeightM,
    telemetry.fountain.impactForceN,
    telemetry.fountain.hEqM,
  ]);

  // Sleek 1-row iOS 26 Liquid Glass Quick Control Dock
  const controlDock = isFountain ? (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-sky-700">
          喷速 v<sub>0</sub>
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
          min={FOUNTAIN_LIMITS.v0Min}
          max={FOUNTAIN_LIMITS.v0Max}
          step={0.5}
          value={config.v0}
          onChange={(e) => patchConfig({ v0: parseFloat(e.target.value) })}
          aria-label="喷口流速"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.v0.toFixed(1)} m/s
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">质量 M</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
          min={FOUNTAIN_LIMITS.massMinKg}
          max={FOUNTAIN_LIMITS.massMaxKg}
          step={0.1}
          value={config.trayMassKg}
          onChange={(e) => patchConfig({ trayMassKg: parseFloat(e.target.value) })}
          aria-label="托板质量"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.trayMassKg.toFixed(1)} kg
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex shrink-0 items-center justify-center rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
        {([
          { id: 'splash' as CollisionMode, label: '平溅 k=1' },
          { id: 'rebound' as CollisionMode, label: '反弹 k=2' },
        ]).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => patchConfig({ collisionMode: opt.id })}
            className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
              config.collisionMode === opt.id
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  ) : (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-sky-700">风速 v</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
          min={WIND_LIMITS.vMin}
          max={WIND_LIMITS.vMax}
          step={0.5}
          value={config.windSpeed}
          onChange={(e) => patchConfig({ windSpeed: parseFloat(e.target.value) })}
          aria-label="风速"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.windSpeed.toFixed(1)} m/s
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">半径 R</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-20 lg:flex-none"
          min={WIND_LIMITS.radiusMinM}
          max={WIND_LIMITS.radiusMaxM}
          step={0.5}
          value={config.bladeRadius}
          onChange={(e) => patchConfig({ bladeRadius: parseFloat(e.target.value) })}
          aria-label="叶片半径"
        />
        <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.bladeRadius.toFixed(1)} m
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-emerald-700">效率 η</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-20 lg:flex-none"
          min={WIND_LIMITS.effMinPct}
          max={WIND_LIMITS.effMaxPct}
          step={1}
          value={config.efficiencyPct}
          onChange={(e) => patchConfig({ efficiencyPct: parseInt(e.target.value, 10) })}
          aria-label="转化效率"
        />
        <span className="w-10 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.efficiencyPct}%
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (60fps imperative updates, zero React opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={fImpactRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub>冲</sub> {telemetry.fountain.impactForceN.toFixed(1)} N
        </div>

        <div
          ref={gravityRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          G {telemetry.fountain.weightN.toFixed(1)} N
        </div>

        <div
          ref={trayHeightRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          h {telemetry.fountain.trayHeightM.toFixed(2)} m
        </div>

        <div
          ref={eqHeightRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          h<sub>平衡</sub> {telemetry.fountain.hEqM.toFixed(2)} m
        </div>

        <div
          ref={nozzleSpeedRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-sky-800 tabular-nums opacity-0"
        >
          v<sub>0</sub> {config.v0.toFixed(1)} m/s
        </div>

        <div
          ref={windSpeedRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          v {config.windSpeed.toFixed(1)} m/s
        </div>

        <div
          ref={sweptRadiusRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0"
        >
          R {config.bladeRadius.toFixed(1)} m
        </div>

        <div
          ref={powerMeterRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          P<sub>电</sub> {telemetry.wind.electricPowerKW.toFixed(1)} kW
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Mode Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {([
                { id: 'fountain' as FluidMode, label: '喷泉托板' },
                { id: 'wind-turbine' as FluidMode, label: '风车发电' },
              ]).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSwitch(m.id)}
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
              onClick={() => patchConfig({ showVectors: !config.showVectors })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveVertical className="hidden sm:block h-3.5 w-3.5" />
              {isFountain ? '受力' : '扫风面'}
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
                moduleId="fluid-impulse"
                moduleTitle="喷泉托板与风车流体冲击"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {/* Data & Curve Sheet */}
          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[346px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
                <div className="mb-3.5 flex items-center justify-between">
                  <div>
                    <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
                    <span className="ml-2 text-[11.5px] font-medium text-slate-500">
                      {isFountain
                        ? config.collisionMode === 'rebound'
                          ? '竖直反弹 k=2'
                          : '平溅非弹性 k=1'
                        : '风能发电'}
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

                {isFountain ? (
                  <>
                    {/* Hero Force Comparison Card */}
                    <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
                      <div className="flex flex-col items-start pr-3">
                        <div className="text-[11px] font-semibold text-sky-700">
                          水柱冲击力 F<sub>冲</sub>
                        </div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                            {telemetry.fountain.impactForceN.toFixed(1)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400">N</span>
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                          v<sub>1</sub> {telemetry.fountain.v1Ms.toFixed(2)} m/s
                        </div>
                      </div>

                      <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
                        <div className="h-full w-px bg-slate-900/[0.08]" />
                      </div>

                      <div className="flex flex-col items-end pl-3 text-right">
                        <div className="text-[11px] font-semibold text-rose-700">托板重力 G</div>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                            {telemetry.fountain.weightN.toFixed(1)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400">N</span>
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                          h<sub>平衡</sub>{' '}
                          {telemetry.fountain.canLift
                            ? `${telemetry.fountain.hEqM.toFixed(2)} m`
                            : '无法托起'}
                        </div>
                      </div>
                    </div>

                    {/* F_冲 - h Curve */}
                    <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>冲击力 F<sub>冲</sub> 随高度 h 变化</span>
                        <span>h<sub>max</sub> {telemetry.fountain.hMaxM.toFixed(1)} m</span>
                      </div>

                      <svg
                        viewBox={`0 0 ${fountainCurve.svgW} ${fountainCurve.svgH}`}
                        className="w-full overflow-visible"
                      >
                        {[0.25, 0.5, 0.75, 1].map((f) => {
                          const gy = fountainCurve.padT + (1 - f) * fountainCurve.plotH;
                          return (
                            <line
                              key={f}
                              x1={fountainCurve.padL}
                              y1={gy}
                              x2={fountainCurve.padL + fountainCurve.plotW}
                              y2={gy}
                              stroke="rgba(15,23,42,0.06)"
                              strokeWidth="1"
                            />
                          );
                        })}

                        <line
                          x1={fountainCurve.padL}
                          y1={fountainCurve.padT + fountainCurve.plotH}
                          x2={fountainCurve.padL + fountainCurve.plotW}
                          y2={fountainCurve.padT + fountainCurve.plotH}
                          stroke="rgba(15,23,42,0.28)"
                          strokeWidth="1.2"
                        />
                        <line
                          x1={fountainCurve.padL}
                          y1={fountainCurve.padT}
                          x2={fountainCurve.padL}
                          y2={fountainCurve.padT + fountainCurve.plotH}
                          stroke="rgba(15,23,42,0.28)"
                          strokeWidth="1.2"
                        />

                        <text
                          x={fountainCurve.padL - 5}
                          y={fountainCurve.padT + fountainCurve.plotH + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          0
                        </text>
                        <text
                          x={fountainCurve.padL - 5}
                          y={fountainCurve.padT + 4}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          {fountainCurve.fMax} N
                        </text>
                        <text
                          x={fountainCurve.padL}
                          y={fountainCurve.padT + fountainCurve.plotH + 14}
                          fontSize="9"
                          fill="#64748b"
                        >
                          0 m
                        </text>
                        <text
                          x={fountainCurve.padL + fountainCurve.plotW}
                          y={fountainCurve.padT + fountainCurve.plotH + 14}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          {fountainCurve.hMax.toFixed(1)} m
                        </text>

                        {/* Gravity horizontal reference line */}
                        <line
                          x1={fountainCurve.padL}
                          y1={fountainCurve.weightY}
                          x2={fountainCurve.padL + fountainCurve.plotW}
                          y2={fountainCurve.weightY}
                          stroke="#e11d48"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                          opacity="0.7"
                        />

                        {/* Theoretical F_冲(h) curve */}
                        <path
                          d={fountainCurve.path}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />

                        {/* Equilibrium marker */}
                        {telemetry.fountain.canLift && (
                          <circle
                            cx={fountainCurve.eqX}
                            cy={fountainCurve.eqY}
                            r={3.2}
                            fill="#059669"
                            stroke="#ffffff"
                            strokeWidth="1.2"
                          />
                        )}

                        {/* Live operating point */}
                        <circle
                          cx={fountainCurve.liveX}
                          cy={fountainCurve.liveY}
                          r={7}
                          fill="#0284c7"
                          opacity="0.2"
                        />
                        <circle
                          cx={fountainCurve.liveX}
                          cy={fountainCurve.liveY}
                          r={3.8}
                          fill="#0284c7"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </div>

                    {/* Concise Core Law Card */}
                    <div className="space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">质量流量 dm/dt = ρSv<sub>0</sub></span>
                        <span className="font-semibold text-slate-900">
                          {telemetry.fountain.massFlowRate.toFixed(2)} kg/s
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">截面比 S<sub>1</sub> / S = v<sub>0</sub> / v<sub>1</sub></span>
                        <span className="font-semibold text-slate-900">
                          {telemetry.fountain.sectionRatio.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">
                          冲击力 F<sub>冲</sub> = {telemetry.fountain.kFactor === 2 ? '2' : ''}ρSv<sub>0</sub>v<sub>1</sub>
                        </span>
                        <span className="font-semibold text-sky-700">
                          {telemetry.fountain.impactForceN.toFixed(1)} N
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Hero Electrical Power Card */}
                    <div className="mb-3.5 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
                      <div className="flex items-baseline justify-between">
                        <div>
                          <div className="text-[11px] font-semibold text-emerald-700">
                            输出电功率 P<sub>电</sub>
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5">
                            <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-900">
                              {telemetry.wind.electricPowerKW.toFixed(2)}
                            </span>
                            <span className="text-[12px] font-medium text-slate-400">kW</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[11px] font-medium text-slate-500">
                            来流风功率 P<sub>风</sub>
                          </div>
                          <div className="mt-1 text-[16px] font-semibold text-slate-800">
                            {telemetry.wind.windPowerKW.toFixed(2)} kW
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Live P - v Cubic Curve */}
                    <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>发电功率 P<sub>电</sub> 随风速 v 立方增长</span>
                        <span>P<sub>电</sub> ∝ v³</span>
                      </div>

                      <svg
                        viewBox={`0 0 ${windCurve.svgW} ${windCurve.svgH}`}
                        className="w-full overflow-visible"
                      >
                        {[0.25, 0.5, 0.75, 1].map((f) => {
                          const gy = windCurve.padT + (1 - f) * windCurve.plotH;
                          return (
                            <line
                              key={f}
                              x1={windCurve.padL}
                              y1={gy}
                              x2={windCurve.padL + windCurve.plotW}
                              y2={gy}
                              stroke="rgba(15,23,42,0.06)"
                              strokeWidth="1"
                            />
                          );
                        })}

                        <line
                          x1={windCurve.padL}
                          y1={windCurve.padT + windCurve.plotH}
                          x2={windCurve.padL + windCurve.plotW}
                          y2={windCurve.padT + windCurve.plotH}
                          stroke="rgba(15,23,42,0.28)"
                          strokeWidth="1.2"
                        />
                        <line
                          x1={windCurve.padL}
                          y1={windCurve.padT}
                          x2={windCurve.padL}
                          y2={windCurve.padT + windCurve.plotH}
                          stroke="rgba(15,23,42,0.28)"
                          strokeWidth="1.2"
                        />

                        <text
                          x={windCurve.padL - 5}
                          y={windCurve.padT + windCurve.plotH + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          0
                        </text>
                        <text
                          x={windCurve.padL - 5}
                          y={windCurve.padT + 4}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          {windCurve.maxP} kW
                        </text>
                        <text
                          x={windCurve.padL}
                          y={windCurve.padT + windCurve.plotH + 14}
                          fontSize="9"
                          fill="#64748b"
                        >
                          {windCurve.vMin} m/s
                        </text>
                        <text
                          x={windCurve.padL + windCurve.plotW}
                          y={windCurve.padT + windCurve.plotH + 14}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          {windCurve.vMax} m/s
                        </text>

                        {/* Cubic P - v curve */}
                        <path
                          d={windCurve.path}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />

                        {/* Vertical dashed marker */}
                        <line
                          x1={windCurve.liveX}
                          y1={windCurve.padT}
                          x2={windCurve.liveX}
                          y2={windCurve.padT + windCurve.plotH}
                          stroke="#0f172a"
                          strokeWidth="1"
                          strokeDasharray="2.5 2.5"
                          opacity="0.3"
                        />

                        {/* Live operating point */}
                        <circle
                          cx={windCurve.liveX}
                          cy={windCurve.liveY}
                          r={7}
                          fill="#059669"
                          opacity="0.22"
                        />
                        <circle
                          cx={windCurve.liveX}
                          cy={windCurve.liveY}
                          r={3.8}
                          fill="#059669"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </div>

                    {/* Concise Core Law Card */}
                    <div className="space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">扫风面积 S = πR²</span>
                        <span className="font-semibold text-slate-900">
                          {telemetry.wind.sweptAreaM2.toFixed(1)} m²
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">空气流量 dm/dt = ρπR²v</span>
                        <span className="font-semibold text-slate-900">
                          {telemetry.wind.massFlowRate.toFixed(1)} kg/s
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">P<sub>电</sub> = ½ηρπR²v³</span>
                        <span className="font-semibold text-emerald-700">
                          {telemetry.wind.electricPowerKW.toFixed(2)} kW
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Parameters Sheet */}
          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
                <div className="mb-3.5 flex items-center justify-between">
                  <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
                  <button
                    type="button"
                    onClick={() => setActivePopover('none')}
                    aria-label="关闭"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isFountain ? (
                  <div className="space-y-3.5 tabular-nums">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">
                          喷口流速 v<sub>0</sub>
                        </span>
                        <span className="font-semibold text-sky-700">
                          {config.v0.toFixed(1)} m/s
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={FOUNTAIN_LIMITS.v0Min}
                        max={FOUNTAIN_LIMITS.v0Max}
                        step={0.5}
                        value={config.v0}
                        onChange={(e) => patchConfig({ v0: parseFloat(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">喷口截面积 S</span>
                        <span className="font-semibold text-slate-900">
                          {config.areaCm2.toFixed(1)} cm²
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={FOUNTAIN_LIMITS.areaMinCm2}
                        max={FOUNTAIN_LIMITS.areaMaxCm2}
                        step={0.5}
                        value={config.areaCm2}
                        onChange={(e) => patchConfig({ areaCm2: parseFloat(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">托板质量 M</span>
                        <span className="font-semibold text-rose-700">
                          {config.trayMassKg.toFixed(1)} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={FOUNTAIN_LIMITS.massMinKg}
                        max={FOUNTAIN_LIMITS.massMaxKg}
                        step={0.1}
                        value={config.trayMassKg}
                        onChange={(e) => patchConfig({ trayMassKg: parseFloat(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 text-[12px] font-medium text-slate-700">
                        水流撞击方式
                      </div>
                      <div className="grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
                        {([
                          { id: 'splash' as CollisionMode, label: '平溅非弹性 k=1' },
                          { id: 'rebound' as CollisionMode, label: '竖直反弹 k=2' },
                        ]).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => patchConfig({ collisionMode: opt.id })}
                            className={`rounded-full py-1.5 transition cursor-pointer ${
                              config.collisionMode === opt.id
                                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5 tabular-nums">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">来流风速 v</span>
                        <span className="font-semibold text-sky-700">
                          {config.windSpeed.toFixed(1)} m/s
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={WIND_LIMITS.vMin}
                        max={WIND_LIMITS.vMax}
                        step={0.5}
                        value={config.windSpeed}
                        onChange={(e) => patchConfig({ windSpeed: parseFloat(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">叶片半径 R</span>
                        <span className="font-semibold text-slate-900">
                          {config.bladeRadius.toFixed(1)} m
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={WIND_LIMITS.radiusMinM}
                        max={WIND_LIMITS.radiusMaxM}
                        step={0.5}
                        value={config.bladeRadius}
                        onChange={(e) => patchConfig({ bladeRadius: parseFloat(e.target.value) })}
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">
                          转化效率 η (贝茨极限 {BETZ_LIMIT_PCT}%)
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {config.efficiencyPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={WIND_LIMITS.effMinPct}
                        max={WIND_LIMITS.effMaxPct}
                        step={1}
                        value={config.efficiencyPct}
                        onChange={(e) =>
                          patchConfig({ efficiencyPct: parseInt(e.target.value, 10) })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={cameraPresets}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
