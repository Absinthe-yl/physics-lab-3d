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
import { evaluateSingleRod, getSimulationDuration } from './physics';
import { SingleRodLabelAnchors, SingleRodScene } from './SingleRodScene';
import { ParamsPopover } from './components/ParamsPopover';
import { TelemetrySheet } from './components/TelemetrySheet';
import {
  INITIAL_SINGLE_ROD_CONFIG,
  SINGLE_ROD_CAMERA_PRESETS,
  SINGLE_ROD_MODE_LABELS,
  SingleRodCameraPresetId,
  SingleRodConfig,
  SingleRodMode,
  SingleRodSnapshot,
} from './types';

interface SingleRodViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const MODE_ORDER: SingleRodMode[] = [
  'resistor',
  'capacitor-force',
  'capacitor-discharge',
];

export const SingleRodView: React.FC<SingleRodViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SingleRodScene | null>(null);

  const rodTagRef = useRef<HTMLDivElement | null>(null);
  const elementTagRef = useRef<HTMLDivElement | null>(null);
  const velTagRef = useRef<HTMLDivElement | null>(null);
  const ampereTagRef = useRef<HTMLDivElement | null>(null);
  const extFTagRef = useRef<HTMLDivElement | null>(null);
  const capPlusTagRef = useRef<HTMLDivElement | null>(null);
  const capMinusTagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SingleRodConfig>(INITIAL_SINGLE_ROD_CONFIG);
  const [snapshot, setSnapshot] = useState<SingleRodSnapshot>(() =>
    evaluateSingleRod(INITIAL_SINGLE_ROD_CONFIG, 0)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] = useState<SingleRodCameraPresetId>('iso');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'params' | 'data'>('none');

  const duration = getSimulationDuration(config);
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const timeRef = useRef(snapshot.t);
  timeRef.current = snapshot.t;

  const togglePlayInternal = useCallback(() => {
    setPlaying((prev) => {
      if (!prev && timeRef.current >= durationRef.current - 0.02) {
        sceneRef.current?.seekTime(0);
      }
      return !prev;
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SingleRodScene(container, INITIAL_SINGLE_ROD_CONFIG, {
      onSnapshot: (snap) => {
        setSnapshot(snap);
      },
      onLabels: (anchors: SingleRodLabelAnchors) => {
        applyProjectedStyle(rodTagRef.current, anchors.rod);
        applyProjectedStyle(elementTagRef.current, anchors.element);
        applyProjectedStyle(velTagRef.current, anchors.vel);
        applyProjectedStyle(ampereTagRef.current, anchors.ampere);
        applyProjectedStyle(extFTagRef.current, anchors.extForce);
        applyProjectedStyle(capPlusTagRef.current, anchors.capPlus);
        applyProjectedStyle(capMinusTagRef.current, anchors.capMinus);
      },
      onScrubTime: () => {
        setPlaying(false);
      },
      onTogglePlay: () => {
        setPlaying((prev) => {
          if (!prev && timeRef.current >= durationRef.current - 0.02) {
            sceneRef.current?.seekTime(0);
          }
          return !prev;
        });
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

  const handleConfigPatch = useCallback((patch: Partial<SingleRodConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleModeChange = useCallback((mode: SingleRodMode) => {
    setPlaying(false);
    setConfig((prev) => ({ ...prev, mode }));
    sceneRef.current?.seekTime(0);
  }, []);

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
    setSpeed(0.5);
    setConfig(INITIAL_SINGLE_ROD_CONFIG);
    setActivePreset('iso');
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('iso');
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SingleRodCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const timelineDock = (
    <TimelineBar
      time={snapshot.t}
      duration={duration}
      playing={playing}
      speed={speed}
      speeds={[0.25, 0.5, 1]}
      onTogglePlay={togglePlayInternal}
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
          ref={rodTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          ab {snapshot.v.toFixed(2)} m/s
        </div>

        <div
          ref={elementTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {config.mode === 'resistor'
            ? `R ${config.resistance.toFixed(1)} Ω  I ${Math.abs(snapshot.currentA).toFixed(2)} A`
            : `C ${config.capacitance.toFixed(2)} F  U ${snapshot.capVoltageV.toFixed(2)} V`}
        </div>

        <div
          ref={velTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v
        </div>

        <div
          ref={ampereTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub className="text-[9px]">安</sub> {Math.abs(snapshot.ampereN).toFixed(2)} N
        </div>

        <div
          ref={extFTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {snapshot.extForceN.toFixed(1)} N
        </div>

        <div
          ref={capPlusTagRef}
          className="absolute left-0 top-0 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600/90 text-[12px] font-bold text-white shadow-xs opacity-0"
        >
          +
        </div>

        <div
          ref={capMinusTagRef}
          className="absolute left-0 top-0 flex h-5 w-5 items-center justify-center rounded-full bg-sky-600/90 text-[12px] font-bold text-white shadow-xs opacity-0"
        >
          -
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Controls */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          {/* Action Capsule Row */}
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

          {/* 3-Mode Liquid Glass Segmented Pill */}
          <div className="liquid-glass pointer-events-auto inline-flex items-center rounded-full p-1 text-[11.5px] sm:text-[12px] font-medium">
            {MODE_ORDER.map((mode) => {
              const active = config.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleModeChange(mode)}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900/90 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {SINGLE_ROD_MODE_LABELS[mode]}
                </button>
              );
            })}
          </div>

          {activePopover === 'notes' && (
            <div className="flex w-full justify-center sm:justify-end">
              <NotesSheet
                moduleId="single-rod-rail"
                moduleTitle="单棒电容与单棒电阻导轨"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={handleConfigPatch}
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
        presets={SINGLE_ROD_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
