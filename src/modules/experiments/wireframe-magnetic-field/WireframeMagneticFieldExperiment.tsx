import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { buildWireframeTrajectory, evaluateWireframeAtTime } from './physics';
import {
  WireframeLabelAnchors,
  WireframeMagneticFieldScene,
} from './WireframeMagneticFieldScene';
import {
  INITIAL_WIREFRAME_CONFIG,
  WIREFRAME_CAMERA_PRESETS,
  WIREFRAME_MOTION_LABELS,
  WIREFRAME_PHASE_LABELS,
  WIREFRAME_SHAPE_LABELS,
  WireframeCameraPresetId,
  WireframeConfig,
  WireframeCurveKind,
  WireframeMotionMode,
  WireframeShape,
  WireframeSnapshot,
} from './types';

interface WireframeMagneticFieldExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const SHAPE_OPTIONS: { value: WireframeShape; label: string }[] = [
  { value: 'rectangle', label: WIREFRAME_SHAPE_LABELS.rectangle },
  { value: 'triangle', label: WIREFRAME_SHAPE_LABELS.triangle },
];

const MOTION_OPTIONS: { value: WireframeMotionMode; label: string }[] = [
  { value: 'uniform', label: WIREFRAME_MOTION_LABELS.uniform },
  { value: 'freefall', label: WIREFRAME_MOTION_LABELS.freefall },
];

const CURVE_OPTIONS: { value: WireframeCurveKind; label: string }[] = [
  { value: 'flux', label: 'Φ - t' },
  { value: 'current', label: 'i - t' },
  { value: 'velocity', label: 'v - t' },
];

export const WireframeMagneticFieldExperiment: React.FC<
  WireframeMagneticFieldExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WireframeMagneticFieldScene | null>(null);

  const loopTagRef = useRef<HTMLDivElement | null>(null);
  const fieldTagRef = useRef<HTMLDivElement | null>(null);
  const velTagRef = useRef<HTMLDivElement | null>(null);
  const ampereTagRef = useRef<HTMLDivElement | null>(null);
  const gravityTagRef = useRef<HTMLDivElement | null>(null);
  const dropHeightTagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<WireframeConfig>(INITIAL_WIREFRAME_CONFIG);
  const trajectory = useMemo(() => buildWireframeTrajectory(config), [config]);

  const [snapshot, setSnapshot] = useState<WireframeSnapshot>(() =>
    evaluateWireframeAtTime(INITIAL_WIREFRAME_CONFIG, 0)
  );
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] = useState<WireframeCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'params' | 'data'>('none');
  const [curveKind, setCurveKind] = useState<WireframeCurveKind>('current');

  const durationRef = useRef(trajectory.duration);
  durationRef.current = trajectory.duration;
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

    const scene = new WireframeMagneticFieldScene(container, INITIAL_WIREFRAME_CONFIG, {
      onSnapshot: (snap) => {
        setSnapshot(snap);
      },
      onLabels: (anchors: WireframeLabelAnchors) => {
        applyProjectedStyle(loopTagRef.current, anchors.loop);
        applyProjectedStyle(fieldTagRef.current, anchors.field);
        applyProjectedStyle(velTagRef.current, anchors.vel);
        applyProjectedStyle(ampereTagRef.current, anchors.ampere);
        applyProjectedStyle(gravityTagRef.current, anchors.gravity);
        applyProjectedStyle(dropHeightTagRef.current, anchors.dropHeight);
      },
      onScrubTime: () => {
        setPlaying(false);
      },
      onDropHeightChange: (h) => {
        setPlaying(false);
        setConfig((prev) => ({ ...prev, dropHeight: h }));
      },
      onReleaseFreefall: () => {
        sceneRef.current?.seekTime(0);
        setPlaying(true);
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

  const handleConfigPatch = useCallback((patch: Partial<WireframeConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (next.fieldWidth < next.sideLength + 0.4) {
        next.fieldWidth = Number((next.sideLength + 0.4).toFixed(1));
      }
      return next;
    });
  }, []);

  const handleShapeChange = useCallback((shape: WireframeShape) => {
    setPlaying(false);
    setConfig((prev) => ({ ...prev, shape }));
    sceneRef.current?.seekTime(0);
  }, []);

  const handleMotionChange = useCallback((motionMode: WireframeMotionMode) => {
    setPlaying(false);
    setConfig((prev) => ({ ...prev, motionMode }));
    setCurveKind(motionMode === 'freefall' ? 'velocity' : 'current');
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
    setConfig(INITIAL_WIREFRAME_CONFIG);
    setActivePreset('front');
    setCurveKind('current');
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as WireframeCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const currentDirLabel =
    Math.abs(snapshot.currentA) < 0.025
      ? '无电流'
      : snapshot.currentA > 0
        ? '逆时针'
        : '顺时针';

  // SVG Waveform geometry
  const padL = 30;
  const padR = 10;
  const padT = 12;
  const padB = 20;
  const svgW = 282;
  const svgH = 144;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toX = (t: number) => padL + (t / Math.max(trajectory.duration, 0.01)) * plotW;

  const curveData = useMemo(() => {
    const samples = trajectory.samples;
    if (curveKind === 'current') {
      const yMax = trajectory.iMaxAbs;
      const toY = (val: number) => padT + plotH * 0.5 - (val / Math.max(yMax, 0.1)) * (plotH * 0.46);
      const path = samples
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.currentA).toFixed(1)}`)
        .join(' ');
      return {
        path,
        zeroY: padT + plotH * 0.5,
        cursorY: toY(snapshot.currentA),
        stroke: '#d97706',
        topLabel: `+${yMax.toFixed(1)}`,
        midLabel: '0',
        botLabel: `-${yMax.toFixed(1)}`,
        title: '感应电流 i - t（逆时针为正）',
        asymptoteY: null as number | null,
      };
    }

    if (curveKind === 'flux') {
      const yMax = Math.max(0.2, trajectory.fluxMaxWb * 1.15);
      const toY = (val: number) => padT + plotH - (val / yMax) * plotH;
      const path = samples
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.fluxWb).toFixed(1)}`)
        .join(' ');
      return {
        path,
        zeroY: padT + plotH,
        cursorY: toY(snapshot.fluxWb),
        stroke: '#0284c7',
        topLabel: yMax.toFixed(2),
        midLabel: '',
        botLabel: '0',
        title: '磁通量 Φ - t（Wb）',
        asymptoteY: null as number | null,
      };
    }

    // Velocity v-t
    const yMax = trajectory.vMax;
    const toY = (val: number) => padT + plotH - (Math.max(0, val) / Math.max(yMax, 0.5)) * plotH;
    const path = samples
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v).toFixed(1)}`)
      .join(' ');
    const showTerm =
      config.motionMode === 'freefall' &&
      config.shape === 'rectangle' &&
      trajectory.terminalV < yMax;
    return {
      path,
      zeroY: padT + plotH,
      cursorY: toY(Math.abs(snapshot.v)),
      stroke: '#e11d48',
      topLabel: yMax.toFixed(1),
      midLabel: '',
      botLabel: '0',
      title: '速度 v - t（m/s）',
      asymptoteY: showTerm ? toY(trajectory.terminalV) : null,
    };
  }, [curveKind, trajectory, snapshot.currentA, snapshot.fluxWb, snapshot.v, config.motionMode, config.shape]);

  const cursorX = toX(snapshot.t);

  const timelineDock = (
    <TimelineBar
      time={snapshot.t}
      duration={trajectory.duration}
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

      {/* 3D-Tracked Floating Labels (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={loopTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {WIREFRAME_PHASE_LABELS[snapshot.phase]}{' '}
          {Math.abs(snapshot.currentA) >= 0.025
            ? `I感 ${Math.abs(snapshot.currentA).toFixed(2)} A ${currentDirLabel}`
            : 'I感 0 A'}
        </div>

        <div
          ref={fieldTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] sm:text-[12px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          B {config.magneticB.toFixed(1)} T 垂直向里
        </div>

        <div
          ref={velTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {Math.abs(snapshot.v).toFixed(2)} m/s
        </div>

        <div
          ref={ampereTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub className="text-[9px]">安</sub> {Math.abs(snapshot.ampereN).toFixed(2)} N
        </div>

        <div
          ref={gravityTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-700/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {snapshot.gravityN.toFixed(2)} N
        </div>

        <div
          ref={dropHeightTagRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          h {config.dropHeight.toFixed(2)} m
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Controls */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* Action Capsule Row */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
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

        {/* Shape & Motion Mode Liquid Glass Pills */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <div className="liquid-glass inline-flex items-center rounded-full p-1 text-[11.5px] sm:text-[12px] font-medium">
            {SHAPE_OPTIONS.map((opt) => {
              const active = config.shape === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleShapeChange(opt.value)}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900/90 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="liquid-glass inline-flex items-center rounded-full p-1 text-[11.5px] sm:text-[12px] font-medium">
            {MOTION_OPTIONS.map((opt) => {
              const active = config.motionMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleMotionChange(opt.value)}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900/90 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="wireframe-magnetic-field"
              moduleTitle="线框进出有界磁场"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[304px] sm:w-[284px] max-h-[calc(100dvh-160px)] overflow-y-auto rounded-[26px] p-4 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-[14px] font-semibold">实验参数</span>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-3">
                {config.motionMode === 'uniform' ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium text-rose-700">穿过速度 v₀</span>
                      <span className="font-semibold tabular-nums">{config.speedV0.toFixed(1)} m/s</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      value={config.speedV0}
                      onChange={(e) => handleConfigPatch({ speedV0: parseFloat(e.target.value) })}
                    />
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-sky-700">释放高度 h</span>
                        <span className="font-semibold tabular-nums">{config.dropHeight.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0.2}
                        max={2.2}
                        step={0.05}
                        value={config.dropHeight}
                        onChange={(e) =>
                          handleConfigPatch({ dropHeight: parseFloat(e.target.value) })
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">线框质量 m</span>
                        <span className="font-semibold tabular-nums">{config.mass.toFixed(2)} kg</span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={0.1}
                        max={0.6}
                        step={0.05}
                        value={config.mass}
                        onChange={(e) => handleConfigPatch({ mass: parseFloat(e.target.value) })}
                      />
                    </div>
                  </>
                )}

                <div className="h-px bg-slate-900/[0.07]" />

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-slate-600">磁感应强度 B</span>
                    <span className="font-semibold tabular-nums">{config.magneticB.toFixed(1)} T</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={config.magneticB}
                    onChange={(e) => handleConfigPatch({ magneticB: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-slate-600">回路电阻 R</span>
                    <span className="font-semibold tabular-nums">{config.resistance.toFixed(1)} Ω</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.4}
                    max={3.0}
                    step={0.1}
                    value={config.resistance}
                    onChange={(e) => handleConfigPatch({ resistance: parseFloat(e.target.value) })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-slate-500">边长 L</span>
                      <span className="font-semibold tabular-nums">{config.sideLength.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.6}
                      max={1.2}
                      step={0.1}
                      value={config.sideLength}
                      onChange={(e) =>
                        handleConfigPatch({ sideLength: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-slate-500">磁场宽 d</span>
                      <span className="font-semibold tabular-nums">{config.fieldWidth.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={Number((config.sideLength + 0.4).toFixed(1))}
                      max={2.4}
                      step={0.1}
                      value={config.fieldWidth}
                      onChange={(e) =>
                        handleConfigPatch({ fieldWidth: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-2.5 text-[12px]">
                  <span className="text-slate-600">显示磁场区域</span>
                  <button
                    type="button"
                    onClick={() => handleConfigPatch({ showField: !config.showField })}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      config.showField
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.07] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {config.showField ? '已开启' : '已关闭'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Data & Live SVG Waveform Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[362px] sm:w-[354px] max-h-[calc(100dvh-160px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              {/* Header */}
              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight">数据与波形</span>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-900/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {WIREFRAME_PHASE_LABELS[snapshot.phase]}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePopover('none')}
                    aria-label="关闭"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Primary Live Readouts */}
              <div className="mb-3 grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-[18px] bg-white/64 px-3.5 py-2.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <div className="text-[11px] font-medium text-amber-700">感应电流 I感</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
                      {Math.abs(snapshot.currentA).toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500">A</span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-slate-500">{currentDirLabel}</div>
                </div>

                <div className="rounded-[18px] bg-white/64 px-3.5 py-2.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <div className="text-[11px] font-medium text-rose-700">安培力 F安</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
                      {Math.abs(snapshot.ampereN).toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500">N</span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-slate-500">
                    有效切割 l = {snapshot.effectiveLen.toFixed(2)} m
                  </div>
                </div>

                <div className="rounded-[18px] bg-white/60 px-3.5 py-2 ring-1 ring-white/80">
                  <div className="text-[11px] font-medium text-sky-700">磁通量 Φ</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[17px] font-semibold text-slate-900">
                      {snapshot.fluxWb.toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500">Wb</span>
                  </div>
                </div>

                <div className="rounded-[18px] bg-white/60 px-3.5 py-2 ring-1 ring-white/80">
                  <div className="text-[11px] font-medium text-slate-500">瞬时速度 v</div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[17px] font-semibold text-slate-900">
                      {Math.abs(snapshot.v).toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500">m/s</span>
                  </div>
                </div>
              </div>

              {/* Synchronized SVG Waveform Card */}
              <div className="mb-3 rounded-[20px] bg-white/55 p-3.5 ring-1 ring-white/80">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <SegmentedControl
                    options={CURVE_OPTIONS}
                    value={curveKind}
                    onChange={setCurveKind}
                    size="sm"
                  />
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    t = {snapshot.t.toFixed(2)} s
                  </span>
                </div>

                <div className="mb-1 text-[10.5px] font-medium text-slate-500">
                  {curveData.title}
                </div>

                <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
                  {/* Horizontal zero axis */}
                  <line
                    x1={padL}
                    y1={curveData.zeroY}
                    x2={padL + plotW}
                    y2={curveData.zeroY}
                    stroke="rgba(15,23,42,0.28)"
                    strokeWidth="1.2"
                  />
                  {/* Vertical axis */}
                  <line
                    x1={padL}
                    y1={padT}
                    x2={padL}
                    y2={padT + plotH}
                    stroke="rgba(15,23,42,0.28)"
                    strokeWidth="1.2"
                  />

                  {/* Terminal velocity reference line in rectangle freefall */}
                  {curveData.asymptoteY !== null && (
                    <line
                      x1={padL}
                      y1={curveData.asymptoteY}
                      x2={padL + plotW}
                      y2={curveData.asymptoteY}
                      stroke="#0284c7"
                      strokeWidth="1.1"
                      strokeDasharray="3 3"
                      opacity="0.65"
                    />
                  )}

                  {/* Main waveform path */}
                  <path
                    d={curveData.path}
                    fill="none"
                    stroke={curveData.stroke}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Current time cursor */}
                  <line
                    x1={cursorX}
                    y1={padT}
                    x2={cursorX}
                    y2={padT + plotH}
                    stroke="rgba(15,23,42,0.28)"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={cursorX}
                    cy={curveData.cursorY}
                    r={3.8}
                    fill={curveData.stroke}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />

                  {/* Axis labels */}
                  <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
                    {curveData.topLabel}
                  </text>
                  {curveData.midLabel && (
                    <text
                      x={padL - 5}
                      y={curveData.zeroY + 3}
                      textAnchor="end"
                      fontSize="9"
                      fill="#64748b"
                    >
                      {curveData.midLabel}
                    </text>
                  )}
                  <text
                    x={padL - 5}
                    y={padT + plotH + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {curveData.botLabel}
                  </text>
                  <text
                    x={padL + plotW}
                    y={padT + plotH + 14}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {trajectory.duration.toFixed(2)} s
                  </text>
                </svg>
              </div>

              {/* Formula Verification Block */}
              <div className="space-y-1.5 rounded-2xl bg-white/55 px-3.5 py-2.5 text-[11.5px] ring-1 ring-white/80 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">单次通过电荷量 q = ΔΦ / R</span>
                  <span className="font-semibold text-sky-700">
                    {snapshot.chargePassC.toFixed(2)} C
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">感应电动势 E = Blv</span>
                  <span className="font-semibold text-slate-800">
                    {Math.abs(snapshot.emf).toFixed(2)} V
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">累计焦耳热 Q</span>
                  <span className="font-semibold text-amber-700">
                    {snapshot.heatJ.toFixed(2)} J
                  </span>
                </div>
                {config.motionMode === 'freefall' && (
                  <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
                    <span className="text-slate-500">参考收尾速度 vm = mgR / (B²L²)</span>
                    <span className="font-semibold text-emerald-700">
                      {snapshot.terminalV.toFixed(2)} m/s
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Liquid Glass Camera Presets & Timeline Bar */}
      <BottomStageBar
        presets={WIREFRAME_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
