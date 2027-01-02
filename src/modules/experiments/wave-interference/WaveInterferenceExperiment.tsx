import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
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
import { computeWaveInterferenceTelemetry, evaluateInterferenceAt } from './physics';
import { WaveInterferenceScene } from './WaveInterferenceScene';
import {
  INITIAL_WAVE_INTERFERENCE_CONFIG,
  SIMULATION_DURATION_S,
  WAVE_INTERFERENCE_CAMERA_PRESETS,
  WaveExperimentMode,
  WaveInterferenceConfig,
  WaveInterferenceLabels,
  WaveInterferencePresetId,
  WaveInterferenceTelemetry,
} from './types';

interface WaveInterferenceExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = computeWaveInterferenceTelemetry(
  0,
  true,
  1,
  INITIAL_WAVE_INTERFERENCE_CONFIG
);

const MODE_OPTIONS: Array<{ value: WaveExperimentMode; label: string }> = [
  { value: 'interference', label: '双源干涉' },
  { value: 'doppler', label: '多普勒效应' },
];

export const WaveInterferenceExperiment: React.FC<WaveInterferenceExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WaveInterferenceScene | null>(null);

  // 60fps imperative projected 3D badge refs
  const s1BadgeRef = useRef<HTMLDivElement | null>(null);
  const s2BadgeRef = useRef<HTMLDivElement | null>(null);
  const probeBadgeRef = useRef<HTMLDivElement | null>(null);
  const r1BadgeRef = useRef<HTMLDivElement | null>(null);
  const r2BadgeRef = useRef<HTMLDivElement | null>(null);
  const dopplerSourceBadgeRef = useRef<HTMLDivElement | null>(null);
  const obsABadgeRef = useRef<HTMLDivElement | null>(null);
  const obsBBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<WaveInterferenceConfig>(
    INITIAL_WAVE_INTERFERENCE_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<WaveInterferenceTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<WaveInterferencePresetId>('oblique');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new WaveInterferenceScene(
      container,
      INITIAL_WAVE_INTERFERENCE_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: WaveInterferenceLabels) => {
          applyProjectedStyle(s1BadgeRef.current, labels.s1);
          applyProjectedStyle(s2BadgeRef.current, labels.s2);
          applyProjectedStyle(probeBadgeRef.current, labels.probeP);
          applyProjectedStyle(r1BadgeRef.current, labels.r1Mid);
          applyProjectedStyle(r2BadgeRef.current, labels.r2Mid);
          applyProjectedStyle(dopplerSourceBadgeRef.current, labels.dopplerSource);
          applyProjectedStyle(obsABadgeRef.current, labels.observerA);
          applyProjectedStyle(obsBBadgeRef.current, labels.observerB);
        },
        onProbeMove: (x: number, z: number) => {
          setConfig((prev) => ({ ...prev, probeX: x, probeZ: z }));
        },
        onObserverMove: (which: 'A' | 'B', x: number) => {
          setConfig((prev) =>
            which === 'A' ? { ...prev, observerAX: x } : { ...prev, observerBX: x }
          );
        },
      }
    );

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

  const updateConfig = useCallback((patch: Partial<WaveInterferenceConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const presetId = id as WaveInterferencePresetId;
    setActivePreset(presetId);
    sceneRef.current?.setCameraPreset(presetId);
  }, []);

  const handleReset = useCallback(() => {
    const next: WaveInterferenceConfig = {
      ...INITIAL_WAVE_INTERFERENCE_CONFIG,
      mode: config.mode,
    };
    setConfig(next);
    sceneRef.current?.updateConfig(next);
    sceneRef.current?.restart();
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, [config.mode]);

  // Preset probe placement onto exact hyperbola branches for quick exam intuition
  const snapProbeToExamPoint = useCallback(
    (targetHalfWaves: number) => {
      const z = 1.3;
      const d = config.sourceSeparationM;
      const cFocus = d / 2;
      const targetDr = targetHalfWaves * (config.wavelengthM / 2);
      if (targetDr < 1e-4) {
        updateConfig({ probeX: 0, probeZ: z });
        return;
      }
      const a = targetDr / 2;
      if (a >= cFocus - 0.08) {
        updateConfig({ probeX: 0, probeZ: z });
        return;
      }
      const b = Math.sqrt(cFocus * cFocus - a * a);
      const x = a * Math.sqrt(1 + (z * z) / (b * b));
      // Keep the analytical point exact to 1 mm so Δr = kλ / (k + ½)λ
      // presets really satisfy the textbook interference condition.
      const clampedX = Math.max(-3.6, Math.min(3.6, Number(x.toFixed(3))));
      updateConfig({ probeX: clampedX, probeZ: z });
    },
    [config.sourceSeparationM, config.wavelengthM, updateConfig]
  );

  // SVG superposition waveform for probe P (Interference mode)
  const interferenceSvg = useMemo(() => {
    const W = 280;
    const H = 92;
    const padX = 20;
    const plotW = W - padX - 10;
    const midY = H / 2;
    const scaleY = 17;
    const period = config.wavelengthM / config.waveSpeedMs;
    const windowS = Math.max(2.0, period * 2);

    const p1: string[] = [];
    const p2: string[] = [];
    const pSum: string[] = [];

    for (let i = 0; i <= 80; i++) {
      const tau = (i / 80) * windowS;
      const res = evaluateInterferenceAt(config.probeX, config.probeZ, tau, config);
      const x = padX + (i / 80) * plotW;
      const cmd = i === 0 ? 'M' : 'L';
      p1.push(`${cmd}${x.toFixed(1)},${(midY - res.y1 * scaleY).toFixed(1)}`);
      p2.push(`${cmd}${x.toFixed(1)},${(midY - res.y2 * scaleY).toFixed(1)}`);
      pSum.push(`${cmd}${x.toFixed(1)},${(midY - res.yTotal * scaleY).toFixed(1)}`);
    }

    const tMod = telemetry.timeS % windowS;
    const cur = evaluateInterferenceAt(
      config.probeX,
      config.probeZ,
      telemetry.timeS,
      config
    );
    const dotX = padX + (tMod / windowS) * plotW;
    const dotY = midY - cur.yTotal * scaleY;

    return {
      path1: p1.join(' '),
      path2: p2.join(' '),
      pathSum: pSum.join(' '),
      dotX,
      dotY,
    };
  }, [config, telemetry.timeS]);

  // SVG frequency comparison waveforms (Doppler mode)
  const dopplerSvg = useMemo(() => {
    const W = 280;
    const padX = 48;
    const plotW = W - padX - 10;
    const buildSine = (freqHz: number | null, cy: number, amp: number) => {
      if (freqHz === null) {
        return `M${padX},${cy} L${padX + plotW},${cy}`;
      }
      const pts: string[] = [];
      const clampedF = Math.min(8, freqHz);
      for (let i = 0; i <= 96; i++) {
        const u = i / 96;
        const x = padX + u * plotW;
        const y = cy - Math.sin(u * clampedF * Math.PI * 2.2 - telemetry.timeS * 5) * amp;
        pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
      }
      return pts.join(' ');
    };

    return {
      path0: buildSine(telemetry.f0Hz, 22, 10),
      pathA: buildSine(telemetry.fAHz, 54, 10),
      pathB: buildSine(telemetry.fBHz, 86, 10),
    };
  }, [telemetry.f0Hz, telemetry.fAHz, telemetry.fBHz, telemetry.timeS]);

  const togglePopover = (target: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  const stateBadgeColor =
    telemetry.stateKind === 'constructive'
      ? 'text-emerald-700'
      : telemetry.stateKind === 'destructive'
        ? 'text-slate-600'
        : 'text-rose-700';

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* 3D WebGL Stage */}
      <div ref={stageRef} className="h-full w-full" />

      {/* 60fps Projected 3D Labels (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Interference Mode 3D Labels */}
        <div
          ref={s1BadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-sky-700 opacity-0 whitespace-nowrap"
        >
          波源 S₁
        </div>
        <div
          ref={s2BadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-violet-700 opacity-0 whitespace-nowrap"
        >
          波源 S₂ {config.phaseDiffRad > 1.5 ? '(反相)' : '(同相)'}
        </div>
        <div
          ref={probeBadgeRef}
          className={`liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold opacity-0 tabular-nums whitespace-nowrap ${stateBadgeColor}`}
        >
          浮标 P {telemetry.stateLabel} (Δr = {telemetry.pathDiffM.toFixed(2)} m)
        </div>
        <div
          ref={r1BadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          r₁ = {telemetry.r1M.toFixed(2)} m
        </div>
        <div
          ref={r2BadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-violet-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          r₂ = {telemetry.r2M.toFixed(2)} m
        </div>

        {/* Doppler Mode 3D Labels */}
        <div
          ref={dopplerSourceBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-sky-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          声源 S (vs = {config.dopplerRatio.toFixed(2)}v)
        </div>
        <div
          ref={obsABadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          观察者 A{' '}
          {telemetry.fAHz === null ? '音障临界' : `fA = ${telemetry.fAHz.toFixed(2)} Hz`}
        </div>
        <div
          ref={obsBBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-amber-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          观察者 B fB = {telemetry.fBHz.toFixed(2)} Hz
        </div>
      </div>

      {/* Top-Right Floating Control Bar */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="fixed right-3 top-3 z-30 flex flex-wrap items-center justify-end gap-1.5 sm:right-6 sm:top-5"
      >
        <div className="liquid-glass rounded-full p-1">
          <SegmentedControl
            options={MODE_OPTIONS}
            value={config.mode}
            onChange={(mode) => updateConfig({ mode })}
            size="sm"
            activeClassName="bg-slate-900 text-white shadow-xs"
          />
        </div>

        <button
          type="button"
          onClick={() => togglePopover('data')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'data'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          数据
        </button>

        <button
          type="button"
          onClick={() => togglePopover('params')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'params'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          参数
        </button>

        <button
          type="button"
          onClick={() => togglePopover('notes')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'notes'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <NotebookPen className="h-3.5 w-3.5" />
          笔记
        </button>

        <button
          type="button"
          onClick={handleReset}
          aria-label="重置"
          title="重置"
          className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:text-slate-950 active:scale-95 cursor-pointer sm:h-10 sm:w-10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* On-Demand Floating Sheet Container */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto max-h-[calc(100dvh-130px)] w-[336px] overflow-y-auto rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight">
                    {config.mode === 'interference'
                      ? '干涉波程差与叠加监测'
                      : '多普勒频移与波长监测'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {config.mode === 'interference'
                      ? `浮标 P (${config.probeX.toFixed(2)} m, ${config.probeZ.toFixed(2)} m)`
                      : `声源速度 vs = ${telemetry.sourceSpeedMs.toFixed(2)} m/s`}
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

              {config.mode === 'interference' ? (
                <>
                  {/* Primary Telemetry */}
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                      <div className="text-[11px] text-slate-500">波程差 Δr = |r₁ - r₂|</div>
                      <div className="mt-0.5 text-[20px] font-semibold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.pathDiffM.toFixed(2)}
                        <span className="ml-1 text-[12px] font-normal text-slate-500">m</span>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                      <div className="text-[11px] text-slate-500">浮标 P 叠加状态</div>
                      <div className={`mt-1 text-[16px] font-semibold ${stateBadgeColor}`}>
                        {telemetry.stateLabel}
                      </div>
                      <div className="text-[10.5px] text-slate-500 tabular-nums">
                        合振幅 {telemetry.amplitudeRatio.toFixed(2)} A
                      </div>
                    </div>
                  </div>

                  {/* Secondary Quantitative Grid */}
                  <div className="mb-3 grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-xl bg-white/65 py-2">
                      <div className="text-[10.5px] text-slate-500">距波源 r₁</div>
                      <div className="text-[13px] font-semibold tabular-nums text-sky-700">
                        {telemetry.r1M.toFixed(2)} m
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/65 py-2">
                      <div className="text-[10.5px] text-slate-500">距波源 r₂</div>
                      <div className="text-[13px] font-semibold tabular-nums text-violet-700">
                        {telemetry.r2M.toFixed(2)} m
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/65 py-2">
                      <div className="text-[10.5px] text-slate-500">半波长倍数</div>
                      <div className="text-[13px] font-semibold tabular-nums text-slate-900">
                        {telemetry.halfWaveMultiple.toFixed(2)} (λ/2)
                      </div>
                    </div>
                  </div>

                  {/* Superposition y-t SVG */}
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>P 点分波与合振动 y-t</span>
                      <span className="text-slate-500 tabular-nums">
                        λ = {config.wavelengthM.toFixed(1)} m
                      </span>
                    </div>
                    <svg viewBox="0 0 280 92" className="w-full">
                      <line x1="20" y1="46" x2="270" y2="46" stroke="#cbd5e1" strokeWidth="1" />
                      <line x1="20" y1="8" x2="20" y2="84" stroke="#cbd5e1" strokeWidth="1" />
                      <text x="6" y="14" fontSize="9" fill="#64748b">y</text>
                      <text x="264" y="58" fontSize="9" fill="#64748b">t</text>
                      <path
                        d={interferenceSvg.path1}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                      />
                      <path
                        d={interferenceSvg.path2}
                        fill="none"
                        stroke="#a78bfa"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                      />
                      <path
                        d={interferenceSvg.pathSum}
                        fill="none"
                        stroke="#e11d48"
                        strokeWidth="2.1"
                      />
                      <circle
                        cx={interferenceSvg.dotX}
                        cy={interferenceSvg.dotY}
                        r="4"
                        fill="#e11d48"
                      />
                    </svg>
                    <div className="mt-1 flex justify-between text-[10.5px] text-slate-500">
                      <span className="text-sky-600">虚线 S₁ / 紫虚线 S₂</span>
                      <span className="font-medium text-rose-600">实线 合振动 y</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Doppler Primary Readouts */}
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                      <div className="text-[11px] text-emerald-700">前方观察者 A</div>
                      <div className="mt-0.5 text-[20px] font-semibold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.fAHz === null ? '音障' : telemetry.fAHz.toFixed(2)}
                        {telemetry.fAHz !== null && (
                          <span className="ml-1 text-[12px] font-normal text-slate-500">Hz</span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 tabular-nums">
                        λA = {telemetry.lambdaAM.toFixed(2)} m
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                      <div className="text-[11px] text-amber-700">后方观察者 B</div>
                      <div className="mt-0.5 text-[20px] font-semibold tracking-tight text-slate-900 tabular-nums">
                        {telemetry.fBHz.toFixed(2)}
                        <span className="ml-1 text-[12px] font-normal text-slate-500">Hz</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 tabular-nums">
                        λB = {telemetry.lambdaBM.toFixed(2)} m
                      </div>
                    </div>
                  </div>

                  {/* Formula Breakdown */}
                  <div className="mb-3 grid grid-cols-2 gap-1.5 text-center text-[11px]">
                    <div className="rounded-xl bg-white/65 px-2 py-2">
                      <div className="text-slate-500">靠近公式</div>
                      <div className="mt-0.5 font-semibold text-emerald-700">
                        fA = v f₀ / (v - vs)
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/65 px-2 py-2">
                      <div className="text-slate-500">远离公式</div>
                      <div className="mt-0.5 font-semibold text-amber-700">
                        fB = v f₀ / (v + vs)
                      </div>
                    </div>
                  </div>

                  {/* 3-row Frequency Comparison SVG */}
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>接收频率波形对比</span>
                      <span className="tabular-nums text-sky-700">
                        f₀ = {telemetry.f0Hz.toFixed(1)} Hz
                      </span>
                    </div>
                    <svg viewBox="0 0 280 106" className="w-full">
                      <text x="4" y="25" fontSize="9.5" fill="#0284c7" fontWeight="600">
                        波源 f₀
                      </text>
                      <path d={dopplerSvg.path0} fill="none" stroke="#0284c7" strokeWidth="1.8" />

                      <text x="4" y="57" fontSize="9.5" fill="#059669" fontWeight="600">
                        前方 fA
                      </text>
                      <path
                        d={dopplerSvg.pathA}
                        fill="none"
                        stroke={telemetry.isSonicBarrier ? '#f59e0b' : '#10b981'}
                        strokeWidth="1.8"
                      />

                      <text x="4" y="89" fontSize="9.5" fill="#d97706" fontWeight="600">
                        后方 fB
                      </text>
                      <path d={dopplerSvg.pathB} fill="none" stroke="#f59e0b" strokeWidth="1.8" />
                    </svg>
                  </div>
                </>
              )}
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto max-h-[calc(100dvh-130px)] w-[316px] overflow-y-auto rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">
                  {config.mode === 'interference' ? '干涉实验参数' : '多普勒实验参数'}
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

              {config.mode === 'interference' ? (
                <div className="space-y-3.5 text-[12.5px]">
                  {/* Phase Difference Toggle */}
                  <div>
                    <div className="mb-1.5 font-medium text-slate-600">波源相位差 Δφ</div>
                    <div className="grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5">
                      <button
                        type="button"
                        onClick={() => updateConfig({ phaseDiffRad: 0 })}
                        className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                          config.phaseDiffRad === 0
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        同相 (Δφ = 0)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig({ phaseDiffRad: Math.PI as 3.141592653589793 })
                        }
                        className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                          config.phaseDiffRad > 1.5
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        反相 (Δφ = π)
                      </button>
                    </div>
                  </div>

                  {/* Quick Exam Probe Presets */}
                  <div>
                    <div className="mb-1.5 font-medium text-slate-600">浮标 P 考点定位</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => snapProbeToExamPoint(0)}
                        className="rounded-xl bg-white/80 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/10 hover:bg-white cursor-pointer"
                      >
                        Δr = 0
                      </button>
                      <button
                        type="button"
                        onClick={() => snapProbeToExamPoint(1)}
                        className="rounded-xl bg-white/80 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/10 hover:bg-white cursor-pointer"
                      >
                        Δr = λ/2
                      </button>
                      <button
                        type="button"
                        onClick={() => snapProbeToExamPoint(2)}
                        className="rounded-xl bg-white/80 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/10 hover:bg-white cursor-pointer"
                      >
                        Δr = λ
                      </button>
                    </div>
                  </div>

                  {/* Wavelength */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">波长 λ</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.wavelengthM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.6}
                      max={2.4}
                      step={0.1}
                      value={config.wavelengthM}
                      onChange={(e) =>
                        updateConfig({ wavelengthM: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  {/* Source Separation */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">波源间距 d</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.sourceSeparationM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.6}
                      max={5.2}
                      step={0.2}
                      value={config.sourceSeparationM}
                      onChange={(e) =>
                        updateConfig({ sourceSeparationM: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  {/* Wave Speed */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">波速 v</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.waveSpeedMs.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.6}
                      max={2.4}
                      step={0.1}
                      value={config.waveSpeedMs}
                      onChange={(e) =>
                        updateConfig({ waveSpeedMs: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  {/* Nodal lines toggle */}
                  <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                    <div>
                      <div className="font-medium text-slate-700">加强线与减弱线</div>
                      <div className="text-[10.5px] text-slate-500">实线加强 虚线减弱</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({ showNodalLines: !config.showNodalLines })
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                        config.showNodalLines
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.07] text-slate-600'
                      }`}
                    >
                      {config.showNodalLines ? '显示' : '隐藏'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5 text-[12.5px]">
                  {/* Doppler Exam Presets */}
                  <div>
                    <div className="mb-1.5 font-medium text-slate-600">典型工况预设</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateConfig({ dopplerRatio: 0 })}
                        className={`rounded-xl py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          config.dopplerRatio < 0.01
                            ? 'bg-slate-900 text-white'
                            : 'bg-white/80 text-slate-700 ring-1 ring-slate-900/10'
                        }`}
                      >
                        静止
                      </button>
                      <button
                        type="button"
                        onClick={() => updateConfig({ dopplerRatio: 0.5 })}
                        className={`rounded-xl py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          Math.abs(config.dopplerRatio - 0.5) < 0.02
                            ? 'bg-slate-900 text-white'
                            : 'bg-white/80 text-slate-700 ring-1 ring-slate-900/10'
                        }`}
                      >
                        亚音速
                      </button>
                      <button
                        type="button"
                        onClick={() => updateConfig({ dopplerRatio: 1.0 })}
                        className={`rounded-xl py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          config.dopplerRatio >= 0.99
                            ? 'bg-amber-600 text-white'
                            : 'bg-white/80 text-slate-700 ring-1 ring-slate-900/10'
                        }`}
                      >
                        音障临界
                      </button>
                    </div>
                  </div>

                  {/* Speed ratio vs / v */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">速度比 vs / v</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.dopplerRatio.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0}
                      max={1.0}
                      step={0.05}
                      value={config.dopplerRatio}
                      onChange={(e) =>
                        updateConfig({ dopplerRatio: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  {/* Source Frequency f0 */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">波源频率 f₀</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.dopplerFreqHz.toFixed(1)} Hz
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.0}
                      max={3.5}
                      step={0.2}
                      value={config.dopplerFreqHz}
                      onChange={(e) =>
                        updateConfig({ dopplerFreqHz: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  {/* Wave speed v */}
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">介质波速 v</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {config.dopplerWaveSpeedMs.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.2}
                      max={2.4}
                      step={0.2}
                      value={config.dopplerWaveSpeedMs}
                      onChange={(e) =>
                        updateConfig({ dopplerWaveSpeedMs: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div className="border-t border-slate-900/[0.07] pt-3">
                    <button
                      type="button"
                      onClick={() => sceneRef.current?.restart()}
                      className="w-full rounded-xl bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
                    >
                      重置波源发射
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="wave-interference"
              moduleTitle="机械波的干涉与多普勒效应"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      {/* Bottom Stage Bar + Precision Timeline */}
      <BottomStageBar
        presets={WAVE_INTERFERENCE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.timeS}
            duration={SIMULATION_DURATION_S}
            playing={telemetry.playing}
            speed={telemetry.speed}
            speeds={[0.25, 0.5, 1, 1.5]}
            onTogglePlay={() => sceneRef.current?.setPlaying(!telemetry.playing)}
            onSeek={(t) => sceneRef.current?.seek(t)}
            onSpeedChange={(s) => sceneRef.current?.setSpeed(s)}
            onRestart={() => sceneRef.current?.restart()}
          />
        }
      />
    </div>
  );
};
