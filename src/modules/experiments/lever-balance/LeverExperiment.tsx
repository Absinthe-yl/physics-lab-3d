import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Minus,
  MoveVertical,
  NotebookPen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import {
  ExperimentRecord,
  LEVER_CAMERA_PRESETS,
  LeverCameraPresetId,
  LeverConfig,
  LeverTelemetry,
  MAX_DIST_CM,
  MAX_WEIGHTS_PER_SIDE,
  MIN_DIST_CM,
} from './types';
import { LabelAnchors, LeverScene, WeightDropAction } from './LeverScene';
import { DataSheet } from './components/DataSheet';
import { LevelPopover } from './components/LevelPopover';

const INITIAL_CONFIG: LeverConfig = {
  leftCount: 2,
  leftDistCm: 15.0,
  rightCount: 3,
  rightDistCm: 10.0,
  leftNutMm: 6,
  rightNutMm: 6,
  gravity: 10,
  showVectors: false,
};

const INITIAL_TELEMETRY: LeverTelemetry = {
  thetaRad: 0,
  thetaDeg: 0,
  omegaRad: 0,
  leftForceN: 1.0,
  rightForceN: 1.5,
  leftArmCm: 15.0,
  rightArmCm: 10.0,
  leftTorqueNcm: 15.0,
  rightTorqueNcm: 15.0,
  nutTorqueNcm: 0,
  status: 'balanced',
};

interface LeverExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const LeverExperiment: React.FC<LeverExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LeverScene | null>(null);

  const leftClipTagRef = useRef<HTMLDivElement | null>(null);
  const rightClipTagRef = useRef<HTMLDivElement | null>(null);
  const nutTagRef = useRef<HTMLDivElement | null>(null);
  const f1TagRef = useRef<HTMLDivElement | null>(null);
  const f2TagRef = useRef<HTMLDivElement | null>(null);
  const l1TagRef = useRef<HTMLDivElement | null>(null);
  const l2TagRef = useRef<HTMLDivElement | null>(null);
  const dropHintTagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<LeverConfig>(INITIAL_CONFIG);
  const [telemetry, setTelemetry] = useState<LeverTelemetry>(INITIAL_TELEMETRY);
  const [records, setRecords] = useState<ExperimentRecord[]>([]);
  const [activePreset, setActivePreset] = useState<LeverCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'level'>('none');

  const nextIdRef = useRef(1);

  const handleConfigPatch = useCallback((patch: Partial<LeverConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const leverScene = new LeverScene(container, INITIAL_CONFIG, {
      onTelemetry: (t) => setTelemetry(t),
      onLabels: (anchors: LabelAnchors) => {
        applyProjectedStyle(leftClipTagRef.current, anchors.leftClip);
        applyProjectedStyle(rightClipTagRef.current, anchors.rightClip);
        applyProjectedStyle(nutTagRef.current, anchors.rightNut);
        applyProjectedStyle(f1TagRef.current, anchors.force1);
        applyProjectedStyle(f2TagRef.current, anchors.force2);
        applyProjectedStyle(l1TagRef.current, anchors.arm1);
        applyProjectedStyle(l2TagRef.current, anchors.arm2);

        const dropEl = dropHintTagRef.current;
        if (dropEl) {
          applyProjectedStyle(dropEl, anchors.dropHint);
          if (anchors.dropHint.visible) {
            dropEl.textContent = `挂至 ${anchors.dropHint.text}`;
            dropEl.style.backgroundColor =
              anchors.dropHint.side === 'left'
                ? 'rgba(190, 18, 60, 0.92)'
                : 'rgba(37, 99, 235, 0.92)';
          }
        }
      },
      onDragDistance: (side, distCm) => {
        setConfig((prev) =>
          side === 'left'
            ? prev.leftDistCm === distCm
              ? prev
              : { ...prev, leftDistCm: distCm }
            : prev.rightDistCm === distCm
              ? prev
              : { ...prev, rightDistCm: distCm }
        );
      },
      onTrayClick: (side, delta) => {
        setConfig((prev) => {
          if (side === 'left') {
            const next = Math.max(0, Math.min(MAX_WEIGHTS_PER_SIDE, prev.leftCount + delta));
            return next === prev.leftCount ? prev : { ...prev, leftCount: next };
          }
          const next = Math.max(0, Math.min(MAX_WEIGHTS_PER_SIDE, prev.rightCount + delta));
          return next === prev.rightCount ? prev : { ...prev, rightCount: next };
        });
      },
      onWeightDrop: (action: WeightDropAction) => {
        setConfig((prev) => {
          const next = { ...prev };
          const { from, toSide, toDistCm } = action;

          if (from === 'tray-left' || from === 'tray-right') {
            if (!toSide) return prev;
            if (toSide === 'left' && prev.leftCount < MAX_WEIGHTS_PER_SIDE) {
              next.leftCount = prev.leftCount + 1;
              if (toDistCm !== undefined) next.leftDistCm = toDistCm;
              return next;
            }
            if (toSide === 'right' && prev.rightCount < MAX_WEIGHTS_PER_SIDE) {
              next.rightCount = prev.rightCount + 1;
              if (toDistCm !== undefined) next.rightDistCm = toDistCm;
              return next;
            }
            return prev;
          }

          if (from === 'stack-left') {
            if (!toSide) {
              next.leftCount = Math.max(0, prev.leftCount - 1);
              return next;
            }
            if (toSide === 'left') {
              if (toDistCm !== undefined) next.leftDistCm = toDistCm;
              return next;
            }
            if (toSide === 'right' && prev.rightCount < MAX_WEIGHTS_PER_SIDE) {
              next.leftCount = Math.max(0, prev.leftCount - 1);
              next.rightCount = prev.rightCount + 1;
              if (toDistCm !== undefined) next.rightDistCm = toDistCm;
              return next;
            }
            return prev;
          }

          if (from === 'stack-right') {
            if (!toSide) {
              next.rightCount = Math.max(0, prev.rightCount - 1);
              return next;
            }
            if (toSide === 'right') {
              if (toDistCm !== undefined) next.rightDistCm = toDistCm;
              return next;
            }
            if (toSide === 'left' && prev.leftCount < MAX_WEIGHTS_PER_SIDE) {
              next.rightCount = Math.max(0, prev.rightCount - 1);
              next.leftCount = prev.leftCount + 1;
              if (toDistCm !== undefined) next.leftDistCm = toDistCm;
              return next;
            }
            return prev;
          }

          return prev;
        });
      },
    });

    sceneRef.current = leverScene;
    return () => {
      leverScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateConfig(config);
  }, [config]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as LeverCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleRecord = useCallback(() => {
    const rec: ExperimentRecord = {
      id: nextIdRef.current++,
      leftForceN: telemetry.leftForceN,
      leftDistCm: telemetry.leftArmCm,
      leftTorqueNcm: telemetry.leftTorqueNcm,
      rightForceN: telemetry.rightForceN,
      rightDistCm: telemetry.rightArmCm,
      rightTorqueNcm: telemetry.rightTorqueNcm,
      thetaDeg: telemetry.thetaDeg,
      balanced: telemetry.status === 'balanced',
    };
    setRecords((prev) => [...prev, rec]);
  }, [telemetry]);

  const handleLevelPractice = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      leftCount: 0,
      rightCount: 0,
      leftNutMm: 3,
      rightNutMm: 9,
    }));
    sceneRef.current?.nudgeBeam(-0.12);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const nutsOffset = Math.abs(config.leftNutMm - config.rightNutMm) > 0.05;
  const showNutLabel = telemetry.status === 'unleveled' || nutsOffset;

  // Responsive iOS 26 Liquid Glass Quick Control Dock (2-row sheet on phone/narrow tablet, 1-row pill on >=768px)
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* Left side inline controls */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="w-4 shrink-0 text-[12.5px] font-semibold text-rose-700">左</span>

        <div className="flex shrink-0 items-center rounded-full bg-slate-900/[0.06] p-0.5">
          <button
            type="button"
            onClick={() => handleConfigPatch({ leftCount: Math.max(0, config.leftCount - 1) })}
            disabled={config.leftCount <= 0}
            aria-label="减少左侧砝码"
            className="flex h-7 w-7 md:h-6 md:w-6 items-center justify-center rounded-full text-slate-700 transition hover:bg-white/80 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
          <span className="w-6 text-center text-[13px] md:text-[12.5px] font-semibold tabular-nums">
            {config.leftCount}
          </span>
          <button
            type="button"
            onClick={() =>
              handleConfigPatch({
                leftCount: Math.min(MAX_WEIGHTS_PER_SIDE, config.leftCount + 1),
              })
            }
            disabled={config.leftCount >= MAX_WEIGHTS_PER_SIDE}
            aria-label="增加左侧砝码"
            className="flex h-7 w-7 md:h-6 md:w-6 items-center justify-center rounded-full text-slate-700 transition hover:bg-white/80 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        </div>

        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
          min={MIN_DIST_CM}
          max={MAX_DIST_CM}
          step={0.5}
          value={config.leftDistCm}
          onChange={(e) => handleConfigPatch({ leftDistCm: parseFloat(e.target.value) })}
          aria-label="左侧挂点距离"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.leftDistCm.toFixed(1)} cm
        </span>
      </div>

      {/* Hairline glass divider */}
      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Right side inline controls */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="w-4 shrink-0 text-[12.5px] font-semibold text-blue-700">右</span>

        <div className="flex shrink-0 items-center rounded-full bg-slate-900/[0.06] p-0.5">
          <button
            type="button"
            onClick={() => handleConfigPatch({ rightCount: Math.max(0, config.rightCount - 1) })}
            disabled={config.rightCount <= 0}
            aria-label="减少右侧砝码"
            className="flex h-7 w-7 md:h-6 md:w-6 items-center justify-center rounded-full text-slate-700 transition hover:bg-white/80 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
          <span className="w-6 text-center text-[13px] md:text-[12.5px] font-semibold tabular-nums">
            {config.rightCount}
          </span>
          <button
            type="button"
            onClick={() =>
              handleConfigPatch({
                rightCount: Math.min(MAX_WEIGHTS_PER_SIDE, config.rightCount + 1),
              })
            }
            disabled={config.rightCount >= MAX_WEIGHTS_PER_SIDE}
            aria-label="增加右侧砝码"
            className="flex h-7 w-7 md:h-6 md:w-6 items-center justify-center rounded-full text-slate-700 transition hover:bg-white/80 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        </div>

        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-24 lg:flex-none"
          min={MIN_DIST_CM}
          max={MAX_DIST_CM}
          step={0.5}
          value={config.rightDistCm}
          onChange={(e) => handleConfigPatch({ rightDistCm: parseFloat(e.target.value) })}
          aria-label="右侧挂点距离"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.rightDistCm.toFixed(1)} cm
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={leftClipTagRef}
          style={{ display: config.showVectors ? 'none' : 'block' }}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-[12px] font-semibold text-rose-700 tabular-nums opacity-0 transition-opacity duration-150"
        >
          左 {config.leftDistCm.toFixed(1)} cm
        </div>

        <div
          ref={rightClipTagRef}
          style={{ display: config.showVectors ? 'none' : 'block' }}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-[12px] font-semibold text-blue-700 tabular-nums opacity-0 transition-opacity duration-150"
        >
          右 {config.rightDistCm.toFixed(1)} cm
        </div>

        <div
          ref={nutTagRef}
          style={{ display: showNutLabel ? 'block' : 'none' }}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-amber-800 opacity-0"
        >
          调平螺母
        </div>

        <div
          ref={f1TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₁ {telemetry.leftForceN.toFixed(2)} N
        </div>

        <div
          ref={f2TagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₂ {telemetry.rightForceN.toFixed(2)} N
        </div>

        <div
          ref={l1TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          L₁ {telemetry.leftArmCm.toFixed(1)} cm
        </div>

        <div
          ref={l2TagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-[11.5px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          L₂ {telemetry.rightArmCm.toFixed(1)} cm
        </div>

        <div
          ref={dropHintTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold text-white shadow-md backdrop-blur-md tabular-nums opacity-0"
        />
      </div>

      {/* iOS 26 Minimal Top-Right Floating Glass Controls */}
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
              <MoveVertical className="hidden sm:block h-3.5 w-3.5" />
              力臂
            </button>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'level' ? 'none' : 'level'))}
              className={`relative flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                activePopover === 'level'
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
              调平
              {nutsOffset && (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              )}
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
              {records.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                    activePopover === 'data'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-900/8 text-slate-700'
                  }`}
                >
                  {records.length}
                </span>
              )}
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
                moduleId="lever-balance"
                moduleTitle="杠杆平衡"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                records={records}
                onGravityChange={(g) => handleConfigPatch({ gravity: g })}
                onRecord={handleRecord}
                onClearRecords={() => setRecords([])}
                onDeleteRecord={(id) =>
                  setRecords((prev) => prev.filter((item) => item.id !== id))
                }
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'level' && (
            <div className="flex w-full justify-center sm:justify-end">
              <LevelPopover
                config={config}
                onChange={handleConfigPatch}
                onLevelPractice={handleLevelPractice}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Liquid Glass Dock & Camera Presets */}
      <BottomStageBar
        presets={LEVER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
