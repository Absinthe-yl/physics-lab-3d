import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import {
  buildTelemetrySnapshot,
  createInitialDriveState,
  createInitialTubeStates,
} from './physics';
import { EddyCurrentDampingScene, EddyLabels } from './EddyCurrentDampingScene';
import {
  DAMPING_CAMERA_PRESETS,
  DiscType,
  DRIVE_CAMERA_PRESETS,
  EddyCameraPresetId,
  EddyConfig,
  EddyMode,
  EddyTelemetry,
  INITIAL_EDDY_CONFIG,
  MAX_B_T,
  MAX_OMEGA,
  MAX_SIGMA,
  MIN_B_T,
  MIN_OMEGA,
  MIN_SIGMA,
} from './types';

const INITIAL_TELEMETRY = buildTelemetrySnapshot(
  INITIAL_EDDY_CONFIG,
  createInitialTubeStates(INITIAL_EDDY_CONFIG),
  createInitialDriveState(INITIAL_EDDY_CONFIG)
);

interface EddyCurrentDampingExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const EddyCurrentDampingExperiment: React.FC<EddyCurrentDampingExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<EddyCurrentDampingScene | null>(null);

  // 60fps imperative 3D-tracked pill refs (zero React re-renders)
  const closedTubeRef = useRef<HTMLDivElement | null>(null);
  const slottedTubeRef = useRef<HTMLDivElement | null>(null);
  const plasticTubeRef = useRef<HTMLDivElement | null>(null);
  const dampingForceRef = useRef<HTMLDivElement | null>(null);
  const lowerEddyRef = useRef<HTMLDivElement | null>(null);
  const upperEddyRef = useRef<HTMLDivElement | null>(null);
  const driveMagnetRef = useRef<HTMLDivElement | null>(null);
  const driveDiscRef = useRef<HTMLDivElement | null>(null);
  const driveEddyRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<EddyConfig>(INITIAL_EDDY_CONFIG);
  const [telemetry, setTelemetry] = useState<EddyTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<EddyCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const updateConfig = useCallback((patch: Partial<EddyConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new EddyCurrentDampingScene(container, INITIAL_EDDY_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: EddyLabels) => {
        applyProjectedStyle(closedTubeRef.current, labels.closedTubeLabel);
        applyProjectedStyle(slottedTubeRef.current, labels.slottedTubeLabel);
        applyProjectedStyle(plasticTubeRef.current, labels.plasticTubeLabel);
        applyProjectedStyle(dampingForceRef.current, labels.dampingForceLabel);
        applyProjectedStyle(lowerEddyRef.current, labels.lowerEddyLabel);
        applyProjectedStyle(upperEddyRef.current, labels.upperEddyLabel);
        applyProjectedStyle(driveMagnetRef.current, labels.driveMagnetLabel);
        applyProjectedStyle(driveDiscRef.current, labels.driveDiscLabel);
        applyProjectedStyle(driveEddyRef.current, labels.driveEddyLabel);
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

  const cameraPresets = useMemo(
    () => (config.mode === 'damping' ? DAMPING_CAMERA_PRESETS : DRIVE_CAMERA_PRESETS),
    [config.mode]
  );

  const handleModeChange = useCallback((mode: EddyMode) => {
    setActivePreset('front');
    setConfig((prev) => ({ ...prev, mode }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as EddyCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReleaseAll = useCallback(() => {
    sceneRef.current?.releaseAllMagnets();
  }, []);

  const handleReset = useCallback(() => {
    const next = { ...INITIAL_EDDY_CONFIG, mode: config.mode };
    setConfig(next);
    setActivePreset('front');
    sceneRef.current?.updateConfig(next);
    sceneRef.current?.setCameraPreset('front', next.mode);
    if (next.mode === 'damping') {
      sceneRef.current?.releaseAllMagnets();
    }
  }, [config.mode]);

  const closedTube = telemetry.tubes.closedCopper;
  const slottedTube = telemetry.tubes.slottedCopper;
  const plasticTube = telemetry.tubes.plastic;
  const drive = telemetry.drive;

  const controlDock =
    config.mode === 'damping' ? (
      <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-2.5 md:py-2 text-slate-900">
        <button
          type="button"
          onClick={handleReleaseAll}
          className="flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-95 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          同步释放
        </button>

        <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[12px] font-semibold text-amber-700">
            磁感应强度 B
          </span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
            min={MIN_B_T}
            max={MAX_B_T}
            step={0.05}
            value={config.magneticFieldT}
            onChange={(e) => updateConfig({ magneticFieldT: parseFloat(e.target.value) })}
            aria-label="磁感应强度"
          />
          <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
            {config.magneticFieldT.toFixed(2)} T
          </span>
        </div>
      </div>
    ) : (
      <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-3.5 rounded-[22px] md:rounded-full px-4 md:px-5 py-2.5 md:py-2 text-slate-900">
        <button
          type="button"
          onClick={() => updateConfig({ driveAutoSpin: !config.driveAutoSpin })}
          className={`flex shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold shadow-sm transition active:scale-95 cursor-pointer ${
            config.driveAutoSpin
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-white/80 text-slate-800 hover:bg-white'
          }`}
        >
          {config.driveAutoSpin ? (
            <>
              <Pause className="h-3.5 w-3.5" />
              暂停驱动
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              自动旋转
            </>
          )}
        </button>

        <SegmentedControl<DiscType>
          size="sm"
          value={config.discType}
          onChange={(discType) => updateConfig({ discType })}
          options={[
            { value: 'solid', label: '完整铝盘' },
            { value: 'slotted', label: '切缝铝盘' },
          ]}
        />

        <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[12px] font-semibold text-sky-700">磁铁转速 ω磁</span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
            min={MIN_OMEGA}
            max={MAX_OMEGA}
            step={0.5}
            value={config.driveTargetOmega}
            onChange={(e) => updateConfig({ driveTargetOmega: parseFloat(e.target.value) })}
            aria-label="磁铁转速"
          />
          <span className="w-16 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
            {config.driveTargetOmega.toFixed(1)} rad/s
          </span>
        </div>
      </div>
    );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={closedTubeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          闭合铜管 {closedTube.fallTimeS.toFixed(2)} s
        </div>

        <div
          ref={slottedTubeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          切缝铜管 {slottedTube.fallTimeS.toFixed(2)} s
        </div>

        <div
          ref={plasticTubeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          塑料管 {plasticTube.fallTimeS.toFixed(2)} s
        </div>

        <div
          ref={dampingForceRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F阻 {Math.abs(closedTube.dampingForceN).toFixed(2)} N
        </div>

        <div
          ref={lowerEddyRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-500/92 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          {closedTube.velocityMs >= 0 ? '下涡流环 来拒' : '下涡流环 去留'}
        </div>

        <div
          ref={upperEddyRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/92 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          {closedTube.velocityMs >= 0 ? '上涡流环 去留' : '上涡流环 来拒'}
        </div>

        <div
          ref={driveMagnetRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          ω磁 {drive.magnetOmegaRadS.toFixed(1)} rad/s
        </div>

        <div
          ref={driveDiscRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          ω盘 {drive.discOmegaRadS.toFixed(1)} rad/s
        </div>

        <div
          ref={driveEddyRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          {config.discType === 'solid' ? '感应涡流驱动' : '切缝削弱涡流'}
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Mode Switch Pill: Damping vs Drive */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'damping' as EddyMode, label: '电磁阻尼' },
                { id: 'drive' as EddyMode, label: '电磁驱动' },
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

        {/* Notes Popover */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="eddy-current-damping"
              moduleTitle="涡流与电磁阻尼驱动"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Popover */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[340px] rounded-[24px] p-4 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold tracking-tight text-slate-900">
                  {config.mode === 'damping' ? '三管落磁实时数据' : '电磁驱动异步数据'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {config.mode === 'damping' ? (
                <div className="space-y-3">
                  {/* Primary numeric hero */}
                  <div className="rounded-2xl bg-slate-900/[0.04] px-3.5 py-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      闭合铜管收尾速度 vt
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="text-[28px] font-bold tracking-tight text-amber-700 tabular-nums">
                        {closedTube.terminalSpeedMs.toFixed(2)}
                      </span>
                      <span className="text-[13px] font-medium text-slate-500">m/s</span>
                    </div>
                    <div className="mt-1 text-[11.5px] text-slate-600 tabular-nums">
                      F阻 = k B² σ v = mg = {telemetry.magnetWeightN.toFixed(2)} N
                    </div>
                  </div>

                  {/* Three-tube comparison table */}
                  <div className="divide-y divide-slate-900/8 rounded-2xl border border-slate-900/8 bg-white/55 px-3 py-1 text-[12px]">
                    {[
                      { name: '闭合铜管', st: closedTube, accent: 'text-amber-700' },
                      { name: '切缝铜管', st: slottedTube, accent: 'text-rose-700' },
                      { name: '绝缘塑料管', st: plasticTube, accent: 'text-sky-700' },
                    ].map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center justify-between py-2 tabular-nums"
                      >
                        <span className={`font-semibold ${row.accent}`}>{row.name}</span>
                        <div className="flex items-center gap-3 text-slate-600">
                          <span>v {Math.abs(row.st.velocityMs).toFixed(2)} m/s</span>
                          <span className="w-12 text-right font-semibold text-slate-900">
                            {row.st.fallTimeS.toFixed(2)} s
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Primary numeric hero */}
                  <div className="rounded-2xl bg-slate-900/[0.04] px-3.5 py-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      铝盘角速度 ω盘 与转速差 Δω
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[28px] font-bold tracking-tight text-sky-700 tabular-nums">
                          {drive.discOmegaRadS.toFixed(2)}
                        </span>
                        <span className="text-[13px] font-medium text-slate-500">rad/s</span>
                      </div>
                      <span className="text-[12px] font-semibold text-emerald-700 tabular-nums">
                        Δω {drive.slipOmegaRadS.toFixed(2)} rad/s
                      </span>
                    </div>
                    <div className="mt-1 text-[11.5px] text-slate-600 tabular-nums">
                      稳态异步比 ω盘 / ω磁 = {(drive.steadyRatio * 100).toFixed(0)}%
                    </div>
                  </div>

                  {/* Key metrics */}
                  <div className="divide-y divide-slate-900/8 rounded-2xl border border-slate-900/8 bg-white/55 px-3 py-1 text-[12px] tabular-nums">
                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-600">U形磁铁转速 ω磁</span>
                      <span className="font-semibold text-rose-700">
                        {drive.magnetOmegaRadS.toFixed(2)} rad/s
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-600">电磁驱动力矩 τ驱</span>
                      <span className="font-semibold text-slate-900">
                        {drive.driveTorqueMNm.toFixed(2)} mN m
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-600">铝盘结构</span>
                      <span className="font-semibold text-slate-900">
                        {config.discType === 'solid' ? '完整闭合铝盘' : '径向切缝铝盘'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Params Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[320px] rounded-[24px] p-4 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold tracking-tight text-slate-900">
                  实验参数
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5 text-[12.5px]">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium text-slate-700">磁感应强度 B</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.magneticFieldT.toFixed(2)} T
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MIN_B_T}
                    max={MAX_B_T}
                    step={0.05}
                    value={config.magneticFieldT}
                    onChange={(e) =>
                      updateConfig({ magneticFieldT: parseFloat(e.target.value) })
                    }
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium text-slate-700">导体电导率比例 σ</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.conductivityScale.toFixed(2)} σ₀
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MIN_SIGMA}
                    max={MAX_SIGMA}
                    step={0.05}
                    value={config.conductivityScale}
                    onChange={(e) =>
                      updateConfig({ conductivityScale: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {config.mode === 'drive' && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-medium text-slate-700">铝盘结构</span>
                    <SegmentedControl<DiscType>
                      size="sm"
                      value={config.discType}
                      onChange={(discType) => updateConfig({ discType })}
                      options={[
                        { value: 'solid', label: '完整' },
                        { value: 'slotted', label: '切缝' },
                      ]}
                    />
                  </div>
                )}

                <label className="flex items-center justify-between border-t border-slate-900/8 pt-3 cursor-pointer">
                  <span className="font-medium text-slate-700">显示 3D 涡流环与受力</span>
                  <input
                    type="checkbox"
                    checked={config.showEddyVisuals}
                    onChange={(e) => updateConfig({ showEddyVisuals: e.target.checked })}
                    className="h-4 w-4 accent-slate-900 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Core Control Dock */}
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
