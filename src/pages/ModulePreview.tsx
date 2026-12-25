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

