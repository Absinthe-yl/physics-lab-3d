import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  buildMagneticTelemetry,
  computeHitZoneRange,
  solveMagneticTrajectory,
} from './physics';
import { MagneticDynamicCircleScene } from './MagneticDynamicCircleScene';
import {
  DynamicCircleMode,
  ExitBoundary,
  INITIAL_MAGNETIC_CIRCLE_CONFIG,
  MAGNETIC_CIRCLE_CAMERA_PRESETS,
  MagneticCirclePresetId,
  MagneticDynamicCircleConfig,
  MagneticDynamicCircleLabels,
  MagneticDynamicCircleTelemetry,
} from './types';

interface MagneticDynamicCircleViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TRAJ = solveMagneticTrajectory(INITIAL_MAGNETIC_CIRCLE_CONFIG);
const INITIAL_HIT_ZONE = computeHitZoneRange(INITIAL_MAGNETIC_CIRCLE_CONFIG);
const INITIAL_TELEMETRY = buildMagneticTelemetry(
  INITIAL_MAGNETIC_CIRCLE_CONFIG,
  INITIAL_TRAJ,
  INITIAL_HIT_ZONE,
  0,
  true,
  1
);

const BOUNDARY_LABELS: Record<ExitBoundary, string> = {
  left: '打在左屏',
  right: '穿透右屏',
  top: '上边界射出',
  bottom: '下边界射出',
};

const MODE_META: Record<
  DynamicCircleMode,
  { label: string; coreRule: string; examQuestion: string }
> = {
  rotate: {
    label: '旋转圆',
    coreRule: '速率 v 不变、改变入射方向 α，同半径圆绕入射点 O 旋转',
    examQuestion: '求打在左屏最远距离 2R 与刚好擦过右屏的临界入射角 α临',
  },
  scale: {
    label: '放缩圆',
    coreRule: '方向 α 不变、改变入射速率 v，轨道圆沿圆心线向外放缩',
    examQuestion: 'R < d 打左屏（半周期），R = d 相切临界，R > d 穿透右屏',
  },
  translate: {
    label: '平移圆',
    coreRule: '速率与方向都不变、沿狭缝平移入射点 y₀，全等圆整体上下平移',
    examQuestion: '确定右屏荧光亮带宽度，所有粒子偏转角 θ 与场内时间 t 完全相同',
  },
};

export const MagneticDynamicCircleView: React.FC<MagneticDynamicCircleViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MagneticDynamicCircleScene | null>(null);

  const emitterBadgeRef = useRef<HTMLDivElement | null>(null);
  const centerBadgeRef = useRef<HTMLDivElement | null>(null);
  const exitBadgeRef = useRef<HTMLDivElement | null>(null);
  const criticalBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MagneticDynamicCircleConfig>(
    INITIAL_MAGNETIC_CIRCLE_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<MagneticDynamicCircleTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<MagneticCirclePresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MagneticDynamicCircleScene(
      container,
      INITIAL_MAGNETIC_CIRCLE_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: MagneticDynamicCircleLabels) => {
          applyProjectedStyle(emitterBadgeRef.current, labels.emitter);
          applyProjectedStyle(centerBadgeRef.current, labels.center);
          applyProjectedStyle(exitBadgeRef.current, labels.exit);
          applyProjectedStyle(criticalBadgeRef.current, labels.critical);
        },
        onConfigDrag: (patch) => {
          setConfig((prev) => ({ ...prev, ...patch }));
        },
      }
    );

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

  const updateConfig = useCallback(
    (patch: Partial<MagneticDynamicCircleConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleSelectMode = useCallback((mode: DynamicCircleMode) => {
    setConfig((prev) => {
      if (mode === 'rotate') {
        return {
          ...prev,
          mode,
          autoSweep: true,
          speedUnit: 1.8,
          angleDeg: -15,
          entryYM: -0.2,
        };
      }
      if (mode === 'scale') {
        return {
          ...prev,
          mode,
          autoSweep: true,
          angleDeg: 0,
          speedUnit: 2.2,
          entryYM: -0.6,
        };
      }
      return {
        ...prev,
        mode,
        autoSweep: true,
        angleDeg: 0,
        speedUnit: 3.1,
        entryYM: -0.3,
      };
    });
  }, []);

  const handleJumpToCritical = useCallback(() => {
    setConfig((prev) => {
      if (prev.mode === 'rotate' && telemetry.criticalAngleDeg !== null) {
        return {
          ...prev,
          autoSweep: false,
          angleDeg: Math.round(telemetry.criticalAngleDeg * 10) / 10,
        };
      }
      if (prev.mode === 'scale') {
        const vCrit = Math.min(4.2, Math.max(0.8, telemetry.criticalRadiusM * prev.fieldBT));
        return {
          ...prev,
          autoSweep: false,
          speedUnit: Math.round(vCrit * 20) / 20,
        };
      }
      return prev;
    });
  }, [telemetry.criticalAngleDeg, telemetry.criticalRadiusM]);

  const handleSelectPreset = useCallback((id: string) => {
    const presetId = id as MagneticCirclePresetId;
    setActivePreset(presetId);
    sceneRef.current?.setCameraPreset(presetId);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_MAGNETIC_CIRCLE_CONFIG);
    sceneRef.current?.updateConfig(INITIAL_MAGNETIC_CIRCLE_CONFIG);
    sceneRef.current?.restart();
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (target: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  const canJumpCritical =
    (config.mode === 'rotate' && telemetry.criticalAngleDeg !== null) ||
    config.mode === 'scale';

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* 3D WebGL Stage */}
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Floating Mode Switcher + Auto-Sweep Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          {(['rotate', 'scale', 'translate'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleSelectMode(m)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer sm:px-3.5 sm:text-[12.5px] ${
                config.mode === m
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {MODE_META[m].label}
            </button>
          ))}

          <div className="mx-0.5 h-4 w-px bg-slate-900/10" />

          <button
            type="button"
            onClick={() => updateConfig({ autoSweep: !config.autoSweep })}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium transition cursor-pointer sm:px-3 ${
              config.autoSweep
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-900/[0.06] hover:text-slate-900'
            }`}
          >
            {config.autoSweep ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3" />
            )}
            <span>{config.autoSweep ? '扫掠中' : '自动扫掠'}</span>
          </button>

          {canJumpCritical && (
            <button
              type="button"
              onClick={handleJumpToCritical}
              title="定位至右屏相切临界状态"
              className="hidden items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-rose-700 transition hover:bg-rose-50 cursor-pointer md:flex"
            >
              <Target className="h-3 w-3" />
              <span>相切临界</span>
            </button>
          )}
        </div>
      </div>

      {/* 60fps Projected 3D Labels (hidden when focusMode is active) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={emitterBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'rotate'
            ? `入射角 α = ${telemetry.angleDeg.toFixed(0)}°`
            : config.mode === 'scale'
              ? `速率 v = ${telemetry.speedUnit.toFixed(2)}×10⁵ m/s`
              : `狭缝位置 y₀ = ${telemetry.entryYM.toFixed(2)} m`}
        </div>

        <div
          ref={centerBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-teal-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          圆心 O' (R = {telemetry.radiusM.toFixed(2)} m)
        </div>

        <div
          ref={exitBadgeRef}
          className={`liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 tabular-nums whitespace-nowrap ${
            telemetry.isTangentCritical ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          {telemetry.isTangentCritical
            ? '右屏相切临界'
            : `${BOUNDARY_LABELS[telemetry.exitBoundary]} θ = ${telemetry.deflectionDeg.toFixed(0)}°`}
        </div>

        <div
          ref={criticalBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-600 opacity-0 whitespace-nowrap"
        >
          右屏临界切点
        </div>
      </div>

      {/* Top-Right Floating Control Bar */}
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
          <Compass className="h-3.5 w-3.5" />
          数据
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

      {/* On-Demand Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[336px] rounded-[26px] p-4 text-slate-900 sm:w-[352px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight">
                    {MODE_META[config.mode].label} 落点与临界数据
                  </div>
                  <div className="text-[11px] text-slate-500">
                    B = {config.fieldBT.toFixed(1)} T 磁场宽 d = {config.stripWidthM.toFixed(1)} m
                  </div>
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

              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">轨道半径 R = mv / (qB)</div>
                  <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-blue-700 tabular-nums">
                    {telemetry.radiusM.toFixed(2)}
                    <span className="ml-1 text-[12px] font-normal text-slate-500">m</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">偏转圆心角 θ</div>
                  <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.deflectionDeg.toFixed(1)}°
                  </div>
                </div>
              </div>

              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">场内时间 t = (θ / 2π) T</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {telemetry.flightTimeUs.toFixed(2)} μs
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">左屏绿光落点区间</span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    {telemetry.hitZone.leftMinY !== null && telemetry.hitZone.leftMaxY !== null
                      ? `${telemetry.hitZone.leftMinY.toFixed(2)} ~ ${telemetry.hitZone.leftMaxY.toFixed(2)} m`
                      : '无落点'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">右屏蓝光落点区间</span>
                  <span className="font-semibold tabular-nums text-sky-700">
                    {telemetry.hitZone.rightMinY !== null && telemetry.hitZone.rightMaxY !== null
                      ? `${telemetry.hitZone.rightMinY.toFixed(2)} ~ ${telemetry.hitZone.rightMaxY.toFixed(2)} m`
                      : '未穿透右屏'}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-900/[0.06] pt-1.5">
                  <span className="text-slate-500">当前状态</span>
                  <span
                    className={`font-semibold ${
                      telemetry.isTangentCritical
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {telemetry.isTangentCritical
                      ? '右屏相切临界'
                      : BOUNDARY_LABELS[telemetry.exitBoundary]}
                  </span>
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-slate-900/[0.04] px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-700">
                <div className="font-medium text-slate-900">{MODE_META[config.mode].coreRule}</div>
                <div className="text-slate-600">{MODE_META[config.mode].examQuestion}</div>
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">实验参数</div>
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
                {/* Launch angle */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">入射角 α</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {telemetry.angleDeg.toFixed(0)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-65}
                    max={65}
                    step={1}
                    value={telemetry.angleDeg}
                    onChange={(e) =>
                      updateConfig({
                        autoSweep: false,
                        angleDeg: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Particle speed */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">入射速率 v</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {telemetry.speedUnit.toFixed(2)}×10⁵ m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.8}
                    max={4.2}
                    step={0.05}
                    value={telemetry.speedUnit}
                    onChange={(e) =>
                      updateConfig({
                        autoSweep: false,
                        speedUnit: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Magnetic field B */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">磁感应强度 B</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.fieldBT.toFixed(1)} T
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.6}
                    max={1.6}
                    step={0.1}
                    value={config.fieldBT}
                    onChange={(e) =>
                      updateConfig({ fieldBT: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Entry position y0 */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">狭缝入射点 y₀</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {telemetry.entryYM.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-1.5}
                    max={0.9}
                    step={0.05}
                    value={telemetry.entryYM}
                    onChange={(e) =>
                      updateConfig({
                        autoSweep: false,
                        entryYM: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Toggles */}
                <div className="space-y-2 border-t border-slate-900/[0.07] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-600">完整参考虚线圆</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({ showFullCircle: !config.showFullCircle })
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                        config.showFullCircle
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.07] text-slate-600'
                      }`}
                    >
                      {config.showFullCircle ? '显示' : '隐藏'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-600">右屏临界相切圆</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          showCriticalCircle: !config.showCriticalCircle,
                        })
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                        config.showCriticalCircle
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.07] text-slate-600'
                      }`}
                    >
                      {config.showCriticalCircle ? '显示' : '隐藏'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-600">圆心 O' 轨迹线</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          showCenterLocus: !config.showCenterLocus,
                        })
                      }
                      className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                        config.showCenterLocus
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-900/[0.07] text-slate-600'
                      }`}
                    >
                      {config.showCenterLocus ? '显示' : '隐藏'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="magnetic-dynamic-circle"
              moduleTitle="磁场动态圆"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      {/* Bottom Stage Bar + Timeline */}
      <BottomStageBar
        presets={MAGNETIC_CIRCLE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.timeUs}
            duration={telemetry.durationUs}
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
