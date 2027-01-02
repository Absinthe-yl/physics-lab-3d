import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  NotebookPen,
  Play,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { AirTrackLabelAnchors, AirTrackScene } from './AirTrackScene';
import { evaluateAirTrackFrame, G_ACCEL, solveAirTrackMetrics } from './physics';
import {
  AIR_TRACK_CAMERA_PRESETS,
  AirTrackCameraPresetId,
  AirTrackDataPoint,
  AirTrackFrameState,
  AirTrackMode,
  AirTrackParams,
  AirTrackRunMetrics,
  DEFAULT_AIR_TRACK_PARAMS,
} from './types';

interface AirTrackViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const AirTrackView: React.FC<AirTrackViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<AirTrackScene | null>(null);

  const gliderTagRef = useRef<HTMLDivElement | null>(null);
  const gate1TagRef = useRef<HTMLDivElement | null>(null);
  const gate2TagRef = useRef<HTMLDivElement | null>(null);
  const hookTagRef = useRef<HTMLDivElement | null>(null);
  const distTagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<AirTrackParams>(DEFAULT_AIR_TRACK_PARAMS);
  const [metrics, setMetrics] = useState<AirTrackRunMetrics>(() =>
    solveAirTrackMetrics(DEFAULT_AIR_TRACK_PARAMS)
  );
  const [frame, setFrame] = useState<AirTrackFrameState>(() =>
    evaluateAirTrackFrame(DEFAULT_AIR_TRACK_PARAMS, solveAirTrackMetrics(DEFAULT_AIR_TRACK_PARAMS), 0)
  );
  const [samples, setSamples] = useState<AirTrackDataPoint[]>([]);
  const [activePreset, setActivePreset] = useState<AirTrackCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'graph' | 'params' | 'notes'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
      ? 'none'
      : 'graph'
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new AirTrackScene(container, {
      onFrame: (nextFrame, nextMetrics) => {
        setFrame(nextFrame);
        setMetrics(nextMetrics);
      },
      onGateDrag: (gate, posM) => {
        setParams((prev) =>
          gate === 1 ? { ...prev, gate1M: posM } : { ...prev, gate2M: posM }
        );
      },
      onLabels: (anchors: AirTrackLabelAnchors) => {
        applyProjectedStyle(gliderTagRef.current, anchors.gliderTag);
        applyProjectedStyle(gate1TagRef.current, anchors.gate1Tag);
        applyProjectedStyle(gate2TagRef.current, anchors.gate2Tag);
        applyProjectedStyle(hookTagRef.current, anchors.hookTag);
        applyProjectedStyle(distTagRef.current, anchors.distTag);
      },
    });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.applyParams(params);
  }, [params]);

  const handleRelease = useCallback(() => {
    sceneRef.current?.seek(0);
    sceneRef.current?.setPlaying(true);
  }, []);

  const handleModeChange = useCallback((mode: AirTrackMode) => {
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(0);
    setParams((prev) => ({
      ...prev,
      mode,
      tiltDeg: mode === 'leveling' ? 0.8 : 0,
    }));
  }, []);

  const handleRecordPoint = useCallback(() => {
    if (params.mode !== 'newton-law') return;
    setSamples((prev) => [
      ...prev.slice(-11),
      { fN: metrics.hookWeightN, aMs2: metrics.aTrue, mKg: params.hookMassKg },
    ]);
  }, [params.mode, params.hookMassKg, metrics]);

  const handleAutoSweep = useCallback(() => {
    const masses = [0.02, 0.05, 0.1, 0.16, 0.22, 0.3];
    const pts: AirTrackDataPoint[] = masses.map((mKg) => {
      const mtr = solveAirTrackMetrics({
        ...params,
        mode: 'newton-law',
        tiltDeg: 0,
        hookMassKg: mKg,
      });
      return { fN: mtr.hookWeightN, aMs2: mtr.aTrue, mKg };
    });
    setParams((prev) => ({ ...prev, mode: 'newton-law', tiltDeg: 0, hookMassKg: 0.22 }));
    setSamples(pts);
  }, [params]);

  const handleReset = useCallback(() => {
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(0);
    setParams(DEFAULT_AIR_TRACK_PARAMS);
    setSamples([]);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const p = id as AirTrackCameraPresetId;
    setActivePreset(p);
    sceneRef.current?.setCameraPreset(p);
  }, []);

  // SVG a-F (a vs mg) graph showing ideal linear a = F/M vs actual bending curve a = F/(M + F/g)
  const afChart = useMemo(() => {
    const W = 286;
    const H = 132;
    const padL = 28;
    const padR = 12;
    const padT = 12;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxF = 3.1; // up to ~0.30 kg * 9.8
    const maxA = Math.max(6.5, (maxF / params.gliderMassKg) * 0.72);
    const mapX = (f: number) => padL + (Math.min(maxF, Math.max(0, f)) / maxF) * plotW;
    const mapY = (a: number) => padT + plotH - (Math.min(maxA, Math.max(0, a)) / maxA) * plotH;

    // Ideal straight line a = F / M (clamped to chart top)
    const fTop = Math.min(maxF, maxA * params.gliderMassKg);
    const idealLine = {
      x1: mapX(0),
      y1: mapY(0),
      x2: mapX(fTop),
      y2: mapY(fTop / params.gliderMassKg),
    };

    // Actual bending curve a = F / (M + F/g)
    const curvePts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const f = (maxF * i) / 40;
      const a = f / (params.gliderMassKg + f / G_ACCEL);
      curvePts.push(`${mapX(f).toFixed(1)},${mapY(a).toFixed(1)}`);
    }

    return {
      W,
      H,
      padL,
      padT,
      plotW,
      plotH,
      idealLine,
      curveStr: curvePts.join(' '),
      dots: samples.map((s) => ({ cx: mapX(s.fN), cy: mapY(s.aMs2) })),
      liveDot:
        params.mode === 'newton-law'
          ? { cx: mapX(metrics.hookWeightN), cy: mapY(metrics.aTrue) }
          : null,
    };
  }, [params, metrics, samples]);

  const gateDistM = params.gate2M - params.gate1M;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D Floating Glass Labels */}
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={gliderTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm tabular-nums"
        >
          滑块 M={(params.gliderMassKg * 1000).toFixed(0)}g v={frame.vMs.toFixed(2)} m/s
        </div>
        <div
          ref={gate1TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-700/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          光电门 1  Δt₁={frame.gate1Passed ? `${metrics.dt1Ms.toFixed(1)}ms` : '--'}
        </div>
        <div
          ref={gate2TagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-700/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          光电门 2  Δt₂={frame.gate2Passed ? `${metrics.dt2Ms.toFixed(1)}ms` : '--'}
        </div>
        <div
          ref={hookTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm tabular-nums"
        >
          钩码 m={(params.hookMassKg * 1000).toFixed(0)}g
        </div>
        <div
          ref={distTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/86 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md tabular-nums"
        >
          门间距 x = {(gateDistM * 100).toFixed(0)} cm（可拖拽光电门）
        </div>
      </div>

      {/* Top-Right Action Bar */}
      <div className="pointer-events-none fixed right-3 sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2">
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'graph' ? 'none' : 'graph'))}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'graph'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>计时与 a-F 图</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'params'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>器材参数</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              activePopover === 'notes'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            <span>笔记</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Photogate Timer + a-F Bending Curve Popover */}
        {activePopover === 'graph' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[372px] sm:w-[358px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] p-4 text-slate-900">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold">
                {params.mode === 'leveling' ? '气轨调水平检验' : '光电门测加速度与 a-F 弯曲'}
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="lab-scroll flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {/* Digital Photogate Readout */}
              <div className="grid grid-cols-2 gap-2 rounded-[18px] bg-white/76 p-3 ring-1 ring-white/85 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">实测加速度 a</div>
                  <div className="text-[20px] font-semibold text-blue-700">
                    {metrics.aTrue.toFixed(2)}
                    <span className="ml-1 text-[11px] font-medium text-slate-500">m/s²</span>
                  </div>
                  <div className="text-[11.5px] text-slate-600">
                    v₁={metrics.v1.toFixed(2)}  v₂={metrics.v2.toFixed(2)} m/s
                  </div>
                </div>
                <div className="border-l border-slate-900/[0.07] pl-2.5">
                  <div className="text-[11px] text-slate-500">拉力 T vs 钩码重 mg</div>
                  <div className="text-[16px] font-semibold text-slate-900">
                    {metrics.tensionN.toFixed(2)} N / {metrics.hookWeightN.toFixed(2)} N
                  </div>
                  <div
                    className={`text-[11.5px] font-medium ${
                      metrics.tensionErrorPct > 15 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    误差 {metrics.tensionErrorPct.toFixed(1)}%（m/M={(params.hookMassKg / params.gliderMassKg).toFixed(2)}）
                  </div>
                </div>
              </div>

              {params.mode === 'leveling' ? (
                <div className="rounded-[18px] bg-white/72 p-3 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/85 tabular-nums">
                  <div className="font-semibold text-slate-900">
                    {Math.abs(params.tiltDeg) < 0.05
                      ? '气轨已调平：Δt₁ = Δt₂，滑块匀速通过两光电门'
                      : `气轨倾角 ${params.tiltDeg.toFixed(1)}°：Δt₁ = ${metrics.dt1Ms.toFixed(1)} ms ≠ Δt₂ = ${metrics.dt2Ms.toFixed(1)} ms`}
                  </div>
                  <label className="mt-2.5 block">
                    <div className="mb-1 flex justify-between font-medium">
                      <span>调平螺母倾角</span>
                      <span>{params.tiltDeg.toFixed(1)}°</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={-1.5}
                      max={1.5}
                      step={0.1}
                      value={params.tiltDeg}
                      onChange={(e) =>
                        setParams((prev) => ({ ...prev, tiltDeg: parseFloat(e.target.value) }))
                      }
                    />
                  </label>
                </div>
              ) : (
                <div className="rounded-[18px] bg-white/76 p-3 ring-1 ring-white/85">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium">
                    <span className="text-slate-500">虚线 理想 a = mg/M</span>
                    <span className="text-blue-600">实线 真实 a = mg/(M+m)</span>
                  </div>
                  <svg viewBox={`0 0 ${afChart.W} ${afChart.H}`} className="h-[132px] w-full">
                    <line
                      x1={afChart.padL}
                      y1={afChart.padT}
                      x2={afChart.padL}
                      y2={afChart.padT + afChart.plotH}
                      stroke="#64748b"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={afChart.padL}
                      y1={afChart.padT + afChart.plotH}
                      x2={afChart.padL + afChart.plotW}
                      y2={afChart.padT + afChart.plotH}
                      stroke="#64748b"
                      strokeWidth="1.2"
                    />
                    <text x={afChart.padL + 4} y={afChart.padT + 9} fontSize="9.5" fill="#475569">
                      a (m/s²)
                    </text>
                    <text
                      x={afChart.padL + afChart.plotW - 32}
                      y={afChart.padT + afChart.plotH + 15}
                      fontSize="9.5"
                      fill="#475569"
                    >
                      mg (N)
                    </text>
                    <line
                      x1={afChart.idealLine.x1}
                      y1={afChart.idealLine.y1}
                      x2={afChart.idealLine.x2}
                      y2={afChart.idealLine.y2}
                      stroke="#64748b"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                    <polyline
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="2.1"
                      points={afChart.curveStr}
                    />
                    {afChart.dots.map((d, i) => (
                      <circle
                        key={i}
                        cx={d.cx}
                        cy={d.cy}
                        r="3.2"
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth="1"
                      />
                    ))}
                    {afChart.liveDot && (
                      <circle
                        cx={afChart.liveDot.cx}
                        cy={afChart.liveDot.cy}
                        r="4.5"
                        fill="#ef4444"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    )}
                  </svg>

                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleRecordPoint}
                      className="flex flex-1 items-center justify-center gap-1 rounded-full bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>记录当前点</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAutoSweep}
                      className="flex items-center gap-1 rounded-full bg-blue-600/12 px-2.5 py-1.5 text-[11.5px] font-medium text-blue-700 hover:bg-blue-600/20 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>扫 6 组看弯曲</span>
                    </button>
                    {samples.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSamples([])}
                        aria-label="清空"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-600 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Parameters Popover */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[340px] sm:w-[328px] rounded-[26px] p-4 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold">气轨与质量参数</div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-3 text-[12px] tabular-nums">
              <label className="block">
                <div className="mb-1 flex justify-between font-medium">
                  <span>钩码质量 m（调大可观察弯曲）</span>
                  <span>{(params.hookMassKg * 1000).toFixed(0)} g</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0.01}
                  max={0.3}
                  step={0.01}
                  value={params.hookMassKg}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, hookMassKg: parseFloat(e.target.value) }))
                  }
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium">
                  <span>滑块质量 M</span>
                  <span>{(params.gliderMassKg * 1000).toFixed(0)} g</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0.15}
                  max={0.5}
                  step={0.05}
                  value={params.gliderMassKg}
                  onChange={(e) => {
                    setSamples([]);
                    setParams((prev) => ({ ...prev, gliderMassKg: parseFloat(e.target.value) }));
                  }}
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium">
                  <span>遮光片宽度 d</span>
                  <span>{params.stripWidthCm.toFixed(1)} cm</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={params.stripWidthCm}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, stripWidthCm: parseFloat(e.target.value) }))
                  }
                />
              </label>
            </div>
          </div>
        )}

        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="air-track-newton-law"
            moduleTitle="气垫导轨与光电门验证牛顿第二定律"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Stage Bar */}
      <BottomStageBar
        presets={AIR_TRACK_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex items-center gap-1.5 rounded-full p-1">
            <button
              type="button"
              onClick={() => handleModeChange('newton-law')}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                params.mode === 'newton-law'
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              测加速度验证 F=ma
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('leveling')}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                params.mode === 'leveling'
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              调水平检验
            </button>
            <button
              type="button"
              onClick={handleRelease}
              className="flex items-center gap-1 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>释放滑块</span>
            </button>
          </div>
        }
      />
    </div>
  );
};
