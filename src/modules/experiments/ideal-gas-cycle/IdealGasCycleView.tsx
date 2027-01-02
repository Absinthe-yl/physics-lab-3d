import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { evaluateGasCycle } from './physics';
import { IdealGasCycleScene } from './IdealGasCycleScene';
import {
  CYCLE_DURATION,
  GAS_CYCLE_CAMERA_PRESETS,
  GasCyclePresetId,
  GasGraphKind,
  GasProcessMode,
  IdealGasCycleConfig,
  IdealGasCycleLabels,
  IdealGasCycleTelemetry,
  INITIAL_GAS_CYCLE_CONFIG,
  P_LOW_ATM,
  T_A_K,
  V_MIN_L,
} from './types';

interface IdealGasCycleViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY: IdealGasCycleTelemetry = {
  ...evaluateGasCycle(0.4, INITIAL_GAS_CYCLE_CONFIG),
  playing: true,
  speed: 0.5,
};

const PROCESS_TABS: Array<{ id: GasProcessMode; label: string }> = [
  { id: 'cycle', label: '四步循环' },
  { id: 'isothermal', label: '等温' },
  { id: 'isobaric', label: '等压' },
  { id: 'isochoric', label: '等容' },
];

export const IdealGasCycleView: React.FC<IdealGasCycleViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<IdealGasCycleScene | null>(null);

  const pistonRef = useRef<HTMLDivElement | null>(null);
  const chamberRef = useRef<HTMLDivElement | null>(null);
  const thermalRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<IdealGasCycleConfig>(INITIAL_GAS_CYCLE_CONFIG);
  const [telemetry, setTelemetry] = useState<IdealGasCycleTelemetry>(INITIAL_TELEMETRY);
  const [graphKind, setGraphKind] = useState<GasGraphKind>('pv');
  const [activePreset, setActivePreset] = useState<GasCyclePresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'graph' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new IdealGasCycleScene(container, INITIAL_GAS_CYCLE_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: IdealGasCycleLabels) => {
        applyProjectedStyle(pistonRef.current, labels.piston);
        applyProjectedStyle(chamberRef.current, labels.chamber);
        applyProjectedStyle(thermalRef.current, labels.thermalBase);
      },
      onVolumeDrag: (singleVolumeL) =>
        setConfig((prev) => ({ ...prev, singleVolumeL })),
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

  const updateConfig = useCallback((patch: Partial<IdealGasCycleConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_GAS_CYCLE_CONFIG);
    setGraphKind('pv');
    sceneRef.current?.restart();
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'graph' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  // Compute SVG vertices for p-V, p-T, and V-T graphs of the 4-stage cycle A-B-C-D!
  const pH = config.pHighAtm;
  const vM = config.vMaxL;
  const tA = T_A_K;
  const tB = T_A_K * pH;
  const tC = T_A_K * pH * vM;
  const tD = T_A_K * vM;

  const mapV = (v: number) => 34 + ((v - 0.5) / 2.9) * 214;
  const mapP = (p: number) => 124 - ((p - 0.4) / 3.4) * 104;
  const mapT = (t: number) => 34 + (t / Math.max(1800, tC * 1.1)) * 214;
  const mapVY = (v: number) => 124 - ((v - 0.4) / 2.9) * 104;

  const renderGraphSvg = () => {
    if (graphKind === 'pv') {
      const x1 = mapV(V_MIN_L);
      const x2 = mapV(vM);
      const y1 = mapP(P_LOW_ATM);
      const y2 = mapP(pH);
      return (
        <svg viewBox="0 0 272 142" className="w-full">
          <line x1="30" y1="126" x2="258" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
          <line x1="30" y1="14" x2="30" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="12" y="20" fontSize="10" fill="#475569">p</text>
          <text x="252" y="138" fontSize="10" fill="#475569">V</text>
          {config.processMode === 'cycle' && (
            <>
              <rect x={x1} y={y2} width={x2 - x1} height={y1 - y2} fill="#3b82f6" fillOpacity="0.14" stroke="#2563eb" strokeWidth="2" />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 3} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#1d4ed8">
                面积 = W净 = {telemetry.netWorkJ.toFixed(0)} J
              </text>
            </>
          )}
          <circle cx={mapV(telemetry.vL)} cy={mapP(telemetry.pAtm)} r="5.5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      );
    }

    if (graphKind === 'pt') {
      const pts = `${mapT(tA)},${mapP(P_LOW_ATM)} ${mapT(tB)},${mapP(pH)} ${mapT(tC)},${mapP(pH)} ${mapT(tD)},${mapP(P_LOW_ATM)}`;
      return (
        <svg viewBox="0 0 272 142" className="w-full">
          <line x1="30" y1="126" x2="258" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
          <line x1="30" y1="14" x2="30" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="12" y="20" fontSize="10" fill="#475569">p</text>
          <text x="252" y="138" fontSize="10" fill="#475569">T</text>
          {config.processMode === 'cycle' && (
            <polygon points={pts} fill="#f59e0b" fillOpacity="0.12" stroke="#d97706" strokeWidth="2" />
          )}
          <circle cx={mapT(telemetry.tempK)} cy={mapP(telemetry.pAtm)} r="5.5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      );
    }

    // V-T graph
    const pts = `${mapT(tA)},${mapVY(V_MIN_L)} ${mapT(tB)},${mapVY(V_MIN_L)} ${mapT(tC)},${mapVY(vM)} ${mapT(tD)},${mapVY(vM)}`;
    return (
      <svg viewBox="0 0 272 142" className="w-full">
        <line x1="30" y1="126" x2="258" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
        <line x1="30" y1="14" x2="30" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
        <text x="12" y="20" fontSize="10" fill="#475569">V</text>
        <text x="252" y="138" fontSize="10" fill="#475569">T</text>
        {config.processMode === 'cycle' && (
          <polygon points={pts} fill="#10b981" fillOpacity="0.12" stroke="#059669" strokeWidth="2" />
        )}
        <circle cx={mapT(telemetry.tempK)} cy={mapVY(telemetry.vL)} r="5.5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
      </svg>
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center 4-Process Switcher Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          {PROCESS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => updateConfig({ processMode: tab.id })}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                config.processMode === tab.id
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Projected 3D Labels */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={pistonRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 whitespace-nowrap"
        >
          {telemetry.stageLabel} ({telemetry.workSign})
        </div>
        <div
          ref={chamberRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0 tabular-nums whitespace-nowrap"
        >
          p = {telemetry.pAtm.toFixed(2)} atm V = {telemetry.vL.toFixed(2)} L T = {telemetry.tempK.toFixed(0)} K
        </div>
        <div
          ref={thermalRef}
          className={`liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 whitespace-nowrap ${
            telemetry.heatSign.includes('吸热') ? 'text-rose-700' : 'text-sky-700'
          }`}
        >
          {telemetry.heatSign} {telemetry.deltaUSign}
        </div>
      </div>

      {/* Top-Right Control Bar */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="fixed right-3 top-3 z-30 flex items-center gap-1.5 sm:right-6 sm:top-5"
      >
        <button
          type="button"
          onClick={() => togglePopover('graph')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'graph'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          三图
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

      {/* Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'graph' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[344px] rounded-[26px] p-4 text-slate-900 sm:w-[360px] sm:p-5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">状态图像三图互转</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* p-V / p-T / V-T switcher */}
              <div className="mb-2.5 grid grid-cols-3 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
                {([
                  ['pv', 'p-V 图'],
                  ['pt', 'p-T 图'],
                  ['vt', 'V-T 图'],
                ] as Array<[GasGraphKind, string]>).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGraphKind(id)}
                    className={`rounded-full py-1 transition cursor-pointer ${
                      graphKind === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mb-3 rounded-2xl bg-white/80 p-3 ring-1 ring-white/90">
                {renderGraphSvg()}
                <div className="mt-1 text-center text-[10.5px] text-slate-500">
                  {graphKind === 'pv'
                    ? 'p-V 图围成面积等于气体对外净功'
                    : graphKind === 'pt'
                      ? '注意：p-T 图斜率越大体积越小，围成面积不是功'
                      : '注意：V-T 图过原点直线为等压线，斜率越大压强越小'}
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                <div className="font-medium text-slate-900">
                  {telemetry.deltaUSign} {telemetry.workSign} {telemetry.heatSign}
                </div>
                <div>{telemetry.lawSummary}</div>
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">热力学变量控制</div>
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
                {config.processMode === 'cycle' ? (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">高压段压强 pB</span>
                        <span className="font-semibold tabular-nums">{config.pHighAtm.toFixed(1)} atm</span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={1.6}
                        max={3.2}
                        step={0.1}
                        value={config.pHighAtm}
                        onChange={(e) => updateConfig({ pHighAtm: parseFloat(e.target.value) })}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">最大膨胀体积 VC</span>
                        <span className="font-semibold tabular-nums">{config.vMaxL.toFixed(1)} L</span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={1.6}
                        max={3.0}
                        step={0.1}
                        value={config.vMaxL}
                        onChange={(e) => updateConfig({ vMaxL: parseFloat(e.target.value) })}
                      />
                    </div>
                  </>
                ) : config.processMode === 'isochoric' ? (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">热力学温度 T</span>
                      <span className="font-semibold tabular-nums text-amber-700">{config.singleTempK} K</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={250}
                      max={900}
                      step={10}
                      value={config.singleTempK}
                      onChange={(e) => updateConfig({ singleTempK: parseFloat(e.target.value) })}
                    />
                  </div>
                ) : (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">气缸体积 V（可 3D 拖活塞）</span>
                      <span className="font-semibold tabular-nums text-rose-700">{config.singleVolumeL.toFixed(2)} L</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.9}
                      max={2.8}
                      step={0.05}
                      value={config.singleVolumeL}
                      onChange={(e) => updateConfig({ singleVolumeL: parseFloat(e.target.value) })}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="ideal-gas-cycle"
              moduleTitle="理想气体循环过程"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={GAS_CYCLE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as GasCyclePresetId);
          sceneRef.current?.setCameraPreset(id as GasCyclePresetId);
        }}
        onToggleFocus={onToggleFocus}
        centerSlot={
          config.processMode === 'cycle' ? (
            <TimelineBar
              time={telemetry.progress}
              duration={CYCLE_DURATION}
              playing={telemetry.playing}
              speed={telemetry.speed}
              speeds={[0.25, 0.5, 1]}
              onTogglePlay={() => sceneRef.current?.setPlaying(!telemetry.playing)}
              onSeek={(t) => sceneRef.current?.seek(t)}
              onSpeedChange={(s) => sceneRef.current?.setSpeed(s)}
              onRestart={() => sceneRef.current?.restart()}
            />
          ) : undefined
        }
      />
    </div>
  );
};
