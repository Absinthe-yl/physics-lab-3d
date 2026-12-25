import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { evaluateDoubleRod, getSimulationDuration } from './physics';
import { DoubleRodLabelAnchors, DoubleRodScene } from './DoubleRodScene';
import { ParamsPopover } from './components/ParamsPopover';
import { TelemetrySheet } from './components/TelemetrySheet';
import {
  DOUBLE_ROD_CAMERA_PRESETS,
  DoubleRodCameraPresetId,
  DoubleRodConfig,
  DoubleRodMode,
  DoubleRodSnapshot,
  INITIAL_DOUBLE_ROD_CONFIG,
} from './types';

interface DoubleRodViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DoubleRodView: React.FC<DoubleRodViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DoubleRodScene | null>(null);

  const rod1TagRef = useRef<HTMLDivElement | null>(null);
  const rod2TagRef = useRef<HTMLDivElement | null>(null);
  const v1TagRef = useRef<HTMLDivElement | null>(null);
  const v2TagRef = useRef<HTMLDivElement | null>(null);
  const fa1TagRef = useRef<HTMLDivElement | null>(null);
  const fa2TagRef = useRef<HTMLDivElement | null>(null);
  const extFTagRef = useRef<HTMLDivElement | null>(null);
  const width1TagRef = useRef<HTMLDivElement | null>(null);
  const width2TagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<DoubleRodConfig>(INITIAL_DOUBLE_ROD_CONFIG);
  const [snapshot, setSnapshot] = useState<DoubleRodSnapshot>(() =>
    evaluateDoubleRod(INITIAL_DOUBLE_ROD_CONFIG, 0)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.25);
  const [activePreset, setActivePreset] = useState<DoubleRodCameraPresetId>('iso');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'params' | 'data'>('none');

  const duration = getSimulationDuration(config);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new DoubleRodScene(container, INITIAL_DOUBLE_ROD_CONFIG, {
      onSnapshot: (snap) => setSnapshot(snap),
      onLabels: (anchors: DoubleRodLabelAnchors) => {
        applyProjectedStyle(rod1TagRef.current, anchors.rod1);
        applyProjectedStyle(rod2TagRef.current, anchors.rod2);
        applyProjectedStyle(v1TagRef.current, anchors.v1);
        applyProjectedStyle(v2TagRef.current, anchors.v2);
        applyProjectedStyle(fa1TagRef.current, anchors.fa1);
        applyProjectedStyle(fa2TagRef.current, anchors.fa2);
        applyProjectedStyle(extFTagRef.current, anchors.extF);
        applyProjectedStyle(width1TagRef.current, anchors.width1);
        applyProjectedStyle(width2TagRef.current, anchors.width2);
      },
      onScrubTime: () => {
        setPlaying(false);
      },
      onPlaybackEnded: () => {
        setPlaying(false);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    sceneRef.current?.setPlayback(playing, speed);
  }, [playing, speed]);

  const handleConfigPatch = useCallback((patch: Partial<DoubleRodConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleModeChange = useCallback((mode: DoubleRodMode) => {
    setPlaying(false);
    setConfig((prev) => ({ ...prev, mode }));
    sceneRef.current?.seekTime(0);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      if (!prev && snapshot.t >= duration - 0.02) {
        sceneRef.current?.seekTime(0);
      }
      return !prev;
    });
  }, [snapshot.t, duration]);

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.seekTime(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seekTime(0);
    setPlaying(true);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(0.25);
    setConfig(INITIAL_DOUBLE_ROD_CONFIG);
    setActivePreset('iso');
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('iso');
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as DoubleRodCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const timelineDock = (
    <TimelineBar
      time={snapshot.t}
      duration={duration}
      playing={playing}
      speed={speed}
      speeds={[0.1, 0.25, 1]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
      onRestart={handleRestart}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Floating Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={rod1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          ab {snapshot.v1.toFixed(2)} m/s
        </div>

        <div
          ref={rod2TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          cd {snapshot.v2.toFixed(2)} m/s
        </div>

        <div
          ref={v1TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₁
        </div>

        <div
          ref={v2TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₂
        </div>

        <div
          ref={fa1TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub className="text-[9px]">A1</sub> {Math.abs(snapshot.ampere1N).toFixed(2)} N
        </div>

        <div
          ref={fa2TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub className="text-[9px]">A2</sub> {Math.abs(snapshot.ampere2N).toFixed(2)} N
        </div>

        <div
          ref={extFTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {snapshot.extForce2N.toFixed(1)} N
        </div>

        <div
          ref={width1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          L₁ {config.L1.toFixed(1)} m
        </div>

        <div
          ref={width2TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          L₂ {config.L2.toFixed(1)} m
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Controls */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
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
              onClick={() => handleConfigPatch({ showVectors: !config.showVectors })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveHorizontal className="hidden sm:block h-3.5 w-3.5" />
              矢量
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
              onClick={handleReset}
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
                moduleId="unequal-double-rod"
                moduleTitle="不等长双杆模型"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={handleConfigPatch}
                onModeChange={handleModeChange}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <TelemetrySheet
                config={config}
                snapshot={snapshot}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Liquid Glass Camera Presets & Timeline Bar */}
      <BottomStageBar
        presets={DOUBLE_ROD_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
