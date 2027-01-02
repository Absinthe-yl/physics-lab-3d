import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  NotebookPen,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { EmfLabSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { EmfLabelAnchors, EmfLabScene } from './EmfLabScene';
import { solveEmfCircuit } from './physics';
import {
  DEFAULT_EMF_PARAMS,
  EMF_CAMERA_PRESETS,
  EmfCameraPresetId,
  EmfCircuitMode,
  EmfDataPoint,
  EmfLabParams,
  EmfTelemetry,
} from './types';

interface EmfLabViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const MODE_TABS: { id: EmfCircuitMode; label: string }[] = [
  { id: 'volt-ammeter-ext', label: '伏安法(外接)' },
  { id: 'volt-ammeter-int', label: '伏安法(内接)' },
  { id: 'ammeter-box', label: '安阻法' },
];

export const EmfLabView: React.FC<EmfLabViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<EmfLabScene | null>(null);

  const batteryTagRef = useRef<HTMLDivElement | null>(null);
  const switchTagRef = useRef<HTMLDivElement | null>(null);
  const ammeterTagRef = useRef<HTMLDivElement | null>(null);
  const voltmeterTagRef = useRef<HTMLDivElement | null>(null);
  const rheostatTagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<EmfLabParams>(DEFAULT_EMF_PARAMS);
  const [telemetry, setTelemetry] = useState<EmfTelemetry>(() =>
    solveEmfCircuit(DEFAULT_EMF_PARAMS)
  );
  const [samples, setSamples] = useState<EmfDataPoint[]>([]);
  const [activePreset, setActivePreset] = useState<EmfCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'graph' | 'params' | 'notes'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
      ? 'none'
      : 'graph'
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new EmfLabScene(container, {
      onTelemetry: (next) => setTelemetry(next),
      onWiperDrag: (pos) =>
        setParams((prev) => ({ ...prev, wiperPos: pos })),
      onSwitchToggle: () =>
        setParams((prev) => ({ ...prev, switchClosed: !prev.switchClosed })),
      onLabels: (anchors: EmfLabelAnchors) => {
        applyProjectedStyle(batteryTagRef.current, anchors.batteryTag);
        applyProjectedStyle(switchTagRef.current, anchors.switchTag);
        applyProjectedStyle(ammeterTagRef.current, anchors.ammeterTag);
        applyProjectedStyle(voltmeterTagRef.current, anchors.voltmeterTag);
        applyProjectedStyle(rheostatTagRef.current, anchors.rheostatTag);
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

  const handleModeChange = useCallback((mode: EmfCircuitMode) => {
    setSamples([]);
    setParams((prev) => ({ ...prev, mode }));
  }, []);

  const handleRecordPoint = useCallback(() => {
    if (!params.switchClosed || telemetry.iMeasured <= 0.01) return;
    setSamples((prev) => [
      ...prev.slice(-11),
      { i: telemetry.iMeasured, u: telemetry.uMeasured, r: telemetry.rLoad },
    ]);
  }, [params.switchClosed, telemetry]);

  const handleAutoSample = useCallback(() => {
    const positions = [0.08, 0.22, 0.38, 0.56, 0.76, 0.96];
    const pts: EmfDataPoint[] = positions.map((pos) => {
      const t = solveEmfCircuit({ ...params, switchClosed: true, wiperPos: pos });
      return { i: t.iMeasured, u: t.uMeasured, r: t.rLoad };
    });
    setParams((prev) => ({ ...prev, switchClosed: true }));
    setSamples(pts);
  }, [params]);

  const handleReset = useCallback(() => {
    setParams(DEFAULT_EMF_PARAMS);
    setSamples([]);
    setActivePreset('overview');
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const handleSelectPreset = useCallback((id: string) => {
    const p = id as EmfCameraPresetId;
    setActivePreset(p);
    sceneRef.current?.setCameraPreset(p);
  }, []);

  // SVG chart coordinates for U-I (volt-ammeter) or 1/I - R (ammeter-box)
  const chartData = useMemo(() => {
    const W = 286;
    const H = 132;
    const padL = 28;
    const padR = 12;
    const padT = 12;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    if (params.mode === 'ammeter-box') {
      const maxR = 10.5;
      const maxInvI = (maxR + params.trueR + params.rA) / Math.max(params.trueE, 0.5) * 1.1;
      const mapX = (r: number) => padL + (Math.min(maxR, Math.max(0, r)) / maxR) * plotW;
      const mapY = (invI: number) =>
        padT + plotH - (Math.min(maxInvI, Math.max(0, invI)) / maxInvI) * plotH;

      const y0True = params.trueR / params.trueE;
      const yMaxTrue = (maxR + params.trueR) / params.trueE;
      const y0Meas = (params.trueR + params.rA) / params.trueE;
      const yMaxMeas = (maxR + params.trueR + params.rA) / params.trueE;

      return {
        W,
        H,
        padL,
        padT,
        plotW,
        plotH,
        xLabel: 'R / Ω',
        yLabel: '1/I (A⁻¹)',
        trueLine: { x1: mapX(0), y1: mapY(y0True), x2: mapX(maxR), y2: mapY(yMaxTrue) },
        measLine: { x1: mapX(0), y1: mapY(y0Meas), x2: mapX(maxR), y2: mapY(yMaxMeas) },
        dots: samples.map((s) => ({ cx: mapX(s.r), cy: mapY(1 / Math.max(s.i, 0.02)) })),
        liveDot:
          params.switchClosed && telemetry.iMeasured > 0.02
            ? { cx: mapX(telemetry.rLoad), cy: mapY(1 / telemetry.iMeasured) }
            : null,
      };
    }

    // U-I graph
    const maxI = Math.max(1.6, telemetry.iShort * 1.08);
    const maxU = Math.max(1.8, params.trueE * 1.15);
    const mapX = (i: number) => padL + (Math.min(maxI, Math.max(0, i)) / maxI) * plotW;
    const mapY = (u: number) => padT + plotH - (Math.min(maxU, Math.max(0, u)) / maxU) * plotH;

    const iShortMeas = telemetry.apparentE / Math.max(telemetry.apparentR, 0.05);

    return {
      W,
      H,
      padL,
      padT,
      plotW,
      plotH,
      xLabel: 'I / A',
      yLabel: 'U / V',
      trueLine: {
        x1: mapX(0),
        y1: mapY(params.trueE),
        x2: mapX(telemetry.iShort),
        y2: mapY(0),
      },
      measLine: {
        x1: mapX(0),
        y1: mapY(telemetry.apparentE),
        x2: mapX(iShortMeas),
        y2: mapY(0),
      },
      dots: samples.map((s) => ({ cx: mapX(s.i), cy: mapY(s.u) })),
      liveDot:
        params.switchClosed
          ? { cx: mapX(telemetry.iMeasured), cy: mapY(telemetry.uMeasured) }
          : null,
    };
  }, [params, telemetry, samples]);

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
          ref={batteryTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/82 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 shadow-sm backdrop-blur-md tabular-nums"
        >
          电源 E={params.trueE.toFixed(1)}V r={params.trueR.toFixed(2)}Ω
        </div>
        <div
          ref={switchTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/82 px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md"
        >
          电键 {params.switchClosed ? '闭合' : '断开'}
        </div>
        <div
          ref={ammeterTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm tabular-nums"
        >
          I测 = {telemetry.iMeasured.toFixed(2)} A
        </div>
        <div
          ref={voltmeterTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm tabular-nums"
        >
          U测 = {telemetry.uMeasured.toFixed(2)} V
        </div>
        <div
          ref={rheostatTagRef}
          className="opacity-0 absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/82 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-sm tabular-nums"
        >
          {params.mode === 'ammeter-box' ? '电阻箱' : '滑变'} R = {telemetry.rLoad.toFixed(2)} Ω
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
            <span>图像与误差</span>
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
            <span>参数</span>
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
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Graph & Error Analysis Popover */}
        {activePopover === 'graph' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] p-4 text-slate-900">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold text-slate-900">
                实测曲线与系统误差
              </div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="lab-scroll flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {/* Primary Numeric Comparison */}
              <div className="grid grid-cols-2 gap-2 rounded-[18px] bg-white/74 p-3 ring-1 ring-white/85 tabular-nums">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">测量拟合 E测 / r测</div>
                  <div className="mt-0.5 text-[18px] font-semibold text-blue-700">
                    {telemetry.apparentE.toFixed(2)} V
                  </div>
                  <div className="text-[12px] font-medium text-blue-600">
                    r测 = {telemetry.apparentR.toFixed(2)} Ω
                  </div>
                </div>
                <div className="border-l border-slate-900/[0.07] pl-2.5">
                  <div className="text-[11px] font-medium text-slate-500">电源真实 E真 / r真</div>
                  <div className="mt-0.5 text-[18px] font-semibold text-slate-800">
                    {params.trueE.toFixed(2)} V
                  </div>
                  <div className="text-[12px] font-medium text-slate-600">
                    r真 = {params.trueR.toFixed(2)} Ω
                  </div>
                </div>
              </div>

              {/* Synced U-I or 1/I-R SVG Graph */}
              <div className="rounded-[18px] bg-white/74 p-3 ring-1 ring-white/85">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium">
                  <span className="text-slate-500">虚线 真实电源线</span>
                  <span className="text-blue-600">实线 测量拟合线</span>
                </div>
                <svg
                  viewBox={`0 0 ${chartData.W} ${chartData.H}`}
                  className="h-[132px] w-full"
                >
                  {/* Axes */}
                  <line
                    x1={chartData.padL}
                    y1={chartData.padT}
                    x2={chartData.padL}
                    y2={chartData.padT + chartData.plotH}
                    stroke="#64748b"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={chartData.padL}
                    y1={chartData.padT + chartData.plotH}
                    x2={chartData.padL + chartData.plotW}
                    y2={chartData.padT + chartData.plotH}
                    stroke="#64748b"
                    strokeWidth="1.2"
                  />
                  <text
                    x={chartData.padL + 4}
                    y={chartData.padT + 9}
                    fontSize="9.5"
                    fill="#475569"
                  >
                    {chartData.yLabel}
                  </text>
                  <text
                    x={chartData.padL + chartData.plotW - 28}
                    y={chartData.padT + chartData.plotH + 15}
                    fontSize="9.5"
                    fill="#475569"
                  >
                    {chartData.xLabel}
                  </text>

                  {/* True dashed line */}
                  <line
                    x1={chartData.trueLine.x1}
                    y1={chartData.trueLine.y1}
                    x2={chartData.trueLine.x2}
                    y2={chartData.trueLine.y2}
                    stroke="#64748b"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                  />
                  {/* Measured solid line */}
                  <line
                    x1={chartData.measLine.x1}
                    y1={chartData.measLine.y1}
                    x2={chartData.measLine.x2}
                    y2={chartData.measLine.y2}
                    stroke="#2563eb"
                    strokeWidth="2.1"
                  />
                  {/* Recorded points */}
                  {chartData.dots.map((d, i) => (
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
                  {/* Live cursor point */}
                  {chartData.liveDot && (
                    <circle
                      cx={chartData.liveDot.cx}
                      cy={chartData.liveDot.cy}
                      r="4.6"
                      fill="#ef4444"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  )}
                </svg>

                {/* Sampling action buttons */}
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
                    onClick={handleAutoSample}
                    className="flex items-center gap-1 rounded-full bg-blue-600/12 px-2.5 py-1.5 text-[11.5px] font-medium text-blue-700 hover:bg-blue-600/20 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>采 6 组</span>
                  </button>
                  {samples.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSamples([])}
                      aria-label="清空数据点"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-600 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Error Source Diagnosis */}
              <div className="rounded-[18px] bg-white/64 p-3 text-[12px] leading-relaxed text-slate-700 ring-1 ring-white/80">
                <div className="font-semibold text-slate-900">{telemetry.errorSummary}</div>
                {params.mode === 'volt-ammeter-ext' && (
                  <div className="mt-1 tabular-nums text-slate-600">
                    当前电压表分流 Iv = {telemetry.iVoltmeter.toFixed(3)} A（占干路{' '}
                    {telemetry.iTrue > 0
                      ? ((telemetry.iVoltmeter / telemetry.iTrue) * 100).toFixed(1)
                      : '0.0'}
                    %）
                  </div>
                )}
                {params.mode === 'volt-ammeter-ext' && (
                  <div className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    为便于观察，RV 取 {params.rV.toFixed(0)} Ω 的演示值；真实电压表内阻通常约 3 kΩ 或更大，实际分流误差远小于此处。
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Parameters Popover */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[340px] sm:w-[328px] rounded-[26px] p-4 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[14.5px] font-semibold">电源与电表参数</div>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3 text-[12px]">
              {/* Battery Presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '旧电池(大内阻)', e: 1.5, r: 1.2 },
                  { label: '新电池(小内阻)', e: 1.5, r: 0.25 },
                  { label: '双节串联', e: 3.0, r: 1.8 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setSamples([]);
                      setParams((prev) => ({ ...prev, trueE: p.e, trueR: p.r }));
                    }}
                    className="rounded-full bg-white/75 px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium tabular-nums">
                  <span>滑动变阻器阻值 R</span>
                  <span>{telemetry.rLoad.toFixed(2)} Ω</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.wiperPos}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, wiperPos: parseFloat(e.target.value) }))
                  }
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium tabular-nums">
                  <span>电源内阻 r真</span>
                  <span>{params.trueR.toFixed(2)} Ω</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  value={params.trueR}
                  onChange={(e) => {
                    setSamples([]);
                    setParams((prev) => ({ ...prev, trueR: parseFloat(e.target.value) }));
                  }}
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium tabular-nums">
                  <span>电流表内阻 RA</span>
                  <span>{params.rA.toFixed(2)} Ω</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={0.1}
                  max={1.2}
                  step={0.05}
                  value={params.rA}
                  onChange={(e) => {
                    setSamples([]);
                    setParams((prev) => ({ ...prev, rA: parseFloat(e.target.value) }));
                  }}
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between font-medium tabular-nums">
                  <span>电压表内阻 RV（演示取小值）</span>
                  <span>{params.rV.toFixed(0)} Ω</span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={8}
                  max={60}
                  step={1}
                  value={params.rV}
                  onChange={(e) => {
                    setSamples([]);
                    setParams((prev) => ({ ...prev, rV: parseFloat(e.target.value) }));
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="battery-emf-internal-resistance"
            moduleTitle="测定电源电动势和内阻"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Top-Left Live Circuit Schematic */}
      <CircuitSchematicCard
        subtitle={
          params.mode === 'volt-ammeter-ext'
            ? '伏安法（相对电源外接）'
            : params.mode === 'volt-ammeter-int'
              ? '伏安法（相对电源内接）'
              : '安阻法（电阻箱串联）'
        }
      >
        <EmfLabSchematic mode={params.mode} switchClosed={params.switchClosed} />
      </CircuitSchematicCard>

      {/* Bottom Stage Bar with Circuit Topology Switcher */}
      <BottomStageBar
        presets={EMF_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex items-center gap-1 rounded-full p-1">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                  params.mode === tab.id
                    ? 'liquid-glass-active text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />
    </div>
  );
};
