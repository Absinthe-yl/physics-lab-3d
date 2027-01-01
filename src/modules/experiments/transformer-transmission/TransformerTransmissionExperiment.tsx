import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { TransformerTransmissionSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import {
  evaluateTransformer,
  formatPower,
  formatVoltage,
} from './physics';
import {
  TransformerLabels,
  TransformerTransmissionScene,
} from './TransformerTransmissionScene';
import {
  INITIAL_TRANSFORMER_CONFIG,
  TRANSFORMER_CAMERA_PRESETS,
  TransformerCameraPresetId,
  TransformerConfig,
  TransformerMode,
  TransformerTelemetry,
} from './types';

const INITIAL_TELEMETRY = evaluateTransformer(INITIAL_TRANSFORMER_CONFIG);

const VOLTAGE_PRESETS: {
  id: string;
  label: string;
  patch: Partial<TransformerConfig>;
}[] = [
  {
    id: 'direct',
    label: '直输 220 V',
    patch: { stepUpRatio: 1, stepDownRatio: 1 },
  },
  {
    id: 'mid',
    label: '中压 1.1 kV',
    patch: { stepUpRatio: 5, stepDownRatio: 5 },
  },
  {
    id: 'high',
    label: '高压 2.2 kV',
    patch: { stepUpRatio: 10, stepDownRatio: 10 },
  },
];

interface TransformerTransmissionExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const TransformerTransmissionExperiment: React.FC<
  TransformerTransmissionExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TransformerTransmissionScene | null>(null);

  // 60fps imperative DOM pill refs (Tailwind opacity-0 avoids inline style conflict)
  const plantPillRef = useRef<HTMLDivElement | null>(null);
  const stepUpPillRef = useRef<HTMLDivElement | null>(null);
  const linePillRef = useRef<HTMLDivElement | null>(null);
  const stepDownPillRef = useRef<HTMLDivElement | null>(null);
  const userLoadPillRef = useRef<HTMLDivElement | null>(null);
  const transRheoPillRef = useRef<HTMLDivElement | null>(null);

  const singlePrimaryPillRef = useRef<HTMLDivElement | null>(null);
  const singleCorePillRef = useRef<HTMLDivElement | null>(null);
  const singleSecondaryPillRef = useRef<HTMLDivElement | null>(null);
  const singleRheoPillRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<TransformerConfig>(INITIAL_TRANSFORMER_CONFIG);
  const [telemetry, setTelemetry] = useState<TransformerTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<TransformerCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>(
    'none'
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new TransformerTransmissionScene(container, INITIAL_TRANSFORMER_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: TransformerLabels) => {
        applyProjectedStyle(plantPillRef.current, labels.plant);
        applyProjectedStyle(stepUpPillRef.current, labels.stepUp);
        applyProjectedStyle(linePillRef.current, labels.line);
        applyProjectedStyle(stepDownPillRef.current, labels.stepDown);
        applyProjectedStyle(userLoadPillRef.current, labels.userLoad);
        applyProjectedStyle(transRheoPillRef.current, labels.transRheostat);
        applyProjectedStyle(singlePrimaryPillRef.current, labels.singlePrimary);
        applyProjectedStyle(singleCorePillRef.current, labels.singleCore);
        applyProjectedStyle(singleSecondaryPillRef.current, labels.singleSecondary);
        applyProjectedStyle(singleRheoPillRef.current, labels.singleRheostat);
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

  const handlePatchConfig = useCallback((patch: Partial<TransformerConfig>) => {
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as TransformerCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_TRANSFORMER_CONFIG);
    setPlaying(true);
    setSpeed(1);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(true);
    sceneRef.current?.setSpeed(1);
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const isTrans = telemetry.mode === 'transmission';
  const highLoss = isTrans && telemetry.lossHeatFactor > 0.45;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Floating Labels (focusMode hides ONLY these) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        {/* Transmission Mode Labels */}
        <div
          ref={plantPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {isTrans
            ? `U₁ ${formatVoltage(telemetry.u1V)}  P₁ ${formatPower(telemetry.p1W)}`
            : ''}
        </div>

        <div
          ref={stepUpPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          {isTrans
            ? `升压 1:${config.stepUpRatio}  U₂ ${formatVoltage(telemetry.u2V)}`
            : ''}
        </div>

        <div
          ref={linePillRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            highLoss
              ? 'bg-rose-600/90 text-white'
              : 'liquid-glass text-amber-800'
          }`}
        >
          {isTrans
            ? `I线 ${telemetry.iLineA.toFixed(2)} A  P损 ${formatPower(telemetry.pLossW)}`
            : ''}
        </div>

        <div
          ref={stepDownPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          {isTrans
            ? `降压 ${config.stepDownRatio}:1  U₃ ${formatVoltage(telemetry.u3V)}`
            : ''}
        </div>

        <div
          ref={userLoadPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          {isTrans
            ? `U₄ ${formatVoltage(telemetry.u4V)}  效率 ${telemetry.efficiencyPct.toFixed(1)}%`
            : ''}
        </div>

        <div
          ref={transRheoPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          R滑 {config.loadRheostatOhm} Ω
        </div>

        {/* Single Transformer Mode Labels */}
        <div
          ref={singlePrimaryPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          {!isTrans
            ? `原线圈 U₁ ${telemetry.u1V.toFixed(0)} V  I₁ ${telemetry.i1A.toFixed(2)} A`
            : ''}
        </div>

        <div
          ref={singleCorePillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {`匝数比 n₁:n₂ = ${config.singleN1}:${config.singleN2}`}
        </div>

        <div
          ref={singleSecondaryPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          {!isTrans
            ? `副线圈 U₂ ${telemetry.u2V.toFixed(1)} V  I₂ ${telemetry.i2A.toFixed(2)} A`
            : ''}
        </div>

        <div
          ref={singleRheoPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          R滑 {config.singleRheostatOhm} Ω
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Mode Switcher Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'transmission' as TransformerMode, label: '远距离输电' },
                { id: 'single' as TransformerMode, label: '单变压器动态' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handlePatchConfig({ mode: m.id })}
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

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="transformer-transmission"
              moduleTitle="理想变压器与远距离输电"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Analysis Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[376px] sm:w-[366px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                    {isTrans ? '远距离输电数据' : '单变压器动态读数'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {isTrans ? 'P损 = I线² R线  ΔU = I线 R线' : 'U₁ / U₂ = n₁ / n₂  P₁ = P₂'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {isTrans ? (
                <>
                  {/* Hero Metrics */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
                      <div className="text-[11px] font-semibold text-emerald-700">
                        传输效率 η
                      </div>
                      <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.efficiencyPct.toFixed(1)}
                        <span className="ml-0.5 text-[12px] font-medium text-slate-500">%</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        P用 {formatPower(telemetry.pUserW)}
                      </div>
                    </div>

                    <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
                      <div
                        className={`text-[11px] font-semibold ${
                          highLoss ? 'text-rose-600' : 'text-amber-700'
                        }`}
                      >
                        线路损耗 P损
                      </div>
                      <div
                        className={`mt-1 text-[22px] font-bold tracking-tight tabular-nums ${
                          highLoss ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {formatPower(telemetry.pLossW)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        ΔU = {formatVoltage(telemetry.deltaUV)}
                      </div>
                    </div>
                  </div>

                  {/* Power Split Bar */}
                  <div className="mt-2.5 rounded-[16px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/80">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600 tabular-nums">
                      <span>总输出 P₁ {formatPower(telemetry.p1W)}</span>
                      <span>I线 {telemetry.iLineA.toFixed(2)} A</span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="bg-emerald-500 transition-all duration-200"
                        style={{ width: `${Math.max(2, telemetry.efficiencyPct)}%` }}
                      />
                      <div
                        className="bg-rose-500 transition-all duration-200"
                        style={{ width: `${Math.max(0, 100 - telemetry.efficiencyPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Voltage Cascade Grid */}
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-[18px] bg-white/65 p-2.5 text-center ring-1 ring-white/80">
                    <div>
                      <div className="text-[10.5px] font-medium text-slate-500">U₁</div>
                      <div className="mt-0.5 text-[12px] font-bold text-slate-900 tabular-nums">
                        {formatVoltage(telemetry.u1V)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] font-medium text-sky-700">U₂</div>
                      <div className="mt-0.5 text-[12px] font-bold text-sky-800 tabular-nums">
                        {formatVoltage(telemetry.u2V)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] font-medium text-emerald-700">U₃</div>
                      <div className="mt-0.5 text-[12px] font-bold text-emerald-800 tabular-nums">
                        {formatVoltage(telemetry.u3V)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] font-medium text-amber-700">U₄</div>
                      <div className="mt-0.5 text-[12px] font-bold text-amber-800 tabular-nums">
                        {formatVoltage(telemetry.u4V)}
                      </div>
                    </div>
                  </div>

                  {/* Quick Voltage Level Comparison Presets */}
                  <div className="mt-3">
                    <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                      升压对比方案
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VOLTAGE_PRESETS.map((p) => {
                        const active =
                          config.stepUpRatio === p.patch.stepUpRatio &&
                          config.stepDownRatio === p.patch.stepDownRatio;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handlePatchConfig(p.patch)}
                            className={`rounded-xl px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'bg-white/75 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Single Transformer Hero Readouts */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
                      <div className="text-[11px] font-semibold text-amber-700">
                        副线圈电压 U₂
                      </div>
                      <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.u2V.toFixed(1)}
                        <span className="ml-1 text-[12px] font-medium text-slate-500">V</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        I₂ = {telemetry.i2A.toFixed(2)} A
                      </div>
                    </div>

                    <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
                      <div className="text-[11px] font-semibold text-sky-700">
                        原线圈电流 I₁
                      </div>
                      <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.i1A.toFixed(2)}
                        <span className="ml-1 text-[12px] font-medium text-slate-500">A</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        U₁ = {telemetry.u1V.toFixed(0)} V
                      </div>
                    </div>
                  </div>

                  {/* Power & Load Summary */}
                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-[18px] bg-white/65 p-3 text-center ring-1 ring-white/80">
                    <div>
                      <div className="text-[10.5px] font-medium text-slate-500">输入功率 P₁</div>
                      <div className="mt-0.5 text-[13px] font-bold text-sky-800 tabular-nums">
                        {formatPower(telemetry.p1W)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] font-medium text-slate-500">输出功率 P₂</div>
                      <div className="mt-0.5 text-[13px] font-bold text-amber-800 tabular-nums">
                        {formatPower(telemetry.p2W)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] font-medium text-slate-500">副边等效 R总</div>
                      <div className="mt-0.5 text-[13px] font-bold text-slate-900 tabular-nums">
                        {telemetry.rTotalOhm.toFixed(1)} Ω
                      </div>
                    </div>
                  </div>

                  {/* Causal Chain Strip */}
                  <div className="mt-2.5 space-y-1.5 rounded-[16px] bg-white/60 px-3.5 py-2.5 text-[11.5px] text-slate-700 ring-1 ring-white/80">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-500">电压决定</span>
                      <span className="font-semibold text-slate-800">U₁ 与 n₁:n₂ → U₂</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-500">功率决定</span>
                      <span className="font-semibold text-slate-800">P₂ 决定 P₁（负载定输入）</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-500">电流决定</span>
                      <span className="font-semibold text-slate-800">I₂ 决定 I₁（随负载同增减）</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Params Control Sheet */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[344px] sm:w-[328px] max-h-[calc(100dvh-116px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  {config.mode === 'transmission' ? '输电参数' : '变压器参数'}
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

              {config.mode === 'transmission' ? (
                <div className="space-y-3.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">发电站电压 U₁</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.sourceVoltageV} V
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={110}
                      max={440}
                      step={10}
                      value={config.sourceVoltageV}
                      onChange={(e) =>
                        handlePatchConfig({ sourceVoltageV: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">升压匝数比 n₂ : n₁</span>
                      <span className="font-semibold text-sky-700 tabular-nums">
                        {config.stepUpRatio} : 1
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1}
                      max={10}
                      step={1}
                      value={config.stepUpRatio}
                      onChange={(e) =>
                        handlePatchConfig({ stepUpRatio: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">输电线电阻 R线</span>
                      <span className="font-semibold text-rose-600 tabular-nums">
                        {config.lineResistanceOhm} Ω
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={4}
                      max={50}
                      step={2}
                      value={config.lineResistanceOhm}
                      onChange={(e) =>
                        handlePatchConfig({ lineResistanceOhm: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">降压匝数比 n₃ : n₄</span>
                      <span className="font-semibold text-emerald-700 tabular-nums">
                        {config.stepDownRatio} : 1
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1}
                      max={10}
                      step={1}
                      value={config.stepDownRatio}
                      onChange={(e) =>
                        handlePatchConfig({ stepDownRatio: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">负载滑变 R滑</span>
                      <span className="font-semibold text-sky-700 tabular-nums">
                        {config.loadRheostatOhm} Ω
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={10}
                      max={100}
                      step={1}
                      value={config.loadRheostatOhm}
                      onChange={(e) =>
                        handlePatchConfig({ loadRheostatOhm: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">交流电源电压 U₁</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.singleSourceV} V
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={60}
                      max={360}
                      step={10}
                      value={config.singleSourceV}
                      onChange={(e) =>
                        handlePatchConfig({ singleSourceV: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">原线圈匝数 n₁</span>
                      <span className="font-semibold text-sky-700 tabular-nums">
                        {config.singleN1} 匝
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={100}
                      max={800}
                      step={50}
                      value={config.singleN1}
                      onChange={(e) =>
                        handlePatchConfig({ singleN1: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">副线圈匝数 n₂</span>
                      <span className="font-semibold text-amber-700 tabular-nums">
                        {config.singleN2} 匝
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={100}
                      max={800}
                      step={50}
                      value={config.singleN2}
                      onChange={(e) =>
                        handlePatchConfig({ singleN2: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">负载滑变 R滑</span>
                      <span className="font-semibold text-sky-700 tabular-nums">
                        {config.singleRheostatOhm} Ω
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={10}
                      max={100}
                      step={1}
                      value={config.singleRheostatOhm}
                      onChange={(e) =>
                        handlePatchConfig({ singleRheostatOhm: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="mt-3.5 flex items-center justify-between border-t border-slate-900/[0.08] pt-3 text-[12px]">
                <span className="font-medium text-slate-700">动态电流光点</span>
                <button
                  type="button"
                  onClick={() =>
                    handlePatchConfig({ showCurrentDots: !config.showCurrentDots })
                  }
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                    config.showCurrentDots
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.06] text-slate-600'
                  }`}
                >
                  {config.showCurrentDots ? '显示中' : '已隐藏'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Animation Speed Control */}
      <BottomStageBar
        presets={TRANSFORMER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex items-center gap-2 rounded-full px-2.5 py-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? '暂停电流动画' : '播放电流动画'}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white transition active:scale-95 cursor-pointer"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
            </button>
            <SegmentedControl
              size="sm"
              value={speed}
              onChange={handleSpeedChange}
              options={[
                { value: 0.5, label: '0.5×' },
                { value: 1, label: '1×' },
                { value: 1.5, label: '1.5×' },
              ]}
            />
          </div>
        }
      />

      {/* Top-Left Live Power Transmission Schematic */}
      <CircuitSchematicCard
        title="远距离输电原理图"
        subtitle={`升压 1:${config.stepUpRatio}  降压 ${config.stepDownRatio}:1`}
      >
        <TransformerTransmissionSchematic
          stepUpRatio={config.stepUpRatio}
          stepDownRatio={config.stepDownRatio}
        />
      </CircuitSchematicCard>
    </div>
  );
};
