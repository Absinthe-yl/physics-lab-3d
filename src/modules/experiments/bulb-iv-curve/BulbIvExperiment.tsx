import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { BulbIvSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { BulbIvLabels, BulbIvScene } from './BulbIvScene';
import { DataSheet } from './components/DataSheet';
import { MiniIvChart } from './components/MiniIvChart';
import { ParamsSheet } from './components/ParamsSheet';
import { solveBulbIvCircuit } from './physics';
import {
  BULB_CAMERA_PRESETS,
  BulbCameraPresetId,
  BulbIvConfig,
  BulbIvTelemetry,
  BulbWiringMode,
  INITIAL_BULB_IV_CONFIG,
  IvDataPoint,
} from './types';

const INITIAL_TELEMETRY = solveBulbIvCircuit(INITIAL_BULB_IV_CONFIG);
const SWEEP_DURATION_MS = 4200;
const SWEEP_SAMPLE_STEPS = 10;

interface BulbIvExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BulbIvExperiment: React.FC<BulbIvExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BulbIvScene | null>(null);

  // 60fps imperative DOM pill refs
  const batteryLabelRef = useRef<HTMLDivElement | null>(null);
  const ammeterLabelRef = useRef<HTMLDivElement | null>(null);
  const voltmeterLabelRef = useRef<HTMLDivElement | null>(null);
  const bulbLabelRef = useRef<HTMLDivElement | null>(null);
  const wiperLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BulbIvConfig>(INITIAL_BULB_IV_CONFIG);
  const [telemetry, setTelemetry] = useState<BulbIvTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<BulbCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');
  const [recordedPoints, setRecordedPoints] = useState<IvDataPoint[]>([]);
  const [isSweeping, setIsSweeping] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;

  const sweepRafRef = useRef<number>(0);

  const stopSweep = useCallback(() => {
    if (sweepRafRef.current) {
      cancelAnimationFrame(sweepRafRef.current);
      sweepRafRef.current = 0;
    }
    setIsSweeping(false);
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BulbIvScene(container, INITIAL_BULB_IV_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onWiperChange: (wiperPos) => {
        if (sweepRafRef.current) {
          cancelAnimationFrame(sweepRafRef.current);
          sweepRafRef.current = 0;
          setIsSweeping(false);
        }
        setConfig((prev) =>
          Math.abs(prev.wiperPos - wiperPos) > 0.001
            ? { ...prev, wiperPos }
            : prev
        );
      },
      onLabels: (labels: BulbIvLabels) => {
        applyProjectedStyle(batteryLabelRef.current, labels.batteryLabel);
        applyProjectedStyle(ammeterLabelRef.current, labels.ammeterLabel);
        applyProjectedStyle(voltmeterLabelRef.current, labels.voltmeterLabel);
        applyProjectedStyle(bulbLabelRef.current, labels.bulbLabel);
        applyProjectedStyle(wiperLabelRef.current, labels.wiperLabel);
      },
    });

    sceneRef.current = scene;
    return () => {
      if (sweepRafRef.current) {
        cancelAnimationFrame(sweepRafRef.current);
        sweepRafRef.current = 0;
      }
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

  const handlePatchConfig = useCallback(
    (patch: Partial<BulbIvConfig>) => {
      if (patch.wiperPos !== undefined || patch.wiringMode !== undefined) {
        stopSweep();
      }
      if (patch.wiringMode !== undefined || patch.rColdOhm !== undefined) {
        setRecordedPoints([]);
      }
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    [stopSweep]
  );

  const handleToggleSweep = useCallback(() => {
    if (isSweeping) {
      stopSweep();
      return;
    }

    setRecordedPoints([]);
    setIsSweeping(true);
    const startTime = performance.now();
    let lastRecordedStep = -1;

    const recordAt = (sVal: number) => {
      const solved = solveBulbIvCircuit({ ...configRef.current, wiperPos: sVal });
      setRecordedPoints((prev) => [
        ...prev,
        {
          uV: solved.voltageV,
          iA: solved.currentA,
          rOhm: solved.resistanceOhm,
        },
      ]);
    };

    const tick = (now: number) => {
      const frac = Math.min(1, (now - startTime) / SWEEP_DURATION_MS);
      const sVal = Number(frac.toFixed(3));
      setConfig((prev) => ({ ...prev, wiperPos: sVal }));

      const stepIdx = Math.floor(frac * SWEEP_SAMPLE_STEPS + 1e-6);
      if (stepIdx > lastRecordedStep) {
        lastRecordedStep = stepIdx;
        recordAt(sVal);
      }

      if (frac < 1) {
        sweepRafRef.current = requestAnimationFrame(tick);
      } else {
        sweepRafRef.current = 0;
        setIsSweeping(false);
      }
    };

    sweepRafRef.current = requestAnimationFrame(tick);
  }, [isSweeping, stopSweep]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BulbCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    stopSweep();
    setRecordedPoints([]);
    setConfig(INITIAL_BULB_IV_CONFIG);
    setActivePreset('front');
    sceneRef.current?.resetInstrumentPositions();
    sceneRef.current?.setCameraPreset('front');
  }, [stopSweep]);

  const bottomCenterDock = (
    <div className="liquid-glass flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 sm:gap-3 rounded-full px-3 sm:px-4 py-1.5 text-[12px]">
      {/* 分压接法 / 限流接法 toggle */}
      <div className="flex items-center gap-0.5 rounded-full bg-slate-900/[0.06] p-0.5">
        {(
          [
            { id: 'divider' as BulbWiringMode, label: '分压接法' },
            { id: 'limiter' as BulbWiringMode, label: '限流接法' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => handlePatchConfig({ wiringMode: m.id })}
            className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
              config.wiringMode === m.id
                ? 'liquid-glass-active font-semibold text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Wiper P slider */}
      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap text-[11.5px] font-semibold text-slate-700">
          滑片 P
        </span>
        <input
          type="range"
          aria-label="滑动变阻器滑片位置"
          className="ios-slider w-24 sm:w-28"
          min={0}
          max={1}
          step={0.005}
          value={config.wiperPos}
          onChange={(e) =>
            handlePatchConfig({ wiperPos: parseFloat(e.target.value) })
          }
        />
        <span className="w-11 text-right text-[11.5px] font-semibold text-blue-700 tabular-nums">
          {telemetry.voltageV.toFixed(2)}V
        </span>
      </div>

      {/* Auto voltage sweep & point plotting button */}
      <button
        type="button"
        onClick={handleToggleSweep}
        className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition active:scale-95 cursor-pointer ${
          isSweeping
            ? 'bg-rose-600 text-white shadow-sm'
            : 'bg-slate-900 text-white hover:bg-slate-800'
        }`}
      >
        {isSweeping ? (
          <>
            <Square className="h-3 w-3 fill-current" />
            停止描点
          </>
        ) : (
          <>
            <Play className="h-3 w-3 fill-current" />
            自动扫压描点
          </>
        )}
      </button>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Labels (hidden ONLY when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={batteryLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          电源 {config.emfV.toFixed(1)} V
        </div>

        <div
          ref={ammeterLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          电流表 {telemetry.currentA.toFixed(3)} A
        </div>

        <div
          ref={voltmeterLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          电压表 {telemetry.voltageV.toFixed(2)} V
        </div>

        <div
          ref={bulbLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          小电珠 {telemetry.resistanceOhm.toFixed(1)} Ω
        </div>

        <div
          ref={wiperLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 tabular-nums opacity-0"
        >
          滑片 P {Math.round(config.wiperPos * 100)}%
        </div>
      </div>

      {/* Left Column: Collapsible Textbook Circuit Schematic + Always-Visible Desktop I - U Curve */}
      <div
        className="pointer-events-none fixed left-3 sm:left-6 top-[58px] sm:top-[68px] z-20 flex flex-col items-start gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <CircuitSchematicCard
          inline
          title="电路原理图"
          subtitle={
            config.wiringMode === 'divider'
              ? '分压接法 电流表外接'
              : '限流接法 电流表外接'
          }
        >
          <BulbIvSchematic
            wiringMode={config.wiringMode}
            wiperPos={config.wiperPos}
            bulbGlow={telemetry.glowRatio}
          />
        </CircuitSchematicCard>

        <MiniIvChart
          inline
          config={config}
          telemetry={telemetry}
          recordedPoints={recordedPoints}
        />
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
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

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="bulb-iv-curve"
              moduleTitle="描绘小电珠的伏安特性曲线"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <DataSheet
              config={config}
              telemetry={telemetry}
              recordedPoints={recordedPoints}
              onClearPoints={() => setRecordedPoints([])}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              telemetry={telemetry}
              onChange={handlePatchConfig}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets, Divider/Limiter & Sweep Dock, Focus Mode Toggle */}
      <BottomStageBar
        presets={BULB_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={bottomCenterDock}
      />
    </div>
  );
};
