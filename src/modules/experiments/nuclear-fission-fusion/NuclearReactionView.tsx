import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { evaluateNuclearReaction } from './physics';
import { NuclearReactionScene } from './NuclearReactionScene';
import {
  INITIAL_NUCLEAR_CONFIG,
  NUCLEAR_CAMERA_PRESETS,
  NuclearMode,
  NuclearPresetId,
  NuclearReactionConfig,
  NuclearReactionLabels,
  NuclearReactionTelemetry,
} from './types';

interface NuclearReactionViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = evaluateNuclearReaction(INITIAL_NUCLEAR_CONFIG);

export const NuclearReactionView: React.FC<NuclearReactionViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NuclearReactionScene | null>(null);

  const rodRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<NuclearReactionConfig>(INITIAL_NUCLEAR_CONFIG);
  const [telemetry, setTelemetry] = useState<NuclearReactionTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<NuclearPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new NuclearReactionScene(container, INITIAL_NUCLEAR_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: NuclearReactionLabels) => {
        applyProjectedStyle(rodRef.current, labels.controlRod);
        applyProjectedStyle(coreRef.current, labels.coreBadge);
      },
      onControlRodDrag: (controlRodDepth) =>
        setConfig((prev) => ({ ...prev, controlRodDepth })),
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

  const updateConfig = useCallback((patch: Partial<NuclearReactionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectMode = useCallback((mode: NuclearMode) => {
    setConfig((prev) => ({ ...prev, mode }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_NUCLEAR_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Mode + Moderator Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => handleSelectMode('fission')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.mode === 'fission'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            重核裂变
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('fusion')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.mode === 'fusion'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            轻核聚变
          </button>
          {config.mode === 'fission' && (
            <>
              <div className="mx-0.5 h-4 w-px bg-slate-900/10" />
              <button
                type="button"
                onClick={() => updateConfig({ moderatorOn: !config.moderatorOn })}
                className={`rounded-full px-2.5 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                  config.moderatorOn
                    ? 'bg-slate-900 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {config.moderatorOn ? '慢化剂 开（热中子）' : '慢化剂 关（快中子）'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Projected 3D Labels */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={rodRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          拖拽镉控制棒 吸收中子 {Math.round(telemetry.controlRodDepth * 100)}%
        </div>
        <div
          ref={coreRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'fission'
            ? `增殖因数 k = ${telemetry.kEff.toFixed(2)} ${telemetry.fissionState}`
            : telemetry.fusionIgnited
              ? `T = ${telemetry.plasmaTemp107K}×10⁷ K 克服库仑斥力聚变`
              : `T = ${telemetry.plasmaTemp107K}×10⁷ K 温度不足被排斥`}
        </div>
      </div>

      {/* Top-Right Control Bar */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="fixed right-3 top-3 z-30 flex items-center gap-1.5 sm:right-6 sm:top-5"
      >
        <button
          type="button"
          onClick={() => togglePopover('data')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'data'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          比结合能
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
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[348px] rounded-[26px] p-4 text-slate-900 sm:w-[364px] sm:p-5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">比结合能曲线与释能原理</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mb-2.5 rounded-2xl bg-white/80 px-3 py-2 text-center text-[13px] font-semibold text-blue-900 ring-1 ring-white/90">
                {telemetry.reactionEquation}
              </div>

              {/* Binding Energy per Nucleon Curve SVG */}
              <div className="mb-3 rounded-2xl bg-white/80 p-2.5 ring-1 ring-white/90">
                <svg viewBox="0 0 280 112" className="w-full">
                  <line x1="28" y1="94" x2="266" y2="94" stroke="#94a3b8" strokeWidth="1.2" />
                  <line x1="28" y1="12" x2="28" y2="94" stroke="#94a3b8" strokeWidth="1.2" />
                  <text x="4" y="18" fontSize="8.5" fill="#475569">MeV</text>
                  <text x="242" y="106" fontSize="8.5" fill="#475569">质量数 A</text>
                  {/* Iconic binding energy curve peaking at Fe-56 */}
                  <path
                    d="M 34 86 Q 44 30, 56 32 Q 72 22, 92 20 Q 150 22, 250 36"
                    fill="none"
                    stroke="#334155"
                    strokeWidth="2"
                  />
                  {/* Fe-56 Peak */}
                  <circle cx="92" cy="20" r="3.5" fill="#0f172a" />
                  <text x="92" y="14" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0f172a">⁵⁶Fe 最稳定</text>

                  {/* Fusion highlight: D/T -> He-4 */}
                  <circle cx="38" cy="76" r="4" fill={config.mode === 'fusion' ? '#e11d48' : '#94a3b8'} />
                  <circle cx="52" cy="36" r="4" fill={config.mode === 'fusion' ? '#10b981' : '#94a3b8'} />
                  <text x="40" y="90" fontSize="8" fill="#475569">²H/³H</text>
                  <text x="58" y="42" fontSize="8" fill="#059669">⁴He</text>

                  {/* Fission highlight: U-235 -> Ba/Kr */}
                  <circle cx="246" cy="35" r="4" fill={config.mode === 'fission' ? '#2563eb' : '#94a3b8'} />
                  <circle cx="155" cy="23" r="4" fill={config.mode === 'fission' ? '#10b981' : '#94a3b8'} />
                  <text x="242" y="49" textAnchor="middle" fontSize="8" fill="#1d4ed8">²³⁵U</text>
                  <text x="155" y="17" textAnchor="middle" fontSize="8" fill="#059669">Ba / Kr</text>
                </svg>
              </div>

              <div className="mb-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-2.5 ring-1 ring-white/90">
                  <div className="text-[10.5px] text-slate-500">单次释放核能 ΔE</div>
                  <div className="mt-0.5 text-[19px] font-semibold tabular-nums text-amber-700">
                    {telemetry.energyReleaseMev.toFixed(1)} MeV
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-2.5 ring-1 ring-white/90">
                  <div className="text-[10.5px] text-slate-500">平均每核子释能</div>
                  <div className="mt-0.5 text-[19px] font-semibold tabular-nums text-emerald-700">
                    {telemetry.energyPerNucleonMev.toFixed(2)} MeV
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                无论是轻核聚变还是重核裂变，产物都更靠近 ⁵⁶Fe 峰顶（比结合能增大），质量亏损 Δm = {telemetry.massDefectU} u 转化为核能
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">物理变量控制</div>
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
                {config.mode === 'fission' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600">石墨慢化剂（减速中子）</span>
                      <button
                        type="button"
                        onClick={() => updateConfig({ moderatorOn: !config.moderatorOn })}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                          config.moderatorOn
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-900/[0.07] text-slate-600'
                        }`}
                      >
                        {config.moderatorOn ? '开启' : '关闭'}
                      </button>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">镉控制棒插入深度</span>
                        <span className="font-semibold tabular-nums text-rose-700">
                          {Math.round(config.controlRodDepth * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0}
                        max={1}
                        step={0.04}
                        value={config.controlRodDepth}
                        onChange={(e) =>
                          updateConfig({ controlRodDepth: parseFloat(e.target.value) })
                        }
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">等离子体温度 T</span>
                      <span className="font-semibold tabular-nums text-amber-700">
                        {config.plasmaTemp107K}×10⁷ K
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={2}
                      max={20}
                      step={1}
                      value={config.plasmaTemp107K}
                      onChange={(e) =>
                        updateConfig({ plasmaTemp107K: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="nuclear-fission-fusion"
              moduleTitle="重核裂变与轻核聚变"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={NUCLEAR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as NuclearPresetId);
          sceneRef.current?.setCameraPreset(id as NuclearPresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
