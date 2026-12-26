import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Minus,
  NotebookPen,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  X,
  XCircle,
} from 'lucide-react';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { CaliperMicrometerScene } from './CaliperMicrometerScene';
import {
  CALIPER_CAMERA_PRESETS,
  CALIPER_MAX_MM,
  CALIPER_MIN_MM,
  CaliperCameraPresetId,
  CaliperMicrometerConfig,
  evaluateQuizAnswer,
  generateQuizTarget,
  getVernierPrecision,
  INITIAL_CONFIG,
  InstrumentType,
  MICROMETER_CAMERA_PRESETS,
  MICROMETER_MAX_MM,
  MICROMETER_MIN_MM,
  quantizeCaliperMm,
  quantizeMicrometerMm,
  QuizState,
  solveCaliperReading,
  solveMicrometerReading,
  VernierDivisions,
} from './physics';

interface CaliperMicrometerExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_QUIZ: QuizState = {
  active: false,
  targetMm: 0,
  inputValue: '',
  submitted: false,
  verdict: 'idle',
  feedback: '',
};

export const CaliperMicrometerExperiment: React.FC<CaliperMicrometerExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CaliperMicrometerScene | null>(null);

  const [config, setConfig] = useState<CaliperMicrometerConfig>(INITIAL_CONFIG);
  const [activePreset, setActivePreset] = useState<CaliperCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'reading' | 'notes'>('none');
  const [quiz, setQuiz] = useState<QuizState>(INITIAL_QUIZ);

  const hideReading = quiz.active && !quiz.submitted;

  const sceneConfig = useMemo<CaliperMicrometerConfig>(
    () => ({
      ...config,
      showAlignmentHint: config.showAlignmentHint && !hideReading,
    }),
    [config, hideReading]
  );

  const caliperReading = useMemo(
    () => solveCaliperReading(config.caliperMm, config.divisions),
    [config.caliperMm, config.divisions]
  );

  const micrometerReading = useMemo(
    () => solveMicrometerReading(config.micrometerMm),
    [config.micrometerMm]
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const instance = new CaliperMicrometerScene(container, INITIAL_CONFIG, {
      onDragCaliperMm: (mm) => {
        setConfig((prev) => ({ ...prev, caliperMm: mm }));
        setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
      },
      onDragMicrometerMm: (mm) => {
        setConfig((prev) => ({ ...prev, micrometerMm: mm }));
        setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
      },
    });

    sceneRef.current = instance;
    return () => {
      instance.dispose();
      sceneRef.current = null;
    };
  }, []);

  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    sceneRef.current?.updateConfig(sceneConfig);
  }, [sceneConfig]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CaliperCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSwitchInstrument = useCallback((instrument: InstrumentType) => {
    setConfig((prev) => ({ ...prev, instrument }));
    setQuiz(INITIAL_QUIZ);
    setActivePreset('front');
  }, []);

  const handleSelectDivisions = useCallback((divisions: VernierDivisions) => {
    setConfig((prev) => ({
      ...prev,
      divisions,
      caliperMm: quantizeCaliperMm(prev.caliperMm, divisions),
    }));
    setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
  }, []);

  const startNewQuiz = useCallback(
    (instrument: InstrumentType, divisions: VernierDivisions) => {
      const target = generateQuizTarget(instrument, divisions);
      setConfig((prev) =>
        instrument === 'caliper'
          ? { ...prev, caliperMm: target }
          : { ...prev, micrometerMm: target }
      );
      setQuiz({
        active: true,
        targetMm: target,
        inputValue: '',
        submitted: false,
        verdict: 'idle',
        feedback: '',
      });
      setActivePopover('none');
      setActivePreset('closeup');
      requestAnimationFrame(() => {
        sceneRef.current?.setCameraPreset('closeup');
      });
    },
    []
  );

  const handleToggleQuiz = useCallback(() => {
    if (quiz.active) {
      setQuiz(INITIAL_QUIZ);
      return;
    }
    startNewQuiz(config.instrument, config.divisions);
  }, [quiz.active, startNewQuiz, config.instrument, config.divisions]);

  const handleSubmitQuiz = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!quiz.active) return;
      const result = evaluateQuizAnswer(
        quiz.inputValue,
        config.instrument,
        config.divisions,
        quiz.targetMm
      );
      setQuiz((prev) => ({
        ...prev,
        submitted: true,
        verdict: result.verdict,
        feedback: result.feedback,
      }));
    },
    [quiz.active, quiz.inputValue, quiz.targetMm, config.instrument, config.divisions]
  );

  const handleReset = useCallback(() => {
    setQuiz(INITIAL_QUIZ);
    setConfig((prev) => ({
      ...INITIAL_CONFIG,
      instrument: prev.instrument,
    }));
    setActivePreset('front');
    requestAnimationFrame(() => {
      sceneRef.current?.setCameraPreset('front');
    });
  }, []);

  const stepMicrometer = useCallback((deltaMm: number) => {
    setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
    setConfig((prev) => ({
      ...prev,
      micrometerMm: quantizeMicrometerMm(prev.micrometerMm + deltaMm),
    }));
  }, []);

  const cameraPresets =
    config.instrument === 'caliper' ? CALIPER_CAMERA_PRESETS : MICROMETER_CAMERA_PRESETS;

  const isCaliper = config.instrument === 'caliper';

  // Sleek 1-row Liquid Glass Quick Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {isCaliper ? (
        <>
          <div className="flex items-center justify-center gap-0.5 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
            {([10, 20, 50] as VernierDivisions[]).map((div) => (
              <button
                key={div}
                type="button"
                onClick={() => handleSelectDivisions(div)}
                className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                  config.divisions === div
                    ? 'bg-white font-semibold text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {div} 分度
              </button>
            ))}
          </div>

          <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="shrink-0 text-[12px] font-semibold text-slate-700">
              测距 d
            </span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-36 lg:flex-none"
              min={CALIPER_MIN_MM}
              max={CALIPER_MAX_MM}
              step={getVernierPrecision(config.divisions)}
              value={config.caliperMm}
              disabled={hideReading}
              onChange={(e) => {
                const nextMm = quantizeCaliperMm(
                  parseFloat(e.target.value),
                  config.divisions
                );
                setConfig((prev) => ({ ...prev, caliperMm: nextMm }));
                setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
              }}
              aria-label="游标卡尺测距"
            />
            <span className="w-20 shrink-0 whitespace-nowrap text-right text-[13px] font-semibold text-slate-900 tabular-nums">
              {hideReading ? '待读数' : `${caliperReading.formattedMm} mm`}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="shrink-0 text-[12px] font-semibold text-slate-700">
              测距 d
            </span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-44 lg:flex-none"
              min={MICROMETER_MIN_MM}
              max={MICROMETER_MAX_MM}
              step={0.001}
              value={config.micrometerMm}
              disabled={hideReading}
              onChange={(e) => {
                const nextMm = quantizeMicrometerMm(parseFloat(e.target.value));
                setConfig((prev) => ({ ...prev, micrometerMm: nextMm }));
                setQuiz((prev) => (prev.active ? INITIAL_QUIZ : prev));
              }}
              aria-label="螺旋测微器测距"
            />
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={hideReading}
                onClick={() => stepMicrometer(-0.001)}
                title="减少 0.001 mm"
                aria-label="减少 0.001 mm"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-700 transition hover:bg-slate-900/[0.12] disabled:opacity-35 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={hideReading}
                onClick={() => stepMicrometer(0.001)}
                title="增加 0.001 mm"
                aria-label="增加 0.001 mm"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-700 transition hover:bg-slate-900/[0.12] disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="w-24 shrink-0 whitespace-nowrap text-right text-[13px] font-semibold text-slate-900 tabular-nums">
              {hideReading ? '待读数' : `${micrometerReading.formattedMm} mm`}
            </span>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* Top-Right Floating Liquid Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Instrument Switcher Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'caliper' as InstrumentType, label: '游标卡尺' },
                  { id: 'micrometer' as InstrumentType, label: '螺旋测微器' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchInstrument(item.id)}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                    config.instrument === item.id
                      ? 'liquid-glass-active font-semibold text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Self-Test Quiz Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleQuiz}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                quiz.active
                  ? 'bg-blue-600 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <ClipboardCheck className="hidden sm:block h-3.5 w-3.5" />
              出题自测
            </button>

            {/* Reading Breakdown Popover Button */}
            <button
              type="button"
              disabled={hideReading}
              onClick={() =>
                setActivePopover((p) => (p === 'reading' ? 'none' : 'reading'))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                activePopover === 'reading'
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Ruler className="hidden sm:block h-3.5 w-3.5" />
              读数
            </button>

            {/* Notes Button */}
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

            {/* Reset Button */}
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

          {/* Self-Test Quiz Floating Glass Card */}
          {quiz.active && activePopover === 'none' && (
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[356px] sm:w-[348px] rounded-[26px] p-4 sm:p-5 text-slate-900 select-text">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                    出题自测
                  </div>
                  <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                    {isCaliper
                      ? `${config.divisions} 分度 游标卡尺（不估读）`
                      : '螺旋测微器（估读至 0.001 mm）'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startNewQuiz(config.instrument, config.divisions)}
                    className="flex h-7 items-center gap-1 rounded-full bg-slate-900/[0.06] px-2.5 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-900/[0.12] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    换一题
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuiz(INITIAL_QUIZ)}
                    aria-label="退出自测"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmitQuiz} className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={quiz.inputValue}
                      onChange={(e) =>
                        setQuiz((prev) => ({
                          ...prev,
                          inputValue: e.target.value,
                        }))
                      }
                      placeholder={
                        isCaliper
                          ? config.divisions === 10
                            ? '例如 14.3'
                            : '例如 14.35'
                          : '例如 4.734'
                      }
                      className="w-full rounded-2xl bg-white/85 py-2.5 pl-3.5 pr-12 text-[15px] font-semibold text-slate-900 ring-1 ring-slate-900/10 placeholder:font-normal placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500/50 tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12.5px] font-semibold text-slate-400">
                      mm
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="h-[42px] shrink-0 rounded-2xl bg-slate-900 px-4 text-[13px] font-semibold text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
                  >
                    核对
                  </button>
                </div>

                {quiz.submitted && (
                  <div
                    className={`rounded-2xl p-3 text-[12.5px] leading-relaxed ring-1 ${
                      quiz.verdict === 'correct'
                        ? 'bg-emerald-50/90 text-emerald-900 ring-emerald-200/80'
                        : quiz.verdict === 'format'
                          ? 'bg-amber-50/90 text-amber-900 ring-amber-200/80'
                          : 'bg-rose-50/90 text-rose-900 ring-rose-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {quiz.verdict === 'correct' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            quiz.verdict === 'format'
                              ? 'text-amber-600'
                              : 'text-rose-600'
                          }`}
                        />
                      )}
                      <span className="font-medium tabular-nums">{quiz.feedback}</span>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Reading Breakdown Floating Glass Card */}
          {activePopover === 'reading' && !hideReading && (
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[356px] sm:w-[344px] rounded-[26px] p-4 sm:p-5 text-slate-900 select-text">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[14.5px] font-semibold tracking-tight text-slate-900">
                  {isCaliper ? '游标卡尺读数' : '螺旋测微器读数'}
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Primary focal readout */}
              <div className="mb-3.5 rounded-[20px] bg-white/75 px-4 py-3.5 ring-1 ring-white/90">
                <div className="text-[11px] font-medium text-slate-500">
                  {isCaliper
                    ? `${caliperReading.divisions} 分度  精度 ${caliperReading.precisionMm.toFixed(caliperReading.decimalPlaces)} mm`
                    : '螺距 0.5 mm  分度值 0.01 mm'}
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-[32px] font-bold tracking-tight text-slate-950 tabular-nums leading-none">
                    {isCaliper
                      ? caliperReading.formattedMm
                      : micrometerReading.formattedMm}
                  </span>
                  <span className="text-[14px] font-semibold text-slate-500">mm</span>
                </div>
                <div className="mt-2 border-t border-slate-900/[0.07] pt-2 text-[12px] font-medium text-blue-800 tabular-nums">
                  {isCaliper
                    ? caliperReading.formulaText
                    : micrometerReading.formulaText}
                </div>
              </div>

              {/* Step-by-step decomposition */}
              {isCaliper ? (
                <div className="space-y-2 text-[12.5px]">
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">主尺读数 M</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {caliperReading.mainScaleMm} mm
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">对齐游标格数 k</span>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      第 {caliperReading.alignedIndex} 格
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">游标读数</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {caliperReading.vernierMm.toFixed(caliperReading.decimalPlaces)} mm
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 text-[12px]">
                    <span className="text-slate-600">显示对齐指示线</span>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          showAlignmentHint: !prev.showAlignmentHint,
                        }))
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                        config.showAlignmentHint
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.07] text-slate-600'
                      }`}
                    >
                      {config.showAlignmentHint ? '已开启' : '已隐藏'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-[12.5px]">
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">固定刻度</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {micrometerReading.fixedSleeveMm.toFixed(1)} mm
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">半毫米刻线状态</span>
                    <span
                      className={`font-semibold ${
                        micrometerReading.halfTickExposed
                          ? 'text-rose-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {micrometerReading.halfTickExposed ? '已露出 (+0.5 mm)' : '未露出'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80">
                    <span className="text-slate-600">可动刻度（含估读）</span>
                    <span className="font-semibold text-blue-700 tabular-nums">
                      {micrometerReading.thimbleDivisions.toFixed(1)} 格 ({micrometerReading.thimbleMm.toFixed(3)} mm)
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Notes Sheet */}
          {activePopover === 'notes' && (
            <div className="flex w-full justify-center sm:justify-end">
              <NotesSheet
                moduleId="caliper-micrometer"
                moduleTitle="游标卡尺与螺旋测微器读数"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Control Dock */}
      <BottomStageBar
        presets={cameraPresets}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
