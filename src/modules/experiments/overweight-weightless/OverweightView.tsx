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
  buildInitialOverweightTelemetry,
  OverweightScene,
} from './OverweightScene';
import {
  GRAVITY_G,
  INITIAL_OVERWEIGHT_CONFIG,
  MAX_AMAG,
  MAX_MANUAL_A,
  MAX_MASS_KG,
  MIN_AMAG,
  MIN_MANUAL_A,
  MIN_MASS_KG,
  OVERWEIGHT_CAMERA_PRESETS,
  OverweightCameraPresetId,
  OverweightConfig,
  OverweightLabels,
  OverweightScenarioId,
  OverweightTelemetry,
  SCENARIO_OPTIONS,
} from './types';

const INITIAL_TELEMETRY = buildInitialOverweightTelemetry(INITIAL_OVERWEIGHT_CONFIG);

interface OverweightViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const OverweightView: React.FC<OverweightViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OverweightScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders)
  const mgRef = useRef<HTMLDivElement | null>(null);
  const fnRef = useRef<HTMLDivElement | null>(null);
  const vRef = useRef<HTMLDivElement | null>(null);
  const aRef = useRef<HTMLDivElement | null>(null);
  const springTRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<OverweightConfig>(INITIAL_OVERWEIGHT_CONFIG);
  const [telemetry, setTelemetry] = useState<OverweightTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<OverweightCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new OverweightScene(container, INITIAL_OVERWEIGHT_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: OverweightLabels) => {
        applyProjectedStyle(mgRef.current, labels.mg);
        applyProjectedStyle(fnRef.current, labels.fn);
        applyProjectedStyle(vRef.current, labels.v);
        applyProjectedStyle(aRef.current, labels.a);
        applyProjectedStyle(springTRef.current, labels.springT);
      },
      onMassChange: (massKg: number) => {
        setConfig((prev) => ({ ...prev, massKg }));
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

  const updateConfig = useCallback((patch: Partial<OverweightConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectScenario = useCallback((scenario: OverweightScenarioId) => {
    setConfig((prev) => ({ ...prev, scenario }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as OverweightCameraPresetId;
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

  const handleReset = useCallback(() => {
    setConfig(INITIAL_OVERWEIGHT_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.restart();
  }, []);

  const stateAccentClass =
    telemetry.stateLabel === '超重'
      ? 'text-rose-600'
      : telemetry.stateLabel === '失重'
        ? 'text-blue-600'
        : telemetry.stateLabel === '完全失重'
          ? 'text-amber-600'
          : 'text-emerald-600';

  const fnBadgeBg =
    telemetry.stateLabel === '超重'
      ? 'bg-rose-600/92'
      : telemetry.stateLabel === '失重'
        ? 'bg-blue-600/92'
        : 'bg-emerald-600/92';

  const signedA = telemetry.ay >= 0 ? `+${telemetry.ay.toFixed(2)}` : telemetry.ay.toFixed(2);
  const signedV = telemetry.vy >= 0 ? `+${telemetry.vy.toFixed(2)}` : telemetry.vy.toFixed(2);
  const formulaSign = telemetry.ay >= 0 ? '+' : '-';
  const absA = Math.abs(telemetry.ay).toFixed(2);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked 60fps DOM Vector Labels (Tailwind opacity-0 avoids inline override) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={mgRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {telemetry.mg.toFixed(1)} N
        </div>

        <div
          ref={fnRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0 ${fnBadgeBg}`}
        >
          FN {telemetry.Fn.toFixed(1)} N
        </div>

        <div
          ref={vRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {signedV} m/s
        </div>

        <div
          ref={aRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            telemetry.ay >= 0 ? 'bg-rose-600/90' : 'bg-blue-600/90'
          }`}
        >
          a {signedA} m/s²
        </div>

        <div
          ref={springTRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          弹簧示数 {telemetry.springTensionN.toFixed(2)} N
        </div>
      </div>

      {/* Top-Right Floating Liquid-Glass Capsules & Popovers */}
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

        {/* Data Popover */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[348px] sm:w-[336px] rounded-[26px] p-5 text-slate-900">
            <div className="mb-3.5 flex items-center justify-between">
              <div>
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                  实时受力与视重
                </div>
                <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                  {telemetry.phaseLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭数据面板"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Primary Focus: Apparent Weight FN vs True Weight mg */}
            <div className="rounded-[20px] bg-white/75 p-4 ring-1 ring-white/90">
              <div className="flex items-baseline justify-between">
                <span className="text-[11.5px] font-medium text-slate-500">台秤视重 FN</span>
                <span className={`text-[12.5px] font-semibold ${stateAccentClass}`}>
                  {telemetry.stateLabel}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className={`text-[32px] font-bold tracking-tight tabular-nums ${stateAccentClass}`}>
                  {telemetry.Fn.toFixed(1)}
                </span>
                <span className="text-[13px] font-semibold text-slate-500">N</span>
                <span className="ml-auto text-[12px] font-medium text-slate-500 tabular-nums">
                  折合 {telemetry.apparentMassKg.toFixed(2)} kg
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-900/[0.07] pt-2.5 text-[12px]">
                <span className="text-slate-500">物体实重 mg</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.mg.toFixed(1)} N（{config.massKg.toFixed(1)} kg）
                </span>
              </div>
            </div>

            {/* Kinematics & Secondary Metrics */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-[16px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/85">
                <div className="text-[11px] font-medium text-slate-500">加速度 ay</div>
                <div className="mt-0.5 text-[16px] font-bold text-slate-900 tabular-nums">
                  {signedA} <span className="text-[11px] font-medium text-slate-500">m/s²</span>
                </div>
              </div>
              <div className="rounded-[16px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/85">
                <div className="text-[11px] font-medium text-slate-500">速度 vy</div>
                <div className="mt-0.5 text-[16px] font-bold text-slate-900 tabular-nums">
                  {signedV} <span className="text-[11px] font-medium text-slate-500">m/s</span>
                </div>
              </div>
            </div>

            {/* Formula Breakdown */}
            <div className="mt-3 rounded-[16px] bg-slate-900/[0.04] px-3.5 py-2.5 text-[12px] text-slate-700 tabular-nums">
              <div className="font-semibold text-slate-800">FN = m(g + ay)</div>
              <div className="mt-1 text-slate-600">
                FN = {config.massKg.toFixed(1)} × ({GRAVITY_G.toFixed(1)} {formulaSign} {absA}) ={' '}
                <span className="font-semibold text-slate-900">{telemetry.Fn.toFixed(1)} N</span>
              </div>
            </div>
          </div>
        )}

        {/* Params Popover */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[348px] sm:w-[336px] rounded-[26px] p-5 text-slate-900">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                实验情景与参数
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭参数面板"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scenario Presets */}
            <div className="mb-4">
              <div className="mb-2 text-[11.5px] font-medium text-slate-500">运动情景</div>
              <div className="grid grid-cols-2 gap-1.5">
                {SCENARIO_OPTIONS.map((opt) => {
                  const active = config.scenario === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectScenario(opt.id)}
                      className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.06] hover:bg-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              {/* Object Mass m */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-slate-700">物体质量 m</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.massKg.toFixed(1)} kg
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={MIN_MASS_KG}
                  max={MAX_MASS_KG}
                  step={0.5}
                  value={config.massKg}
                  onChange={(e) => updateConfig({ massKg: parseFloat(e.target.value) })}
                />
              </div>

              {/* Acceleration Magnitude aMag (for elevator-up / elevator-down) */}
              {(config.scenario === 'elevator-up' || config.scenario === 'elevator-down') && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">加减速大小 a</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.aMag.toFixed(1)} m/s²
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MIN_AMAG}
                    max={MAX_AMAG}
                    step={0.1}
                    value={config.aMag}
                    onChange={(e) => updateConfig({ aMag: parseFloat(e.target.value) })}
                  />
                </div>
              )}

              {/* Direct Acceleration slider (for manual mode) */}
              {config.scenario === 'manual' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">竖直加速度 ay</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.manualA >= 0
                        ? `+${config.manualA.toFixed(1)}`
                        : config.manualA.toFixed(1)}{' '}
                      m/s²
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MIN_MANUAL_A}
                    max={MAX_MANUAL_A}
                    step={0.1}
                    value={config.manualA}
                    onChange={(e) => updateConfig({ manualA: parseFloat(e.target.value) })}
                  />
                  <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                    <button
                      type="button"
                      onClick={() => updateConfig({ manualA: -9.8 })}
                      className="rounded-md bg-slate-900/[0.05] px-2 py-0.5 hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      -9.8 完全失重
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConfig({ manualA: 0 })}
                      className="rounded-md bg-slate-900/[0.05] px-2 py-0.5 hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      0 平衡
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConfig({ manualA: 4.0 })}
                      className="rounded-md bg-slate-900/[0.05] px-2 py-0.5 hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      +4.0 超重
                    </button>
                  </div>
                </div>
              )}

              {/* Force Vectors Toggle */}
              <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                <span className="text-[12px] font-medium text-slate-700">显示受力与运动矢量</span>
                <button
                  type="button"
                  onClick={() => updateConfig({ showVectors: !config.showVectors })}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                    config.showVectors
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.06] text-slate-600'
                  }`}
                >
                  {config.showVectors ? '已开启' : '已隐藏'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="overweight-weightless"
            moduleTitle="超重与失重"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Camera Presets + Timeline Bar */}
      <BottomStageBar
        presets={OVERWEIGHT_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.time}
            duration={telemetry.duration}
            playing={telemetry.playing}
            speed={telemetry.speed}
            speeds={[0.25, 0.5, 1]}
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
