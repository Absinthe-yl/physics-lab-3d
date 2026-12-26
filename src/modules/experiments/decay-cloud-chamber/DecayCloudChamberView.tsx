import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Compass,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { CloudChamberLabelAnchors, CloudChamberScene } from './CloudChamberScene';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import { CloudChamberPhysics } from './physics';
import {
  CLOUD_CHAMBER_CAMERA_PRESETS,
  CloudChamberCameraPresetId,
  CloudChamberParams,
  CloudChamberSimState,
  DecayMode,
  DEFAULT_CLOUD_CHAMBER_PARAMS,
  TIMELINE_DURATION,
} from './types';

interface DecayCloudChamberViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DecayCloudChamberView: React.FC<DecayCloudChamberViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CloudChamberScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const decayHintRef = useRef<HTMLDivElement | null>(null);
  const lightTagRef = useRef<HTMLDivElement | null>(null);
  const heavyTagRef = useRef<HTMLDivElement | null>(null);
  const radiusLightTagRef = useRef<HTMLDivElement | null>(null);
  const radiusHeavyTagRef = useRef<HTMLDivElement | null>(null);
  const fieldBTagRef = useRef<HTMLDivElement | null>(null);

  const [params, setParams] = useState<CloudChamberParams>(DEFAULT_CLOUD_CHAMBER_PARAMS);
  const physics = useMemo(() => new CloudChamberPhysics(params), [params]);

  const [simState, setSimState] = useState<CloudChamberSimState>(() => physics.sample(0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [showVectors, setShowVectors] = useState(true);
  const [activePreset, setActivePreset] = useState<CloudChamberCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const isCustomParams =
    params.scaleMode !== DEFAULT_CLOUD_CHAMBER_PARAMS.scaleMode ||
    params.customChargeRatio !== DEFAULT_CLOUD_CHAMBER_PARAMS.customChargeRatio ||
    Math.abs(params.bField - DEFAULT_CLOUD_CHAMBER_PARAMS.bField) > 1e-3;

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CloudChamberScene(container, DEFAULT_CLOUD_CHAMBER_PARAMS, {
      onStateChange: (nextState) => {
        setSimState(nextState);
        if (nextState.t >= TIMELINE_DURATION - 1e-4) {
          setPlaying(false);
        }
      },
      onLabels: (anchors: CloudChamberLabelAnchors) => {
        applyProjectedStyle(decayHintRef.current, anchors.decayHint);
        applyProjectedStyle(lightTagRef.current, anchors.lightTag);
        applyProjectedStyle(heavyTagRef.current, anchors.heavyTag);
        applyProjectedStyle(radiusLightTagRef.current, anchors.radiusLightTag);
        applyProjectedStyle(radiusHeavyTagRef.current, anchors.radiusHeavyTag);
        applyProjectedStyle(fieldBTagRef.current, anchors.fieldBTag);
      },
      onTriggerDecay: () => {
        setPlaying(true);
        sceneRef.current?.setPlaying(true);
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
    sceneRef.current?.updateParams(params);
  }, [params]);

  useEffect(() => {
    sceneRef.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    sceneRef.current?.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    sceneRef.current?.setShowVectors(showVectors);
  }, [showVectors]);

  const handleModeChange = useCallback((mode: DecayMode) => {
    setParams((prev) => ({ ...prev, mode }));
    sceneRef.current?.seek(0);
    setPlaying(true);
    sceneRef.current?.setPlaying(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (next && simState.t >= TIMELINE_DURATION - 0.01) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t]);

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seek(0);
    setPlaying(true);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CloudChamberCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleResetAll = useCallback(() => {
    setPlaying(false);
    setParams(DEFAULT_CLOUD_CHAMBER_PARAMS);
    setSpeed(1.0);
    setShowVectors(true);
    setActivePreset('overview');
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setShowVectors(true);
    sceneRef.current?.seek(0);
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const { spec } = physics.derived;
  const isAlpha = params.mode === 'alpha';

  const timelineDock = (
    <TimelineBar
      time={simState.t}
      duration={TIMELINE_DURATION}
      playing={playing}
      speed={speed}
      speeds={[0.25, 0.5, 1, 2]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
      onRestart={handleRestart}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-bleed 3D Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={decayHintRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-3 py-1 text-[11.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          点击母核 {spec.parentSymbol} 触发 {spec.modeLabel}
        </div>

        <div
          ref={lightTagRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            isAlpha ? 'text-sky-700' : 'text-cyan-700'
          }`}
        >
          {isAlpha ? `α 粒子 ${spec.lightSymbol}` : `β 粒子 ${spec.lightSymbol}`}
        </div>

        <div
          ref={heavyTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          新核 {spec.daughterSymbol}
        </div>

        <div
          ref={radiusLightTagRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums opacity-0 ${
            isAlpha ? 'text-sky-700' : 'text-cyan-700'
          }`}
        >
          {isAlpha ? 'R_α' : 'R_β'}
        </div>

        <div
          ref={radiusHeavyTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          R_新
        </div>

        <div
          ref={fieldBTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0"
        >
          匀强磁场 B ⊗
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (Top-Left kept completely clear) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Alpha / Beta Segmented Glass Pill */}
            <div className="liquid-glass flex items-center gap-0.5 rounded-full p-1">
              <button
                type="button"
                onClick={() => handleModeChange('alpha')}
                className={`rounded-full px-2.5 sm:px-3 py-1 text-[11.5px] sm:text-[12px] font-medium transition-all duration-200 cursor-pointer ${
                  isAlpha
                    ? 'liquid-glass-active text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                α 衰变（外切圆）
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('beta')}
                className={`rounded-full px-2.5 sm:px-3 py-1 text-[11.5px] sm:text-[12px] font-medium transition-all duration-200 cursor-pointer ${
                  !isAlpha
                    ? 'liquid-glass-active text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                β 衰变（内切圆）
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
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
              onClick={() => setShowVectors((v) => !v)}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Compass className="hidden sm:block h-3.5 w-3.5" />
              矢量
            </button>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                activePopover === 'data'
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Activity className="hidden sm:block h-3.5 w-3.5" />
              数据
            </button>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                activePopover === 'params'
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
              参数
              {isCustomParams && (
                <span className="text-[10px] font-semibold text-amber-600">改</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleResetAll}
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
                moduleId="decay-cloud-chamber"
                moduleTitle="α 与 β 衰变磁场双圆"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                params={params}
                derived={physics.derived}
                state={simState}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsSheet
                params={params}
                onChange={(patch) => setParams((prev) => ({ ...prev, ...patch }))}
                onResetDefaults={() =>
                  setParams((prev) => ({
                    ...DEFAULT_CLOUD_CHAMBER_PARAMS,
                    mode: prev.mode,
                  }))
                }
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={CLOUD_CHAMBER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
