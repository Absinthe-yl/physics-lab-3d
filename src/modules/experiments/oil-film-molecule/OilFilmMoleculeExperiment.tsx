import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  ChevronRight,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { evaluateOilFilm, formatSci, getErrorPresetMeta } from './physics';
import { OilFilmLabels, OilFilmMoleculeScene } from './OilFilmMoleculeScene';
import {
  ERROR_PRESETS,
  ErrorPresetId,
  ExperimentStep,
  INITIAL_OIL_FILM_CONFIG,
  OIL_FILM_CAMERA_PRESETS,
  OilFilmCameraPresetId,
  OilFilmConfig,
  OilFilmTelemetry,
  STEP_ITEMS,
} from './types';

const INITIAL_TELEMETRY = evaluateOilFilm(INITIAL_OIL_FILM_CONFIG);

interface OilFilmMoleculeExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const OilFilmMoleculeExperiment: React.FC<OilFilmMoleculeExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OilFilmMoleculeScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders during animation/drag)
  const dropperLabelRef = useRef<HTMLDivElement | null>(null);
  const filmLabelRef = useRef<HTMLDivElement | null>(null);
  const plateLabelRef = useRef<HTMLDivElement | null>(null);
  const microLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<OilFilmConfig>(INITIAL_OIL_FILM_CONFIG);
  const [telemetry, setTelemetry] = useState<OilFilmTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<OilFilmCameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new OilFilmMoleculeScene(container, INITIAL_OIL_FILM_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: OilFilmLabels) => {
        applyProjectedStyle(dropperLabelRef.current, labels.dropper);
        applyProjectedStyle(filmLabelRef.current, labels.film);
        applyProjectedStyle(plateLabelRef.current, labels.plate);
        applyProjectedStyle(microLabelRef.current, labels.micro);
      },
      onStepChange: (nextStep) => {
        setConfig((prev) => ({
          ...prev,
          step: nextStep,
          showMicroModel: nextStep === 5 ? true : prev.showMicroModel,
        }));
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

  const handleSelectStep = useCallback((step: ExperimentStep) => {
    setConfig((prev) => ({
      ...prev,
      step,
      showMicroModel: step === 5 ? true : prev.showMicroModel,
    }));
    if (step === 4) {
      setActivePreset('top');
      sceneRef.current?.setCameraPreset('top');
    } else if (step === 5) {
      setActivePopover('data');
    }
  }, []);

  const handleNextStep = useCallback(() => {
    setConfig((prev) => {
      const nextStep: ExperimentStep = prev.step < 5 ? ((prev.step + 1) as ExperimentStep) : 1;
      if (nextStep === 4) {
        setActivePreset('top');
        sceneRef.current?.setCameraPreset('top');
      } else if (nextStep === 5) {
        setActivePopover('data');
      } else if (nextStep === 1) {
        setActivePreset('overview');
        sceneRef.current?.setCameraPreset('overview');
      }
      return {
        ...prev,
        step: nextStep,
        showMicroModel: nextStep === 5 ? true : nextStep === 1 ? false : prev.showMicroModel,
      };
    });
  }, []);

  const handleSelectErrorPreset = useCallback((errorPreset: ErrorPresetId) => {
    setConfig((prev) => ({
      ...prev,
      errorPreset,
      concentrationDenom: 1000,
      dropsPerMl: 100,
      step: prev.step < 4 ? 4 : prev.step,
    }));
  }, []);

  const handleSelectCameraPreset = useCallback((presetId: string) => {
    const id = presetId as OilFilmCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
    if (id === 'micro') {
      setConfig((prev) => ({
        ...prev,
        step: prev.step < 3 ? 3 : prev.step,
        showMicroModel: true,
      }));
    }
  }, []);

  const handleToggleMicro = useCallback(() => {
    setConfig((prev) => {
      const nextShow = !prev.showMicroModel;
      return {
        ...prev,
        step: nextShow && prev.step < 3 ? 3 : prev.step,
        showMicroModel: nextShow,
      };
    });
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_OIL_FILM_CONFIG);
    setActivePreset('overview');
    setActivePopover('none');
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  const activeErrorMeta = getErrorPresetMeta(config.errorPreset);
  const isPlateCovering = config.step >= 4;

  // Compact 5-step progression dock in the bottom center slot
  const stepDock = (
    <div className="liquid-glass flex flex-wrap md:flex-nowrap items-center justify-center gap-1 rounded-[22px] md:rounded-full px-2.5 py-1.5 text-slate-900">
      {STEP_ITEMS.map((item) => {
        const active = config.step === item.step;
        const passed = config.step > item.step;
        return (
          <button
            key={item.step}
            type="button"
            onClick={() => handleSelectStep(item.step)}
            title={item.title}
            className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-slate-900/90 text-white shadow-xs'
                : passed
                  ? 'text-emerald-700 hover:bg-white/70'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            {item.shortLabel}
          </button>
        );
      })}

      <div className="mx-0.5 hidden md:block h-4 w-px bg-slate-900/10" />

      <button
        type="button"
        onClick={handleNextStep}
        className="flex items-center gap-0.5 rounded-full bg-sky-600/92 px-3 py-1 text-[11.5px] font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-95 cursor-pointer whitespace-nowrap"
      >
        {config.step < 5 ? '下一步' : '重做实验'}
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={dropperLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 opacity-0"
        >
          点击滴管滴加 1 滴油酸
        </div>

        <div
          ref={filmLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          单分子油膜 S = {telemetry.measuredAreaCm2} cm²
        </div>

        <div
          ref={plateLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            isPlateCovering
              ? 'bg-emerald-600/92 text-white'
              : 'liquid-glass text-slate-700'
          }`}
        >
          {isPlateCovering
            ? `坐标方格板 计入 n = ${telemetry.grid.countedTotal} 格`
            : '拖拽或点击方格板覆盖'}
        </div>

        <div
          ref={microLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          单分子层厚度 d = {formatSci(telemetry.diameterM, 2)} m
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleToggleMicro}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showMicroModel
                ? 'bg-amber-600/92 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Atom className="hidden sm:block h-3.5 w-3.5" />
            单分子层
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))
            }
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
            onClick={() =>
              setActivePopover((p) => (p === 'data' ? 'none' : 'data'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
            参数与误差
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置实验"
            aria-label="重置实验"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="oil-film-molecule"
              moduleTitle="用油膜法估测油酸分子的大小"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <aside className="liquid-glass-sheet pointer-events-auto flex max-h-[calc(100dvh-148px)] w-full max-w-[368px] flex-col overflow-y-auto rounded-[24px] p-4 text-slate-900">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-900/8">
                <span className="text-[14px] font-semibold text-slate-900">
                  数格计算与误差分析
                </span>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭面板"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/8 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Primary readout: molecular diameter d */}
              <div className="mt-3 rounded-2xl bg-white/65 px-3.5 py-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11.5px] font-medium text-slate-500">
                    估测油酸分子直径 d = V纯 / S
                  </span>
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      Math.abs(telemetry.relativeErrorPct) < 8
                        ? 'text-emerald-700'
                        : telemetry.relativeErrorPct > 0
                          ? 'text-rose-600'
                          : 'text-blue-600'
                    }`}
                  >
                    {Math.abs(telemetry.relativeErrorPct) < 8
                      ? '接近参考值'
                      : telemetry.relativeErrorPct > 0
                        ? `偏大 +${telemetry.relativeErrorPct.toFixed(0)}%`
                        : `偏小 ${telemetry.relativeErrorPct.toFixed(0)}%`}
                  </span>
                </div>
                <div className="mt-1 text-[24px] font-bold tracking-tight text-slate-950 tabular-nums">
                  {formatSci(telemetry.diameterM, 2)} m
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-900/8 pt-2 text-[11.5px] text-slate-600 tabular-nums">
                  <div>
                    <div className="text-slate-400">1 滴纯油酸体积 V纯</div>
                    <div className="font-semibold text-slate-800">
                      {formatSci(telemetry.pureVolumeM3, 2)} m³
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">数格油膜面积 S</div>
                    <div className="font-semibold text-slate-800">
                      {telemetry.measuredAreaCm2} cm² ({formatSci(telemetry.measuredAreaM2, 2)} m²)
                    </div>
                  </div>
                </div>
              </div>

              {/* Half-cell grid counting breakdown */}
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
                <div className="rounded-xl bg-emerald-500/12 px-2 py-1.5">
                  <div className="text-emerald-800/80">满格</div>
                  <div className="text-[14px] font-bold text-emerald-700">
                    {telemetry.grid.fullCount}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-600/15 px-2 py-1.5">
                  <div className="text-emerald-900/80">≥ 半格进一</div>
                  <div className="text-[14px] font-bold text-emerald-800">
                    +{telemetry.grid.halfPlusCount}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-500/12 px-2 py-1.5">
                  <div className="text-slate-600">&lt; 半格舍去</div>
                  <div className="text-[14px] font-bold text-slate-600">
                    {telemetry.grid.discardCount}
                  </div>
                </div>
              </div>

              {/* High-school exam error analysis presets */}
              <div className="mt-3.5">
                <div className="text-[11.5px] font-semibold text-slate-700">
                  高考典型误差预设
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {ERROR_PRESETS.map((preset) => {
                    const active = config.errorPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectErrorPreset(preset.id)}
                        className={`rounded-xl px-2 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-white/65 text-slate-700 hover:bg-white'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 rounded-xl bg-slate-900/5 px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                  {activeErrorMeta.conclusion}
                </div>
              </div>

              {/* Adjustable solution concentration & drop count */}
              <div className="mt-3.5 space-y-2.5 border-t border-slate-900/8 pt-3">
                <div>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-slate-700">油酸酒精溶液浓度 c</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      1 / {config.concentrationDenom}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider mt-1 w-full"
                    min={600}
                    max={1600}
                    step={100}
                    value={config.concentrationDenom}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        concentrationDenom: Number(e.target.value),
                      }))
                    }
                    aria-label="溶液浓度倒数"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-slate-700">1 mL 溶液总滴数 N</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.dropsPerMl} 滴/mL
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider mt-1 w-full"
                    min={70}
                    max={140}
                    step={5}
                    value={config.dropsPerMl}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        dropsPerMl: Number(e.target.value),
                      }))
                    }
                    aria-label="每毫升滴数"
                  />
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & 5-Step Progression Dock */}
      <BottomStageBar
        presets={OIL_FILM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectCameraPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={stepDock}
      />
    </div>
  );
};
