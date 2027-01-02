import React from 'react';
import { ModuleCategory } from '../core/types';

interface ModulePreviewProps {
  moduleId: string;
  category: ModuleCategory;
}

/**
 * Clean studio-grade apparatus preview illustration for homepage cards.
 * Uses the same warm-bright lab palette and material cues as the 3D StudioStage.
 */
export const ModulePreview: React.FC<ModulePreviewProps> = ({
  moduleId,
  category,
}) => {
  if (moduleId === 'lever-balance') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="stageBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="beamWood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f7f2e7" />
            <stop offset="100%" stopColor="#e6d9be" />
          </linearGradient>
          <linearGradient id="steelWeight" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="45%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <linearGradient id="chromeCol" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="50%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <linearGradient id="brassMetal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dfc06d" />
            <stop offset="100%" stopColor="#b0862c" />
          </linearGradient>
          <radialGradient id="dialFace" cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#dfe5ef" />
          </radialGradient>
        </defs>

        {/* Studio backdrop & subtle architectural floor lines */}
        <rect width="400" height="230" fill="url(#stageBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="0" y1="204" x2="400" y2="204" />
          <line x1="70" y1="186" x2="44" y2="230" />
          <line x1="135" y1="186" x2="122" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="265" y1="186" x2="278" y2="230" />
          <line x1="330" y1="186" x2="356" y2="230" />
        </g>

        {/* Soft ground shadow */}
        <ellipse cx="200" cy="197" rx="126" ry="9" fill="#0f172a" fillOpacity="0.08" />

        {/* Apparatus base & rubber feet */}
        <rect x="92" y="191" width="12" height="5" rx="2" fill="#1e242c" />
        <rect x="296" y="191" width="12" height="5" rx="2" fill="#1e242c" />
        <rect x="82" y="185" width="236" height="7" rx="3" fill="#2b323d" />
        <rect x="85" y="177" width="230" height="10" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.8" />

        {/* Left & right spare weight trays */}
        <rect x="100" y="171" width="56" height="6" rx="2" fill="#9f2c33" />
        <rect x="108" y="163" width="9" height="8" rx="1.5" fill="url(#steelWeight)" />
        <rect x="121" y="163" width="9" height="8" rx="1.5" fill="url(#steelWeight)" />
        <rect x="134" y="163" width="9" height="8" rx="1.5" fill="url(#steelWeight)" />

        <rect x="244" y="171" width="56" height="6" rx="2" fill="#2b5f94" />
        <rect x="258" y="163" width="9" height="8" rx="1.5" fill="url(#steelWeight)" />
        <rect x="271" y="163" width="9" height="8" rx="1.5" fill="url(#steelWeight)" />

        {/* Central pedestal & chrome column */}
        <rect x="176" y="168" width="48" height="9" rx="2.5" fill="#47505c" />
        <rect x="190" y="161" width="20" height="7" rx="2" fill="url(#brassMetal)" />
        <rect x="196" y="76" width="8" height="86" fill="url(#chromeCol)" />

        {/* Engraved nameplate */}
        <rect x="176" y="180" width="48" height="9" rx="2" fill="#1f2630" />
        <line x1="186" y1="184.5" x2="214" y2="184.5" stroke="#e2e8f0" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.7" />

        {/* Precision circular protractor dial */}
        <circle cx="200" cy="76" r="32" fill="#3b4452" />
        <circle cx="200" cy="76" r="29" fill="url(#dialFace)" stroke="#94a3b8" strokeWidth="0.9" />
        <g stroke="#475569" strokeLinecap="round">
          {[-45, -30, -15, 0, 15, 30, 45].map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const r1 = deg === 0 ? 20.5 : 22.5;
            const r2 = 27.5;
            return (
              <line
                key={deg}
                x1={200 + Math.cos(rad) * r1}
                y1={76 + Math.sin(rad) * r1}
                x2={200 + Math.cos(rad) * r2}
                y2={76 + Math.sin(rad) * r2}
                stroke={deg === 0 ? '#be123c' : '#334155'}
                strokeWidth={deg === 0 ? 1.8 : 1.1}
              />
            );
          })}
        </g>

        {/* Lever beam group */}
        <g>
          {/* Crimson zero-index needle */}
          <polygon points="200,48 197.8,76 202.2,76" fill="#be123c" />

          {/* Threaded rods & brass leveling nuts */}
          <rect x="52" y="74.5" width="296" height="3" rx="1" fill="url(#brassMetal)" />
          <rect x="57" y="71.5" width="8" height="9" rx="1.8" fill="url(#brassMetal)" />
          <rect x="335" y="71.5" width="8" height="9" rx="1.8" fill="url(#brassMetal)" />

          {/* Graduated ivory-birch beam */}
          <rect
            x="68"
            y="67"
            width="264"
            height="18"
            rx="2"
            fill="url(#beamWood)"
            stroke="#c5b28c"
            strokeWidth="1"
          />
          <rect x="67" y="66.5" width="3.5" height="19" rx="1" fill="url(#brassMetal)" />
          <rect x="329.5" y="66.5" width="3.5" height="19" rx="1" fill="url(#brassMetal)" />

          {/* Scale ticks */}
          <g stroke="#334155" strokeWidth="0.9">
            {Array.from({ length: 19 }, (_, idx) => {
              const x = 80 + idx * 13.33;
              const isCenter = idx === 9;
              const isMajor = (idx - 9) % 3 === 0;
              return (
                <line
                  key={idx}
                  x1={x}
                  y1={67.5}
                  x2={x}
                  y2={isCenter ? 78 : isMajor ? 74.5 : 71.5}
                  stroke={isCenter ? '#be123c' : '#334155'}
                  strokeWidth={isCenter ? 1.5 : 0.9}
                />
              );
            })}
          </g>

          {/* Pivot hub */}
          <circle cx="200" cy="76" r="5.5" fill="#252c37" />
          <circle cx="200" cy="76" r="2.3" fill="url(#brassMetal)" />

          {/* Left crimson clip at 15 cm + 2 weights */}
          <g transform="translate(120, 65)">
            <rect x="-4.5" y="0" width="9" height="22" rx="2" fill="#be123c" />
            <circle cx="0" cy="24" r="2.2" fill="none" stroke="#c89d3e" strokeWidth="1.3" />
            <line x1="0" y1="26" x2="0" y2="33" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="-8.5" y="33" width="17" height="14" rx="2.5" fill="url(#steelWeight)" stroke="#94a3b8" strokeWidth="0.6" />
            <line x1="0" y1="47" x2="0" y2="52" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="-8.5" y="52" width="17" height="14" rx="2.5" fill="url(#steelWeight)" stroke="#94a3b8" strokeWidth="0.6" />
          </g>

          {/* Right cobalt clip at 10 cm + 3 weights */}
          <g transform="translate(253, 65)">
            <rect x="-4.5" y="0" width="9" height="22" rx="2" fill="#2563eb" />
            <circle cx="0" cy="24" r="2.2" fill="none" stroke="#c89d3e" strokeWidth="1.3" />
            <line x1="0" y1="26" x2="0" y2="33" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="-8.5" y="33" width="17" height="14" rx="2.5" fill="url(#steelWeight)" stroke="#94a3b8" strokeWidth="0.6" />
            <line x1="0" y1="47" x2="0" y2="52" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="-8.5" y="52" width="17" height="14" rx="2.5" fill="url(#steelWeight)" stroke="#94a3b8" strokeWidth="0.6" />
            <line x1="0" y1="66" x2="0" y2="71" stroke="#94a3b8" strokeWidth="1.4" />
            <rect x="-8.5" y="71" width="17" height="14" rx="2.5" fill="url(#steelWeight)" stroke="#94a3b8" strokeWidth="0.6" />
          </g>
        </g>
      </svg>
    );
  }

  if (moduleId === '2026-jiangxi-spring-conveyor') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="jxBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="jxPlat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4f1ea" />
            <stop offset="100%" stopColor="#dfd8ca" />
          </linearGradient>
        </defs>

        <rect width="400" height="230" fill="url(#jxBg)" />
        {/* Architectural floor perspective lines */}
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="0" y1="204" x2="400" y2="204" />
          <line x1="70" y1="186" x2="44" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="330" y1="186" x2="356" y2="230" />
        </g>

        {/* Ground scale track */}
        <rect x="218" y="182" width="150" height="5" rx="1.5" fill="#cbd5e1" />
        <line x1="296" y1="180" x2="296" y2="188" stroke="#2563eb" strokeWidth="1.6" />
        <line x1="342" y1="180" x2="342" y2="188" stroke="#059669" strokeWidth="1.8" />

        {/* Conveyor support legs */}
        <rect x="64" y="114" width="6" height="72" rx="1.5" fill="#475569" />
        <rect x="132" y="114" width="6" height="72" rx="1.5" fill="#475569" />
        <rect x="56" y="183" width="22" height="4" rx="1.5" fill="#1e293b" />
        <rect x="124" y="183" width="22" height="4" rx="1.5" fill="#1e293b" />

        {/* Conveyor belt + rollers */}
        <rect x="46" y="96" width="110" height="20" rx="10" fill="#2d3644" />
        <rect x="54" y="100" width="94" height="12" rx="6" fill="#475569" />
        <circle cx="56" cy="106" r="8.5" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
        <line x1="56" y1="106" x2="62" y2="101" stroke="#be123c" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="146" cy="106" r="8.5" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
        <line x1="146" y1="106" x2="152" y2="101" stroke="#be123c" strokeWidth="1.6" strokeLinecap="round" />
        {/* Clockwise arrow hint */}
        <path d="M 42 98 A 14 14 0 0 1 56 89" fill="none" stroke="#64748b" strokeWidth="1.3" strokeLinecap="round" />

        {/* Elevated platform */}
        <rect x="155" y="96" width="64" height="90" rx="2.5" fill="url(#jxPlat)" stroke="#c7bfb0" strokeWidth="1" />
        <rect x="155" y="96" width="64" height="4.5" fill="#475569" />
        <rect x="151" y="183" width="72" height="5" rx="2" fill="#1e2530" />

        {/* Compressed spring & blocks a, b */}
        <path
          d="M 183 89 L 185.5 85 L 188 93 L 190.5 85 L 193 93 L 195.5 89"
          fill="none"
          stroke="#64748b"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="169" y="81" width="14" height="15" rx="2.5" fill="#be123c" />
        <rect x="196" y="79" width="16" height="17" rx="2.5" fill="#2563eb" />

        {/* Parabolic drop & 3 bounce arcs */}
        <path
          d="M 212 87 Q 262 87 296 181"
          fill="none"
          stroke="#2563eb"
          strokeWidth="1.8"
          strokeDasharray="4 3"
        />
        <path
          d="M 296 181 Q 316 140 335 181"
          fill="none"
          stroke="#2563eb"
          strokeWidth="1.7"
        />
        <path
          d="M 335 181 Q 338.5 168 342 181"
          fill="none"
          stroke="#059669"
          strokeWidth="1.7"
        />
        <circle cx="296" cy="181" r="3" fill="#2563eb" />
        <circle cx="342" cy="181" r="3.4" fill="#059669" />
      </svg>
    );
  }

  if (moduleId === '2026-jiangxi-decay-field') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dfBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="dfGlass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.28" />
          </linearGradient>
        </defs>

        <rect width="400" height="230" fill="url(#dfBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="70" y1="186" x2="44" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="330" y1="186" x2="356" y2="230" />
        </g>

        {/* Base plinth */}
        <rect x="44" y="176" width="312" height="10" rx="3" fill="#e5dfd3" stroke="#cbc3b3" strokeWidth="0.8" />
        <rect x="40" y="184" width="320" height="5" rx="2" fill="#27303d" />
        <rect x="166" y="178" width="68" height="6.5" rx="2" fill="#1f2631" />

        {/* Support pedestals */}
        <rect x="78" y="148" width="8" height="28" fill="#94a3b8" />
        <rect x="162" y="148" width="8" height="28" fill="#94a3b8" />
        <rect x="234" y="154" width="6" height="22" fill="#cbd5e1" />
        <rect x="320" y="154" width="6" height="22" fill="#cbd5e1" />

        {/* Left glass magnetic cylinder */}
        <rect x="56" y="68" width="144" height="80" rx="4" fill="url(#dfGlass)" stroke="#64748b" strokeWidth="1.2" />
        <ellipse cx="56" cy="108" rx="9" ry="40" fill="#e0f2fe" fillOpacity="0.45" stroke="#475569" strokeWidth="1.2" />
        <ellipse cx="200" cy="108" rx="8" ry="40" fill="none" stroke="#334155" strokeWidth="1.4" />

        {/* Magnetic field B arrows leftward */}
        <g stroke="#0284c7" strokeWidth="1.2" strokeOpacity="0.55">
          <line x1="178" y1="84" x2="82" y2="84" />
          <polyline points="88,80 82,84 88,88" fill="none" />
          <line x1="178" y1="132" x2="82" y2="132" />
          <polyline points="88,128 82,132 88,136" fill="none" />
        </g>

        {/* Right parallel-plate capacitor */}
        <rect x="200" y="62" width="144" height="6.5" rx="2" fill="#be123c" />
        <rect x="200" y="147.5" width="144" height="6.5" rx="2" fill="#2563eb" />

        {/* Electric field E arrows downward */}
        <g stroke="#d97706" strokeWidth="1.15" strokeOpacity="0.48">
          {[228, 260, 292, 324].map((x) => (
            <g key={x}>
              <line x1={x} y1="74" x2={x} y2="141" />
              <polyline points={`${x - 3},136 ${x},141 ${x + 3},136`} fill="none" />
            </g>
          ))}
        </g>

        {/* Shared centerline */}
        <line x1="42" y1="108" x2="356" y2="108" stroke="#475569" strokeWidth="1" strokeDasharray="4 3" strokeOpacity="0.65" />

        {/* Crimson 3D helix inside cylinder */}
        <path
          d="M 200 108 C 184 128, 166 138, 152 108 C 138 78, 122 128, 106 108 C 92 90, 78 134, 66 108"
          fill="none"
          stroke="#e11d48"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="132" cy="106" r="4.5" fill="#dc2626" stroke="#ffffff" strokeWidth="1.2" />

        {/* Cobalt parabola tangent to upper plate */}
        <path
          d="M 200 108 Q 254 31 324 146"
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="258" cy="69" r="3.4" fill="#059669" />
        <circle cx="286" cy="91" r="4" fill="#2563eb" stroke="#ffffff" strokeWidth="1.2" />

        {/* Origin decay junction */}
        <circle cx="200" cy="108" r="4.2" fill="#059669" stroke="#ffffff" strokeWidth="1.3" />
      </svg>
    );
  }

  if (moduleId === 'drying-rack') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="drBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="drPole" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="50%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <linearGradient id="drBrass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e0bf6a" />
            <stop offset="100%" stopColor="#b0862c" />
          </linearGradient>
        </defs>

        <rect width="400" height="230" fill="url(#drBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="70" y1="186" x2="44" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="330" y1="186" x2="356" y2="230" />
        </g>

        {/* Calibrated floor guide rail & nameplate */}
        <rect x="64" y="185" width="272" height="6" rx="2.5" fill="#222a35" />
        <rect x="68" y="175" width="264" height="11" rx="3" fill="#eae5db" stroke="#cec7b8" strokeWidth="0.8" />
        <rect x="174" y="178" width="52" height="7" rx="2" fill="#1f2631" />

        {/* Sliding carriages & graduated vertical poles */}
        <rect x="86" y="167" width="24" height="9" rx="2.5" fill="#334155" />
        <rect x="290" y="167" width="24" height="9" rx="2.5" fill="#334155" />
        <rect x="94" y="42" width="8" height="126" fill="url(#drPole)" />
        <rect x="298" y="42" width="8" height="126" fill="url(#drPole)" />
        <circle cx="98" cy="41" r="5" fill="url(#drBrass)" />
        <circle cx="302" cy="41" r="5" fill="url(#drBrass)" />

        {/* Draggable tie rings A (crimson) & B (cobalt) */}
        <rect x="92" y="60" width="12" height="10" rx="2.5" fill="#be123c" />
        <rect x="296" y="76" width="12" height="10" rx="2.5" fill="#2563eb" />

        {/* Taut symmetric V-rope (equal angle theta!) */}
        <line x1="102" y1="65" x2="210" y2="122" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="298" y1="81" x2="210" y2="122" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />

        {/* Vertical plumb line & symmetric force vectors */}
        <line x1="210" y1="74" x2="210" y2="126" stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="210" y1="122" x2="178" y2="105" stroke="#be123c" strokeWidth="2" strokeLinecap="round" />
        <line x1="210" y1="122" x2="242" y2="105" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />

        {/* Smooth brass pulley wheel & wood hanger + crimson coat */}
        <circle cx="210" cy="122" r="5" fill="url(#drBrass)" stroke="#8b651f" strokeWidth="1" />
        <path d="M 192 138 Q 210 128 228 138" fill="none" stroke="#cfa66c" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M 197 136 L 184 146 L 190 156 L 196 151 L 196 172 L 224 172 L 224 151 L 230 156 L 236 146 L 223 136 Q 210 142 197 136 Z"
          fill="#c81e45"
        />
      </svg>
    );
  }
  if (moduleId === 'unequal-double-rod') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="drBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="drDeck" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4f6f9" />
            <stop offset="100%" stopColor="#e4e8f0" />
          </linearGradient>
          <linearGradient id="drCopper" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c47848" />
            <stop offset="50%" stopColor="#e5a77e" />
            <stop offset="100%" stopColor="#b56b3d" />
          </linearGradient>
        </defs>

        <rect width="400" height="230" fill="url(#drBg)" />

        {/* Subtle magnetic field symbols ⊗ */}
        <g stroke="#0284c7" strokeOpacity="0.28" strokeWidth="1.2" fill="none">
          {[76, 146, 254, 324].map((cx) =>
            [64, 114, 164].map((cy) => (
              <g key={`${cx}-${cy}`}>
                <circle cx={cx} cy={cy} r="6.5" />
                <line x1={cx - 4} y1={cy - 4} x2={cx + 4} y2={cy + 4} />
                <line x1={cx + 4} y1={cy - 4} x2={cx - 4} y2={cy + 4} />
              </g>
            ))
          )}
        </g>

        {/* Insulated lab deck */}
        <rect
          x="36"
          y="38"
          width="328"
          height="152"
          rx="12"
          fill="url(#drDeck)"
          fillOpacity="0.6"
          stroke="#cbd5e1"
          strokeWidth="1.2"
        />

        {/* Wide left parallel rails (L1) */}
        <line x1="54" y1="68" x2="196" y2="68" stroke="#64748b" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="54" y1="160" x2="196" y2="160" stroke="#64748b" strokeWidth="4.2" strokeLinecap="round" />

        {/* Brass stepped transition busbars */}
        <line x1="196" y1="68" x2="196" y2="91" stroke="#c89d3e" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="196" y1="137" x2="196" y2="160" stroke="#c89d3e" strokeWidth="4.2" strokeLinecap="round" />

        {/* Narrow right parallel rails (L2) */}
        <line x1="196" y1="91" x2="346" y2="91" stroke="#64748b" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="196" y1="137" x2="346" y2="137" stroke="#64748b" strokeWidth="4.2" strokeLinecap="round" />

        {/* Induced current flow pills */}
        <g fill="#f59e0b">
          <circle cx="152" cy="68" r="2.8" />
          <circle cx="232" cy="91" r="2.8" />
          <circle cx="232" cy="137" r="2.8" />
          <circle cx="152" cy="160" r="2.8" />
        </g>

        {/* Rod 1 (ab, wide rail, rose caps) */}
        <g transform="translate(114, 0)">
          <rect x="-4" y="54" width="8" height="120" rx="3" fill="url(#drCopper)" />
          <rect x="-5.5" y="48" width="11" height="12" rx="3" fill="#be123c" />
          <rect x="-5.5" y="168" width="11" height="12" rx="3" fill="#be123c" />
          {/* Velocity vector right */}
          <line x1="7" y1="104" x2="36" y2="104" stroke="#be123c" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="41,104 33,99.5 33,108.5" fill="#be123c" />
          {/* Larger Ampère force left */}
          <line x1="-7" y1="124" x2="-34" y2="124" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="-39,124 -31,119.5 -31,128.5" fill="#d97706" />
        </g>

        {/* Rod 2 (cd, narrow rail, cobalt caps) */}
        <g transform="translate(274, 0)">
          <rect x="-4" y="79" width="8" height="70" rx="3" fill="url(#drCopper)" />
          <rect x="-5.5" y="73" width="11" height="12" rx="3" fill="#2563eb" />
          <rect x="-5.5" y="143" width="11" height="12" rx="3" fill="#2563eb" />
          {/* Velocity vector right */}
          <line x1="7" y1="106" x2="28" y2="106" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="33,106 25,101.5 25,110.5" fill="#2563eb" />
          {/* Smaller Ampère force right */}
          <line x1="7" y1="124" x2="23" y2="124" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="28,124 20,119.5 20,128.5" fill="#d97706" />
        </g>
      </svg>
    );
  }

  if (moduleId === 'isochronous-circle') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="isoBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#isoBg)" />
        <rect x="96" y="184" width="208" height="10" rx="3" fill="#e6e0d4" stroke="#cbc3b3" strokeWidth="0.8" />
        <rect x="90" y="192" width="220" height="5" rx="2" fill="#222a35" />
        <circle cx="200" cy="108" r="68" fill="none" stroke="#64748b" strokeWidth="4.5" />
        <circle cx="200" cy="108" r="64" fill="none" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="200" y1="40" x2="200" y2="176" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="200" y1="40" x2="146" y2="149" stroke="#be123c" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="200" y1="40" x2="248" y2="156" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="200" y1="40" x2="265" y2="128" stroke="#059669" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="169" cy="102" r="6" fill="#be123c" stroke="#fff" strokeWidth="1.4" />
        <circle cx="228" cy="107" r="6" fill="#2563eb" stroke="#fff" strokeWidth="1.4" />
        <circle cx="241" cy="96" r="6" fill="#059669" stroke="#fff" strokeWidth="1.4" />
        <circle cx="200" cy="40" r="4.5" fill="#d4ab53" stroke="#1e293b" strokeWidth="1" />
      </svg>
    );
  }

  if (moduleId === 'hall-effect') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="hallBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
          <linearGradient id="hallSlab" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.85" /><stop offset="100%" stopColor="#bae6fd" stopOpacity="0.6" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#hallBg)" />
        <g stroke="#0284c7" strokeWidth="1.5" strokeOpacity="0.55">
          {[120, 175, 225, 280].map((x) => (
            <g key={x}><line x1={x} y1="34" x2={x} y2="188" /><polyline points={`${x - 4},182 ${x},188 ${x + 4},182`} fill="none" /></g>
          ))}
        </g>
        <polygon points="88,92 276,92 316,132 128,132" fill="url(#hallSlab)" stroke="#0284c7" strokeWidth="1.5" />
        <polygon points="88,92 128,132 128,154 88,114" fill="#c47848" />
        <polygon points="128,132 316,132 316,154 128,154" fill="#93c5fd" fillOpacity="0.45" stroke="#0284c7" strokeWidth="1.2" />
        <path d="M 116 116 Q 196 116 254 100" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeDasharray="4 3" />
        <circle cx="196" cy="112" r="5" fill="#2563eb" stroke="#fff" strokeWidth="1.2" />
        <circle cx="246" cy="102" r="5" fill="#2563eb" stroke="#fff" strokeWidth="1.2" />
        <g fontSize="11" fontWeight="700" textAnchor="middle">
          <text x="158" y="86" fill="#2563eb">-  -  -  -</text>
          <text x="224" y="169" fill="#be123c">+  +  +  +</text>
        </g>
      </svg>
    );
  }

  if (moduleId === 'photoelectric-effect') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="peBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
          <linearGradient id="peBeam" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#7c3aed" stopOpacity="0.48" /><stop offset="100%" stopColor="#3b82f6" stopOpacity="0.08" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#peBg)" />
        <rect x="74" y="176" width="252" height="12" rx="3.5" fill="#e6e0d4" stroke="#cbc3b3" strokeWidth="0.8" />
        <rect x="68" y="186" width="264" height="5" rx="2" fill="#222a35" />
        <rect x="108" y="66" width="184" height="84" rx="42" fill="#ffffff" fillOpacity="0.65" stroke="#94a3b8" strokeWidth="2" />
        <polygon points="82,42 152,88 142,118 68,62" fill="url(#peBeam)" />
        <path d="M 148 80 Q 132 108 148 136" fill="none" stroke="#be123c" strokeWidth="5.5" strokeLinecap="round" />
        <line x1="252" y1="86" x2="252" y2="130" stroke="#2563eb" strokeWidth="5" strokeLinecap="round" />
        <g fill="#2563eb">
          <circle cx="176" cy="98" r="4" /><circle cx="204" cy="108" r="4" /><circle cx="228" cy="100" r="4" />
          <circle cx="190" cy="120" r="3.6" /><circle cx="222" cy="118" r="3.6" />
        </g>
        <path d="M 156 108 L 238 108" stroke="#2563eb" strokeWidth="1.4" strokeDasharray="3 3" strokeOpacity="0.6" />
      </svg>
    );
  }

  if (moduleId === 'newtons-rings') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="nrBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#nrBg)" />
        <circle cx="200" cy="115" r="78" fill="#111827" stroke="#64748b" strokeWidth="4" />
        {[16, 27, 36, 44, 51, 57, 62.5, 67.5, 72].map((r, i) => (
          <circle key={r} cx="200" cy="115" r={r} fill="none" stroke="#f59e0b" strokeWidth={Math.max(1.4, 3.6 - i * 0.25)} strokeOpacity={0.92 - i * 0.04} />
        ))}
        <circle cx="200" cy="115" r="7" fill="#0f172a" />
        <line x1="122" y1="115" x2="278" y2="115" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="0.9" />
        <line x1="200" y1="37" x2="200" y2="193" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="0.9" />
      </svg>
    );
  }

  if (moduleId === 'molecular-force') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="mfBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
          <radialGradient id="mfA" cx="35%" cy="35%" r="65%"><stop offset="0%" stopColor="#fb7185" /><stop offset="100%" stopColor="#be123c" /></radialGradient>
          <radialGradient id="mfB" cx="35%" cy="35%" r="65%"><stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor="#2563eb" /></radialGradient>
        </defs>
        <rect width="400" height="230" fill="url(#mfBg)" />
        <rect x="64" y="168" width="272" height="12" rx="3" fill="#e6e0d4" stroke="#cbc3b3" strokeWidth="0.8" />
        <rect x="58" y="178" width="284" height="5" rx="2" fill="#222a35" />
        <circle cx="222" cy="112" r="34" fill="none" stroke="#10b981" strokeWidth="1.6" strokeDasharray="4 3" strokeOpacity="0.7" />
        <line x1="122" y1="112" x2="262" y2="112" stroke="#64748b" strokeWidth="1.6" strokeDasharray="4 3" />
        <circle cx="122" cy="112" r="22" fill="url(#mfA)" />
        <circle cx="262" cy="112" r="22" fill="url(#mfB)" />
        <line x1="286" y1="103" x2="320" y2="103" stroke="#be123c" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="326,103 318,98.5 318,107.5" fill="#be123c" />
        <line x1="238" y1="121" x2="202" y2="121" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="196,121 204,116.5 204,125.5" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'dynamic-equilibrium') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="deBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#deBg)" />
        <rect x="76" y="182" width="248" height="10" rx="3" fill="#e6e0d4" stroke="#cbc3b3" strokeWidth="0.8" />
        <rect x="70" y="190" width="260" height="5" rx="2" fill="#222a35" />
        <path d="M 122 182 A 78 78 0 0 1 278 182 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.6" />
        <line x1="200" y1="42" x2="200" y2="182" stroke="#475569" strokeWidth="2.5" />
        <circle cx="200" cy="42" r="6" fill="#d4ab53" stroke="#1e293b" strokeWidth="1.2" />
        <line x1="200" y1="42" x2="255" y2="127" stroke="#334155" strokeWidth="2.2" />
        <line x1="200" y1="182" x2="255" y2="127" stroke="#059669" strokeWidth="1.5" strokeDasharray="4 3" />
        <circle cx="255" cy="127" r="10" fill="#be123c" stroke="#fff" strokeWidth="1.5" />
        <line x1="255" y1="127" x2="284" y2="98" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="255" y1="127" x2="255" y2="165" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'binary-star') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bsBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bsBg)" />
        <ellipse cx="200" cy="118" rx="132" ry="62" fill="#e6e0d4" fillOpacity="0.55" stroke="#cbd5e1" strokeWidth="1.5" />
        <ellipse cx="200" cy="118" rx="46" ry="22" fill="none" stroke="#be123c" strokeWidth="1.8" strokeDasharray="4 3" />
        <ellipse cx="200" cy="118" rx="96" ry="45" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeDasharray="4 3" />
        <line x1="158" y1="108" x2="288" y2="138" stroke="#475569" strokeWidth="1.4" strokeDasharray="3 3" />
        <circle cx="200" cy="118" r="4.5" fill="#d4ab53" stroke="#1e293b" strokeWidth="1.2" />
        <circle cx="158" cy="108" r="14" fill="#dc2626" stroke="#fff" strokeWidth="1.6" />
        <circle cx="288" cy="138" r="9.5" fill="#2563eb" stroke="#fff" strokeWidth="1.6" />
      </svg>
    );
  }

  if (moduleId === 'simple-pendulum') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="spBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#spBg)" />
        <rect x="108" y="184" width="184" height="10" rx="3" fill="#27303d" />
        <rect x="134" y="42" width="7" height="142" fill="#64748b" />
        <rect x="134" y="42" width="84" height="7" rx="2" fill="#475569" />
        <path d="M 184 52 A 34 34 0 0 0 240 52" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
        <line x1="212" y1="49" x2="212" y2="168" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M 176 154 Q 212 168 248 154" fill="none" stroke="#2563eb" strokeWidth="1.3" strokeDasharray="3 3" strokeOpacity="0.55" />
        <line x1="212" y1="49" x2="246" y2="152" stroke="#334155" strokeWidth="1.8" />
        <circle cx="246" cy="152" r="11" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.4" />
        <circle cx="212" cy="49" r="4" fill="#d4ab53" />
      </svg>
    );
  }

  if (moduleId === 'dual-charge-field') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="dcBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#dcBg)" />
        <g fill="none" stroke="#64748b" strokeWidth="1.35" strokeOpacity="0.65">
          <path d="M 128 115 C 165 65, 235 65, 272 115" />
          <path d="M 128 115 C 165 165, 235 165, 272 115" />
          <path d="M 128 115 C 155 24, 245 24, 272 115" />
          <path d="M 128 115 C 155 206, 245 206, 272 115" />
          <line x1="128" y1="115" x2="272" y2="115" />
        </g>
        <circle cx="128" cy="115" r="15" fill="#be123c" stroke="#fff" strokeWidth="1.6" />
        <text x="128" y="120" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">+</text>
        <circle cx="272" cy="115" r="15" fill="#2563eb" stroke="#fff" strokeWidth="1.6" />
        <text x="272" y="120" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="700">-</text>
        <circle cx="200" cy="78" r="6" fill="#059669" stroke="#fff" strokeWidth="1.3" />
      </svg>
    );
  }

  if (moduleId === 'ac-generator') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="acBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f5f7fa" /><stop offset="100%" stopColor="#e8ecf3" /></linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#acBg)" />
        <rect x="54" y="72" width="46" height="84" rx="6" fill="#be123c" />
        <text x="77" y="121" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="700">N</text>
        <rect x="300" y="72" width="46" height="84" rx="6" fill="#2563eb" />
        <text x="323" y="121" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="700">S</text>
        <g stroke="#0284c7" strokeOpacity="0.38" strokeWidth="1.3">
          {[88, 114, 140].map((y) => <line key={y} x1="108" y1={y} x2="292" y2={y} />)}
        </g>
        <polygon points="156,74 246,88 240,152 150,138" fill="none" stroke="#c47848" strokeWidth="4.2" strokeLinejoin="round" />
        <path d="M 140 190 Q 170 166 200 190 T 260 190" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'block-plank') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bpBg)" />
        <line x1="36" y1="176" x2="364" y2="176" stroke="#94a3b8" strokeWidth="2" />
        <rect x="82" y="148" width="224" height="26" rx="5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
        <rect x="148" y="106" width="68" height="42" rx="6" fill="#be123c" />
        <text x="182" y="132" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">m</text>
        <text x="278" y="166" textAnchor="middle" fill="#334155" fontSize="13" fontWeight="700">M</text>
        <line x1="218" y1="127" x2="296" y2="127" stroke="#2563eb" strokeWidth="3.2" strokeLinecap="round" />
        <polygon points="304,127 291,121 291,133" fill="#2563eb" />
        <text x="268" y="116" textAnchor="middle" fill="#2563eb" fontSize="13" fontWeight="700">F</text>
        <path d="M 64 88 L 116 62 L 154 34" fill="none" stroke="#be123c" strokeWidth="2" />
        <path d="M 64 88 L 116 62 L 160 62" fill="none" stroke="#475569" strokeWidth="2" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (moduleId === 'inclined-conveyor') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="icBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#icBg)" />
        <line x1="42" y1="186" x2="358" y2="186" stroke="#94a3b8" strokeWidth="1.5" />
        <g transform="rotate(-24 200 130)">
          <rect x="78" y="114" width="244" height="32" rx="16" fill="#334155" />
          <circle cx="96" cy="130" r="11" fill="#cbd5e1" />
          <circle cx="304" cy="130" r="11" fill="#cbd5e1" />
          <line x1="126" y1="114" x2="210" y2="114" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="206" y="84" width="44" height="30" rx="5" fill="#2563eb" />
          <line x1="258" y1="100" x2="296" y2="100" stroke="#0284c7" strokeWidth="2.6" strokeLinecap="round" />
          <polygon points="303,100 292,95 292,105" fill="#0284c7" />
        </g>
        <text x="108" y="176" fill="#475569" fontSize="13" fontWeight="600">θ</text>
      </svg>
    );
  }

  if (moduleId === 'bullet-block-ramp') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bbrBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bbrBg)" />
        <line x1="40" y1="176" x2="360" y2="176" stroke="#94a3b8" strokeWidth="2" />
        <path d="M 192 176 L 320 176 L 320 76 Q 272 174 192 176 Z" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.4" />
        <rect x="116" y="140" width="54" height="36" rx="5" fill="#d97706" />
        <path d="M 52 158 L 86 158 L 96 154 L 86 150 L 52 150 Z" fill="#b45309" />
        <line x1="56" y1="154" x2="108" y2="154" stroke="#be123c" strokeWidth="2.4" strokeDasharray="5 3" />
        <circle cx="272" cy="130" r="10" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'single-rod-rail') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="srrBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#srrBg)" />
        <line x1="92" y1="74" x2="338" y2="74" stroke="#64748b" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="92" y1="158" x2="338" y2="158" stroke="#64748b" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="92" y1="74" x2="92" y2="104" stroke="#475569" strokeWidth="3" />
        <line x1="92" y1="128" x2="92" y2="158" stroke="#475569" strokeWidth="3" />
        <line x1="74" y1="104" x2="110" y2="104" stroke="#2563eb" strokeWidth="4" />
        <line x1="74" y1="128" x2="110" y2="128" stroke="#2563eb" strokeWidth="4" />
        <rect x="218" y="64" width="12" height="104" rx="4" fill="#c47848" />
        <line x1="234" y1="116" x2="294" y2="116" stroke="#be123c" strokeWidth="3" strokeLinecap="round" />
        <polygon points="302,116 290,110 290,122" fill="#be123c" />
        <g fill="#0284c7" fontSize="14" fontWeight="600" opacity="0.55">
          <text x="150" y="102">×</text>
          <text x="150" y="142">×</text>
          <text x="270" y="102">×</text>
          <text x="270" y="142">×</text>
        </g>
      </svg>
    );
  }

  if (moduleId === 'self-induction-bulb') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="sibBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <radialGradient id="sibGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="230" fill="url(#sibBg)" />
        <rect x="88" y="64" width="224" height="104" rx="10" fill="none" stroke="#475569" strokeWidth="2.8" />
        <path d="M 142 64 Q 152 44 162 64 Q 172 44 182 64 Q 192 44 202 64 Q 212 44 222 64 Q 232 44 242 64" fill="none" stroke="#b45309" strokeWidth="3.5" />
        <circle cx="200" cy="168" r="30" fill="url(#sibGlow)" />
        <circle cx="200" cy="168" r="14" fill="#fef08a" stroke="#d97706" strokeWidth="2.2" />
        <text x="200" y="92" textAnchor="middle" fill="#b45309" fontSize="13" fontWeight="700">L</text>
      </svg>
    );
  }

  if (moduleId === 'linked-rod-projectile') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="lrpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#lrpBg)" />
        <line x1="76" y1="42" x2="76" y2="184" stroke="#64748b" strokeWidth="4" />
        <line x1="76" y1="184" x2="210" y2="184" stroke="#64748b" strokeWidth="4" />
        <line x1="76" y1="76" x2="178" y2="184" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
        <circle cx="76" cy="76" r="8" fill="#be123c" />
        <circle cx="178" cy="184" r="8" fill="#2563eb" />
        <path d="M 224 72 L 348 184 L 224 184 Z" fill="#cbd5e1" fillOpacity="0.55" stroke="#64748b" strokeWidth="1.5" />
        <path d="M 224 72 Q 288 74 316 154" fill="none" stroke="#2563eb" strokeWidth="2.6" strokeDasharray="5 3" />
        <circle cx="316" cy="154" r="6" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'optical-diffraction') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="odBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#odBg)" />
        <rect x="44" y="102" width="46" height="26" rx="4" fill="#334155" />
        <line x1="90" y1="115" x2="178" y2="115" stroke="#ef4444" strokeWidth="3.5" />
        <rect x="176" y="64" width="8" height="44" fill="#475569" />
        <rect x="176" y="122" width="8" height="44" fill="#475569" />
        <polygon points="184,115 316,58 316,172" fill="#ef4444" fillOpacity="0.16" />
        <rect x="316" y="52" width="38" height="126" rx="4" fill="#0f172a" />
        <rect x="328" y="96" width="14" height="38" rx="4" fill="#ef4444" />
        <rect x="331" y="74" width="8" height="14" rx="2" fill="#ef4444" fillOpacity="0.6" />
        <rect x="331" y="142" width="8" height="14" rx="2" fill="#ef4444" fillOpacity="0.6" />
      </svg>
    );
  }

  if (moduleId === 'decay-cloud-chamber') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="dccBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#dccBg)" />
        <circle cx="200" cy="116" r="82" fill="#1e293b" stroke="#64748b" strokeWidth="4" />
        <circle cx="156" cy="116" r="22" fill="none" stroke="#38bdf8" strokeWidth="3" />
        <circle cx="222" cy="116" r="44" fill="none" stroke="#f59e0b" strokeWidth="3" />
        <circle cx="178" cy="116" r="5" fill="#f43f5e" />
      </svg>
    );
  }

  if (moduleId === 'brick-clamping') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bcBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bcBg)" />
        <rect x="112" y="64" width="16" height="106" rx="3" fill="#475569" />
        <rect x="272" y="64" width="16" height="106" rx="3" fill="#475569" />
        {[132, 166, 200, 234].map((x, idx) => (
          <rect key={x} x={x} y="76" width="30" height="82" rx="4" fill={idx === 1 || idx === 2 ? '#d97706' : '#b45309'} stroke="#fff" strokeWidth="1.5" />
        ))}
        <line x1="60" y1="116" x2="104" y2="116" stroke="#2563eb" strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="110,116 98,110 98,122" fill="#2563eb" />
        <line x1="340" y1="116" x2="296" y2="116" stroke="#2563eb" strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="290,116 302,110 302,122" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'locomotive-startup') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="lsBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#lsBg)" />
        <line x1="36" y1="168" x2="364" y2="168" stroke="#64748b" strokeWidth="3" />
        <path d="M 96 154 L 96 112 Q 96 102 108 102 L 246 102 Q 284 102 308 142 L 308 154 Z" fill="#1e293b" />
        <path d="M 244 112 L 284 134 L 244 134 Z" fill="#38bdf8" />
        <rect x="116" y="114" width="38" height="16" rx="3" fill="#e2e8f0" />
        <rect x="166" y="114" width="38" height="16" rx="3" fill="#e2e8f0" />
        <circle cx="132" cy="158" r="10" fill="#94a3b8" stroke="#334155" strokeWidth="2.5" />
        <circle cx="182" cy="158" r="10" fill="#94a3b8" stroke="#334155" strokeWidth="2.5" />
        <circle cx="268" cy="158" r="10" fill="#94a3b8" stroke="#334155" strokeWidth="2.5" />
        <path d="M 60 82 L 106 54 Q 140 36 184 36" fill="none" stroke="#2563eb" strokeWidth="2.4" />
      </svg>
    );
  }

  if (moduleId === 'sliding-chain') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="scBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#scBg)" />
        <polygon points="74,184 246,84 246,184" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.5" />
        <path d="M 142 144 L 246 84 L 246 168" fill="none" stroke="#334155" strokeWidth="6" strokeDasharray="8 4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="246" cy="84" r="6" fill="#94a3b8" stroke="#334155" strokeWidth="1.5" />
        <circle cx="220" cy="126" r="6" fill="#f59e0b" />
        <line x1="220" y1="126" x2="220" y2="154" stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 3" />
      </svg>
    );
  }

  if (moduleId === 'fluid-impulse') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="fiBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#fiBg)" />
        <rect x="186" y="176" width="28" height="16" rx="3" fill="#475569" />
        <path d="M 192 176 L 184 96 L 216 96 L 208 176 Z" fill="#38bdf8" fillOpacity="0.65" />
        <rect x="136" y="84" width="128" height="12" rx="5" fill="#1e293b" />
        <path d="M 184 96 Q 154 98 134 120" fill="none" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="4 3" />
        <path d="M 216 96 Q 246 98 266 120" fill="none" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (moduleId === 'circuit-measurement') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="cmBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cmBg)" />
        <rect x="84" y="66" width="232" height="106" rx="8" fill="none" stroke="#475569" strokeWidth="2.6" />
        <circle cx="150" cy="66" r="18" fill="#ffffff" stroke="#be123c" strokeWidth="2.6" />
        <text x="150" y="72" textAnchor="middle" fill="#be123c" fontSize="15" fontWeight="700">A</text>
        <rect x="214" y="54" width="54" height="24" rx="4" fill="#ffffff" stroke="#334155" strokeWidth="2.4" />
        <text x="241" y="70" textAnchor="middle" fill="#334155" fontSize="12" fontWeight="700">Rx</text>
        <path d="M 200 66 L 200 120 L 282 120 L 282 66" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        <circle cx="241" cy="120" r="17" fill="#ffffff" stroke="#2563eb" strokeWidth="2.6" />
        <text x="241" y="126" textAnchor="middle" fill="#2563eb" fontSize="15" fontWeight="700">V</text>
      </svg>
    );
  }

  if (moduleId === 'caliper-micrometer') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="calBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#calBg)" />
        <path d="M 72 78 L 344 78 L 344 106 L 96 106 L 96 168 L 72 152 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="1.6" />
        <path d="M 152 106 L 252 106 L 252 132 L 176 132 L 176 168 L 152 152 Z" fill="#94a3b8" stroke="#334155" strokeWidth="1.6" />
        <rect x="96" y="124" width="56" height="32" rx="4" fill="#d97706" />
        <g stroke="#1e293b" strokeWidth="1.2">
          {[100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320].map((x) => (
            <line key={x} x1={x} y1="96" x2={x} y2="106" />
          ))}
        </g>
        <line x1="200" y1="106" x2="200" y2="132" stroke="#be123c" strokeWidth="2.2" />
      </svg>
    );
  }

  if (moduleId === 'vertical-circle') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="vcBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#vcBg)" />
        <rect x="116" y="188" width="168" height="12" rx="4" fill="#2b323d" />
        <rect x="195" y="102" width="10" height="86" rx="3" fill="#94a3b8" />
        <circle cx="200" cy="102" r="64" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" />
        <circle cx="200" cy="102" r="5" fill="#334155" />
        <line x1="200" y1="102" x2="245" y2="57" stroke="#475569" strokeWidth="2.4" />
        <circle cx="245" cy="57" r="10" fill="#be123c" />
        <line x1="245" y1="57" x2="220" y2="32" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="245" y1="57" x2="224" y2="78" stroke="#be123c" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'projectile-motion') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="pmBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#pmBg)" />
        <rect x="64" y="184" width="272" height="10" rx="3" fill="#2b323d" />
        <rect x="76" y="54" width="10" height="130" rx="2" fill="#64748b" />
        <rect x="70" y="62" width="34" height="10" rx="3" fill="#334155" />
        <path d="M 104 66 Q 210 66 308 182" fill="none" stroke="#be123c" strokeWidth="2.6" />
        <line x1="104" y1="66" x2="254" y2="66" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 4" />
        <line x1="179" y1="66" x2="254" y2="128" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="4 3" />
        <circle cx="179" cy="66" r="4" fill="#2563eb" />
        <circle cx="154" cy="75" r="5" fill="#be123c" fillOpacity="0.32" />
        <circle cx="204" cy="96" r="5.5" fill="#be123c" fillOpacity="0.52" />
        <circle cx="254" cy="128" r="8" fill="#be123c" />
      </svg>
    );
  }

  if (moduleId === 'overweight-weightless') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="owBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#owBg)" />
        <rect x="136" y="28" width="128" height="168" rx="6" fill="none" stroke="#94a3b8" strokeWidth="2" />
        <line x1="200" y1="28" x2="200" y2="66" stroke="#475569" strokeWidth="2.4" />
        <rect x="150" y="66" width="100" height="106" rx="8" fill="#ffffff" fillOpacity="0.82" stroke="#334155" strokeWidth="2" />
        <rect x="172" y="138" width="56" height="26" rx="4" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
        <circle cx="200" cy="151" r="10" fill="#ffffff" stroke="#334155" strokeWidth="1.4" />
        <line x1="200" y1="151" x2="206" y2="144" stroke="#be123c" strokeWidth="2" strokeLinecap="round" />
        <rect x="180" y="110" width="40" height="26" rx="4" fill="#be123c" />
        <line x1="278" y1="138" x2="278" y2="86" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
        <polygon points="278,76 272,88 284,88" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'collision-lab') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="clBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#clBg)" />
        <rect x="52" y="152" width="296" height="16" rx="4" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
        <rect x="78" y="168" width="18" height="22" rx="2" fill="#334155" />
        <rect x="304" y="168" width="18" height="22" rx="2" fill="#334155" />
        <rect x="108" y="112" width="58" height="38" rx="6" fill="#be123c" />
        <path d="M 166 131 L 176 121 L 184 141 L 192 121 L 200 141 L 208 121 L 216 141 L 224 131" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="224" y="112" width="58" height="38" rx="6" fill="#2563eb" />
        <line x1="112" y1="92" x2="162" y2="92" stroke="#be123c" strokeWidth="2.8" strokeLinecap="round" />
        <polygon points="170,92 160,87 160,97" fill="#be123c" />
      </svg>
    );
  }

  if (moduleId === 'satellite-orbit') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="soBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <radialGradient id="earthGrad" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="65%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </radialGradient>
        </defs>
        <rect width="400" height="230" fill="url(#soBg)" />
        <ellipse cx="200" cy="116" rx="136" ry="74" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="5 4" />
        <ellipse cx="200" cy="116" rx="76" ry="44" fill="none" stroke="#2563eb" strokeWidth="2" />
        <ellipse cx="230" cy="116" rx="106" ry="59" fill="none" stroke="#d97706" strokeWidth="1.8" strokeDasharray="4 3" />
        <circle cx="200" cy="116" r="28" fill="url(#earthGrad)" />
        <rect x="328" y="109" width="14" height="14" rx="2" fill="#d97706" />
        <rect x="314" y="113" width="12" height="6" rx="1" fill="#1d4ed8" />
        <rect x="344" y="113" width="12" height="6" rx="1" fill="#1d4ed8" />
      </svg>
    );
  }

  if (moduleId === 'connected-bodies') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="cbBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cbBg)" />
        <rect x="52" y="160" width="296" height="12" rx="3" fill="#334155" />
        <rect x="132" y="110" width="60" height="50" rx="6" fill="#be123c" />
        <rect x="202" y="118" width="54" height="42" rx="6" fill="#2563eb" />
        <line x1="80" y1="135" x2="124" y2="135" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
        <polygon points="132,135 121,129 121,141" fill="#d97706" />
        <line x1="197" y1="100" x2="197" y2="160" stroke="#059669" strokeWidth="2" strokeDasharray="3 3" />
        <line x1="264" y1="139" x2="306" y2="139" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="314,139 304,134 304,144" fill="#059669" />
      </svg>
    );
  }

  if (moduleId === 'inclined-plane') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="ipBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ipBg)" />
        <rect x="64" y="176" width="272" height="12" rx="3" fill="#2b323d" />
        <polygon points="94,176 296,176 296,70" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
        <path d="M 134 176 A 40 40 0 0 0 129 158" fill="none" stroke="#be123c" strokeWidth="2" />
        <g transform="translate(202, 118) rotate(-27.7)">
          <rect x="-22" y="-26" width="44" height="26" rx="4" fill="#2563eb" />
        </g>
        <line x1="202" y1="106" x2="202" y2="152" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="202" y1="106" x2="180" y2="66" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="202" y1="106" x2="236" y2="88" stroke="#be123c" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === '2025-hlj-jl-ln-nm-kepler-field') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="hljBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#hljBg)" />
        {/* Right-half magnetic field B region */}
        <rect x="256" y="24" width="116" height="182" rx="6" fill="#dbeafe" fillOpacity="0.58" stroke="#93c5fd" strokeWidth="1" />
        <g stroke="#3b82f6" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round">
          {[282, 314, 346].map((x) =>
            [52, 92, 132, 172].map((y) => (
              <g key={`${x}-${y}`}>
                <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} />
                <line x1={x + 4} y1={y - 4} x2={x - 4} y2={y + 4} />
              </g>
            ))
          )}
        </g>
        {/* y-axis boundary */}
        <line x1="256" y1="22" x2="256" y2="208" stroke="#334155" strokeWidth="1.6" />
        {/* Kepler ellipse in left half */}
        <g transform="translate(154 134) rotate(-30)">
          <ellipse cx="0" cy="0" rx="116" ry="96" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeDasharray="5 4" />
        </g>
        {/* Circular arc M -> N inside magnetic field */}
        <path d="M 256 142 A 54 54 0 0 0 256 84" fill="none" stroke="#be123c" strokeWidth="3.2" />
        {/* Fixed negative charge -48q at O1 */}
        <circle cx="209" cy="113" r="10" fill="#4f46e5" />
        <text x="209" y="117" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">-</text>
        {/* Points M, N, and moving positive particle */}
        <circle cx="256" cy="142" r="4" fill="#be123c" />
        <circle cx="256" cy="84" r="4.5" fill="#059669" />
        <circle cx="106" cy="108" r="7" fill="#dc2626" />
      </svg>
    );
  }

  if (moduleId === 'vertical-cylinder-piston') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="vcpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="vcpGas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0.38" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#vcpBg)" />
        {/* Base */}
        <rect x="86" y="182" width="136" height="12" rx="4" fill="#334155" />
        {/* Cylinder walls */}
        <rect x="114" y="48" width="80" height="134" rx="4" fill="#ffffff" fillOpacity="0.65" stroke="#64748b" strokeWidth="3" />
        {/* Gas volume */}
        <rect x="116" y="106" width="76" height="74" fill="url(#vcpGas)" />
        {/* Internal helical spring */}
        <path d="M 154 178 L 142 168 L 166 158 L 142 148 L 166 138 L 142 128 L 166 118 L 154 108" fill="none" stroke="#475569" strokeWidth="2.4" strokeLinejoin="round" />
        {/* Piston & brass weight */}
        <rect x="116" y="92" width="76" height="14" rx="2" fill="#475569" />
        <rect x="134" y="72" width="40" height="20" rx="3" fill="#d97706" stroke="#92400e" strokeWidth="1.2" />
        {/* Mini p-V chart on right */}
        <rect x="242" y="58" width="112" height="108" rx="10" fill="#ffffff" fillOpacity="0.82" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="258" y1="150" x2="340" y2="150" stroke="#64748b" strokeWidth="1.5" />
        <line x1="258" y1="74" x2="258" y2="150" stroke="#64748b" strokeWidth="1.5" />
        <path d="M 272 130 L 328 88" fill="none" stroke="#be123c" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M 268 84 Q 290 124 334 136" fill="none" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="4 3" />
        <circle cx="304" cy="106" r="4.5" fill="#be123c" />
      </svg>
    );
  }

  if (moduleId === 'semicircle-refraction') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="srBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#srBg)" />
        {/* Protractor dial */}
        <circle cx="200" cy="116" r="88" fill="#ffffff" fillOpacity="0.86" stroke="#94a3b8" strokeWidth="1.8" />
        {/* Normal line NN' */}
        <line x1="200" y1="24" x2="200" y2="208" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 4" />
        {/* Semicircular glass block (top half) */}
        <path d="M 134 116 A 66 66 0 0 1 266 116 Z" fill="#38bdf8" fillOpacity="0.28" stroke="#0284c7" strokeWidth="2.2" />
        {/* Incident laser ray (glass -> O) */}
        <line x1="128" y1="48" x2="200" y2="116" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        {/* Total internal reflected ray */}
        <line x1="200" y1="116" x2="272" y2="48" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
        {/* Refracted faint grazing ray */}
        <line x1="200" y1="116" x2="294" y2="132" stroke="#ef4444" strokeWidth="1.8" strokeOpacity="0.45" strokeDasharray="5 3" />
        {/* Center O & laser pointer */}
        <circle cx="200" cy="116" r="4" fill="#0f172a" />
        <rect x="112" y="34" width="24" height="12" rx="3" transform="rotate(43 124 40)" fill="#334155" />
      </svg>
    );
  }

  if (moduleId === 'bohr-hydrogen-atom') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bhaBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bhaBg)" />
        {/* Concentric quantized orbits */}
        <circle cx="152" cy="116" r="24" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
        <circle cx="152" cy="116" r="46" fill="none" stroke="#3b82f6" strokeWidth="1.8" />
        <circle cx="152" cy="116" r="68" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
        {/* Nucleus +e */}
        <circle cx="152" cy="116" r="9" fill="#be123c" />
        {/* Electron on n=2 */}
        <circle cx="185" cy="84" r="6" fill="#2563eb" />
        {/* Emitted photon wave */}
        <path d="M 192 84 Q 200 76 208 84 T 224 84 T 240 84" fill="none" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
        {/* Mini Energy Level Diagram on right */}
        <g stroke="#475569" strokeWidth="1.8">
          <line x1="274" y1="54" x2="352" y2="54" />
          <line x1="274" y1="74" x2="352" y2="74" />
          <line x1="274" y1="108" x2="352" y2="108" stroke="#2563eb" strokeWidth="2.4" />
          <line x1="274" y1="176" x2="352" y2="176" />
        </g>
        <line x1="312" y1="74" x2="312" y2="104" stroke="#ef4444" strokeWidth="2.4" />
        <polygon points="312,108 307,99 317,99" fill="#ef4444" />
      </svg>
    );
  }

  if (moduleId === '2024-chengdu-yizhen-trough-collision') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="cd15Bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="cd15Wall" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cd15Bg)" />
        {/* Semicircular vertical trough */}
        <path d="M 152 46 Q 238 56 238 72 L 238 184 Q 238 200 152 190 Z" fill="url(#cd15Wall)" stroke="#64748b" strokeWidth="1.6" />
        <path d="M 152 46 Q 238 56 152 76" fill="none" stroke="#475569" strokeWidth="1.8" />
        <path d="M 152 168 Q 238 178 152 196" fill="none" stroke="#475569" strokeWidth="1.6" />
        {/* Vertical B1-B2 collision line */}
        <line x1="152" y1="24" x2="152" y2="196" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="4 3" />
        {/* Serpentine 3D path of ball A */}
        <path d="M 152 46 Q 222 66 152 84 Q 222 108 152 128 Q 222 154 152 174" fill="none" stroke="#be123c" strokeWidth="2.6" strokeLinecap="round" />
        {/* Collision pulse rings on B1B2 */}
        <circle cx="152" cy="84" r="6" fill="none" stroke="#f59e0b" strokeWidth="2" />
        <circle cx="152" cy="128" r="6" fill="none" stroke="#f59e0b" strokeWidth="2" />
        <circle cx="152" cy="174" r="6" fill="none" stroke="#f59e0b" strokeWidth="2" />
        {/* Balls A (crimson) & B (cobalt) */}
        <circle cx="204" cy="112" r="7" fill="#be123c" />
        <circle cx="152" cy="108" r="7" fill="#2563eb" />
        {/* Field arrows E0 & Ey */}
        <line x1="268" y1="92" x2="322" y2="92" stroke="#d97706" strokeWidth="2.2" />
        <polygon points="328,92 318,87 318,97" fill="#d97706" />
        <line x1="296" y1="154" x2="296" y2="112" stroke="#0284c7" strokeWidth="2.2" />
        <polygon points="296,106 291,116 301,116" fill="#0284c7" />
      </svg>
    );
  }

  if (moduleId === '2024-chengdu-yizhen-cylinder-overflow') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="cd14Bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cd14Bg)" />
        {/* Tall vertical cylinder */}
        <rect x="112" y="34" width="66" height="158" rx="4" fill="#ffffff" fillOpacity="0.72" stroke="#475569" strokeWidth="2.4" />
        {/* Liquid column + piston */}
        <rect x="114" y="64" width="62" height="26" fill="#0284c7" fillOpacity="0.55" />
        <rect x="114" y="90" width="62" height="6" fill="#334155" />
        {/* Chamber B warm glow */}
        <rect x="114" y="96" width="62" height="94" fill="#fb923c" fillOpacity="0.22" />
        {/* Valves K1 & K2 */}
        <line x1="178" y1="44" x2="202" y2="44" stroke="#b45309" strokeWidth="3.5" />
        <path d="M 202 44 Q 214 44 214 68 L 214 166" fill="none" stroke="#0284c7" strokeWidth="2.6" strokeDasharray="4 3" />
        <rect x="198" y="156" width="32" height="36" rx="3" fill="#e0f2fe" stroke="#64748b" strokeWidth="1.5" />
        <line x1="178" y1="180" x2="196" y2="180" stroke="#475569" strokeWidth="3.5" />
        {/* Mini T-x parabola card */}
        <rect x="252" y="56" width="108" height="106" rx="10" fill="#ffffff" fillOpacity="0.86" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="268" y1="146" x2="346" y2="146" stroke="#64748b" strokeWidth="1.4" />
        <line x1="268" y1="72" x2="268" y2="146" stroke="#64748b" strokeWidth="1.4" />
        <path d="M 276 122 Q 306 72 336 122" fill="none" stroke="#be123c" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="306" cy="97" r="4.5" fill="#be123c" />
      </svg>
    );
  }

  if (moduleId === 'bungee-elastic-cord') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="becBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#becBg)" />
        {/* Retort stand */}
        <rect x="78" y="186" width="120" height="10" rx="3" fill="#334155" />
        <rect x="96" y="34" width="8" height="152" rx="2" fill="#64748b" />
        <rect x="96" y="38" width="76" height="7" rx="2" fill="#475569" />
        {/* Elastic cord & falling crimson ball */}
        <line x1="158" y1="45" x2="158" y2="128" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="112" y1="96" x2="190" y2="96" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" />
        <circle cx="158" cy="136" r="12" fill="#be123c" />
        {/* Force arrows */}
        <line x1="158" y1="124" x2="158" y2="98" stroke="#d97706" strokeWidth="2.4" />
        <line x1="158" y1="148" x2="158" y2="174" stroke="#334155" strokeWidth="2.4" />
        {/* Mini a-x V-shape chart on right */}
        <rect x="234" y="48" width="126" height="122" rx="10" fill="#ffffff" fillOpacity="0.86" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="252" y1="150" x2="344" y2="150" stroke="#64748b" strokeWidth="1.4" />
        <line x1="252" y1="68" x2="252" y2="150" stroke="#64748b" strokeWidth="1.4" />
        <path d="M 252 94 L 284 94 L 308 150 L 338 78" fill="none" stroke="#be123c" strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="308" cy="150" r="4" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'turntable-bowl-blocks') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="tbbBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#tbbBg)" />
        {/* Turntable disc & rotation axis OO' */}
        <ellipse cx="200" cy="158" rx="144" ry="30" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.6" />
        <line x1="150" y1="34" x2="150" y2="188" stroke="#475569" strokeWidth="2" strokeDasharray="5 4" />
        <path d="M 132 54 A 20 8 0 1 1 168 54" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        <polygon points="172,56 164,49 166,59" fill="#2563eb" />
        {/* Off-center hemispherical glass bowl */}
        <path d="M 206 112 A 54 48 0 0 0 314 112 Z" fill="#38bdf8" fillOpacity="0.24" stroke="#0284c7" strokeWidth="2.2" />
        <ellipse cx="260" cy="112" rx="54" ry="11" fill="#e0f2fe" fillOpacity="0.55" stroke="#0284c7" strokeWidth="1.6" />
        {/* Blocks A (crimson, inner) & B (cobalt, outer) */}
        <rect x="224" y="132" width="16" height="12" rx="2.5" transform="rotate(28 232 138)" fill="#be123c" />
        <rect x="280" y="132" width="16" height="12" rx="2.5" transform="rotate(-28 288 138)" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'parallelogram-force-law') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="pflBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#pflBg)" />
        {/* Wooden board & white sheet */}
        <rect x="74" y="28" width="252" height="174" rx="10" fill="#e6d3b3" stroke="#b5986d" strokeWidth="2" />
        <rect x="92" y="42" width="216" height="146" rx="4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
        {/* Thumbtack P & rubber band to O */}
        <circle cx="200" cy="58" r="5" fill="#d97706" />
        <line x1="200" y1="63" x2="200" y2="104" stroke="#ef4444" strokeWidth="3" />
        <circle cx="200" cy="104" r="4" fill="#0f172a" />
        {/* Parallelogram dashed lines */}
        <line x1="146" y1="158" x2="200" y2="158" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
        <line x1="254" y1="104" x2="200" y2="158" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
        {/* Force vectors F1 (crimson), F2 (cobalt), Resultant (emerald) */}
        <line x1="200" y1="104" x2="146" y2="158" stroke="#be123c" strokeWidth="3" strokeLinecap="round" />
        <line x1="200" y1="104" x2="254" y2="104" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
        <line x1="200" y1="104" x2="200" y2="158" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'lenz-law-induction') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="lliBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#lliBg)" />
        {/* Bar magnet N/S */}
        <rect x="136" y="30" width="24" height="34" rx="3" fill="#2563eb" />
        <rect x="136" y="64" width="24" height="34" rx="3" fill="#be123c" />
        <text x="148" y="52" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">S</text>
        <text x="148" y="86" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">N</text>
        {/* Copper solenoid */}
        <rect x="112" y="114" width="72" height="68" rx="6" fill="#fef3c7" stroke="#b45309" strokeWidth="2.4" />
        {[126, 138, 150, 162, 174].map((y) => (
          <line key={y} x1="112" y1={y} x2="184" y2={y} stroke="#c2410c" strokeWidth="3" />
        ))}
        {/* Orthogonal wires to galvanometer G */}
        <path d="M 184 128 L 246 128 L 246 116" fill="none" stroke="#be123c" strokeWidth="2.6" />
        <path d="M 184 166 L 284 166 L 284 150" fill="none" stroke="#334155" strokeWidth="2.6" />
        {/* Galvanometer G */}
        <rect x="234" y="86" width="84" height="72" rx="8" fill="#1e293b" />
        <rect x="242" y="94" width="68" height="44" rx="4" fill="#ffffff" />
        <line x1="276" y1="132" x2="294" y2="104" stroke="#be123c" strokeWidth="2.4" strokeLinecap="round" />
        <text x="276" y="132" textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="700">G</text>
      </svg>
    );
  }

  if (moduleId === 'bulb-iv-curve') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="bicBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <radialGradient id="bicGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="230" fill="url(#bicBg)" />
        {/* Glowing bulb on left */}
        <circle cx="122" cy="110" r="46" fill="url(#bicGlow)" />
        <circle cx="122" cy="102" r="22" fill="#fef9c3" stroke="#d97706" strokeWidth="2.2" />
        <rect x="110" y="124" width="24" height="16" rx="3" fill="#64748b" />
        <path d="M 114 106 Q 122 86 130 106" fill="none" stroke="#ea580c" strokeWidth="2.4" />
        {/* Curved I-U chart on right */}
        <rect x="204" y="42" width="154" height="142" rx="12" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="224" y1="164" x2="342" y2="164" stroke="#64748b" strokeWidth="1.5" />
        <line x1="224" y1="60" x2="224" y2="164" stroke="#64748b" strokeWidth="1.5" />
        <line x1="224" y1="164" x2="334" y2="66" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M 224 164 Q 262 94 338 82" fill="none" stroke="#be123c" strokeWidth="3" strokeLinecap="round" />
        <circle cx="294" cy="96" r="4.5" fill="#be123c" />
      </svg>
    );
  }

  if (moduleId === 'lc-oscillation') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="lcoBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#lcoBg)" />
        {/* LC rectangular loop */}
        <rect x="78" y="64" width="156" height="96" rx="10" fill="none" stroke="#475569" strokeWidth="2.8" />
        {/* Capacitor C on left */}
        <rect x="64" y="96" width="28" height="32" fill="url(#lcoBg)" />
        <line x1="60" y1="102" x2="96" y2="102" stroke="#be123c" strokeWidth="4.2" />
        <line x1="60" y1="122" x2="96" y2="122" stroke="#2563eb" strokeWidth="4.2" />
        {/* Inductor L on right */}
        <rect x="220" y="84" width="28" height="56" fill="url(#lcoBg)" />
        <path d="M 234 84 Q 252 93 234 102 Q 252 111 234 120 Q 252 129 234 138" fill="none" stroke="#b45309" strokeWidth="3.6" />
        {/* Synchronized q-t & i-t wave card */}
        <rect x="272" y="54" width="96" height="118" rx="10" fill="#ffffff" fillOpacity="0.86" stroke="#cbd5e1" strokeWidth="1.2" />
        <path d="M 282 94 Q 300 66 320 94 T 358 94" fill="none" stroke="#be123c" strokeWidth="2.2" />
        <path d="M 282 138 Q 292 112 310 138 T 358 138" fill="none" stroke="#2563eb" strokeWidth="2.2" />
      </svg>
    );
  }

  if (moduleId === 'gas-pump-variable-mass') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="gpvBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#gpvBg)" />
        {/* Pressure vessel on left */}
        <circle cx="128" cy="134" r="52" fill="#e0f2fe" fillOpacity="0.65" stroke="#0284c7" strokeWidth="2.6" />
        <circle cx="128" cy="64" r="16" fill="#ffffff" stroke="#334155" strokeWidth="2" />
        <line x1="128" y1="64" x2="138" y2="56" stroke="#be123c" strokeWidth="2.2" strokeLinecap="round" />
        {/* Pipe & check valves */}
        <line x1="180" y1="158" x2="236" y2="158" stroke="#b45309" strokeWidth="4" />
        {/* Pump cylinder & T-handle */}
        <rect x="236" y="84" width="44" height="98" rx="4" fill="#ffffff" fillOpacity="0.82" stroke="#475569" strokeWidth="2.2" />
        <rect x="238" y="114" width="40" height="10" fill="#334155" />
        <line x1="258" y1="54" x2="258" y2="114" stroke="#475569" strokeWidth="4" />
        <line x1="234" y1="54" x2="282" y2="54" stroke="#be123c" strokeWidth="6" strokeLinecap="round" />
        {/* Mini p-n curve */}
        <path d="M 304 168 L 358 96" fill="none" stroke="#be123c" strokeWidth="2.4" />
        <path d="M 304 114 Q 326 154 360 166" fill="none" stroke="#2563eb" strokeWidth="2.2" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (moduleId === 'parallel-glass-refraction') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <defs>
          <linearGradient id="pgrBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#pgrBg)" />
        {/* Parallel glass slab */}
        <rect x="86" y="86" width="228" height="60" rx="4" fill="#38bdf8" fillOpacity="0.28" stroke="#0284c7" strokeWidth="2.2" />
        {/* Normal line */}
        <line x1="168" y1="32" x2="168" y2="196" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 4" />
        {/* Incident, refracted, parallel exiting ray */}
        <line x1="108" y1="34" x2="168" y2="86" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="168" y1="86" x2="204" y2="146" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="204" y1="146" x2="264" y2="198" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        {/* Virtual straight extension & lateral shift */}
        <line x1="168" y1="86" x2="296" y2="198" stroke="#ef4444" strokeWidth="1.6" strokeOpacity="0.45" strokeDasharray="5 4" />
        {/* Optical pins P1..P4 */}
        <circle cx="122" cy="46" r="4" fill="#0f172a" />
        <circle cx="148" cy="69" r="4" fill="#0f172a" />
        <circle cx="226" cy="165" r="4" fill="#0f172a" />
        <circle cx="250" cy="186" r="4" fill="#0f172a" />
      </svg>
    );
  }

  if (moduleId === 'transverse-wave') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="twBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#twBg)" />
        <rect x="46" y="176" width="308" height="12" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="42" y="185" width="316" height="6" rx="2.5" fill="#2b323d" />
        <line x1="58" y1="112" x2="342" y2="112" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="4 4" />
        <path
          d="M 60 112 Q 95 52, 130 112 T 200 112 T 270 112 T 340 112"
          fill="none"
          stroke="#2563eb"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {[60, 84, 108, 130, 154, 178, 200, 224, 248, 270, 294, 318, 340].map((x, idx) => {
          const y = 112 - Math.sin((idx / 6) * Math.PI) * 32;
          return <circle key={x} cx={x} cy={y} r="4.2" fill="#3b82f6" />;
        })}
        <line x1="154" y1="62" x2="154" y2="174" stroke="#d4a94e" strokeWidth="1.8" />
        <circle cx="154" cy="140" r="8" fill="#e11d48" />
        <line x1="154" y1="128" x2="154" y2="96" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="154,90 149,99 159,99" fill="#059669" />
      </svg>
    );
  }

  if (moduleId === 'magnetic-dynamic-circle') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mdcBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#mdcBg)" />
        <rect x="148" y="34" width="142" height="148" rx="4" fill="#dbeafe" fillOpacity="0.6" stroke="#3b82f6" strokeWidth="1.4" />
        {[174, 218, 262].map((x) =>
          [64, 108, 152].map((y) => (
            <g key={`${x}-${y}`} stroke="#1e40af" strokeOpacity="0.35" strokeWidth="1.5">
              <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} />
              <line x1={x + 5} y1={y - 5} x2={x - 5} y2={y + 5} />
            </g>
          ))
        )}
        <path d="M 148 138 A 42 42 0 0 0 148 54" fill="none" stroke="#60a5fa" strokeWidth="1.6" strokeOpacity="0.6" />
        <path d="M 148 138 A 66 66 0 0 0 214 72" fill="none" stroke="#2563eb" strokeWidth="2.8" />
        <circle cx="148" cy="138" r="6" fill="#e11d48" />
        <circle cx="204" cy="108" r="6" fill="#f59e0b" />
        <circle cx="148" cy="72" r="4.5" fill="#0f766e" />
        <line x1="148" y1="72" x2="204" y2="108" stroke="#0f766e" strokeWidth="1.4" strokeDasharray="3 3" />
      </svg>
    );
  }

  if (moduleId === 'capacitor-dynamics') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cdBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cdBg)" />
        <rect x="44" y="182" width="312" height="12" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="64" y="132" width="46" height="50" rx="4" fill="#334155" />
        <rect x="136" y="74" width="110" height="9" rx="2.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1" />
        <rect x="136" y="144" width="110" height="9" rx="2.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1" />
        <rect x="206" y="96" width="66" height="36" rx="3" fill="#60a5fa" fillOpacity="0.45" stroke="#0284c7" strokeWidth="1.2" />
        <circle cx="182" cy="114" r="6.5" fill="#f59e0b" />
        <circle cx="312" cy="116" r="32" fill="#ffffff" stroke="#334155" strokeWidth="3.5" />
        <line x1="312" y1="116" x2="328" y2="96" stroke="#e11d48" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="312" cy="116" r="3.5" fill="#334155" />
      </svg>
    );
  }

  if (moduleId === 'magnetic-focusing') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <circle cx="210" cy="115" r="64" fill="#dbeafe" fillOpacity="0.6" stroke="#3b82f6" strokeWidth="2" />
        <path d="M 80 85 L 154 85 A 64 64 0 0 0 210 51" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        <path d="M 80 115 L 146 115 A 64 64 0 0 0 210 51" fill="none" stroke="#e11d48" strokeWidth="2.6" />
        <path d="M 80 145 L 154 145 A 64 64 0 0 0 210 51" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        <circle cx="210" cy="51" r="6" fill="#059669" />
      </svg>
    );
  }

  if (moduleId === 'oscilloscope-tube') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <rect x="64" y="98" width="44" height="34" rx="4" fill="#334155" />
        <rect x="132" y="84" width="52" height="7" rx="2" fill="#d4844e" />
        <rect x="132" y="139" width="52" height="7" rx="2" fill="#d4844e" />
        <rect x="206" y="88" width="46" height="54" rx="3" fill="#3b82f6" fillOpacity="0.28" stroke="#3b82f6" strokeWidth="1.5" />
        <ellipse cx="316" cy="115" rx="26" ry="52" fill="#064e3b" stroke="#334155" strokeWidth="3.5" />
        <path d="M 108 115 L 132 115 Q 160 115 184 102 L 312 88" fill="none" stroke="#10b981" strokeWidth="2.6" />
        <circle cx="312" cy="88" r="5" fill="#6ee7b7" />
      </svg>
    );
  }

  if (moduleId === 'mercury-u-tube') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <path d="M 164 46 L 164 162 A 36 36 0 0 0 236 162 L 236 46" fill="none" stroke="#94a3b8" strokeWidth="18" strokeLinecap="round" />
        <path d="M 164 114 L 164 162 A 36 36 0 0 0 236 162 L 236 74" fill="none" stroke="#cbd5e1" strokeWidth="12" strokeLinecap="round" />
        <rect x="155" y="42" width="18" height="8" rx="2" fill="#d4a94e" />
        <line x1="164" y1="114" x2="236" y2="114" stroke="#e11d48" strokeWidth="1.6" strokeDasharray="4 3" />
      </svg>
    );
  }

  if (moduleId === 'ideal-gas-cycle') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <rect x="92" y="64" width="76" height="114" rx="4" fill="#ffffff" fillOpacity="0.65" stroke="#64748b" strokeWidth="2" />
        <rect x="94" y="106" width="72" height="70" fill="#fb923c" fillOpacity="0.28" />
        <rect x="92" y="96" width="76" height="12" rx="2" fill="#94a3b8" />
        <rect x="90" y="178" width="80" height="12" rx="3" fill="#ef4444" />
        <rect x="218" y="76" width="104" height="78" fill="#3b82f6" fillOpacity="0.16" stroke="#2563eb" strokeWidth="2.4" />
        <circle cx="290" cy="76" r="6" fill="#e11d48" />
      </svg>
    );
  }

  if (moduleId === 'double-slit-interference') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <rect x="64" y="104" width="44" height="22" rx="3" fill="#334155" />
        <line x1="108" y1="115" x2="152" y2="115" stroke="#ef4444" strokeWidth="3" />
        <rect x="152" y="66" width="10" height="98" fill="#334155" />
        <polygon points="162,115 292,56 292,174" fill="#ef4444" fillOpacity="0.14" />
        <rect x="292" y="54" width="48" height="122" rx="3" fill="#0f172a" />
        {[68, 86, 104, 122, 140, 158].map((y) => (
          <rect key={y} x="296" y={y} width="40" height="6" rx="2" fill="#ef4444" />
        ))}
      </svg>
    );
  }

  if (moduleId === 'prism-dispersion') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <polygon points="200,52 132,170 268,170" fill="#dbeafe" fillOpacity="0.65" stroke="#3b82f6" strokeWidth="2.2" />
        <line x1="62" y1="146" x2="164" y2="114" stroke="#ffffff" strokeWidth="4" />
        <line x1="234" y1="112" x2="338" y2="128" stroke="#ef4444" strokeWidth="2.6" />
        <line x1="236" y1="116" x2="338" y2="144" stroke="#22c55e" strokeWidth="2.6" />
        <line x1="238" y1="120" x2="338" y2="162" stroke="#8b5cf6" strokeWidth="2.6" />
      </svg>
    );
  }

  if (moduleId === 'rutherford-scattering') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <circle cx="210" cy="115" r="76" fill="none" stroke="#334155" strokeWidth="2.5" strokeDasharray="5 4" />
        <circle cx="210" cy="115" r="11" fill="#f59e0b" />
        <path d="M 76 72 L 330 78" fill="none" stroke="#3b82f6" strokeWidth="2" />
        <path d="M 76 96 Q 196 96 244 46" fill="none" stroke="#e11d48" strokeWidth="2.6" />
        <path d="M 76 158 L 330 152" fill="none" stroke="#3b82f6" strokeWidth="2" />
      </svg>
    );
  }

  if (moduleId === 'nuclear-fission-fusion') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <rect x="136" y="48" width="128" height="134" rx="14" fill="#dbeafe" fillOpacity="0.4" stroke="#64748b" strokeWidth="2" />
        <rect x="174" y="34" width="8" height="84" rx="2" fill="#334155" />
        <rect x="218" y="34" width="8" height="84" rx="2" fill="#334155" />
        <circle cx="160" cy="130" r="11" fill="#2563eb" />
        <circle cx="200" cy="122" r="16" fill="#fde047" fillOpacity="0.7" />
        <circle cx="200" cy="122" r="9" fill="#f59e0b" />
        <circle cx="240" cy="132" r="11" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'cyclotron-mass-spec') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cmsBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="cmsCopper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e5a97c" />
            <stop offset="50%" stopColor="#c97b49" />
            <stop offset="100%" stopColor="#9a5228" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cmsBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="80" y1="186" x2="54" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="320" y1="186" x2="346" y2="230" />
        </g>
        <ellipse cx="200" cy="194" rx="116" ry="8" fill="#0f172a" fillOpacity="0.08" />
        {/* Pedestal */}
        <rect x="102" y="180" width="196" height="10" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="98" y="188" width="204" height="5" rx="2.5" fill="#2b323d" />
        {/* Magnetic field region glow */}
        <circle cx="200" cy="108" r="76" fill="#0ea5e9" fillOpacity="0.08" stroke="#38bdf8" strokeOpacity="0.45" strokeDasharray="4 4" />
        {/* Left & Right Copper D-boxes */}
        <path d="M 192 42 A 66 66 0 1 0 192 174 Z" fill="url(#cmsCopper)" fillOpacity="0.28" stroke="#b45309" strokeWidth="2.2" />
        <path d="M 208 42 A 66 66 0 1 1 208 174 Z" fill="url(#cmsCopper)" fillOpacity="0.28" stroke="#b45309" strokeWidth="2.2" />
        {/* Gap alternating electric field glow */}
        <rect x="193" y="44" width="14" height="128" fill="#f97316" fillOpacity="0.14" />
        <g stroke="#ea580c" strokeWidth="1.5" strokeLinecap="round">
          <line x1="195" y1="74" x2="205" y2="74" />
          <line x1="195" y1="108" x2="205" y2="108" />
          <line x1="195" y1="142" x2="205" y2="142" />
        </g>
        {/* Expanding spiral ion trajectory */}
        <path
          d="M 200 108 A 10 10 0 0 1 200 128 A 18 18 0 0 1 200 92 A 27 27 0 0 1 200 146 A 37 37 0 0 1 200 72 A 48 48 0 0 1 200 164 A 58 58 0 0 1 258 106 L 318 92"
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Exit ion pulse & target */}
        <circle cx="294" cy="97.5" r="5.5" fill="#0ea5e9" />
        <circle cx="294" cy="97.5" r="10" fill="#38bdf8" fillOpacity="0.25" />
        <rect x="322" y="72" width="8" height="44" rx="2" fill="#0f172a" />
        <circle cx="326" cy="91" r="2.6" fill="#22c55e" />
        <circle cx="326" cy="102" r="2.6" fill="#f59e0b" />
        {/* Field cross markers */}
        <g stroke="#0284c7" strokeOpacity="0.55" strokeWidth="1.2">
          {[
            [156, 78],
            [156, 138],
            [244, 78],
            [244, 138],
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`}>
              <line x1={cx - 3.5} y1={cy - 3.5} x2={cx + 3.5} y2={cy + 3.5} />
              <line x1={cx + 3.5} y1={cy - 3.5} x2={cx - 3.5} y2={cy + 3.5} />
            </g>
          ))}
        </g>
      </svg>
    );
  }

  if (moduleId === 'transformer-transmission') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ttBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ttBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="70" y1="186" x2="44" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="330" y1="186" x2="356" y2="230" />
        </g>
        <rect x="34" y="178" width="332" height="10" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="30" y="186" width="340" height="5" rx="2.5" fill="#2b323d" />
        {/* Step-up transformer core (left) */}
        <rect x="52" y="110" width="52" height="66" rx="4" fill="#64748b" stroke="#334155" strokeWidth="1.4" />
        <rect x="65" y="123" width="26" height="40" rx="2" fill="#e8ecf3" />
        {/* Primary & Secondary copper coils */}
        <g fill="#d97706" stroke="#92400e" strokeWidth="0.6">
          {[126, 137, 148].map((y) => (
            <rect key={`p1-${y}`} x="48" y={y} width="18" height="6.5" rx="2" />
          ))}
          {[122, 130, 138, 146, 154].map((y) => (
            <rect key={`s1-${y}`} x="90" y={y} width="18" height="5.5" rx="2" />
          ))}
        </g>
        {/* Two high-voltage transmission towers */}
        {[154, 246].map((tx) => (
          <g key={tx} stroke="#475569" strokeWidth="2" fill="none">
            <path d={`M ${tx - 14} 178 L ${tx - 4} 78 L ${tx + 4} 78 L ${tx + 14} 178`} />
            <line x1={tx - 20} y1="92" x2={tx + 20} y2="92" strokeWidth="2.4" />
            <line x1={tx - 10} y1="126" x2={tx + 10} y2="126" strokeWidth="1.3" />
            <line x1={tx - 12} y1="154" x2={tx + 12} y2="154" strokeWidth="1.3" />
          </g>
        ))}
        {/* High-voltage overhead lines with thermal glow */}
        <path d="M 108 124 L 138 92 Q 200 108 262 92 L 292 124" fill="none" stroke="#ef4444" strokeOpacity="0.28" strokeWidth="7" strokeLinecap="round" />
        <path d="M 108 124 L 138 92 Q 200 108 262 92 L 292 124" fill="none" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 108 156 L 142 100 Q 200 116 258 100 L 292 156" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />
        {/* Moving current pulses */}
        <circle cx="176" cy="99" r="3.2" fill="#f97316" />
        <circle cx="222" cy="99" r="3.2" fill="#f97316" />
        {/* Step-down transformer core (right) */}
        <rect x="292" y="110" width="48" height="66" rx="4" fill="#64748b" stroke="#334155" strokeWidth="1.4" />
        <rect x="304" y="123" width="24" height="40" rx="2" fill="#e8ecf3" />
        <g fill="#d97706" stroke="#92400e" strokeWidth="0.6">
          {[122, 130, 138, 146, 154].map((y) => (
            <rect key={`p2-${y}`} x="288" y={y} width="16" height="5.5" rx="2" />
          ))}
          {[128, 140, 152].map((y) => (
            <rect key={`s2-${y}`} x="328" y={y} width="16" height="6.5" rx="2" />
          ))}
        </g>
        {/* User load glowing lamp */}
        <circle cx="364" cy="136" r="14" fill="#facc15" fillOpacity="0.32" />
        <circle cx="364" cy="136" r="8" fill="#fde047" stroke="#ca8a04" strokeWidth="1.4" />
        <rect x="360" y="144" width="8" height="10" rx="1.5" fill="#475569" />
      </svg>
    );
  }

  if (moduleId === 'crossed-field-cycloid') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cfcBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#cfcBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="188" x2="400" y2="188" />
          <line x1="80" y1="188" x2="54" y2="230" />
          <line x1="200" y1="188" x2="200" y2="230" />
          <line x1="320" y1="188" x2="346" y2="230" />
        </g>
        {/* Top & bottom parallel plates */}
        <rect x="52" y="40" width="296" height="8" rx="3" fill="#be123c" fillOpacity="0.82" />
        <rect x="52" y="176" width="296" height="8" rx="3" fill="#1d4ed8" fillOpacity="0.82" />
        {/* Field chamber & downward E arrows */}
        <rect x="58" y="48" width="284" height="128" fill="#0ea5e9" fillOpacity="0.06" />
        <g stroke="#fb7185" strokeOpacity="0.42" strokeWidth="1.2" strokeDasharray="3 3">
          {[96, 164, 232, 300].map((x) => (
            <line key={x} x1={x} y1="52" x2={x} y2="170" />
          ))}
        </g>
        {/* Uniform translation center line */}
        <line x1="68" y1="112" x2="332" y2="112" stroke="#10b981" strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="5 4" />
        {/* Cycloid trajectory */}
        <path
          d="M 72 72 C 94 72, 108 152, 140 152 C 172 152, 186 72, 208 72 C 230 72, 244 152, 276 152 C 308 152, 322 72, 344 72"
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Velocity-matching auxiliary circle */}
        <circle cx="140" cy="112" r="40" fill="#8b5cf6" fillOpacity="0.09" stroke="#7c3aed" strokeWidth="1.8" strokeDasharray="4 3" />
        <circle cx="140" cy="112" r="3.5" fill="#10b981" />
        <line x1="140" y1="112" x2="140" y2="152" stroke="#7c3aed" strokeWidth="1.5" />
        {/* Particle at lowest point with v_match + v_circ = v_max */}
        <circle cx="140" cy="152" r="5.5" fill="#e11d48" />
        <line x1="140" y1="152" x2="196" y2="152" stroke="#e11d48" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="140" y1="112" x2="174" y2="112" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'wireframe-magnetic-field') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wmfBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#wmfBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="80" y1="186" x2="54" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="320" y1="186" x2="346" y2="230" />
        </g>
        {/* Rail & pedestal */}
        <rect x="46" y="176" width="308" height="10" rx="3" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="42" y="184" width="316" height="5" rx="2.5" fill="#2b323d" />
        <line x1="56" y1="158" x2="344" y2="158" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
        {/* Bounded magnetic field zone */}
        <rect x="164" y="46" width="136" height="118" rx="4" fill="#38bdf8" fillOpacity="0.16" stroke="#0284c7" strokeWidth="1.6" strokeDasharray="5 3" />
        <g stroke="#0369a1" strokeOpacity="0.58" strokeWidth="1.3">
          {[190, 232, 274].flatMap((x) =>
            [72, 105, 138].map((y) => (
              <g key={`${x}-${y}`}>
                <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} />
                <line x1={x + 4} y1={y - 4} x2={x - 4} y2={y + 4} />
              </g>
            ))
          )}
        </g>
        {/* Copper square wireframe entering magnetic field */}
        <rect x="122" y="68" width="84" height="84" rx="3" fill="none" stroke="#c2642a" strokeWidth="5.5" />
        <rect x="122" y="68" width="84" height="84" rx="3" fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="7 5" />
        {/* Velocity vector (right) & Ampere force vector (left) */}
        <line x1="206" y1="110" x2="246" y2="110" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="252,110 242,105 242,115" fill="#2563eb" />
        <line x1="122" y1="110" x2="84" y2="110" stroke="#e11d48" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="78,110 88,105 88,115" fill="#e11d48" />
        {/* Mini induced current square-wave cue */}
        <path d="M 314 102 L 322 102 L 322 86 L 336 86 L 336 102 L 348 102 L 348 118 L 362 118 L 362 102 L 370 102" fill="none" stroke="#0f766e" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }

  if (moduleId === 'equivalent-gravity-field') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="egfBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#egfBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="188" x2="400" y2="188" />
          <line x1="80" y1="188" x2="54" y2="230" />
          <line x1="200" y1="188" x2="200" y2="230" />
          <line x1="320" y1="188" x2="346" y2="230" />
        </g>
        {/* Pedestal */}
        <rect x="84" y="180" width="232" height="10" rx="3" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="80" y="188" width="240" height="5" rx="2.5" fill="#2b323d" />
        {/* Left (+) and Right (-) vertical capacitor plates */}
        <rect x="88" y="42" width="10" height="138" rx="3" fill="#be123c" fillOpacity="0.82" />
        <rect x="302" y="42" width="10" height="138" rx="3" fill="#1d4ed8" fillOpacity="0.82" />
        {/* Horizontal electric field lines */}
        <g stroke="#fb7185" strokeOpacity="0.38" strokeWidth="1.3">
          {[68, 108, 148].map((y) => (
            <line key={y} x1="106" y1={y} x2="294" y2={y} strokeDasharray="4 4" />
          ))}
        </g>
        {/* Circular reference orbit & tilted equivalent gravity axis */}
        <circle cx="200" cy="108" r="54" fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="164" y1="60" x2="236" y2="156" stroke="#7c3aed" strokeWidth="1.6" strokeDasharray="5 3" />
        {/* Equivalent highest (red) & lowest (green) markers */}
        <circle cx="168" cy="65" r="5" fill="none" stroke="#e11d48" strokeWidth="2.2" />
        <circle cx="232" cy="151" r="5" fill="none" stroke="#10b981" strokeWidth="2.2" />
        {/* Pivot O, string, and charged metallic sphere */}
        <circle cx="200" cy="108" r="4" fill="#334155" />
        <line x1="200" y1="108" x2="242" y2="142" stroke="#475569" strokeWidth="2" />
        <circle cx="242" cy="142" r="9.5" fill="#f59e0b" stroke="#b45309" strokeWidth="1.5" />
        {/* Force vectors: mg (down), qE (right), mg_eff (diagonal) */}
        <line x1="242" y1="142" x2="242" y2="174" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="242" y1="142" x2="268" y2="142" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="242" y1="142" x2="264" y2="171" stroke="#7c3aed" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (moduleId === 'eddy-current-damping') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ecdBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="ecdCopper" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="50%" stopColor="#e5a97c" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ecdBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="188" x2="400" y2="188" />
          <line x1="80" y1="188" x2="54" y2="230" />
          <line x1="200" y1="188" x2="200" y2="230" />
          <line x1="320" y1="188" x2="346" y2="230" />
        </g>
        {/* Base pedestal & top gantry bar */}
        <rect x="68" y="178" width="264" height="10" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="64" y="186" width="272" height="5" rx="2.5" fill="#2b323d" />
        <rect x="88" y="34" width="224" height="7" rx="3" fill="#475569" />

        {/* Tube 1: Closed copper tube with slow magnet & upper/lower eddy rings */}
        <rect x="106" y="42" width="36" height="136" rx="4" fill="url(#ecdCopper)" fillOpacity="0.34" stroke="#b45309" strokeWidth="2" />
        {/* Upper & lower glowing eddy current rings */}
        <ellipse cx="124" cy="82" rx="22" ry="6" fill="none" stroke="#06b6d4" strokeWidth="2.4" />
        <ellipse cx="124" cy="116" rx="22" ry="6" fill="none" stroke="#f97316" strokeWidth="2.4" />
        {/* Falling N/S magnet floating slowly mid-tube */}
        <rect x="115" y="88" width="18" height="11" rx="1.5" fill="#dc2626" />
        <rect x="115" y="99" width="18" height="11" rx="1.5" fill="#2563eb" />
        {/* Upward damping force arrow */}
        <line x1="124" y1="88" x2="124" y2="62" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="124,56 119.5,65 128.5,65" fill="#10b981" />

        {/* Tube 2: Slotted copper tube (vertical dark slit) with magnet near bottom */}
        <rect x="182" y="42" width="36" height="136" rx="4" fill="url(#ecdCopper)" fillOpacity="0.3" stroke="#b45309" strokeWidth="2" />
        <rect x="197" y="43" width="6" height="134" fill="#f1f5f9" stroke="#334155" strokeWidth="0.8" />
        <rect x="191" y="144" width="18" height="11" rx="1.5" fill="#dc2626" />
        <rect x="191" y="155" width="18" height="11" rx="1.5" fill="#2563eb" />

        {/* Tube 3: Translucent PVC plastic tube with magnet landed at bottom */}
        <rect x="258" y="42" width="36" height="136" rx="4" fill="#cbd5e1" fillOpacity="0.38" stroke="#64748b" strokeWidth="1.6" />
        <rect x="267" y="152" width="18" height="11" rx="1.5" fill="#dc2626" />
        <rect x="267" y="163" width="18" height="11" rx="1.5" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'kinematics-pursuit') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="kpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#kpBg)" />
        {/* Track base */}
        <rect x="34" y="150" width="332" height="32" rx="4" fill="#334155" />
        <line x1="46" y1="166" x2="354" y2="166" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="10 8" />
        <rect x="30" y="182" width="340" height="7" rx="3" fill="#1e293b" />
        {/* Blue Car A (chasing behind) */}
        <g transform="translate(88, 134)">
          <rect x="0" y="6" width="46" height="15" rx="4" fill="#2563eb" />
          <path d="M 8 6 L 14 -2 L 34 -2 L 40 6 Z" fill="#60a5fa" />
          <circle cx="11" cy="22" r="5" fill="#0f172a" />
          <circle cx="35" cy="22" r="5" fill="#0f172a" />
        </g>
        {/* Red Car B (leading ahead) */}
        <g transform="translate(232, 134)">
          <rect x="0" y="6" width="46" height="15" rx="4" fill="#dc2626" />
          <path d="M 8 6 L 14 -2 L 34 -2 L 40 6 Z" fill="#f87171" />
          <circle cx="11" cy="22" r="5" fill="#0f172a" />
          <circle cx="35" cy="22" r="5" fill="#0f172a" />
        </g>
        {/* Distance span bracket Delta x */}
        <line x1="138" y1="124" x2="228" y2="124" stroke="#0f766e" strokeWidth="2" strokeDasharray="4 3" />
        <line x1="138" y1="118" x2="138" y2="130" stroke="#0f766e" strokeWidth="2" />
        <line x1="228" y1="118" x2="228" y2="130" stroke="#0f766e" strokeWidth="2" />
        {/* Velocity arrows */}
        <line x1="134" y1="146" x2="178" y2="146" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="184,146 175,141.5 175,150.5" fill="#2563eb" />
        <line x1="278" y1="146" x2="314" y2="146" stroke="#dc2626" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="320,146 311,141.5 311,150.5" fill="#dc2626" />
        {/* Mini v-t chart inset showing equal-velocity intersection */}
        <rect x="116" y="28" width="168" height="74" rx="8" fill="#ffffff" fillOpacity="0.86" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="134" y1="88" x2="268" y2="88" stroke="#64748b" strokeWidth="1.3" />
        <line x1="134" y1="40" x2="134" y2="88" stroke="#64748b" strokeWidth="1.3" />
        <polygon points="134,88 134,60 202,60" fill="#2563eb" fillOpacity="0.14" />
        <line x1="134" y1="60" x2="262" y2="60" stroke="#dc2626" strokeWidth="2.2" />
        <line x1="134" y1="88" x2="256" y2="38" stroke="#2563eb" strokeWidth="2.2" />
        <circle cx="202" cy="60" r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.4" />
      </svg>
    );
  }

  if (moduleId === 'river-crossing-pulley') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="rcpBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="rcpWater" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="50%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#bae6fd" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#rcpBg)" />
        {/* Top & Bottom river banks */}
        <rect x="34" y="34" width="332" height="24" rx="4" fill="#d6d3d1" stroke="#a8a29e" strokeWidth="1" />
        <rect x="34" y="170" width="332" height="24" rx="4" fill="#d6d3d1" stroke="#a8a29e" strokeWidth="1" />
        {/* River water channel */}
        <rect x="34" y="58" width="332" height="112" fill="url(#rcpWater)" fillOpacity="0.6" />
        {/* Water current streamlines */}
        <g stroke="#0284c7" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round">
          <line x1="64" y1="84" x2="112" y2="84" />
          <line x1="252" y1="92" x2="312" y2="92" />
          <line x1="78" y1="142" x2="134" y2="142" />
          <line x1="268" y1="138" x2="326" y2="138" />
        </g>
        {/* Dashed actual crossing path */}
        <line x1="154" y1="170" x2="218" y2="58" stroke="#10b981" strokeWidth="2.2" strokeDasharray="5 4" />
        {/* Boat angled upstream */}
        <g transform="translate(182, 120) rotate(-18)">
          <path d="M 0 -22 C 9 -10 10 8 7 18 L -7 18 C -10 8 -9 -10 0 -22 Z" fill="#b45309" stroke="#78350f" strokeWidth="1.4" />
          <rect x="-5" y="-4" width="10" height="12" rx="2" fill="#fef3c7" />
        </g>
        {/* Velocity vector parallelogram: v_boat (blue), v_water (cyan), v_result (emerald) */}
        <line x1="182" y1="120" x2="162" y2="66" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="160,60 158,70 167,67" fill="#2563eb" />
        <line x1="182" y1="120" x2="236" y2="120" stroke="#0284c7" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="242,120 233,115.5 233,124.5" fill="#0284c7" />
        <line x1="162" y1="66" x2="216" y2="66" stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="236" y1="120" x2="216" y2="66" stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="182" y1="120" x2="214" y2="68" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" />
        <polygon points="217,63 208,68 216,73" fill="#059669" />
      </svg>
    );
  }

  if (moduleId === 'spring-separation') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ssBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ssBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="188" x2="400" y2="188" />
          <line x1="80" y1="188" x2="54" y2="230" />
          <line x1="200" y1="188" x2="200" y2="230" />
          <line x1="320" y1="188" x2="346" y2="230" />
        </g>
        {/* Base pedestal */}
        <rect x="96" y="180" width="208" height="10" rx="3.5" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="92" y="188" width="216" height="5" rx="2.5" fill="#2b323d" />
        {/* Vertical ruler strip */}
        <rect x="116" y="34" width="16" height="146" rx="2" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
        {[48, 68, 88, 108, 128, 148, 168].map((y) => (
          <line key={y} x1="124" y1={y} x2="132" y2={y} stroke="#475569" strokeWidth="1.2" />
        ))}
        {/* Natural length dashed reference line */}
        <line x1="138" y1="92" x2="288" y2="92" stroke="#10b981" strokeWidth="1.6" strokeDasharray="5 4" />
        {/* Helical vertical spring */}
        <path
          d="M 200 180 L 200 170 L 184 164 L 216 154 L 184 144 L 216 134 L 184 124 L 216 114 L 200 108 L 200 102"
          fill="none"
          stroke="#475569"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Block B (lower, blue) */}
        <rect x="172" y="76" width="56" height="26" rx="4" fill="#2563eb" stroke="#1d4ed8" strokeWidth="1.4" />
        {/* Separation glow ring between A & B */}
        <ellipse cx="200" cy="70" rx="34" ry="4.5" fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeDasharray="4 3" />
        {/* Block A (upper, crimson/orange) */}
        <rect x="176" y="42" width="48" height="24" rx="4" fill="#ea580c" stroke="#c2410c" strokeWidth="1.4" />
        {/* Upward pulling force F arrow */}
        <line x1="200" y1="42" x2="200" y2="16" stroke="#e11d48" strokeWidth="2.8" strokeLinecap="round" />
        <polygon points="200,10 195,19 205,19" fill="#e11d48" />
      </svg>
    );
  }

  if (moduleId === 'boat-recoil') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="brBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#brBg)" />
        {/* Still water basin */}
        <rect x="34" y="138" width="332" height="46" rx="4" fill="#7dd3fc" fillOpacity="0.45" stroke="#38bdf8" strokeWidth="1.2" />
        <rect x="30" y="182" width="340" height="7" rx="3" fill="#2b323d" />
        {/* Fixed green center-of-mass CM reference line */}
        <line x1="200" y1="36" x2="200" y2="180" stroke="#10b981" strokeWidth="2" strokeDasharray="5 4" />
        <circle cx="200" cy="46" r="5" fill="#10b981" />
        {/* Wooden boat shifted left */}
        <path d="M 96 132 L 266 132 L 250 152 L 112 152 Z" fill="#b45309" stroke="#78350f" strokeWidth="1.6" />
        <rect x="108" y="128" width="146" height="5" rx="2" fill="#d97706" />
        {/* Person walking right on boat */}
        <g transform="translate(226, 90)">
          <circle cx="0" cy="0" r="8" fill="#e11d48" />
          <line x1="0" y1="8" x2="0" y2="26" stroke="#be123c" strokeWidth="3.6" strokeLinecap="round" />
          <line x1="0" y1="26" x2="-7" y2="38" stroke="#be123c" strokeWidth="3" strokeLinecap="round" />
          <line x1="0" y1="26" x2="8" y2="38" stroke="#be123c" strokeWidth="3" strokeLinecap="round" />
        </g>
        {/* Opposite displacement arrows: person right (red), boat left (blue) */}
        <line x1="202" y1="74" x2="254" y2="74" stroke="#e11d48" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="260,74 251,69.5 251,78.5" fill="#e11d48" />
        <line x1="198" y1="164" x2="152" y2="164" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="146,164 155,159.5 155,168.5" fill="#2563eb" />
      </svg>
    );
  }

  if (moduleId === 'wave-interference') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wiBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#wiBg)" />
        {/* Ripple tank surface */}
        <rect x="44" y="34" width="312" height="156" rx="10" fill="#0f172a" fillOpacity="0.9" stroke="#334155" strokeWidth="2" />
        {/* Concentric wave fronts from S1 and S2 */}
        <g fill="none" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth="1.5">
          {[22, 44, 66, 88, 110].map((r) => (
            <circle key={`s1-${r}`} cx="148" cy="112" r={r} />
          ))}
        </g>
        <g fill="none" stroke="#22d3ee" strokeOpacity="0.55" strokeWidth="1.5">
          {[22, 44, 66, 88, 110].map((r) => (
            <circle key={`s2-${r}`} cx="252" cy="112" r={r} />
          ))}
        </g>
        {/* Central constructive hyperbola (solid) & nodal lines (dashed) */}
        <line x1="200" y1="40" x2="200" y2="184" stroke="#f59e0b" strokeWidth="2" />
        <path d="M 164 40 Q 178 112 164 184" fill="none" stroke="#f43f5e" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M 236 40 Q 222 112 236 184" fill="none" stroke="#f43f5e" strokeWidth="1.5" strokeDasharray="4 4" />
        {/* Coherent sources S1, S2 & draggable probe buoy P */}
        <circle cx="148" cy="112" r="6" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
        <circle cx="252" cy="112" r="6" fill="#22d3ee" stroke="#ffffff" strokeWidth="1.5" />
        <line x1="148" y1="112" x2="200" y2="70" stroke="#fde047" strokeWidth="1.3" strokeDasharray="3 3" />
        <line x1="252" y1="112" x2="200" y2="70" stroke="#fde047" strokeWidth="1.3" strokeDasharray="3 3" />
        <circle cx="200" cy="70" r="6.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.8" />
      </svg>
    );
  }

  if (moduleId === 'newton-second-law-lab') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nslBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#nslBg)" />
        <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
          <line x1="0" y1="186" x2="400" y2="186" />
          <line x1="80" y1="186" x2="54" y2="230" />
          <line x1="200" y1="186" x2="200" y2="230" />
          <line x1="320" y1="186" x2="346" y2="230" />
        </g>
        {/* Base & leveling wedge block under left end */}
        <rect x="40" y="180" width="290" height="8" rx="3" fill="#2b323d" />
        <polygon points="56,180 96,180 96,158" fill="#d97706" stroke="#92400e" strokeWidth="1" />
        {/* Tilted long wooden track */}
        <g transform="rotate(3.5 314 148)">
          <rect x="52" y="144" width="262" height="12" rx="2.5" fill="#e6d9be" stroke="#b8a07a" strokeWidth="1.2" />
          {/* Ticker timer on left */}
          <rect x="60" y="120" width="28" height="24" rx="3" fill="#334155" />
          <circle cx="74" cy="128" r="3" fill="#ef4444" />
          {/* Paper tape with expanding dots */}
          <rect x="88" y="132" width="110" height="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.6" />
          {[96, 106, 120, 138, 160, 186].map((dx) => (
            <circle key={dx} cx={dx} cy="134.5" r="1.5" fill="#e11d48" />
          ))}
          {/* Blue lab cart with weights */}
          <rect x="196" y="118" width="48" height="20" rx="4" fill="#2563eb" />
          <rect x="208" y="110" width="24" height="8" rx="1.5" fill="#94a3b8" stroke="#475569" strokeWidth="0.8" />
          <circle cx="207" cy="140" r="5" fill="#0f172a" />
          <circle cx="233" cy="140" r="5" fill="#0f172a" />
        </g>
        {/* Right pulley, string & hanging slotted weights */}
        <circle cx="322" cy="142" r="9" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
        <line x1="244" y1="130" x2="322" y2="133" stroke="#475569" strokeWidth="1.6" />
        <line x1="331" y1="142" x2="331" y2="182" stroke="#475569" strokeWidth="1.6" />
        <rect x="321" y="182" width="20" height="14" rx="2" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
        {/* Mini a-F inset showing linear vs bent tail */}
        <rect x="128" y="24" width="136" height="66" rx="8" fill="#ffffff" fillOpacity="0.86" stroke="#cbd5e1" strokeWidth="1.1" />
        <line x1="144" y1="78" x2="250" y2="78" stroke="#64748b" strokeWidth="1.2" />
        <line x1="144" y1="34" x2="144" y2="78" stroke="#64748b" strokeWidth="1.2" />
        <line x1="144" y1="78" x2="242" y2="34" stroke="#94a3b8" strokeWidth="1.4" strokeDasharray="4 3" />
        <path d="M 144 78 Q 198 54 244 48" fill="none" stroke="#2563eb" strokeWidth="2.3" />
      </svg>
    );
  }

  if (moduleId === 'mechanical-energy-conservation') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mecBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#mecBg)" />
        {/* Base & iron retort stand */}
        <rect x="76" y="180" width="248" height="10" rx="3" fill="#eae7df" stroke="#d5cfc2" strokeWidth="0.9" />
        <rect x="72" y="188" width="256" height="5" rx="2.5" fill="#2b323d" />
        <rect x="116" y="34" width="8" height="146" rx="2" fill="#475569" />
        <rect x="116" y="42" width="76" height="7" rx="2" fill="#334155" />
        {/* Vertical ticker timer at top */}
        <rect x="168" y="34" width="32" height="24" rx="3" fill="#1e293b" />
        <circle cx="192" cy="42" r="2.6" fill="#22c55e" />
        {/* Falling paper tape with accelerating dot spacing */}
        <rect x="180" y="58" width="8" height="84" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
        {[64, 70, 80, 94, 114, 136].map((y) => (
          <circle key={y} cx="184" cy={y} r="1.7" fill="#e11d48" />
        ))}
        {/* Heavy brass/steel cylindrical bob */}
        <rect x="172" y="142" width="24" height="28" rx="4" fill="#d97706" stroke="#92400e" strokeWidth="1.2" />
        <rect x="164" y="174" width="40" height="6" rx="2" fill="#94a3b8" />
        {/* Vertical ruler */}
        <rect x="218" y="42" width="14" height="138" rx="2" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
        {[54, 74, 94, 114, 134, 154, 170].map((y) => (
          <line key={y} x1="218" y1={y} x2="226" y2={y} stroke="#475569" strokeWidth="1.1" />
        ))}
        {/* Energy comparison bars (Delta Ep vs Delta Ek) */}
        <rect x="254" y="54" width="84" height="106" rx="8" fill="#ffffff" fillOpacity="0.84" stroke="#cbd5e1" strokeWidth="1.1" />
        <rect x="272" y="72" width="18" height="72" rx="3" fill="#2563eb" />
        <rect x="302" y="78" width="18" height="66" rx="3" fill="#10b981" />
        <line x1="264" y1="144" x2="328" y2="144" stroke="#64748b" strokeWidth="1.2" />
      </svg>
    );
  }

  if (moduleId === 'multimeter-ohmmeter') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="moBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#moBg)" />
        {/* Multimeter body (MF-47 style) */}
        <rect x="78" y="28" width="148" height="174" rx="12" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
        {/* White meter dial window */}
        <rect x="90" y="40" width="124" height="66" rx="6" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.2" />
        {/* Non-linear Ohm scale arc & optimal mid-zone highlight */}
        <path d="M 104 92 A 54 54 0 0 1 200 92" fill="none" stroke="#334155" strokeWidth="2" />
        <path d="M 124 62 A 54 54 0 0 1 180 62" fill="none" stroke="#10b981" strokeWidth="4.5" strokeOpacity="0.45" />
        {/* Center needle pointing at mid-resistance */}
        <line x1="152" y1="100" x2="152" y2="50" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="152" cy="100" r="4.5" fill="#334155" />
        {/* Range selector knob & Ohm zero-adj knob */}
        <circle cx="152" cy="148" r="24" fill="#334155" stroke="#64748b" strokeWidth="1.6" />
        <line x1="152" y1="148" x2="168" y2="136" stroke="#f8fafc" strokeWidth="3" strokeLinecap="round" />
        <circle cx="198" cy="126" r="10" fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" />
        {/* Red (+) and Black (-) jacks & smooth leads to Rx resistor */}
        <circle cx="106" cy="184" r="5.5" fill="#dc2626" />
        <circle cx="128" cy="184" r="5.5" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
        <path d="M 106 184 C 106 212, 266 212, 274 146" fill="none" stroke="#dc2626" strokeWidth="2.4" />
        <path d="M 128 184 C 128 202, 330 202, 334 146" fill="none" stroke="#1e293b" strokeWidth="2.4" />
        {/* Unknown resistor Rx block on right */}
        <rect x="266" y="114" width="76" height="32" rx="6" fill="#fef3c7" stroke="#b45309" strokeWidth="1.6" />
        <rect x="282" y="114" width="6" height="32" fill="#dc2626" />
        <rect x="296" y="114" width="6" height="32" fill="#2563eb" />
        <rect x="310" y="114" width="6" height="32" fill="#16a34a" />
      </svg>
    );
  }

  if (moduleId === 'capacitor-charge-discharge') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ccdBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ccdBg)" />
        {/* Clean planar zero-crossing RC circuit */}
        <path d="M 66 74 L 66 172 L 222 172 L 222 74" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M 66 74 L 128 74 M 162 74 L 222 74" fill="none" stroke="#dc2626" strokeWidth="2.4" />
        <path d="M 145 104 L 145 172" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        {/* DC Source E on left */}
        <rect x="46" y="104" width="40" height="36" rx="5" fill="#1e293b" />
        <line x1="58" y1="116" x2="74" y2="116" stroke="#ef4444" strokeWidth="2.6" />
        <line x1="62" y1="128" x2="70" y2="128" stroke="#60a5fa" strokeWidth="2.2" />
        {/* SPDT Switch S */}
        <circle cx="128" cy="74" r="4" fill="#d97706" />
        <circle cx="162" cy="74" r="4" fill="#d97706" />
        <circle cx="145" cy="104" r="4" fill="#d97706" />
        <line x1="162" y1="74" x2="132" y2="62" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
        {/* Transparent parallel-plate capacitor C */}
        <rect x="200" y="96" width="44" height="52" rx="6" fill="#bae6fd" fillOpacity="0.4" stroke="#0284c7" strokeWidth="1.6" />
        <line x1="208" y1="114" x2="236" y2="114" stroke="#dc2626" strokeWidth="3.2" />
        <line x1="208" y1="130" x2="236" y2="130" stroke="#2563eb" strokeWidth="3.2" />
        {/* I-t exponential curve inset with shaded charge/discharge areas */}
        <rect x="262" y="42" width="112" height="142" rx="10" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="1.2" />
        <line x1="274" y1="114" x2="364" y2="114" stroke="#64748b" strokeWidth="1.3" />
        <line x1="274" y1="54" x2="274" y2="172" stroke="#64748b" strokeWidth="1.3" />
        {/* Positive charging shaded area */}
        <path d="M 274 114 L 274 62 Q 290 108 318 114 Z" fill="#2563eb" fillOpacity="0.22" />
        <path d="M 274 62 Q 290 108 318 114" fill="none" stroke="#2563eb" strokeWidth="2.2" />
        {/* Negative discharging shaded area */}
        <path d="M 318 114 L 318 164 Q 334 120 362 114 Z" fill="#e11d48" fillOpacity="0.22" />
        <path d="M 318 164 Q 334 120 362 114" fill="none" stroke="#e11d48" strokeWidth="2.2" />
      </svg>
    );
  }

  if (moduleId === 'oil-film-molecule') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ofmBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#ofmBg)" />
        {/* Shallow water tray with powder surface */}
        <rect x="64" y="54" width="184" height="136" rx="10" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
        <rect x="74" y="64" width="164" height="116" rx="5" fill="#f8fafc" />
        {/* Spread oleic acid monolayer shape pushing back white powder */}
        <path
          d="M 114 102 C 122 78, 168 74, 192 92 C 216 110, 212 146, 184 158 C 156 170, 118 162, 108 140 C 102 126, 108 114, 114 102 Z"
          fill="#38bdf8"
          fillOpacity="0.34"
          stroke="#0284c7"
          strokeWidth="2.2"
        />
        {/* 1 cm x 1 cm glass coordinate grid overlay */}
        <g stroke="#0f172a" strokeOpacity="0.22" strokeWidth="0.9">
          {[94, 114, 134, 154, 174, 194, 214].map((x) => (
            <line key={`gx-${x}`} x1={x} y1="64" x2={x} y2="180" />
          ))}
          {[84, 104, 124, 144, 164].map((y) => (
            <line key={`gy-${y}`} x1="74" y1={y} x2="238" y2={y} />
          ))}
        </g>
        {/* Counted >= 0.5 grid cells highlighted in emerald */}
        <g fill="#10b981" fillOpacity="0.26">
          <rect x="134" y="84" width="20" height="20" />
          <rect x="154" y="84" width="20" height="20" />
          <rect x="114" y="104" width="20" height="20" />
          <rect x="134" y="104" width="20" height="20" />
          <rect x="154" y="104" width="20" height="20" />
          <rect x="174" y="104" width="20" height="20" />
          <rect x="134" y="124" width="20" height="20" />
          <rect x="154" y="124" width="20" height="20" />
          <rect x="174" y="124" width="20" height="20" />
        </g>
        {/* Dropper above tray */}
        <path d="M 152 16 L 160 16 L 158 42 L 154 42 Z" fill="#64748b" />
        <circle cx="156" cy="50" r="3" fill="#f59e0b" />
        {/* Microscopic monolayer spheres inset on right */}
        <rect x="268" y="72" width="84" height="98" rx="10" fill="#ffffff" fillOpacity="0.88" stroke="#cbd5e1" strokeWidth="1.2" />
        <rect x="276" y="132" width="68" height="26" rx="3" fill="#bae6fd" fillOpacity="0.5" />
        {[286, 302, 318, 334].map((cx) => (
          <circle key={cx} cx={cx} cy="122" r="7.5" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
        ))}
        <line x1="280" y1="108" x2="340" y2="108" stroke="#0f766e" strokeWidth="1.4" strokeDasharray="3 2" />
      </svg>
    );
  }

  if (moduleId === '2026-t8-jm01-heart-prism') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <rect width="400" height="230" fill="#eef2f7" />
        {/* Heart glass cross-section: two semicircles + equilateral triangle */}
        <path
          d="M 200 186 L 136 75 A 32 32 0 0 1 200 75 A 32 32 0 0 1 264 75 Z"
          fill="#dbeafe"
          fillOpacity="0.72"
          stroke="#3b82f6"
          strokeWidth="2.2"
        />
        {/* Horizontal diameter & normal */}
        <line x1="136" y1="75" x2="264" y2="75" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" />
        <line x1="168" y1="75" x2="142" y2="30" stroke="#2563eb" strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Light ray: laser -> e -> f (TIR) -> g (90 deg exit) */}
        <line x1="166" y1="16" x2="152" y2="47" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="152" y1="47" x2="152" y2="103" stroke="#f97316" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="152" y1="103" x2="224" y2="145" stroke="#f59e0b" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="224" y1="145" x2="286" y2="181" stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="152" cy="47" r="4" fill="#ef4444" />
        <circle cx="152" cy="103" r="4.5" fill="#f59e0b" />
        <circle cx="224" cy="145" r="4" fill="#10b981" />
      </svg>
    );
  }

  if (moduleId === '2026-t8-jm01-frame-bounce') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <rect width="400" height="230" fill="#eef2f7" />
        {/* Ground PQ */}
        <line x1="42" y1="190" x2="358" y2="190" stroke="#64748b" strokeWidth="2.4" />
        {/* Magnetic field MNPQ */}
        <rect
          x="74"
          y="88"
          width="196"
          height="102"
          fill="#dbeafe"
          fillOpacity="0.45"
          stroke="#2563eb"
          strokeWidth="1.6"
          strokeDasharray="5 4"
        />
        {[104, 146, 188, 230].map((x) =>
          [112, 142, 170].map((y) => (
            <g key={`${x}-${y}`} stroke="#3b82f6" strokeOpacity="0.55" strokeWidth="1.4">
              <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} />
              <line x1={x + 4} y1={y - 4} x2={x - 4} y2={y + 4} />
            </g>
          ))
        )}
        {/* Multi-stage trajectory */}
        <path
          d="M 86 46 Q 124 46 154 88 L 174 108 Q 214 142 252 178 Q 280 124 334 114"
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.2"
          strokeDasharray="4 3"
        />
        {/* Wire frame at initial & exit positions */}
        <rect x="74" y="34" width="22" height="22" fill="none" stroke="#d97706" strokeWidth="2.6" />
        <rect x="260" y="122" width="22" height="22" fill="#fef3c7" fillOpacity="0.5" stroke="#d97706" strokeWidth="2.8" />
        <circle cx="252" cy="188" r="4.5" fill="#e11d48" />
      </svg>
    );
  }

  if (moduleId === '2027-t8-jm01-trough-launch') {
    return (
      <svg
        viewBox="0 0 400 230"
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="t8tlBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f7fa" />
            <stop offset="100%" stopColor="#e8ecf3" />
          </linearGradient>
          <linearGradient id="t8tlBoard" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#edf2f8" />
            <stop offset="55%" stopColor="#d7e1ed" />
            <stop offset="100%" stopColor="#b8c7d9" />
          </linearGradient>
        </defs>
        <rect width="400" height="230" fill="url(#t8tlBg)" />
        {/* Bench */}
        <rect x="52" y="190" width="306" height="17" rx="3" fill="#d6dfea" stroke="#a9b7c8" strokeWidth="1" />
        <line x1="64" y1="200" x2="346" y2="200" stroke="#edf2f8" strokeWidth="2" />
        {/* L-shaped board with circular recess */}
        <path
          d="M 84 190 L 330 190 L 330 169 L 211 169 A 58 58 0 0 1 112 128 L 112 70 L 84 70 Z"
          fill="url(#t8tlBoard)"
          stroke="#6b7e93"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* BCD arc and radii */}
        <path
          d="M 112 128 A 58 58 0 0 0 211 169"
          fill="none"
          stroke="#64748b"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line x1="170" y1="128" x2="112" y2="128" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" />
        <line x1="170" y1="128" x2="211" y2="169" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" />
        {/* Trajectory: free fall, arc, and projectile ascent */}
        <path
          d="M 112 70 L 112 128 C 112 160 142 186 170 186 C 198 186 211 169 211 169"
          fill="none"
          stroke="#0ea5e9"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        <path
          d="M 211 169 Q 260 105 303 96"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2.2"
          strokeDasharray="5 3"
        />
        {/* Ball at release and ghost at apex */}
        <circle cx="112" cy="70" r="8" fill="#dc5a2c" stroke="#9a3412" strokeWidth="1" />
        <circle cx="112" cy="66" r="2.2" fill="#fed7aa" fillOpacity="0.8" />
        <circle cx="303" cy="96" r="5.5" fill="#f59e0b" fillOpacity="0.28" stroke="#d97706" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx="170" cy="128" r="2.4" fill="#3b82f6" />
        {/* Labels */}
        <text x="100" y="60" fontSize="10" fontWeight="700" fill="#475569">A</text>
        <text x="97" y="131" fontSize="10" fontWeight="700" fill="#475569">B</text>
        <text x="166" y="199" fontSize="10" fontWeight="700" fill="#475569">C</text>
        <text x="216" y="166" fontSize="10" fontWeight="700" fill="#b45309">D</text>
        <text x="176" y="119" fontSize="9.5" fontWeight="600" fill="#64748b">135°</text>
      </svg>
    );
  }

  if (moduleId === 'battery-emf-internal-resistance') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        <rect x="46" y="48" width="166" height="134" rx="8" fill="#ffffff" fillOpacity="0.82" stroke="#cbd5e1" strokeWidth="1.5" />
        <rect x="66" y="68" width="44" height="22" rx="4" fill="#d97706" />
        <circle cx="152" cy="79" r="16" fill="#ffffff" stroke="#2563eb" strokeWidth="2.2" />
        <text x="152" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill="#2563eb">A</text>
        <circle cx="186" cy="144" r="16" fill="#ffffff" stroke="#dc2626" strokeWidth="2.2" />
        <text x="186" y="149" textAnchor="middle" fontSize="13" fontWeight="700" fill="#dc2626">V</text>
        <rect x="72" y="138" width="76" height="14" rx="3" fill="#64748b" />
        <rect x="96" y="131" width="16" height="12" rx="2" fill="#2563eb" />
        {/* U-I comparison graph on right */}
        <line x1="242" y1="54" x2="242" y2="178" stroke="#64748b" strokeWidth="1.8" />
        <line x1="242" y1="178" x2="362" y2="178" stroke="#64748b" strokeWidth="1.8" />
        <line x1="242" y1="74" x2="346" y2="178" stroke="#64748b" strokeWidth="1.8" strokeDasharray="4 3" />
        <line x1="242" y1="92" x2="346" y2="178" stroke="#2563eb" strokeWidth="2.6" />
        <circle cx="294" cy="135" r="4.5" fill="#ef4444" />
      </svg>
    );
  }

  if (moduleId === 'air-track-newton-law') {
    return (
      <svg viewBox="0 0 400 230" className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" aria-hidden="true">
        <rect width="400" height="230" fill="#eef2f7" />
        {/* Air track rail */}
        <rect x="44" y="132" width="278" height="14" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.4" />
        <rect x="82" y="146" width="12" height="44" fill="#475569" />
        <rect x="272" y="146" width="12" height="44" fill="#475569" />
        {/* Glider with shade strip */}
        <rect x="92" y="114" width="38" height="18" rx="3" fill="#2563eb" />
        <rect x="108" y="96" width="6" height="18" fill="#0f172a" />
        {/* Two photogates */}
        <rect x="164" y="88" width="10" height="44" rx="2" fill="#0f766e" />
        <rect x="242" y="88" width="10" height="44" rx="2" fill="#7c3aed" />
        {/* Pulley & hanging weight */}
        <circle cx="328" cy="128" r="8" fill="#334155" />
        <line x1="130" y1="122" x2="328" y2="122" stroke="#334155" strokeWidth="1.5" />
        <line x1="334" y1="128" x2="334" y2="174" stroke="#334155" strokeWidth="1.5" />
        <rect x="324" y="174" width="20" height="22" rx="3" fill="#d97706" />
      </svg>
    );
  }

  // Generic studio-grade fallback illustration for newly registered modules
  return (
    <svg
      viewBox="0 0 400 230"
      className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fallbackBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f5f7fa" />
          <stop offset="100%" stopColor="#e8ecf3" />
        </linearGradient>
      </defs>
      <rect width="400" height="230" fill="url(#fallbackBg)" />
      <g stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="0.75">
        <line x1="0" y1="184" x2="400" y2="184" />
        <line x1="90" y1="184" x2="64" y2="230" />
        <line x1="200" y1="184" x2="200" y2="230" />
        <line x1="310" y1="184" x2="336" y2="230" />
      </g>
      {category === 'exam' ? (
        <g stroke="#334155" strokeWidth="1.6" fill="none">
          <path d="M 96 172 L 304 172" stroke="#94a3b8" strokeWidth="2" />
          <path d="M 110 172 L 245 86 L 245 172 Z" fill="#ffffff" fillOpacity="0.72" stroke="#64748b" />
          <rect
            x="166"
            y="108"
            width="28"
            height="18"
            rx="3"
            transform="rotate(-32.5 180 117)"
            fill="#2563eb"
            fillOpacity="0.88"
            stroke="none"
          />
          <path d="M 210 92 Q 256 62 302 108" stroke="#2563eb" strokeDasharray="4 4" />
        </g>
      ) : (
        <g stroke="#334155" strokeWidth="1.6" fill="none">
          <circle cx="200" cy="112" r="46" stroke="#94a3b8" strokeDasharray="4 4" />
          <circle cx="200" cy="112" r="24" fill="#ffffff" fillOpacity="0.8" stroke="#64748b" />
          <circle cx="200" cy="112" r="5" fill="#be123c" stroke="none" />
        </g>
      )}
    </svg>
  );
};
