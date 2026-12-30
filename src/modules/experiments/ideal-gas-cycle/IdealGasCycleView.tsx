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
  IdealGasCycleConfig,
  IdealGasCycleLabels,
  IdealGasCycleTelemetry,
  INITIAL_GAS_CYCLE_CONFIG,
  P_LOW_ATM,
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
    sceneRef.current?.restart();
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'graph' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  // SVG coordinates for p-V cycle diagram
  const vToX = (v: number) => 34 + ((v - 0.5) / 3.0) * 218;
  const pToY = (p: number) => 124 - ((p - 0.4) / 3.2) * 104;
  const xMin = vToX(V_MIN_L);
  const xMax = vToX(config.vMaxL);
  const yLow = pToY(P_LOW_ATM);
  const yHigh = pToY(config.pHighAtm);
  const curX = vToX(telemetry.vL);
  const curY = pToY(telemetry.pAtm);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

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
          V = {telemetry.vL.toFixed(2)} L T = {telemetry.tempK.toFixed(0)} K
        </div>
        <div
          ref={thermalRef}
          className={`liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 whitespace-nowrap ${
            telemetry.heatSign.includes('吸热') ? 'text-rose-700' : 'text-sky-700'
          }`}
        >
          {telemetry.heatSign}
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
          p-V 图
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
            <div className="liquid-glass-sheet pointer-events-auto w-[340px] rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight">p-V 循环与做功面积</div>
                  <div className="text-[11px] text-slate-500">{telemetry.stageLabel}</div>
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

              <div className="mb-3 rounded-2xl bg-white/80 p-3 ring-1 ring-white/90">
                <svg viewBox="0 0 272 142" className="w-full">
                  <line x1="30" y1="126" x2="258" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
                  <line x1="30" y1="14" x2="30" y2="126" stroke="#94a3b8" strokeWidth="1.2" />
                  <text x="12" y="20" fontSize="10" fill="#475569">p</text>
                  <text x="252" y="138" fontSize="10" fill="#475569">V</text>

                  {/* Shaded enclosed work area */}
                  <rect
                    x={xMin}
                    y={yHigh}
                    width={xMax - xMin}
                    height={yLow - yHigh}
                    fill="#3b82f6"
                    fillOpacity="0.14"
                    stroke="#2563eb"
                    strokeWidth="2"
                  />
                  <text x={xMin - 12} y={yLow + 4} fontSize="10" fontWeight="700" fill="#334155">A</text>
                  <text x={xMin - 12} y={yHigh + 4} fontSize="10" fontWeight="700" fill="#334155">B</text>
                  <text x={xMax + 6} y={yHigh + 4} fontSize="10" fontWeight="700" fill="#334155">C</text>
                  <text x={xMax + 6} y={yLow + 4} fontSize="10" fontWeight="700" fill="#334155">D</text>

                  <text
                    x={(xMin + xMax) / 2}
                    y={(yLow + yHigh) / 2 + 3}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#1d4ed8"
                  >
                    W净 = {telemetry.netWorkJ.toFixed(0)} J
                  </text>

                  <circle cx={curX} cy={curY} r="5.5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
                </svg>
              </div>

              <div className="mb-2.5 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl bg-white/70 py-2">
                  <div className="text-[10.5px] text-slate-500">压强 p</div>
                  <div className="text-[13.5px] font-semibold tabular-nums">{telemetry.pAtm.toFixed(2)} atm</div>
                </div>
                <div className="rounded-xl bg-white/70 py-2">
                  <div className="text-[10.5px] text-slate-500">体积 V</div>
                  <div className="text-[13.5px] font-semibold tabular-nums">{telemetry.vL.toFixed(2)} L</div>
                </div>
                <div className="rounded-xl bg-white/70 py-2">
                  <div className="text-[10.5px] text-slate-500">温度 T</div>
                  <div className="text-[13.5px] font-semibold tabular-nums text-amber-700">{telemetry.tempK.toFixed(0)} K</div>
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] text-slate-700">
                <div>热力学第一定律 ΔU = Q + W</div>
                <div className="font-medium text-slate-900">
                  {telemetry.deltaUSign} {telemetry.workSign} {telemetry.heatSign}
                </div>
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[312px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">循环参数</div>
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
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="font-medium text-slate-600">微观分子热运动</span>
                  <button
                    type="button"
                    onClick={() => updateConfig({ showMolecules: !config.showMolecules })}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      config.showMolecules
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.07] text-slate-600'
                    }`}
                  >
                    {config.showMolecules ? '显示' : '隐藏'}
                  </button>
                </div>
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
        }
      />
    </div>
  );
};
