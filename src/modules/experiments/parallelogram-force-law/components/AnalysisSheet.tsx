import React from 'react';
import { X } from 'lucide-react';
import { sampleRotate90Curve } from '../physics';
import { ParallelogramConfig, ParallelogramTelemetry } from '../types';

interface AnalysisSheetProps {
  config: ParallelogramConfig;
  telemetry: ParallelogramTelemetry;
  onDemoPreset: (patch: Partial<ParallelogramConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isRotate = config.mode === 'rotate90';
  const isSingle = config.mode === 'single';

  // --- SVG 1: Live Vector Parallelogram (dual / single mode) ---
  const svgW = 280;
  const svgH = 166;
  const ox = 138;
  const oy = 24;
  const maxForce = Math.max(4.4, telemetry.fResultantN + 0.6, telemetry.f1N + 0.4, telemetry.f2N + 0.4);
  const pxPerN = 122 / maxForce;

  const p1x = ox + telemetry.f1Vec.x * pxPerN;
  const p1y = oy + telemetry.f1Vec.z * pxPerN;
  const p2x = ox + telemetry.f2Vec.x * pxPerN;
  const p2y = oy + telemetry.f2Vec.z * pxPerN;
  const pSumX = ox;
  const pSumY = oy + telemetry.fResultantN * pxPerN;

  // --- SVG 2: Fa(φ) Monotonic Decrease Curve (rotate90 mode) ---
  const curveW = 280;
  const curveH = 164;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = curveW - padL - padR;
  const plotH = curveH - padT - padB;
  const yMaxN = 5.0;

  const curvePts = sampleRotate90Curve(telemetry.fResultantN, telemetry.f2N, 45);
  const toCurveX = (phi: number) => padL + (phi / 90) * plotW;
  const toCurveY = (valN: number) => padT + (1 - Math.min(yMaxN, valN) / yMaxN) * plotH;

  const curvePath = curvePts
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toCurveX(pt.phiDeg).toFixed(1)} ${toCurveY(pt.faN).toFixed(1)}`)
    .join(' ');
  const curX = toCurveX(telemetry.phiDeg);
  const curY = toCurveY(telemetry.f1N);
  const fbLineY = toCurveY(telemetry.f2N);

  const modeSubtitle = isRotate ? '动态旋转 90°' : isSingle ? '等效替代对照' : '平行四边形法则';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[352px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与图示</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">{modeSubtitle}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary Hero Resultant Readout */}
      <div className="mb-3 rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.92)] tabular-nums">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[11px] font-semibold text-emerald-700">
              {isSingle ? "等效拉力 F' (沿 PO)" : '等效合力 F合 (沿 PO)'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[28px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.fResultantN.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-400">N</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-500">两分力夹角 α</div>
            <div className="mt-0.5 text-[18px] font-semibold text-slate-800">
              {telemetry.angleBetweenDeg.toFixed(1)}°
            </div>
          </div>
        </div>

        {/* Component Forces Row */}
        <div className="mt-3 grid grid-cols-2 border-t border-slate-900/[0.07] pt-2.5">
          <div className="pr-3">
            <div className="text-[11px] font-semibold text-rose-700">测力计 a (F₁)</div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-[19px] font-semibold leading-none text-slate-900">
                {telemetry.f1N.toFixed(2)}
              </span>
              <span className="text-[11px] text-slate-400">N</span>
            </div>
          </div>

          <div className="border-l border-slate-900/[0.07] pl-3 text-right">
            <div className="text-[11px] font-semibold text-blue-700">测力计 b (F₂)</div>
            <div className="mt-0.5 flex items-baseline justify-end gap-1">
              <span className="text-[19px] font-semibold leading-none text-slate-900">
                {telemetry.f2N.toFixed(2)}
              </span>
              <span className="text-[11px] text-slate-400">N</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live SVG Diagram: Parallelogram OR Fa(φ) Curve */}
      <div className="mb-3 rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80">
        {!isRotate ? (
          <>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>力的平行四边形图示</span>
              <span>{isSingle ? "F' 与 F合 重合" : '结点 O 严格平衡'}</span>
            </div>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
              {/* PO vertical reference */}
              <line
                x1={ox}
                y1={8}
                x2={ox}
                y2={svgH - 8}
                stroke="#cbd5e1"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              {/* Parallelogram translucent fill */}
              <polygon
                points={`${ox},${oy} ${p1x},${p1y} ${pSumX},${pSumY} ${p2x},${p2y}`}
                fill="rgba(16,185,129,0.11)"
              />

              {/* Dashed parallel sides */}
              <line
                x1={p1x}
                y1={p1y}
                x2={pSumX}
                y2={pSumY}
                stroke="#2563eb"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                opacity="0.78"
              />
              <line
                x1={p2x}
                y1={p2y}
                x2={pSumX}
                y2={pSumY}
                stroke="#dc2626"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                opacity="0.78"
              />

              {/* F1 vector */}
              <line
                x1={ox}
                y1={oy}
                x2={p1x}
                y2={p1y}
                stroke="#dc2626"
                strokeWidth="2.5"
                opacity={isSingle ? 0.45 : 1}
              />
              {/* F2 vector */}
              <line
                x1={ox}
                y1={oy}
                x2={p2x}
                y2={p2y}
                stroke="#2563eb"
                strokeWidth="2.5"
                opacity={isSingle ? 0.45 : 1}
              />
              {/* Resultant diagonal F合 */}
              <line
                x1={ox}
                y1={oy}
                x2={pSumX}
                y2={pSumY}
                stroke="#059669"
                strokeWidth="2.8"
              />
              {/* Single-pull F' overlay in single mode */}
              {isSingle && (
                <line
                  x1={ox + 5}
                  y1={oy}
                  x2={pSumX + 5}
                  y2={pSumY}
                  stroke="#d97706"
                  strokeWidth="2.4"
                  strokeDasharray="5 2"
                />
              )}

              {/* Vertices */}
              <circle cx={ox} cy={oy} r={3.5} fill="#0f172a" />
              <circle cx={p1x} cy={p1y} r={3} fill="#dc2626" />
              <circle cx={p2x} cy={p2y} r={3} fill="#2563eb" />
              <circle cx={pSumX} cy={pSumY} r={3.8} fill="#059669" stroke="#ffffff" strokeWidth="1.2" />

              {/* Vector labels */}
              <text x={ox - 13} y={oy + 3} fontSize="10" fontWeight="700" fill="#334155">
                O
              </text>
              <text
                x={(ox + p1x) / 2 - 18}
                y={(oy + p1y) / 2 + 2}
                fontSize="10.5"
                fontWeight="700"
                fill="#be123c"
              >
                F₁
              </text>
              <text
                x={(ox + p2x) / 2 + 8}
                y={(oy + p2y) / 2 - 4}
                fontSize="10.5"
                fontWeight="700"
                fill="#2563eb"
              >
                F₂
              </text>
              <text
                x={pSumX + 9}
                y={pSumY + 4}
                fontSize="10.5"
                fontWeight="700"
                fill={isSingle ? '#b45309' : '#047857'}
              >
                {isSingle ? "F' = F合" : 'F合'}
              </text>
            </svg>
          </>
        ) : (
          <>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>a 示数随顺时针转角 φ 变化</span>
              <span className="font-semibold text-rose-700">Fa 一直减小</span>
            </div>
            <svg viewBox={`0 0 ${curveW} ${curveH}`} className="w-full overflow-visible">
              {/* Grid lines */}
              {[1, 2, 3, 4, 5].map((n) => (
                <g key={n}>
                  <line
                    x1={padL}
                    y1={toCurveY(n)}
                    x2={curveW - padR}
                    y2={toCurveY(n)}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={toCurveY(n) + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {n}
                  </text>
                </g>
              ))}

              {/* Axes */}
              <line x1={padL} y1={padT} x2={padL} y2={curveH - padB} stroke="#475569" strokeWidth="1.4" />
              <line
                x1={padL}
                y1={curveH - padB}
                x2={curveW - padR}
                y2={curveH - padB}
                stroke="#475569"
                strokeWidth="1.4"
              />

              {/* Constant Fb reference */}
              <line
                x1={padL}
                y1={fbLineY}
                x2={curveW - padR}
                y2={fbLineY}
                stroke="#2563eb"
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
              <text
                x={curveW - padR - 2}
                y={fbLineY - 5}
                textAnchor="end"
                fontSize="9.5"
                fontWeight="600"
                fill="#2563eb"
              >
                Fb = {telemetry.f2N.toFixed(2)} N (恒定)
              </text>

              {/* Fa(φ) curve */}
              <path d={curvePath} fill="none" stroke="#dc2626" strokeWidth="2.4" />

              {/* Current φ vertical guide & point */}
              <line
                x1={curX}
                y1={curY}
                x2={curX}
                y2={curveH - padB}
                stroke="#dc2626"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <circle cx={curX} cy={curY} r={4.5} fill="#dc2626" stroke="#ffffff" strokeWidth="1.6" />
              <text
                x={Math.min(curveW - padR - 44, curX + 8)}
                y={Math.max(padT + 10, curY - 7)}
                fontSize="9.5"
                fontWeight="700"
                fill="#be123c"
              >
                {telemetry.f1N.toFixed(2)} N
              </text>

              {/* X-axis ticks */}
              {[0, 30, 60, 90].map((deg) => (
                <text
                  key={deg}
                  x={toCurveX(deg)}
                  y={curveH - padB + 14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#475569"
                >
                  {deg}°
                </text>
              ))}
              <text x={padL - 8} y={padT - 5} fontSize="9.5" fontWeight="600" fill="#475569">
                F (N)
              </text>
            </svg>
          </>
        )}
      </div>

      {/* Law of Cosines Verification Card */}
      <div className="mb-3 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[11.5px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-900">余弦定理校验</span>
          <span className="font-medium text-emerald-700">
            √(F₁² + F₂² + 2 F₁ F₂ cos α) = {telemetry.cosineCheckN.toFixed(2)} N
          </span>
        </div>
        {isRotate ? (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">φ 从 0° 转至 90°</span>
            <span className="font-semibold text-rose-700">
              Fa: {telemetry.faStartN.toFixed(2)} N → {telemetry.faEndN.toFixed(2)} N
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">合力偏差</span>
            <span className="font-semibold text-slate-900">
              {Math.abs(telemetry.cosineCheckN - telemetry.fResultantN).toFixed(2)} N（完全吻合）
            </span>
          </div>
        )}
      </div>

      {/* Quick Exam / Concept Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              mode: 'dual',
              resultantN: 3.4,
              f2MagN: 2.0,
              f2AngleDeg: 0,
              isPlaying: false,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          正交初态
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              mode: 'dual',
              resultantN: 3.4,
              f2MagN: 2.4,
              f2AngleDeg: 45,
              isPlaying: false,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          对称等大
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              mode: 'rotate90',
              resultantN: 3.4,
              f2MagN: 2.0,
              phiDeg: 0,
              isPlaying: true,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          演示转 90°
        </button>
      </div>
    </div>
  );
};
