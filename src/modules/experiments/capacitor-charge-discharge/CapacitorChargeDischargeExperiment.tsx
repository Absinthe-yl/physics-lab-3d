import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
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
import { CapacitorChargeDischargeSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import {
  CapacitorChargeDischargeScene,
  CapacitorLabels,
} from './CapacitorChargeDischargeScene';
import { CapacitorSimulation } from './physics';
import {
  CAPACITOR_CAMERA_PRESETS,
  CapacitorCameraPresetId,
  CapacitorConfig,
  CapacitorTelemetry,
  INITIAL_CAPACITOR_CONFIG,
  SwitchPosition,
  WaveformSample,
} from './types';

const INITIAL_TELEMETRY = new CapacitorSimulation(INITIAL_CAPACITOR_CONFIG).getTelemetry(
  INITIAL_CAPACITOR_CONFIG
);

const RC_PRESETS: {
  id: string;
  label: string;
  patch: Partial<CapacitorConfig>;
}[] = [
  {
    id: 'standard',
    label: '标准组',
    patch: { emfV: 6.0, resistanceKOhm: 1.0, capacitanceMF: 2.0, switchPos: 'charge' },
  },
  {
    id: 'slow',
    label: '大电阻慢充',
    patch: { emfV: 6.0, resistanceKOhm: 2.5, capacitanceMF: 2.0, switchPos: 'charge' },
  },
  {
    id: 'fast',
    label: '小电容快充',
    patch: { emfV: 6.0, resistanceKOhm: 1.0, capacitanceMF: 0.5, switchPos: 'charge' },
  },
];

function formatSignedMa(val: number): string {
  if (Math.abs(val) < 0.01) return '0.00';
  return val > 0 ? `+${val.toFixed(2)}` : `-${Math.abs(val).toFixed(2)}`;
}

function buildPositiveAndNegativeAreaPaths(
  samples: WaveformSample[],
  xOf: (t: number) => number,
  yOf: (iMa: number) => number,
  zeroY: number
): { linePath: string; posAreaPath: string; negAreaPath: string } {
  if (samples.length < 2) {
    return { linePath: '', posAreaPath: '', negAreaPath: '' };
  }

  const lineParts: string[] = [];
  const posParts: string[] = [];
  const negParts: string[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const x = xOf(s.t).toFixed(1);
    const y = yOf(s.iMa).toFixed(1);
    lineParts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);

    if (i > 0) {
      const prev = samples[i - 1];
      const x0 = xOf(prev.t).toFixed(1);
      const y0Pos = yOf(Math.max(0, prev.iMa)).toFixed(1);
      const y1Pos = yOf(Math.max(0, s.iMa)).toFixed(1);
      if (prev.iMa > 0.01 || s.iMa > 0.01) {
        posParts.push(
          `M${x0},${zeroY.toFixed(1)} L${x0},${y0Pos} L${x},${y1Pos} L${x},${zeroY.toFixed(1)} Z`
        );
      }

      const y0Neg = yOf(Math.min(0, prev.iMa)).toFixed(1);
      const y1Neg = yOf(Math.min(0, s.iMa)).toFixed(1);
      if (prev.iMa < -0.01 || s.iMa < -0.01) {
        negParts.push(
          `M${x0},${zeroY.toFixed(1)} L${x0},${y0Neg} L${x},${y1Neg} L${x},${zeroY.toFixed(1)} Z`
        );
      }
    }
  }

  return {
    linePath: lineParts.join(' '),
    posAreaPath: posParts.join(' '),
    negAreaPath: negParts.join(' '),
  };
}

interface CapacitorChargeDischargeExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const CapacitorChargeDischargeExperiment: React.FC<
  CapacitorChargeDischargeExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CapacitorChargeDischargeScene | null>(null);

  // 60fps imperative DOM pill refs
  const switchLabelRef = useRef<HTMLDivElement | null>(null);
  const ammeterLabelRef = useRef<HTMLDivElement | null>(null);
  const voltmeterLabelRef = useRef<HTMLDivElement | null>(null);
  const capacitorLabelRef = useRef<HTMLDivElement | null>(null);
  const resistorLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CapacitorConfig>(INITIAL_CAPACITOR_CONFIG);
  const [telemetry, setTelemetry] = useState<CapacitorTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [activePreset, setActivePreset] = useState<CapacitorCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CapacitorChargeDischargeScene(container, INITIAL_CAPACITOR_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onSwitchChange: (nextPos) => {
        setConfig((prev) => (prev.switchPos === nextPos ? prev : { ...prev, switchPos: nextPos }));
      },
      onLabels: (labels: CapacitorLabels) => {
        applyProjectedStyle(switchLabelRef.current, labels.switchLabel);
        applyProjectedStyle(ammeterLabelRef.current, labels.ammeterLabel);
        applyProjectedStyle(voltmeterLabelRef.current, labels.voltmeterLabel);
        applyProjectedStyle(capacitorLabelRef.current, labels.capacitorLabel);
        applyProjectedStyle(resistorLabelRef.current, labels.resistorLabel);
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

  const handlePatchConfig = useCallback((patch: Partial<CapacitorConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyPreset = useCallback((patch: Partial<CapacitorConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      sceneRef.current?.restartExperiment(next);
      return next;
    });
    setPlaying(true);
    sceneRef.current?.setPlaying(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleQuickFlipSwitch = useCallback(() => {
    setConfig((prev) => {
      const nextPos: SwitchPosition = prev.switchPos === 'charge' ? 'discharge' : 'charge';
      return { ...prev, switchPos: nextPos };
    });
    if (!playing) {
      setPlaying(true);
      sceneRef.current?.setPlaying(true);
    }
  }, [playing]);

  const handleClearWaveforms = useCallback(() => {
    sceneRef.current?.clearWaveforms();
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CapacitorCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CAPACITOR_CONFIG);
    setPlaying(true);
    setActivePreset('front');
    sceneRef.current?.setPlaying(true);
    sceneRef.current?.resetInstrumentPositions();
    sceneRef.current?.restartExperiment(INITIAL_CAPACITOR_CONFIG);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Precompute SVG geometry for I-t and U-t waveform charts
  const charts = useMemo(() => {
    const svgW = 326;
    const iSvgH = 148;
    const uSvgH = 112;
    const padL = 34;
    const padR = 12;
    const padT = 14;
    const padB = 20;
    const plotW = svgW - padL - padR;
    const iPlotH = iSvgH - padT - padB;
    const uPlotH = uSvgH - padT - padB;

    const spanT = Math.max(0.1, telemetry.windowEndS - telemetry.windowStartS);
    const xOf = (t: number) =>
      padL + ((t - telemetry.windowStartS) / spanT) * plotW;

    const maxI = Math.max(telemetry.ammeterMaxMa, Math.ceil(telemetry.iMaxMa * 1.15));
    const zeroY = padT + iPlotH * 0.5;
    const yOfI = (val: number) => zeroY - (val / maxI) * (iPlotH * 0.45);

    const maxU = Math.max(telemetry.voltmeterMaxV, Math.ceil(config.emfV * 1.1));
    const yOfU = (val: number) => padT + uPlotH - (val / maxU) * (uPlotH * 0.9);

    const visibleSamples = telemetry.samples.filter(
      (s) => s.t >= telemetry.windowStartS - 0.05
    );

    const { linePath: iLinePath, posAreaPath, negAreaPath } =
      buildPositiveAndNegativeAreaPaths(visibleSamples, xOf, yOfI, zeroY);

    const uLinePath = visibleSamples
      .map(
        (s, idx) =>
          `${idx === 0 ? 'M' : 'L'}${xOf(s.t).toFixed(1)},${yOfU(s.uC).toFixed(1)}`
      )
      .join(' ');

    const cursorX = xOf(telemetry.timeS);
    const iDotY = yOfI(telemetry.iMa);
    const uDotY = yOfU(telemetry.uC);
    const emfY = yOfU(config.emfV);

    return {
      svgW,
      iSvgH,
      uSvgH,
      padL,
      padR,
      padT,
      padB,
      plotW,
      iPlotH,
      uPlotH,
      maxI,
      maxU,
      zeroY,
      iLinePath,
      posAreaPath,
      negAreaPath,
      uLinePath,
      cursorX,
      iDotY,
      uDotY,
      emfY,
    };
  }, [telemetry, config.emfV]);

  const isDischargingCurrent = telemetry.iMa < -0.02;
  const isChargingCurrent = telemetry.iMa > 0.02;

  const switchPillText =
    config.switchPos === 'charge'
      ? '开关 S 触点 1 充电'
      : config.switchPos === 'discharge'
        ? '开关 S 触点 2 放电'
        : '开关 S 中间断开';

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Liquid Glass Labels (hidden in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={switchLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            config.switchPos === 'charge'
              ? 'text-blue-700'
              : config.switchPos === 'discharge'
                ? 'text-rose-700'
                : 'text-slate-600'
          }`}
        >
          {switchPillText}
        </div>

        <div
          ref={ammeterLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            isDischargingCurrent
              ? 'bg-rose-600/90 text-white'
              : 'liquid-glass text-blue-700'
          }`}
        >
          {isDischargingCurrent
            ? `电流 A 反向 ${formatSignedMa(telemetry.iMa)} mA`
            : `电流 A ${formatSignedMa(telemetry.iMa)} mA`}
        </div>

        <div
          ref={voltmeterLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          电压 V {telemetry.uC.toFixed(2)} V
        </div>

        <div
          ref={capacitorLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          电容 C 电量 {telemetry.qMc.toFixed(2)} mC
        </div>

        <div
          ref={resistorLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          电阻 R {config.resistanceKOhm.toFixed(1)} kΩ
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* SPDT 3-Position Switch Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'charge' as SwitchPosition, label: '触点 1 充电' },
                { id: 'off' as SwitchPosition, label: '断开' },
                { id: 'discharge' as SwitchPosition, label: '触点 2 放电' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePatchConfig({ switchPos: opt.id })}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.switchPos === opt.id
                    ? opt.id === 'discharge'
                      ? 'bg-rose-600 text-white font-semibold shadow-xs'
                      : 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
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
              moduleId="capacitor-charge-discharge"
              moduleTitle="观察电容器的充放电"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data & Live I-t / U-t Waveform Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[388px] sm:w-[378px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                    充放电波形与面积求 Q
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                    时间常数 τ = RC = {telemetry.tauS.toFixed(2)} s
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

              {/* 2x2 Key Telemetry Cards */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[16px] bg-white/70 px-3 py-2.5 ring-1 ring-white/85">
                  <div
                    className={`text-[11px] font-semibold ${
                      isDischargingCurrent ? 'text-rose-600' : 'text-blue-700'
                    }`}
                  >
                    {isDischargingCurrent
                      ? '当前电流 I（反向）'
                      : isChargingCurrent
                        ? '当前电流 I（正向）'
                        : '当前电流 I'}
                  </div>
                  <div
                    className={`mt-0.5 text-[21px] font-bold tracking-tight tabular-nums ${
                      isDischargingCurrent ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {formatSignedMa(telemetry.iMa)}
                    <span className="ml-1 text-[11.5px] font-medium text-slate-500">mA</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    峰值 Imax = {telemetry.iMaxMa.toFixed(2)} mA
                  </div>
                </div>

                <div className="rounded-[16px] bg-white/70 px-3 py-2.5 ring-1 ring-white/85">
                  <div className="text-[11px] font-semibold text-blue-700">电容电压 Uc</div>
                  <div className="mt-0.5 text-[21px] font-bold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.uC.toFixed(2)}
                    <span className="ml-1 text-[11.5px] font-medium text-slate-500">V</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    电源 E = {config.emfV.toFixed(1)} V
                  </div>
                </div>

                <div className="rounded-[16px] bg-white/70 px-3 py-2.5 ring-1 ring-white/85">
                  <div className="text-[11px] font-semibold text-sky-800">极板电量 Q</div>
                  <div className="mt-0.5 text-[20px] font-bold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.qMc.toFixed(2)}
                    <span className="ml-1 text-[11.5px] font-medium text-slate-500">mC</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    充 {telemetry.chargeAreaMc.toFixed(2)} / 放 {telemetry.dischargeAreaMc.toFixed(2)} mC
                  </div>
                </div>

                <div className="rounded-[16px] bg-white/70 px-3 py-2.5 ring-1 ring-white/85">
                  <div className="text-[11px] font-semibold text-emerald-700">面积推算 C测</div>
                  <div className="mt-0.5 text-[20px] font-bold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.measuredCapMF !== null
                      ? telemetry.measuredCapMF.toFixed(2)
                      : '--'}
                    <span className="ml-1 text-[11.5px] font-medium text-slate-500">mF</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    C测 = Q / ΔU 标称 {config.capacitanceMF.toFixed(1)} mF
                  </div>
                </div>
              </div>

              {/* I-t Waveform Chart with Counting Grid & Positive/Negative Shaded Area */}
              <div className="mt-3 rounded-[18px] bg-white/74 p-3 ring-1 ring-white/85">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">
                    I - t 图像（阴影面积 = 电荷量 Q）
                  </span>
                  <div className="flex items-center gap-2 font-medium">
                    <span className="text-blue-600">正充</span>
                    <span className="text-rose-600">负放</span>
                  </div>
                </div>

                <svg
                  viewBox={`0 0 ${charts.svgW} ${charts.iSvgH}`}
                  className="h-auto w-full overflow-visible"
                  role="img"
                  aria-label="充放电电流随时间变化图像"
                >
                  <defs>
                    <pattern
                      id="rc-grid-pattern"
                      width="14"
                      height="14"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 14 0 L 0 0 0 14"
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth="0.65"
                      />
                    </pattern>
                    <pattern
                      id="rc-pos-area-pattern"
                      width="8"
                      height="8"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect width="8" height="8" fill="rgba(37, 99, 235, 0.16)" />
                      <path
                        d="M 8 0 L 0 0 0 8"
                        fill="none"
                        stroke="rgba(37, 99, 235, 0.34)"
                        strokeWidth="0.7"
                      />
                    </pattern>
                    <pattern
                      id="rc-neg-area-pattern"
                      width="8"
                      height="8"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect width="8" height="8" fill="rgba(244, 63, 94, 0.16)" />
                      <path
                        d="M 8 0 L 0 0 0 8"
                        fill="none"
                        stroke="rgba(244, 63, 94, 0.34)"
                        strokeWidth="0.7"
                      />
                    </pattern>
                  </defs>

                  {/* Background counting grid */}
                  <rect
                    x={charts.padL}
                    y={charts.padT}
                    width={charts.plotW}
                    height={charts.iPlotH}
                    fill="url(#rc-grid-pattern)"
                    rx={4}
                  />

                  {/* Zero horizontal axis */}
                  <line
                    x1={charts.padL}
                    y1={charts.zeroY}
                    x2={charts.svgW - charts.padR}
                    y2={charts.zeroY}
                    stroke="#64748b"
                    strokeWidth={1.1}
                  />

                  {/* Positive charging area fill & Negative discharging area fill */}
                  {charts.posAreaPath && (
                    <path d={charts.posAreaPath} fill="url(#rc-pos-area-pattern)" />
                  )}
                  {charts.negAreaPath && (
                    <path d={charts.negAreaPath} fill="url(#rc-neg-area-pattern)" />
                  )}

                  {/* Current curve */}
                  {charts.iLinePath && (
                    <path
                      d={charts.iLinePath}
                      fill="none"
                      stroke={isDischargingCurrent ? '#e11d48' : '#2563eb'}
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Live playhead dot */}
                  <circle
                    cx={charts.cursorX}
                    cy={charts.iDotY}
                    r={3.6}
                    fill={isDischargingCurrent ? '#e11d48' : '#2563eb'}
                    stroke="#ffffff"
                    strokeWidth={1.3}
                  />

                  {/* Axis labels */}
                  <text
                    x={charts.padL - 4}
                    y={charts.padT + 8}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    +{charts.maxI}
                  </text>
                  <text
                    x={charts.padL - 4}
                    y={charts.zeroY + 3}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    0
                  </text>
                  <text
                    x={charts.padL - 4}
                    y={charts.iSvgH - charts.padB - 2}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    -{charts.maxI}
                  </text>
                  <text x={charts.padL} y={charts.iSvgH - 4} fontSize={9} fill="#64748b">
                    {telemetry.windowStartS.toFixed(0)} s
                  </text>
                  <text
                    x={charts.svgW - charts.padR}
                    y={charts.iSvgH - 4}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    {telemetry.windowEndS.toFixed(0)} s
                  </text>
                </svg>
              </div>

              {/* U-t Voltage Waveform Chart */}
              <div className="mt-2.5 rounded-[18px] bg-white/74 p-3 ring-1 ring-white/85">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">U - t 电容电压图像</span>
                  <span className="font-medium text-slate-500 tabular-nums">
                    渐近线 E = {config.emfV.toFixed(1)} V
                  </span>
                </div>

                <svg
                  viewBox={`0 0 ${charts.svgW} ${charts.uSvgH}`}
                  className="h-auto w-full overflow-visible"
                  role="img"
                  aria-label="电容器两端电压随时间变化图像"
                >
                  {/* Base axis */}
                  <line
                    x1={charts.padL}
                    y1={charts.uSvgH - charts.padB}
                    x2={charts.svgW - charts.padR}
                    y2={charts.uSvgH - charts.padB}
                    stroke="#94a3b8"
                    strokeWidth={1}
                  />

                  {/* E asymptote dashed guide */}
                  <line
                    x1={charts.padL}
                    y1={charts.emfY}
                    x2={charts.svgW - charts.padR}
                    y2={charts.emfY}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />

                  {charts.uLinePath && (
                    <path
                      d={charts.uLinePath}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                  )}

                  <circle
                    cx={charts.cursorX}
                    cy={charts.uDotY}
                    r={3.5}
                    fill="#0284c7"
                    stroke="#ffffff"
                    strokeWidth={1.3}
                  />

                  <text
                    x={charts.padL - 4}
                    y={charts.emfY + 3}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    {config.emfV.toFixed(0)} V
                  </text>
                  <text
                    x={charts.padL - 4}
                    y={charts.uSvgH - charts.padB + 3}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    0
                  </text>
                  <text x={charts.padL} y={charts.uSvgH - 4} fontSize={9} fill="#64748b">
                    {telemetry.windowStartS.toFixed(0)} s
                  </text>
                  <text
                    x={charts.svgW - charts.padR}
                    y={charts.uSvgH - 4}
                    textAnchor="end"
                    fontSize={9}
                    fill="#64748b"
                  >
                    {telemetry.windowEndS.toFixed(0)} s
                  </text>
                </svg>
              </div>

              {/* Presets & Clear Waveforms */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-500">时间常数对比预设</div>
                <button
                  type="button"
                  onClick={handleClearWaveforms}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  清空波形
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {RC_PRESETS.map((p) => {
                  const active =
                    config.resistanceKOhm === p.patch.resistanceKOhm &&
                    config.capacitanceMF === p.patch.capacitanceMF;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPreset(p.patch)}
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
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[336px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  电路参数调节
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
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">电源电动势 E</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.emfV.toFixed(1)} V
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2.0}
                    max={12.0}
                    step={0.5}
                    value={config.emfV}
                    onChange={(e) => handlePatchConfig({ emfV: Number(e.target.value) })}
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">限流电阻 R</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.resistanceKOhm.toFixed(1)} kΩ
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={4.0}
                    step={0.5}
                    value={config.resistanceKOhm}
                    onChange={(e) =>
                      handlePatchConfig({ resistanceKOhm: Number(e.target.value) })
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-700">电容器电容 C</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.capacitanceMF.toFixed(1)} mF
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={4.0}
                    step={0.5}
                    value={config.capacitanceMF}
                    onChange={(e) =>
                      handlePatchConfig({ capacitanceMF: Number(e.target.value) })
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-white/70 px-3 py-2 text-[12px] ring-1 ring-white/85">
                  <span className="font-medium text-slate-600">时间常数 τ = RC</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {(config.resistanceKOhm * config.capacitanceMF).toFixed(2)} s
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] font-medium text-slate-700">模拟倍速</span>
                  <SegmentedControl
                    size="sm"
                    value={config.speed}
                    onChange={(speed) => handlePatchConfig({ speed })}
                    options={[
                      { value: 0.25, label: '0.25x' },
                      { value: 0.5, label: '0.5x' },
                      { value: 1, label: '1x' },
                      { value: 2, label: '2x' },
                    ]}
                  />
                </div>

                <label className="flex items-center justify-between rounded-2xl bg-white/65 px-3 py-2 text-[12px] font-medium text-slate-700 ring-1 ring-white/85 cursor-pointer">
                  <span>显示电流方向粒子</span>
                  <input
                    type="checkbox"
                    checked={config.showCurrentBeads}
                    onChange={(e) =>
                      handlePatchConfig({ showCurrentBeads: e.target.checked })
                    }
                    className="h-4 w-4 accent-slate-900 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets, Interactive Playback/Switch Pill & Focus Toggle */}
      <BottomStageBar
        presets={CAPACITOR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] font-medium text-slate-700">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
              aria-label={playing ? '暂停' : '继续'}
              title={playing ? '暂停' : '继续'}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={handleQuickFlipSwitch}
              className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 cursor-pointer ${
                config.switchPos === 'charge'
                  ? 'bg-rose-600/90 text-white hover:bg-rose-700'
                  : 'bg-blue-600/90 text-white hover:bg-blue-700'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {config.switchPos === 'charge' ? '切换触点 2 放电' : '切换触点 1 充电'}
            </button>

            <span className="hidden sm:inline-block px-2 text-[11.5px] font-semibold text-slate-600 tabular-nums">
              t = {telemetry.timeS.toFixed(1)} s
            </span>
          </div>
        }
      />

      {/* Top-Left Live Circuit Schematic */}
      <CircuitSchematicCard
        subtitle={
          config.switchPos === 'charge'
            ? 'S 接 1：充电回路'
            : config.switchPos === 'discharge'
              ? 'S 接 2：反向放电回路'
              : 'S 断开：电路断路'
        }
      >
        <CapacitorChargeDischargeSchematic switchPos={config.switchPos} />
      </CircuitSchematicCard>
    </div>
  );
};
