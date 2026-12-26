import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { BohrAtomScene, BohrLabelAnchors } from './BohrAtomScene';
import { DataSheet } from './components/DataSheet';
import { EnergyLevelDiagram } from './components/EnergyLevelDiagram';
import { ExcitationSheet } from './components/ExcitationSheet';
import { ALL_LEVELS } from './physics';
import {
  BOHR_CAMERA_PRESETS,
  BohrCameraPresetId,
  BohrSimState,
  EnergyLevelN,
  ExcitationMode,
} from './types';

interface BohrHydrogenAtomViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_SIM_STATE: BohrSimState = {
  currentN: 1,
  ionized: false,
  hoveredN: null,
  draggingElectron: false,
  dragTargetN: null,
  lastTransition: null,
  lastExcitation: null,
  photonInFlight: false,
  photonLabel: '',
  photonColor: '#2563eb',
};

export const BohrHydrogenAtomView: React.FC<BohrHydrogenAtomViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BohrAtomScene | null>(null);

  // 3D-tracked floating glass pills (60fps imperative DOM updates)
  const nucleusTagRef = useRef<HTMLDivElement | null>(null);
  const electronTagRef = useRef<HTMLDivElement | null>(null);
  const photonTagRef = useRef<HTMLDivElement | null>(null);

  const [simState, setSimState] = useState<BohrSimState>(INITIAL_SIM_STATE);
  const [playing, setPlaying] = useState(true);
  const [activePreset, setActivePreset] = useState<BohrCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'excitation'>(
    'none'
  );

  // Excitation sheet controls
  const [excitationMode, setExcitationMode] = useState<ExcitationMode>('photon');
  const [inputEv, setInputEv] = useState(10.2);

  // Mount 3D scene
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BohrAtomScene(container, {
      onStateChange: (nextState) => {
        setSimState(nextState);
      },
      onLabels: (anchors: BohrLabelAnchors) => {
        applyProjectedStyle(nucleusTagRef.current, anchors.nucleusTag);
        applyProjectedStyle(electronTagRef.current, anchors.electronTag);
        applyProjectedStyle(photonTagRef.current, anchors.photonTag);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setPlaying(playing);
  }, [playing]);

  const handleSelectLevel = useCallback((target: EnergyLevelN | 'inf') => {
    sceneRef.current?.jumpToLevel(target);
  }, []);

  const handleFireExcitation = useCallback(() => {
    sceneRef.current?.fireExcitation(excitationMode, inputEv);
  }, [excitationMode, inputEv]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BohrCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleResetAll = useCallback(() => {
    setPlaying(true);
    setActivePreset('overview');
    setExcitationMode('photon');
    setInputEv(10.2);
    sceneRef.current?.reset();
  }, []);

  const orbitQuickBar = (
    <div className="liquid-glass flex items-center justify-center gap-1 rounded-full px-1.5 py-1">
      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        title={playing ? '暂停绕核运动' : '继续绕核运动'}
        aria-label={playing ? '暂停绕核运动' : '继续绕核运动'}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/90 text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />}
      </button>

      <div className="mx-0.5 h-4 w-[1px] bg-slate-900/10" />

      {ALL_LEVELS.map((n) => {
        const active = !simState.ionized && simState.currentN === n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => handleSelectLevel(n)}
            className={`rounded-full px-2.5 py-1 text-[11.5px] sm:text-[12px] font-medium tabular-nums transition-all duration-150 cursor-pointer ${
              active
                ? 'liquid-glass-active text-blue-700 font-semibold'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            n={n}
          </button>
        );
      })}
    </div>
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
          ref={nucleusTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0"
        >
          +e 氢核
        </div>

        <div
          ref={electronTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          {simState.draggingElectron && simState.dragTargetN !== null
            ? `松手跃迁至 n = ${simState.dragTargetN}`
            : simState.ionized
              ? 'e⁻ 自由电子'
              : `e⁻ n = ${simState.currentN}`}
        </div>

        <div
          ref={photonTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0"
          style={{ color: simState.photonColor }}
        >
          {simState.photonLabel}
        </div>
      </div>

      {/* Desktop Left Floating Interactive Energy Level Diagram (below Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed left-5 top-[72px] z-20 hidden sm:block"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <EnergyLevelDiagram
            currentN={simState.currentN}
            ionized={simState.ionized}
            hoveredN={simState.hoveredN}
            lastTransition={simState.lastTransition}
            onSelectLevel={handleSelectLevel}
            compact
          />
        </div>
      )}

      {/* Minimal Top-Right Floating Glass Controls (Clears Top-Left Home Button on Mobile) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'excitation' ? 'none' : 'excitation'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[11.5px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'excitation'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Sparkles className="hidden sm:block h-3.5 w-3.5" />
            激发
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
            <span className="sm:hidden">能级</span>
            <span className="hidden sm:inline">数据</span>
          </button>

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
            onClick={handleResetAll}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {activePopover === 'excitation' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ExcitationSheet
              currentN={simState.currentN}
              ionized={simState.ionized}
              mode={excitationMode}
              inputEv={inputEv}
              lastResult={simState.lastExcitation}
              onModeChange={setExcitationMode}
              onInputEvChange={setInputEv}
              onFire={handleFireExcitation}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <DataSheet
              state={simState}
              onSelectLevel={handleSelectLevel}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="bohr-hydrogen-atom"
              moduleTitle="玻尔氢原子能级跃迁"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Camera Presets & Orbit Quick Selector */}
      <BottomStageBar
        presets={BOHR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={orbitQuickBar}
      />
    </div>
  );
};
