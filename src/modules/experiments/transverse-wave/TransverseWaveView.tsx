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
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { computeWaveTelemetry, evaluateWaveAt } from './physics';
import { TransverseWaveScene } from './TransverseWaveScene';
import {
  INITIAL_TRANSVERSE_WAVE_CONFIG,
  TRANSVERSE_WAVE_CAMERA_PRESETS,
  TransverseWaveConfig,
  TransverseWaveLabels,
  TransverseWavePresetId,
  TransverseWaveTelemetry,
  WAVE_DURATION_S,
  WAVE_LENGTH_DOMAIN_M,
} from './types';

interface TransverseWaveViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = computeWaveTelemetry(
  0,
  true,
  1,
  INITIAL_TRANSVERSE_WAVE_CONFIG
);

export const TransverseWaveView: React.FC<TransverseWaveViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TransverseWaveScene | null>(null);

  const probeBadgeRef = useRef<HTMLDivElement | null>(null);
  const vyBadgeRef = useRef<HTMLDivElement | null>(null);
  const ayBadgeRef = useRef<HTMLDivElement | null>(null);
  const dirBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<TransverseWaveConfig>(
    INITIAL_TRANSVERSE_WAVE_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<TransverseWaveTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<TransverseWavePresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'graphs' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new TransverseWaveScene(
      container,
      INITIAL_TRANSVERSE_WAVE_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: TransverseWaveLabels) => {
          applyProjectedStyle(probeBadgeRef.current, labels.probe);
          applyProjectedStyle(vyBadgeRef.current, labels.velocity);
          applyProjectedStyle(ayBadgeRef.current, labels.acceleration);
          applyProjectedStyle(dirBadgeRef.current, labels.directionBadge);
        },
        onProbeXChange: (xM: number) => {
          setConfig((prev) => ({ ...prev, probeXM: xM }));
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

  const updateConfig = useCallback((patch: Partial<TransverseWaveConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const presetId = id as TransverseWavePresetId;
    setActivePreset(presetId);
    sceneRef.current?.setCameraPreset(presetId);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_TRANSVERSE_WAVE_CONFIG);
    sceneRef.current?.updateConfig(INITIAL_TRANSVERSE_WAVE_CONFIG);
    sceneRef.current?.restart();
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Build synced y-x waveform path & y-t particle P vibration path for SVG dual-graph sheet
  const { yxPath, ytPath, yxDot, ytDot } = useMemo(() => {
    const W = 280;
    const H = 96;
    const padX = 24;
    const midY = H / 2;
    const plotW = W - padX - 10;
    const ampPx = 34;

    const yxPts: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const xM = (i / 80) * WAVE_LENGTH_DOMAIN_M;
      const s = evaluateWaveAt(xM, telemetry.timeS, config);
      const px = padX + (xM / WAVE_LENGTH_DOMAIN_M) * plotW;
      const py = midY - (s.yM / 0.85) * ampPx;
      yxPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }

    const ytWindowS = Math.max(4, config.periodS * 2);
    const ytPts: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const tau = (i / 80) * ytWindowS;
      const s = evaluateWaveAt(config.probeXM, tau, config);
      const px = padX + (tau / ytWindowS) * plotW;
      const py = midY - (s.yM / 0.85) * ampPx;
      ytPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }

    const pCur = evaluateWaveAt(config.probeXM, telemetry.timeS, config);
    const yxDotPt = {
      x: padX + (config.probeXM / WAVE_LENGTH_DOMAIN_M) * plotW,
      y: midY - (pCur.yM / 0.85) * ampPx,
    };
    const tMod = telemetry.timeS % ytWindowS;
    const ytDotPt = {
      x: padX + (tMod / ytWindowS) * plotW,
      y: midY - (pCur.yM / 0.85) * ampPx,
    };

    return {
      yxPath: yxPts.join(' '),
      ytPath: ytPts.join(' '),
      yxDot: yxDotPt,
      ytDot: ytDotPt,
    };
  }, [config, telemetry.timeS]);

  const togglePopover = (target: 'graphs' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* 3D WebGL Stage */}
      <div ref={stageRef} className="h-full w-full" />

      {/* 60fps Projected 3D Labels (hidden when focusMode is active) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={probeBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          质点 P (x = {telemetry.probeXM.toFixed(2)} m)
        </div>
        <div
          ref={vyBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          vP {telemetry.probeVyMs >= 0 ? '+' : ''}
          {telemetry.probeVyMs.toFixed(2)} m/s
        </div>
        <div
          ref={ayBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          aP {telemetry.probeAyMs2 >= 0 ? '+' : ''}
          {telemetry.probeAyMs2.toFixed(1)} m/s²
        </div>
        <div
          ref={dirBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          波速 v = {telemetry.waveSpeedMs.toFixed(2)} m/s ({config.direction === 1 ? '向右' : '向左'})
        </div>
      </div>

      {/* Top-Right Floating Control Bar */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="fixed right-3 top-3 z-30 flex items-center gap-1.5 sm:right-6 sm:top-5"
      >
        <button
          type="button"
          onClick={() => togglePopover('graphs')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'graphs'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          双图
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
          {activePopover === 'graphs' && (
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto max-h-[calc(100dvh-130px)] w-[336px] overflow-y-auto rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight">
                    波形与振动双图联动
                  </div>
                  <div className="text-[11px] text-slate-500">
                    质点 P (x = {telemetry.probeXM.toFixed(2)} m)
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

              {/* Primary Telemetry */}
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">波速 v = λ / T</div>
                  <div className="mt-0.5 text-[20px] font-semibold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.waveSpeedMs.toFixed(2)}
                    <span className="ml-1 text-[12px] font-normal text-slate-500">m/s</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">上下坡判定</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-rose-700">
                    {telemetry.slopeState} → {telemetry.motionTrend}
                  </div>
                </div>
              </div>

              {/* y-x Waveform SVG */}
              <div className="mb-2.5 rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>波动图像 y-x (t = {telemetry.timeS.toFixed(2)} s)</span>
                  <span className="text-blue-700 tabular-nums">λ = {config.wavelengthM.toFixed(1)} m</span>
                </div>
                <svg viewBox="0 0 280 96" className="w-full">
                  <line x1="24" y1="48" x2="270" y2="48" stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="24" y1="10" x2="24" y2="86" stroke="#cbd5e1" strokeWidth="1" />
                  <text x="6" y="16" fontSize="9" fill="#64748b">y</text>
                  <text x="262" y="60" fontSize="9" fill="#64748b">x</text>
                  <path d={yxPath} fill="none" stroke="#2563eb" strokeWidth="2" />
                  <line
                    x1={yxDot.x}
                    y1="14"
                    x2={yxDot.x}
                    y2="82"
                    stroke="#e11d48"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />
                  <circle cx={yxDot.x} cy={yxDot.y} r="4.5" fill="#e11d48" />
                </svg>
              </div>

              {/* y-t Vibration SVG */}
              <div className="mb-3 rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>质点 P 振动图像 y-t</span>
                  <span className="text-rose-700 tabular-nums">T = {config.periodS.toFixed(1)} s</span>
                </div>
                <svg viewBox="0 0 280 96" className="w-full">
                  <line x1="24" y1="48" x2="270" y2="48" stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="24" y1="10" x2="24" y2="86" stroke="#cbd5e1" strokeWidth="1" />
                  <text x="6" y="16" fontSize="9" fill="#64748b">y</text>
                  <text x="264" y="60" fontSize="9" fill="#64748b">t</text>
                  <path d={ytPath} fill="none" stroke="#e11d48" strokeWidth="2" />
                  <circle cx={ytDot.x} cy={ytDot.y} r="4.5" fill="#e11d48" />
                </svg>
              </div>

              {/* Secondary readouts */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl bg-white/60 py-2">
                  <div className="text-[10.5px] text-slate-500">位移 yP</div>
                  <div className="text-[13px] font-semibold tabular-nums text-slate-800">
                    {telemetry.probeYCm.toFixed(1)} cm
                  </div>
                </div>
                <div className="rounded-xl bg-white/60 py-2">
                  <div className="text-[10.5px] text-slate-500">速度 vP</div>
                  <div className="text-[13px] font-semibold tabular-nums text-emerald-700">
                    {telemetry.probeVyMs.toFixed(2)} m/s
                  </div>
                </div>
                <div className="rounded-xl bg-white/60 py-2">
                  <div className="text-[10.5px] text-slate-500">加速度 aP</div>
                  <div className="text-[13px] font-semibold tabular-nums text-amber-700">
                    {telemetry.probeAyMs2.toFixed(1)} m/s²
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[312px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">实验参数</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-3.5 text-[12.5px]">
                {/* Propagation direction */}
                <div>
                  <div className="mb-1.5 font-medium text-slate-600">传播方向</div>
                  <div className="grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => updateConfig({ direction: 1 })}
                      className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                        config.direction === 1
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      沿 +x 向右
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConfig({ direction: -1 })}
                      className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                        config.direction === -1
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      沿 -x 向左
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
                    min={2.0}
                    max={6.0}
                    step={0.2}
                    value={config.wavelengthM}
                    onChange={(e) =>
                      updateConfig({ wavelengthM: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Period */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">周期 T</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.periodS.toFixed(1)} s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={1.0}
                    max={4.0}
                    step={0.2}
                    value={config.periodS}
                    onChange={(e) =>
                      updateConfig({ periodS: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Amplitude */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">振幅 A</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.amplitudeCm.toFixed(0)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={20}
                    max={75}
                    step={5}
                    value={config.amplitudeCm}
                    onChange={(e) =>
                      updateConfig({ amplitudeCm: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Probe xP */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">观测质点位置 xP</span>
                    <span className="font-semibold tabular-nums text-rose-700">
                      {config.probeXM.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={WAVE_LENGTH_DOMAIN_M}
                    step={0.1}
                    value={config.probeXM}
                    onChange={(e) =>
                      updateConfig({ probeXM: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Toggles */}
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="font-medium text-slate-600">速度与加速度矢量</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({ showVectors: !config.showVectors })
                    }
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      config.showVectors
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.07] text-slate-600'
                    }`}
                  >
                    {config.showVectors ? '显示' : '隐藏'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="transverse-wave"
              moduleTitle="横波传播与质点振动"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      {/* Bottom Stage Bar + Precision Timeline */}
      <BottomStageBar
        presets={TRANSVERSE_WAVE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.timeS}
            duration={WAVE_DURATION_S}
            playing={telemetry.playing}
            speed={telemetry.speed}
            speeds={[0.1, 0.25, 0.5, 1]}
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
