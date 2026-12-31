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
import { FloatingCard } from '../../../core/ui/FloatingCard';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { KinematicsPursuitScene, PursuitLabels } from './KinematicsPursuitScene';
import { samplePursuitAt, solvePursuit } from './physics';
import {
  INITIAL_PURSUIT_CONFIG,
  PURSUIT_CAMERA_PRESETS,
  PURSUIT_SCENARIOS,
  PursuitCameraPresetId,
  PursuitChartMode,
  PursuitConfig,
  PursuitScenarioId,
  PursuitSolution,
  PursuitTelemetry,
} from './types';

const INITIAL_SOLUTION = solvePursuit(INITIAL_PURSUIT_CONFIG);
const INITIAL_TELEMETRY = samplePursuitAt(
  INITIAL_PURSUIT_CONFIG,
  INITIAL_SOLUTION,
  0,
  true
);

interface KinematicsPursuitExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const KinematicsPursuitExperiment: React.FC<
  KinematicsPursuitExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<KinematicsPursuitScene | null>(null);

  const carAPillRef = useRef<HTMLDivElement | null>(null);
  const carBPillRef = useRef<HTMLDivElement | null>(null);
  const gapPillRef = useRef<HTMLDivElement | null>(null);
  const equalPillRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<PursuitConfig>(INITIAL_PURSUIT_CONFIG);
  const [solution, setSolution] = useState<PursuitSolution>(INITIAL_SOLUTION);
  const [telemetry, setTelemetry] = useState<PursuitTelemetry>(INITIAL_TELEMETRY);
  const [speed, setSpeed] = useState<number>(1);
  const [chartMode, setChartMode] = useState<PursuitChartMode>('vt');
  const [activePreset, setActivePreset] = useState<PursuitCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new KinematicsPursuitScene(container, INITIAL_PURSUIT_CONFIG, {
      onTelemetry: (nextTel) => setTelemetry(nextTel),
      onSolutionChange: (nextSol) => setSolution(nextSol),
      onInitialGapDrag: (nextGap) => {
        setConfig((prev) => ({ ...prev, initialGap: nextGap }));
      },
      onLabels: (labels: PursuitLabels) => {
        applyProjectedStyle(carAPillRef.current, labels.carALabel);
        applyProjectedStyle(carBPillRef.current, labels.carBLabel);
        applyProjectedStyle(gapPillRef.current, labels.gapLabel);
        applyProjectedStyle(equalPillRef.current, labels.equalSpeedLabel);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<PursuitConfig>, resetTime = false) => {
      setConfig((prev) => {
        const next = { ...prev, ...patch };
        sceneRef.current?.updateConfig(next, resetTime);
        return next;
      });
    },
    []
  );

  const handleScenarioSwitch = useCallback(
    (scenarioId: PursuitScenarioId) => {
      const found = PURSUIT_SCENARIOS.find((s) => s.id === scenarioId);
      if (!found) return;
      setConfig((prev) => {
        const next: PursuitConfig = {
          ...found.config,
          showVectors: prev.showVectors,
        };
        sceneRef.current?.updateConfig(next, true);
        return next;
      });
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
    sceneRef.current?.togglePlay();
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleJumpToTime = useCallback((t: number) => {
    sceneRef.current?.seekAndPause(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart();
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as PursuitCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    const found =
      PURSUIT_SCENARIOS.find((s) => s.id === config.scenario) ?? PURSUIT_SCENARIOS[0];
    const next: PursuitConfig = { ...found.config, showVectors: true };
    setConfig(next);
    setSpeed(1);
    setActivePreset('front');
    sceneRef.current?.setPlaybackSpeed(1);
    sceneRef.current?.updateConfig(next, true);
    sceneRef.current?.setCameraPreset('front');
  }, [config.scenario]);

  // 实时 SVG 图像坐标计算
  const svgChart = useMemo(() => {
    const w = 310;
    const h = 158;
    const padL = 34;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const dur = Math.max(solution.duration, 0.1);
    const maxY = chartMode === 'vt' ? solution.maxSpeed : solution.maxPos;

    const toX = (t: number) => padL + (t / dur) * plotW;
    const toY = (val: number) => padT + plotH - (Math.max(0, val) / maxY) * plotH;

    const ptsA = solution.samples
      .map((s) => `${toX(s.t).toFixed(1)},${toY(chartMode === 'vt' ? s.vA : s.xA).toFixed(1)}`)
      .join(' ');
    const ptsB = solution.samples
      .map((s) => `${toX(s.t).toFixed(1)},${toY(chartMode === 'vt' ? s.vB : s.xB).toFixed(1)}`)
      .join(' ');

    // v-t 面积差阴影多边形（从 t = 0 到当前时刻 t 围成的区域，代表位移差变化量）
    let areaPolygon = '';
    if (chartMode === 'vt') {
      const upper: string[] = [];
      const lower: string[] = [];
      for (const s of solution.samples) {
        if (s.t > telemetry.t) break;
        upper.push(`${toX(s.t).toFixed(1)},${toY(s.vA).toFixed(1)}`);
        lower.unshift(`${toX(s.t).toFixed(1)},${toY(s.vB).toFixed(1)}`);
      }
      // 补上精确当前时刻端点
      upper.push(`${toX(telemetry.t).toFixed(1)},${toY(telemetry.carA.v).toFixed(1)}`);
      lower.unshift(`${toX(telemetry.t).toFixed(1)},${toY(telemetry.carB.v).toFixed(1)}`);
      if (upper.length >= 2) {
        areaPolygon = [...upper, ...lower].join(' ');
      }
    }

    const cursorX = toX(telemetry.t);
    const curAY = toY(chartMode === 'vt' ? telemetry.carA.v : telemetry.carA.x);
    const curBY = toY(chartMode === 'vt' ? telemetry.carB.v : telemetry.carB.x);

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      maxY,
      toX,
      toY,
      ptsA,
      ptsB,
      areaPolygon,
      cursorX,
      curAY,
      curBY,
    };
  }, [solution, chartMode, telemetry.t, telemetry.carA.v, telemetry.carA.x, telemetry.carB.v, telemetry.carB.x]);

  const timelineDock = (
    <TimelineBar
      time={telemetry.t}
      duration={telemetry.duration}
      playing={telemetry.playing}
      speed={speed}
      speeds={[0.25, 0.5, 1, 2]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={handleSpeedChange}
      onRestart={handleRestart}
    />
  );

  const absGap = Math.abs(telemetry.gap);
  const gapHeadline =
    absGap < 0.15
      ? '0.0 m'
      : telemetry.gap > 0
        ? `${telemetry.gap.toFixed(1)} m`
        : `-${absGap.toFixed(1)} m`;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* 3D 实验舞台 */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D 跟随悬浮标注（focusMode 仅隐藏此层） */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={carAPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          A {telemetry.carA.v.toFixed(1)} m/s
        </div>

        <div
          ref={carBPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-red-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          B {telemetry.carB.v.toFixed(1)} m/s
        </div>

        <div
          ref={gapPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          Δx {absGap < 0.15 ? '0.0 m 相遇' : `${telemetry.gap.toFixed(1)} m`}
        </div>

        <div
          ref={equalPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-500/92 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {solution.equalSpeed
            ? `共速 t共 ${solution.equalSpeed.t.toFixed(1)} s`
            : ''}
        </div>
      </div>

      {/* 顶部右侧悬浮液态玻璃控制栏（左上角留白给主页返回按钮） */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* 3 工况切换分段胶囊 */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {PURSUIT_SCENARIOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleScenarioSwitch(item.id)}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.scenario === item.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>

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
            onClick={() => updateConfig({ showVectors: !config.showVectors })}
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
            onClick={() =>
              setActivePopover((p) => (p === 'data' ? 'none' : 'data'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="hidden sm:block h-3.5 w-3.5" />
            图像
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'params' ? 'none' : 'params'))
            }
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
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* 笔记浮层 */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="kinematics-pursuit"
              moduleTitle="追及相遇与运动学图像"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* 图像与实时数据浮层 */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <FloatingCard className="w-[356px] max-w-[calc(100vw-24px)] gap-3 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    实时车距 Δx = xB - xA
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {gapHeadline}
                    </span>
                    <span className="text-[12px] font-semibold text-teal-700">
                      {telemetry.phaseLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 双车实时读数 */}
              <div className="grid grid-cols-2 gap-2 border-y border-slate-200/70 py-2 text-[12px] tabular-nums">
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-blue-600">蓝车 A（后车）</span>
                  <span className="text-slate-700">
                    xA {telemetry.carA.x.toFixed(1)} m   vA {telemetry.carA.v.toFixed(1)} m/s
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 border-l border-slate-200/70 pl-2.5">
                  <span className="font-semibold text-red-600">红车 B（前车）</span>
                  <span className="text-slate-700">
                    xB {telemetry.carB.x.toFixed(1)} m   vB {telemetry.carB.v.toFixed(1)} m/s
                  </span>
                </div>
              </div>

              {/* v-t / x-t 切换 */}
              <div className="flex items-center justify-between">
                <SegmentedControl
                  size="sm"
                  value={chartMode}
                  onChange={setChartMode}
                  options={[
                    { value: 'vt', label: 'v-t 图像（面积差）' },
                    { value: 'xt', label: 'x-t 图像（交点）' },
                  ]}
                />
                <div className="flex items-center gap-2.5 text-[11px] font-medium text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-3 bg-blue-600" />
                    A
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-3 bg-red-600" />
                    B
                  </span>
                </div>
              </div>

              {/* 实时联动 SVG 图像 */}
              <div className="rounded-xl bg-slate-50/90 p-1.5 border border-slate-200/70">
                <svg
                  viewBox={`0 0 ${svgChart.w} ${svgChart.h}`}
                  className="h-[158px] w-full overflow-visible"
                >
                  {/* 网格线 */}
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = svgChart.padT + svgChart.plotH * (1 - frac);
                    const val = svgChart.maxY * frac;
                    return (
                      <g key={frac}>
                        <line
                          x1={svgChart.padL}
                          y1={y}
                          x2={svgChart.w - svgChart.padR}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth={1}
                        />
                        <text
                          x={svgChart.padL - 5}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9"
                          fill="#64748b"
                        >
                          {Math.round(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* 坐标轴 */}
                  <line
                    x1={svgChart.padL}
                    y1={svgChart.padT}
                    x2={svgChart.padL}
                    y2={svgChart.h - svgChart.padB}
                    stroke="#64748b"
                    strokeWidth={1.2}
                  />
                  <line
                    x1={svgChart.padL}
                    y1={svgChart.h - svgChart.padB}
                    x2={svgChart.w - svgChart.padR}
                    y2={svgChart.h - svgChart.padB}
                    stroke="#64748b"
                    strokeWidth={1.2}
                  />

                  {/* 轴标签 */}
                  <text
                    x={svgChart.padL + 3}
                    y={svgChart.padT - 3}
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#334155"
                  >
                    {chartMode === 'vt' ? 'v (m/s)' : 'x (m)'}
                  </text>
                  <text
                    x={svgChart.w - svgChart.padR}
                    y={svgChart.h - 6}
                    textAnchor="end"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#334155"
                  >
                    t ({solution.duration.toFixed(0)} s)
                  </text>

                  {/* v-t 面积差阴影 */}
                  {chartMode === 'vt' && svgChart.areaPolygon && (
                    <polygon
                      points={svgChart.areaPolygon}
                      fill="rgba(59, 130, 246, 0.16)"
                    />
                  )}

                  {/* B 曲线 & A 曲线 */}
                  <polyline
                    points={svgChart.ptsB}
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth={2}
                  />
                  <polyline
                    points={svgChart.ptsA}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={2}
                  />

                  {/* 共速点竖虚线与标记 */}
                  {solution.equalSpeed && (
                    <g>
                      <line
                        x1={svgChart.toX(solution.equalSpeed.t)}
                        y1={svgChart.padT}
                        x2={svgChart.toX(solution.equalSpeed.t)}
                        y2={svgChart.h - svgChart.padB}
                        stroke="#f59e0b"
                        strokeWidth={1.2}
                        strokeDasharray="3 3"
                      />
                      {chartMode === 'vt' && (
                        <circle
                          cx={svgChart.toX(solution.equalSpeed.t)}
                          cy={svgChart.toY(solution.equalSpeed.v)}
                          r={3.8}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={1.2}
                        />
                      )}
                    </g>
                  )}

                  {/* x-t 相遇交点标记 */}
                  {chartMode === 'xt' &&
                    solution.meetPoints.map((m, idx) => (
                      <circle
                        key={idx}
                        cx={svgChart.toX(m.t)}
                        cy={svgChart.toY(m.x)}
                        r={4}
                        fill="#10b981"
                        stroke="#ffffff"
                        strokeWidth={1.2}
                      />
                    ))}

                  {/* 当前时间游标 */}
                  <line
                    x1={svgChart.cursorX}
                    y1={svgChart.padT}
                    x2={svgChart.cursorX}
                    y2={svgChart.h - svgChart.padB}
                    stroke="#0f172a"
                    strokeWidth={1.2}
                    strokeOpacity={0.55}
                  />
                  <circle
                    cx={svgChart.cursorX}
                    cy={svgChart.curBY}
                    r={3.4}
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth={1.2}
                  />
                  <circle
                    cx={svgChart.cursorX}
                    cy={svgChart.curAY}
                    r={3.4}
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth={1.2}
                  />
                </svg>
              </div>

              {/* 关键临界节点一键跳转 */}
              <div className="flex flex-wrap gap-1.5">
                {solution.equalSpeed && (
                  <button
                    type="button"
                    onClick={() => handleJumpToTime(solution.equalSpeed!.t)}
                    className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 cursor-pointer tabular-nums"
                  >
                    共速 t共 {solution.equalSpeed.t.toFixed(2)} s
                  </button>
                )}
                {solution.meetPoints.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleJumpToTime(m.t)}
                    className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer tabular-nums"
                  >
                    {solution.meetPoints.length > 1
                      ? `第${idx + 1}次相遇 ${m.t.toFixed(2)} s`
                      : `相遇 t遇 ${m.t.toFixed(2)} s`}
                  </button>
                ))}
                {solution.tStopA !== null && (
                  <button
                    type="button"
                    onClick={() => handleJumpToTime(solution.tStopA!)}
                    className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 cursor-pointer tabular-nums"
                  >
                    A 停稳 {solution.tStopA.toFixed(2)} s
                  </button>
                )}
              </div>
            </FloatingCard>
          </div>
        )}

        {/* 参数调节浮层 */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <FloatingCard className="w-[330px] max-w-[calc(100vw-24px)] gap-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-slate-900">
                  运动参数调节
                </span>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-col gap-3 text-[12px] tabular-nums">
                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-700">初始车距 x₀（可直接拖红车 B）</span>
                    <span className="font-semibold text-slate-900">{config.initialGap} m</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={4}
                    max={72}
                    step={1}
                    value={config.initialGap}
                    onChange={(e) =>
                      updateConfig({ initialGap: parseFloat(e.target.value) }, true)
                    }
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-blue-700">A 车初速度 vA0</span>
                    <span className="font-semibold text-slate-900">{config.vA0.toFixed(1)} m/s</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={26}
                    step={1}
                    value={config.vA0}
                    onChange={(e) =>
                      updateConfig({ vA0: parseFloat(e.target.value) }, true)
                    }
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-blue-700">A 车加速度 aA</span>
                    <span className="font-semibold text-slate-900">{config.aA.toFixed(1)} m/s²</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-5}
                    max={5}
                    step={0.5}
                    value={config.aA}
                    onChange={(e) =>
                      updateConfig({ aA: parseFloat(e.target.value) }, true)
                    }
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-red-700">B 车初速度 vB0</span>
                    <span className="font-semibold text-slate-900">{config.vB0.toFixed(1)} m/s</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={18}
                    step={1}
                    value={config.vB0}
                    onChange={(e) =>
                      updateConfig({ vB0: parseFloat(e.target.value) }, true)
                    }
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-red-700">B 车加速度 aB</span>
                    <span className="font-semibold text-slate-900">{config.aB.toFixed(1)} m/s²</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-3}
                    max={4}
                    step={0.5}
                    value={config.aB}
                    onChange={(e) =>
                      updateConfig({ aB: parseFloat(e.target.value) }, true)
                    }
                  />
                </label>

                {config.scenario === 'delayed-chase' && (
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">A 车延迟启动 Δt</span>
                      <span className="font-semibold text-slate-900">{config.delayA.toFixed(1)} s</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0}
                      max={3}
                      step={0.5}
                      value={config.delayA}
                      onChange={(e) =>
                        updateConfig({ delayA: parseFloat(e.target.value) }, true)
                      }
                    />
                  </label>
                )}
              </div>

              {/* 考点临界对比快捷预设 */}
              <div className="flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5">
                {config.scenario === 'brake-avoid' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          { initialGap: 36, vA0: 20, aA: -2, vB0: 8, aB: 0, delayA: 0 },
                          true
                        )
                      }
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      临界不相撞
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          { initialGap: 50, vA0: 20, aA: -4, vB0: 0, aB: 0, delayA: 0 },
                          true
                        )
                      }
                      className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      刹车停稳陷阱
                    </button>
                  </>
                )}
                {config.scenario === 'delayed-chase' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          { initialGap: 16, vA0: 10, aA: 0, vB0: 0, aB: 2, delayA: 0 },
                          true
                        )
                      }
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      两次相遇
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          { initialGap: 25, vA0: 10, aA: 0, vB0: 0, aB: 2, delayA: 0 },
                          true
                        )
                      }
                      className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      恰好一次相遇
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          { initialGap: 32, vA0: 10, aA: 0, vB0: 0, aB: 2, delayA: 0 },
                          true
                        )
                      }
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      永不相遇
                    </button>
                  </>
                )}
                {solution.criticalGap !== null && (
                  <span className="ml-auto self-center text-[11px] font-medium text-slate-500 tabular-nums">
                    临界初距 {solution.criticalGap.toFixed(1)} m
                  </span>
                )}
              </div>
            </FloatingCard>
          </div>
        )}
      </div>

      {/* 底部相机视角、时间轴与小眼睛控制栏 */}
      <BottomStageBar
        presets={PURSUIT_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
