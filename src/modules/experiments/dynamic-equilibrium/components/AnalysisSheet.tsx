import React from 'react';
import { X } from 'lucide-react';
import { DynamicEqConfig, DynamicEqTelemetry } from '../types';

interface AnalysisSheetProps {
  config: DynamicEqConfig;
  telemetry: DynamicEqTelemetry;
  onDemoPreset: (patch: Partial<DynamicEqConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isTriangle = config.mode === 'triangle';
  const tri = telemetry.triangle;
  const cir = telemetry.circle;

  // --- SVG 1: Similar Triangles (Geometric ΔCBO + Force Triangle mg-N-T) ---
  const triSvgW = 280;
  const triSvgH = 152;

  // Left half: Geometric ΔCBO centered cleanly
  const geoScale = 44;
  const cX = 52;
  const cY = 128;
  const oX = cX;
  const oY = cY - tri.H * geoScale;
  const bX = cX + tri.ballX * geoScale;
  const bY = cY - tri.ballY * geoScale;

  // Right half: Closed Force Triangle (head-to-tail: mg down, N along CB, T along BO)
  const forceScale = (tri.H * geoScale) / Math.max(1, tri.weightN);
  const fTopX = 196;
  const fTopY = oY;
  const fBotX = fTopX;
  const fBotY = fTopY + tri.weightN * forceScale;
  // From fBot, go along N (normalDir) to vertex Q; from Q go along T back to fTop
  const fQX = fBotX + tri.normalDir[0] * tri.supportN * forceScale;
  const fQY = fBotY - tri.normalDir[1] * tri.supportN * forceScale;

  // --- SVG 2: Dynamic Circumcircle (Lami's Theorem) ---
  const cirSvgW = 280;
  const cirSvgH = 176;
  const alphaRad = (cir.alphaDeg * Math.PI) / 180;
  const cosA = Math.cos(alphaRad);

  // Circumcircle radius in SVG px (clamped nicely so circle always fits)
  const svgR = 54;
  const scaleCir = (2 * svgR) / Math.max(1, cir.diameterN); // px per Newton
  const chordLen = cir.weightN * scaleCir; // |AB| = mg * scaleCir = 2 * svgR * sin(α)

  // Place vertical chord AB on the left/center so the moving arc on the right is roomy
  // Inscribed angle ∠APB = 180° - α.
  // Exact signed x-offset of circumcenter from chord AB: dCenter = -svgR * cos(α)
  const dCenter = -svgR * cosA;
  const centerX = 148;
  const centerY = 88;
  const chordX = centerX - dCenter;
  const chordTopY = centerY - chordLen / 2; // Top of mg vector
  const chordBotY = centerY + chordLen / 2; // Bottom of mg vector

  // Head-to-tail closed force triangle:
  // A -> B is mg (0, +mg in SVG downward)
  // B -> P is F2 along f2Dir = (sinφ, cosφ) -> in SVG (dx = +F2*sinφ, dy = -F2*cosφ)
  // P -> A is F1 along f1Dir = (-sinβ, cosβ) -> in SVG (dx = -F1*sinβ, dy = -F1*cosβ)
  const pX = chordX + cir.f2Dir[0] * cir.f2N * scaleCir;
  const pY = chordBotY - cir.f2Dir[1] * cir.f2N * scaleCir;

  // Diameter opposite point of B (where F2 peaks as diameter)
  const diamX = 2 * centerX - chordX;
  const diamY = 2 * centerY - chordBotY;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与图解</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isTriangle ? '相似三角形' : '动态圆（拉密定理）'}
          </span>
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

      {/* Symmetrical Core Force Readout Card */}
      {isTriangle ? (
        <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
          <div className="flex flex-col items-start pr-3">
            <div className="text-[11px] font-semibold text-emerald-700">支持力 N</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {tri.supportN.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">N</span>
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-emerald-700">
              恒定不变 (R / H)
            </div>
          </div>

          <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 items-center">
            <div className="h-full w-px bg-slate-900/[0.08]" />
          </div>

          <div className="flex flex-col items-end pl-3 text-right">
            <div className="text-[11px] font-semibold text-blue-700">绳拉力 T</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {tri.tensionT.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">N</span>
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-slate-500">
              OB {tri.L.toFixed(2)} m
            </div>
          </div>
        </div>
      ) : (
        <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
          <div className="flex flex-col items-start pr-3">
            <div className="text-[11px] font-semibold text-rose-700">左绳拉力 F₁</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {cir.f1N.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">N</span>
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-slate-500">
              随 φ 单调增大
            </div>
          </div>

          <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 items-center">
            <div className="h-full w-px bg-slate-900/[0.08]" />
          </div>

          <div className="flex flex-col items-end pl-3 text-right">
            <div className="text-[11px] font-semibold text-blue-700">右绳拉力 F₂</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                {cir.f2N.toFixed(1)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">N</span>
            </div>
            <div
              className={`mt-1.5 text-[11px] font-medium ${
                cir.isNearPeak ? 'text-amber-600 font-semibold' : 'text-slate-500'
              }`}
            >
              {cir.isNearPeak ? '接近直径峰值' : `直径 D ${cir.diameterN.toFixed(1)} N`}
            </div>
          </div>
        </div>
      )}

      {/* Live Morphing SVG Diagram: Similar Triangles OR Dynamic Circumcircle */}
      <div className="mb-3.5 rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80">
        {isTriangle ? (
          <>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>几何 ΔCBO ~ 矢量力三角形</span>
              <span>θ {tri.thetaDeg.toFixed(1)}°</span>
            </div>
            <svg viewBox={`0 0 ${triSvgW} ${triSvgH}`} className="w-full overflow-visible">
              {/* Left: Geometric triangle ΔCBO */}
              <polygon
                points={`${cX},${cY} ${oX},${oY} ${bX},${bY}`}
                fill="rgba(16,185,129,0.12)"
              />
              {/* OC (H) */}
              <line x1={cX} y1={cY} x2={oX} y2={oY} stroke="#0f172a" strokeWidth="2.2" />
              {/* CB (R) */}
              <line x1={cX} y1={cY} x2={bX} y2={bY} stroke="#059669" strokeWidth="2.2" />
              {/* OB (L) */}
              <line x1={oX} y1={oY} x2={bX} y2={bY} stroke="#2563eb" strokeWidth="2.2" />
              <circle cx={cX} cy={cY} r={3} fill="#0f172a" />
              <circle cx={oX} cy={oY} r={3.5} fill="#d97706" />
              <circle cx={bX} cy={bY} r={4} fill="#dc2626" stroke="#ffffff" strokeWidth="1.2" />
              <text x={cX - 12} y={cY + 4} fontSize="10" fontWeight="700" fill="#334155">
                C
              </text>
              <text x={oX - 13} y={oY + 4} fontSize="10" fontWeight="700" fill="#b45309">
                O
              </text>
              <text x={bX + 7} y={bY + 3} fontSize="10" fontWeight="700" fill="#dc2626">
                B
              </text>
              <text
                x={cX - 16}
                y={(cY + oY) / 2 + 3}
                fontSize="9.5"
                fontWeight="600"
                fill="#0f172a"
              >
                H
              </text>
              <text
                x={(cX + bX) / 2 + 2}
                y={(cY + bY) / 2 + 12}
                fontSize="9.5"
                fontWeight="600"
                fill="#059669"
              >
                R
              </text>
              <text
                x={(oX + bX) / 2 + 6}
                y={(oY + bY) / 2 - 4}
                fontSize="9.5"
                fontWeight="600"
                fill="#2563eb"
              >
                L
              </text>

              {/* Similarity symbol ~ */}
              <text
                x="148"
                y="84"
                textAnchor="middle"
                fontSize="18"
                fontWeight="700"
                fill="#94a3b8"
              >
                ∽
              </text>

              {/* Right: Force triangle (mg, N, T) */}
              <polygon
                points={`${fTopX},${fTopY} ${fBotX},${fBotY} ${fQX},${fQY}`}
                fill="rgba(37,99,235,0.09)"
              />
              {/* mg */}
              <line x1={fTopX} y1={fTopY} x2={fBotX} y2={fBotY} stroke="#0f172a" strokeWidth="2.4" />
              {/* N */}
              <line x1={fBotX} y1={fBotY} x2={fQX} y2={fQY} stroke="#059669" strokeWidth="2.4" />
              {/* T */}
              <line x1={fQX} y1={fQY} x2={fTopX} y2={fTopY} stroke="#2563eb" strokeWidth="2.4" />

              <circle cx={fQX} cy={fQY} r={3.5} fill="#059669" stroke="#ffffff" strokeWidth="1.2" />
              <text
                x={fTopX - 20}
                y={(fTopY + fBotY) / 2 + 3}
                fontSize="10"
                fontWeight="700"
                fill="#0f172a"
              >
                mg
              </text>
              <text
                x={(fBotX + fQX) / 2 + 4}
                y={(fBotY + fQY) / 2 + 12}
                fontSize="10"
                fontWeight="700"
                fill="#059669"
              >
                N
              </text>
              <text
                x={(fTopX + fQX) / 2 + 6}
                y={(fTopY + fQY) / 2 - 4}
                fontSize="10"
                fontWeight="700"
                fill="#2563eb"
              >
                T
              </text>
            </svg>
          </>
        ) : (
          <>
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>动态外接圆（定弦定角）</span>
              <span>
                φ {cir.phiDeg.toFixed(1)}°  α {cir.alphaDeg.toFixed(0)}°
              </span>
            </div>
            <svg viewBox={`0 0 ${cirSvgW} ${cirSvgH}`} className="w-full overflow-visible">
              {/* Auxiliary Circumcircle */}
              <circle
                cx={centerX}
                cy={centerY}
                r={svgR}
                fill="rgba(248,250,252,0.5)"
                stroke="#94a3b8"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              {/* Circumcenter */}
              <circle cx={centerX} cy={centerY} r={2.2} fill="#64748b" />

              {/* Reference diameter from B (where F2 reaches maximum D) */}
              <line
                x1={chordX}
                y1={chordBotY}
                x2={diamX}
                y2={diamY}
                stroke="#f59e0b"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                opacity={cir.isNearPeak ? 0.95 : 0.45}
              />

              {/* Closed Force Triangle Fill */}
              <polygon
                points={`${chordX},${chordTopY} ${chordX},${chordBotY} ${pX},${pY}`}
                fill={cir.isNearPeak ? 'rgba(245,158,11,0.14)' : 'rgba(37,99,235,0.08)'}
              />

              {/* Fixed chord mg (A -> B) */}
              <line x1={chordX} y1={chordTopY} x2={chordX} y2={chordBotY} stroke="#0f172a" strokeWidth="2.6" />
              {/* F2 (B -> P) */}
              <line
                x1={chordX}
                y1={chordBotY}
                x2={pX}
                y2={pY}
                stroke={cir.isNearPeak ? '#d97706' : '#2563eb'}
                strokeWidth="2.6"
              />
              {/* F1 (P -> A) */}
              <line x1={pX} y1={pY} x2={chordX} y2={chordTopY} stroke="#be123c" strokeWidth="2.6" />

              {/* Vertices */}
              <circle cx={chordX} cy={chordTopY} r={3} fill="#0f172a" />
              <circle cx={chordX} cy={chordBotY} r={3} fill="#0f172a" />
              <circle
                cx={pX}
                cy={pY}
                r={4.5}
                fill={cir.isNearPeak ? '#d97706' : '#2563eb'}
                stroke="#ffffff"
                strokeWidth="1.5"
              />

              {/* Labels */}
              <text
                x={chordX - 20}
                y={centerY + 4}
                fontSize="10"
                fontWeight="700"
                fill="#0f172a"
              >
                mg
              </text>
              <text
                x={(chordX + pX) / 2 + 8}
                y={(chordBotY + pY) / 2 + 10}
                fontSize="10"
                fontWeight="700"
                fill={cir.isNearPeak ? '#b45309' : '#2563eb'}
              >
                F₂
              </text>
              <text
                x={(chordX + pX) / 2 + 6}
                y={(chordTopY + pY) / 2 - 6}
                fontSize="10"
                fontWeight="700"
                fill="#be123c"
              >
                F₁
              </text>
              <text
                x={pX + 8}
                y={pY + 4}
                fontSize="9.5"
                fontWeight="600"
                fill="#475569"
              >
                {(180 - cir.alphaDeg).toFixed(0)}°
              </text>
            </svg>
          </>
        )}
      </div>

      {/* Concise Core Law Card */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        {isTriangle ? (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">相似比关系</span>
              <span className="font-medium text-emerald-700">mg / OC = N / CB = T / OB</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">支持力 N = mg R / H</span>
              <span className="font-semibold text-slate-900">
                {tri.supportN.toFixed(1)} N（恒定）
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">正弦定理（拉密）</span>
              <span className="font-medium text-blue-700">mg / sinα = D</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">外接圆直径 D</span>
              <span className="font-semibold text-slate-900">
                {cir.diameterN.toFixed(1)} N（α-φ=90° 峰值）
              </span>
            </div>
          </>
        )}
      </div>

      {/* Quick Verification Presets */}
      {isTriangle ? (
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'triangle', thetaDeg: 68 })}
            className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
          >
            低位 θ=68°
          </button>
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'triangle', thetaDeg: 40 })}
            className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
          >
            中位 θ=40°
          </button>
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'triangle', thetaDeg: 15 })}
            className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
          >
            高位 θ=15°
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'circle', alphaDeg: 120, phiDeg: 5 })}
            className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
          >
            初态 φ=5°
          </button>
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'circle', alphaDeg: 120, phiDeg: 30 })}
            className="rounded-full bg-amber-600 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-amber-700 cursor-pointer"
          >
            直径峰值
          </button>
          <button
            type="button"
            onClick={() => onDemoPreset({ mode: 'circle', alphaDeg: 120, phiDeg: 70 })}
            className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
          >
            大角 φ=70°
          </button>
        </div>
      )}
    </div>
  );
};
