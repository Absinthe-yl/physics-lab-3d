import React from 'react';

const INK = '#1e293b';
const BLUE = '#2563eb';
const RED = '#dc2626';
const AMBER = '#d97706';
const GREEN = '#059669';

/** Textbook battery symbol (vertical): + long thin top, - short thick bottom */
const BatteryV: React.FC<{ x: number; y: number; label?: string }> = ({ x, y, label }) => (
  <g>
    <line x1={x - 11} y1={y - 4} x2={x + 11} y2={y - 4} stroke={INK} strokeWidth="1.6" />
    <line x1={x - 6} y1={y + 4} x2={x + 6} y2={y + 4} stroke={INK} strokeWidth="2.8" />
    <text x={x - 15} y={y - 5} fontSize="8.5" fontWeight="700" fill={RED} textAnchor="end">
      +
    </text>
    {label && (
      <text x={x - 15} y={y + 7} fontSize="8.5" fontWeight="600" fill={INK} textAnchor="end">
        {label}
      </text>
    )}
  </g>
);

/** Textbook circular meter symbol (A / V / G) */
const MeterCircle: React.FC<{
  cx: number;
  cy: number;
  letter: string;
  color?: string;
}> = ({ cx, cy, letter, color = INK }) => (
  <g>
    <circle cx={cx} cy={cy} r="10.5" fill="#ffffff" stroke={color} strokeWidth="1.6" />
    <text
      x={cx}
      y={cy + 3.4}
      fontSize="10"
      fontWeight="700"
      fill={color}
      textAnchor="middle"
    >
      {letter}
    </text>
  </g>
);

/** Textbook horizontal switch S (hinged on left at x1, closes onto x2) */
const SwitchH: React.FC<{ x1: number; x2: number; y: number; closed: boolean }> = ({
  x1,
  x2,
  y,
  closed,
}) => (
  <g>
    <circle cx={x1} cy={y} r="2.2" fill={INK} />
    <circle cx={x2} cy={y} r="2.2" fill={INK} />
    <line
      x1={x1}
      y1={y}
      x2={closed ? x2 : x2 - 2}
      y2={closed ? y : y - 10}
      stroke={closed ? GREEN : RED}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <text x={(x1 + x2) / 2} y={y + 11} fontSize="8.5" fontWeight="600" fill={INK} textAnchor="middle">
      S
    </text>
  </g>
);

/** Textbook horizontal resistor box */
const ResistorH: React.FC<{
  cx: number;
  cy: number;
  w?: number;
  label?: string;
  variable?: boolean;
}> = ({ cx, cy, w = 34, label, variable }) => (
  <g>
    <rect
      x={cx - w / 2}
      y={cy - 6}
      width={w}
      height={12}
      fill="#ffffff"
      stroke={INK}
      strokeWidth="1.5"
    />
    {variable && (
      <g stroke={BLUE} strokeWidth="1.4">
        <line x1={cx - 9} y1={cy + 11} x2={cx + 9} y2={cy - 11} />
        <polygon points={`${cx + 10},${cy - 12} ${cx + 5},${cy - 10} ${cx + 9},${cy - 6}`} fill={BLUE} stroke="none" />
      </g>
    )}
    {label && (
      <text x={cx} y={cy - 10} fontSize="8.5" fontWeight="600" fill={INK} textAnchor="middle">
        {label}
      </text>
    )}
  </g>
);

/** 1. 测定电源电动势和内阻 */
export const EmfLabSchematic: React.FC<{
  mode: 'volt-ammeter-ext' | 'volt-ammeter-int' | 'ammeter-box';
  switchClosed: boolean;
}> = ({ mode, switchClosed }) => (
  <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
    {/* Outer main loop: Battery left, Ammeter top, Rheostat right, Switch bottom */}
    <path
      d="M 42 54 L 42 26 L 104 26 M 126 26 L 182 26 L 182 48 M 182 82 L 182 106 L 116 106 M 92 106 L 42 106 L 42 62"
      fill="none"
      stroke={INK}
      strokeWidth="1.5"
    />
    <BatteryV x={42} y={58} label="E, r" />
    <MeterCircle cx={115} cy={26} letter="A" color={BLUE} />

    {/* Vertical Rheostat / Resistor Box on right */}
    <rect x={176} y={48} width={12} height={34} fill="#ffffff" stroke={INK} strokeWidth="1.5" />
    <line x1={164} y1={65} x2={176} y2={65} stroke={BLUE} strokeWidth="1.4" />
    <polygon points="176,65 171,62 171,68" fill={BLUE} />
    <text x={194} y={68} fontSize="8.5" fontWeight="600" fill={INK}>
      {mode === 'ammeter-box' ? 'R箱' : 'R'}
    </text>

    <SwitchH x1={92} x2={116} y={106} closed={switchClosed} />

    {/* Voltmeter connection depending on topology */}
    {mode === 'volt-ammeter-ext' && (
      <g>
        <path d="M 74 26 L 74 55 M 74 77 L 74 106" fill="none" stroke={RED} strokeWidth="1.4" />
        <circle cx={74} cy={26} r="2.2" fill={RED} />
        <circle cx={74} cy={106} r="2.2" fill={RED} />
        <MeterCircle cx={74} cy={66} letter="V" color={RED} />
      </g>
    )}
    {mode === 'volt-ammeter-int' && (
      <g>
        <path d="M 146 26 L 146 55 M 146 77 L 146 106" fill="none" stroke={RED} strokeWidth="1.4" />
        <circle cx={146} cy={26} r="2.2" fill={RED} />
        <circle cx={146} cy={106} r="2.2" fill={RED} />
        <MeterCircle cx={146} cy={66} letter="V" color={RED} />
      </g>
    )}
    {switchClosed && (
      <g fill={BLUE}>
        <polygon points="64,23 71,26 64,29" />
        <text x={68} y={20} fontSize="8" fontWeight="700" fill={BLUE} textAnchor="middle">
          I
        </text>
      </g>
    )}
  </svg>
);

/** 2. 伏安法测电阻与测电源电动势 (circuit-measurement) */
export const CircuitMeasurementSchematic: React.FC<{
  mode: 'resistance' | 'emf';
  resistanceWiring: 'internal' | 'external';
  emfWiring: 'source-external' | 'source-internal';
}> = ({ mode, resistanceWiring, emfWiring }) => {
  if (mode === 'emf') {
    return (
      <EmfLabSchematic
        mode={emfWiring === 'source-external' ? 'volt-ammeter-ext' : 'volt-ammeter-int'}
        switchClosed
      />
    );
  }
  const isInternal = resistanceWiring === 'internal';
  return (
    <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
      {/* Main series loop: Battery left, Ammeter + Rx top, Rheostat bottom */}
      <path
        d="M 34 62 L 34 32 L 72 32 M 94 32 L 130 32 M 164 32 L 194 32 L 194 102 L 132 102 M 96 102 L 34 102 L 34 70"
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />
      <BatteryV x={34} y={66} label="E" />
      <MeterCircle cx={83} cy={32} letter="A" color={BLUE} />
      <ResistorH cx={147} cy={32} label="Rx" />
      <ResistorH cx={114} cy={102} label="R滑" variable />

      {/* Voltmeter spanning either A+Rx (internal) or Rx only (external) */}
      {isInternal ? (
        <g>
          <path d="M 60 32 L 60 66 L 104 66 M 126 66 L 178 66 L 178 32" fill="none" stroke={RED} strokeWidth="1.4" />
          <circle cx={60} cy={32} r="2.2" fill={RED} />
          <circle cx={178} cy={32} r="2.2" fill={RED} />
          <MeterCircle cx={115} cy={66} letter="V" color={RED} />
        </g>
      ) : (
        <g>
          <path d="M 114 32 L 114 66 L 136 66 M 158 66 L 178 66 L 178 32" fill="none" stroke={RED} strokeWidth="1.4" />
          <circle cx={114} cy={32} r="2.2" fill={RED} />
          <circle cx={178} cy={32} r="2.2" fill={RED} />
          <MeterCircle cx={147} cy={66} letter="V" color={RED} />
        </g>
      )}
    </svg>
  );
};

/** 3. 观察电容器的充放电 (capacitor-charge-discharge) */
export const CapacitorChargeDischargeSchematic: React.FC<{
  switchPos: string;
}> = ({ switchPos }) => {
  const isCharge = switchPos === 'charge';
  const isDischarge = switchPos === 'discharge';
  return (
    <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
      {/* Left battery branch (to terminal 1) */}
      <path d="M 38 58 L 38 24 L 78 24 M 38 66 L 38 106 L 178 106 L 178 72" fill="none" stroke={INK} strokeWidth="1.5" />
      <BatteryV x={38} y={62} label="E" />

      {/* Middle discharge branch (terminal 2 to bottom wire) */}
      <path d="M 78 58 L 78 106" fill="none" stroke={INK} strokeWidth="1.5" />
      <circle cx={78} cy={106} r="2.2" fill={INK} />

      {/* SPDT Switch S: pivot at (104, 40), throws to 1 (78, 24) or 2 (78, 58) */}
      <circle cx={78} cy={24} r="2.4" fill={isCharge ? BLUE : INK} />
      <circle cx={78} cy={58} r="2.4" fill={isDischarge ? AMBER : INK} />
      <circle cx={104} cy={40} r="2.4" fill={INK} />
      <text x={71} y={20} fontSize="8.5" fontWeight="700" fill={BLUE}>
        1
      </text>
      <text x={71} y={62} fontSize="8.5" fontWeight="700" fill={AMBER}>
        2
      </text>
      <line
        x1={104}
        y1={40}
        x2={isCharge ? 78 : isDischarge ? 78 : 82}
        y2={isCharge ? 24 : isDischarge ? 58 : 40}
        stroke={isCharge ? BLUE : isDischarge ? AMBER : RED}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <text x={104} y={53} fontSize="8.5" fontWeight="600" fill={INK} textAnchor="middle">
        S
      </text>

      {/* Right branch: R + G + Capacitor C */}
      <path d="M 104 40 L 122 40 M 156 40 L 178 40 L 178 62" fill="none" stroke={INK} strokeWidth="1.5" />
      <ResistorH cx={139} cy={40} label="R" />

      {/* Capacitor C parallel plates */}
      <line x1={164} y1={62} x2={192} y2={62} stroke={INK} strokeWidth="2.2" />
      <line x1={164} y1={72} x2={192} y2={72} stroke={INK} strokeWidth="2.2" />
      <text x={198} y={70} fontSize="9" fontWeight="700" fill={INK}>
        C
      </text>

      {/* Live current direction indicator */}
      {isCharge && (
        <g>
          <polygon points="154,24 162,27 154,30" fill={BLUE} />
          <text x={142} y={20} fontSize="8" fontWeight="700" fill={BLUE}>
            充电 I →
          </text>
        </g>
      )}
      {isDischarge && (
        <g>
          <polygon points="132,24 124,27 132,30" fill={AMBER} />
          <text x={142} y={20} fontSize="8" fontWeight="700" fill={AMBER}>
            ← 反向放电 I
          </text>
        </g>
      )}
    </svg>
  );
};

/** 4. 通电自感与断电自感 (self-induction-bulb) */
export const SelfInductionSchematic: React.FC<{
  mode: 'cutoff' | 'turnon';
  switchClosed: boolean;
  isDecaying: boolean;
}> = ({ mode, switchClosed, isDecaying }) => (
  <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
    {/* Battery + Switch on bottom */}
    <path
      d="M 34 58 L 34 26 L 186 26 L 186 106 L 116 106 M 90 106 L 34 106 L 34 66"
      fill="none"
      stroke={INK}
      strokeWidth="1.5"
    />
    <BatteryV x={34} y={62} label="E" />
    <SwitchH x1={90} x2={116} y={106} closed={switchClosed} />

    {/* Middle parallel branch */}
    <path d="M 64 26 L 64 66 L 186 66" fill="none" stroke={isDecaying ? AMBER : INK} strokeWidth={isDecaying ? '1.8' : '1.5'} />
    <circle cx={64} cy={26} r="2.2" fill={INK} />
    <circle cx={186} cy={66} r="2.2" fill={INK} />

    {/* Top branch: Inductor coil L (4 smooth humps) */}
    <rect x={92} y={19} width={54} height={14} fill="#ffffff" />
    <path
      d="M 92 26 Q 98.5 14 105 26 Q 111.5 14 118 26 Q 124.5 14 131 26 Q 137.5 14 144 26"
      fill="none"
      stroke={isDecaying ? AMBER : BLUE}
      strokeWidth="1.8"
    />
    <text x={118} y={14} fontSize="8.5" fontWeight="700" fill={BLUE} textAnchor="middle">
      L（自感线圈）
    </text>

    {/* Bulb A on middle branch */}
    <circle cx={125} cy={66} r="10" fill="#ffffff" stroke={isDecaying ? AMBER : INK} strokeWidth="1.6" />
    <line x1={118} y1={59} x2={132} y2={73} stroke={INK} strokeWidth="1.3" />
    <line x1={132} y1={59} x2={118} y2={73} stroke={INK} strokeWidth="1.3" />
    <text x={125} y={86} fontSize="8.5" fontWeight="600" fill={INK} textAnchor="middle">
      {mode === 'cutoff' ? '灯泡 A' : '支路 A₂ / R'}
    </text>

    {mode === 'cutoff' && isDecaying && (
      <g>
        <polygon points="104,63 96,66 104,69" fill={AMBER} />
        <text x={156} y={52} fontSize="8" fontWeight="700" fill={AMBER} textAnchor="middle">
          自感反向环流
        </text>
      </g>
    )}
  </svg>
);

/** 5. 多用电表与欧姆表原理 (multimeter-ohmmeter) */
export const MultimeterSchematic: React.FC<{
  connection: 'short' | 'measure' | 'open';
  testComponent: 'resistor' | 'diode-fwd' | 'diode-rev';
}> = ({ connection, testComponent }) => (
  <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
    {/* Dashed meter enclosure on left */}
    <rect
      x={12}
      y={14}
      width={120}
      height={104}
      rx={8}
      fill="rgba(241,245,249,0.55)"
      stroke="#94a3b8"
      strokeWidth="1.2"
      strokeDasharray="4 3"
    />
    <text x={20} y={26} fontSize="8" fontWeight="600" fill="#64748b">
      表内电路
    </text>

    {/* Internal loop: Red (+) top-right -> G -> R0 -> E(- to +) -> Black (-) bottom-right */}
    <path
      d="M 132 36 L 94 36 M 72 36 L 34 36 L 34 52 M 34 84 L 34 100 L 72 100 M 80 100 L 132 100"
      fill="none"
      stroke={INK}
      strokeWidth="1.5"
    />
    <MeterCircle cx={83} cy={36} letter="G" color={BLUE} />

    {/* Vertical R0 ohm zero pot */}
    <rect x={28} y={52} width={12} height={32} fill="#ffffff" stroke={INK} strokeWidth="1.5" />
    <text x={18} y={71} fontSize="8" fontWeight="600" fill={INK}>
      R₀
    </text>

    {/* Horizontal internal battery E: - (thick short) on left, + (long thin) on RIGHT toward Black jack! */}
    <line x1={72} y1={94} x2={72} y2={106} stroke={INK} strokeWidth="2.8" />
    <line x1={80} y1={89} x2={80} y2={111} stroke={INK} strokeWidth="1.6" />
    <text x={85} y={91} fontSize="8.5" fontWeight="700" fill={RED}>
      +
    </text>
    <text x={76} y={115} fontSize="8" fontWeight="600" fill={INK} textAnchor="middle">
      E
    </text>

    {/* Red (+) and Black (-) jacks */}
    <circle cx={132} cy={36} r="3.2" fill={RED} />
    <text x={138} y={32} fontSize="8" fontWeight="700" fill={RED}>
      红(+)
    </text>
    <circle cx={132} cy={100} r="3.2" fill={INK} />
    <text x={138} y={112} fontSize="8" fontWeight="700" fill={INK}>
      黑(-)
    </text>

    {/* External test path */}
    {connection !== 'open' && (
      <path
        d="M 135 36 L 184 36 L 184 52 M 184 84 L 184 100 L 135 100"
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />
    )}
    {connection === 'short' && (
      <g>
        <line x1={184} y1={52} x2={184} y2={84} stroke={AMBER} strokeWidth="2.4" />
        <text x={192} y={71} fontSize="8" fontWeight="700" fill={AMBER}>
          短接
        </text>
      </g>
    )}
    {connection === 'measure' && testComponent === 'resistor' && (
      <g>
        <rect x={178} y={52} width={12} height={32} fill="#ffffff" stroke={INK} strokeWidth="1.5" />
        <text x={194} y={71} fontSize="8.5" fontWeight="700" fill={INK}>
          Rx
        </text>
      </g>
    )}
    {connection === 'measure' && testComponent === 'diode-fwd' && (
      <g>
        {/* Current flows UP from Black (bottom) to Red (top) -> triangle pointing UP */}
        <polygon points="184,56 175,74 193,74" fill={GREEN} fillOpacity="0.2" stroke={GREEN} strokeWidth="1.6" />
        <line x1={175} y1={56} x2={193} y2={56} stroke={GREEN} strokeWidth="2" />
        <text x={196} y={70} fontSize="8" fontWeight="700" fill={GREEN}>
          导通
        </text>
      </g>
    )}
    {connection === 'measure' && testComponent === 'diode-rev' && (
      <g>
        {/* Reverse diode: triangle pointing DOWN against Black->Red current */}
        <polygon points="184,76 175,58 193,58" fill={RED} fillOpacity="0.16" stroke={RED} strokeWidth="1.6" />
        <line x1={175} y1={76} x2={193} y2={76} stroke={RED} strokeWidth="2" />
        <text x={196} y={70} fontSize="8" fontWeight="700" fill={RED}>
          截止
        </text>
      </g>
    )}
  </svg>
);

/** 6. 平行板电容器动态分析 (capacitor-dynamics) */
export const CapacitorDynamicsSchematic: React.FC<{
  circuitMode: 'U_const' | 'Q_const';
  hasDielectric: boolean;
}> = ({ circuitMode, hasDielectric }) => {
  const closed = circuitMode === 'U_const';
  return (
    <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
      <path
        d="M 34 58 L 34 26 L 68 26 M 94 26 L 178 26 L 178 52 M 178 76 L 178 106 L 34 106 L 34 66"
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />
      <BatteryV x={34} y={62} label="E" />
      <SwitchH x1={68} x2={94} y={26} closed={closed} />

      {/* Parallel-plate capacitor C on middle branch */}
      <path d="M 122 26 L 122 56 M 122 72 L 122 106" fill="none" stroke={INK} strokeWidth="1.5" />
      <circle cx={122} cy={26} r="2.2" fill={INK} />
      <circle cx={122} cy={106} r="2.2" fill={INK} />
      {hasDielectric && (
        <rect x={108} y={58} width={28} height={12} fill="#60a5fa" fillOpacity="0.45" />
      )}
      <line x1={104} y1={56} x2={140} y2={56} stroke={INK} strokeWidth="2.2" />
      <line x1={104} y1={72} x2={140} y2={72} stroke={INK} strokeWidth="2.2" />
      <text x={144} y={67} fontSize="8.5" fontWeight="700" fill={INK}>
        C
      </text>

      {/* Electrometer on right */}
      <MeterCircle cx={178} cy={64} letter="V" color={BLUE} />
      <text x={178} y={87} fontSize="7.5" fontWeight="600" fill={BLUE} textAnchor="middle">
        静电计
      </text>

      <text
        x={110}
        y={122}
        fontSize="8.5"
        fontWeight="700"
        fill={closed ? GREEN : AMBER}
        textAnchor="middle"
      >
        {closed ? 'S 闭合：U 恒定' : 'S 断开：Q 恒定'}
      </text>
    </svg>
  );
};

/** 7. 理想变压器与远距离输电 (transformer-transmission) */
export const TransformerTransmissionSchematic: React.FC<{
  stepUpRatio: number;
  stepDownRatio: number;
}> = ({ stepUpRatio, stepDownRatio }) => (
  <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
    {/* AC Source left */}
    <circle cx={24} cy={62} r="10" fill="#ffffff" stroke={INK} strokeWidth="1.5" />
    <text x={24} y={66} fontSize="11" fontWeight="700" fill={INK} textAnchor="middle">
      ~
    </text>
    <path d="M 24 52 L 24 38 L 48 38 M 24 72 L 24 86 L 48 86" fill="none" stroke={INK} strokeWidth="1.4" />

    {/* Step-up Transformer */}
    <path d="M 48 38 Q 55 46 48 54 Q 55 62 48 70 Q 55 78 48 86" fill="none" stroke={BLUE} strokeWidth="1.6" />
    <line x1={58} y1={36} x2={58} y2={88} stroke={INK} strokeWidth="1.6" />
    <line x1={62} y1={36} x2={62} y2={88} stroke={INK} strokeWidth="1.6" />
    <path d="M 72 38 Q 65 46 72 54 Q 65 62 72 70 Q 65 78 72 86" fill="none" stroke={BLUE} strokeWidth="1.6" />
    <text x={60} y={102} fontSize="8" fontWeight="600" fill={BLUE} textAnchor="middle">
      1:{stepUpRatio}
    </text>

    {/* Transmission lines with R线 */}
    <path d="M 72 38 L 94 38 M 126 38 L 148 38 M 72 86 L 148 86" fill="none" stroke={INK} strokeWidth="1.5" />
    <ResistorH cx={110} cy={38} w={32} label="R线" />
    <text x={110} y={66} fontSize="8" fontWeight="700" fill={RED} textAnchor="middle">
      P损 = I线²R线
    </text>

    {/* Step-down Transformer */}
    <path d="M 148 38 Q 155 46 148 54 Q 155 62 148 70 Q 155 78 148 86" fill="none" stroke={GREEN} strokeWidth="1.6" />
    <line x1={158} y1={36} x2={158} y2={88} stroke={INK} strokeWidth="1.6" />
    <line x1={162} y1={36} x2={162} y2={88} stroke={INK} strokeWidth="1.6" />
    <path d="M 172 38 Q 165 46 172 54 Q 165 62 172 70 Q 165 78 172 86" fill="none" stroke={GREEN} strokeWidth="1.6" />
    <text x={160} y={102} fontSize="8" fontWeight="600" fill={GREEN} textAnchor="middle">
      {stepDownRatio}:1
    </text>

    {/* User load right */}
    <path d="M 172 38 L 198 38 L 198 48 M 198 76 L 198 86 L 172 86" fill="none" stroke={INK} strokeWidth="1.4" />
    <rect x={192} y={48} width={12} height={28} fill="#ffffff" stroke={INK} strokeWidth="1.5" />
    <text x={198} y={102} fontSize="8" fontWeight="600" fill={INK} textAnchor="middle">
      用户
    </text>
  </svg>
);

/** 8. 描绘小电珠的伏安特性曲线 (bulb-iv-curve) */
export const BulbIvSchematic: React.FC<{
  wiringMode: 'divider' | 'limiter';
  wiperPos: number;
  bulbGlow?: number;
}> = ({ wiringMode, wiperPos, bulbGlow = 0 }) => {
  const isDivider = wiringMode === 'divider';
  const clamped = Math.max(0, Math.min(1, wiperPos));
  const px = 78 + clamped * 64;
  const glowOpacity = Math.max(0, Math.min(0.45, bulbGlow * 0.45));

  return (
    <svg viewBox="0 0 220 132" className="w-full h-auto block" aria-hidden="true">
      {/* Measurement branch: left rail -> Bulb L -> Ammeter A -> right rail -> wiper bus -> P */}
      <path
        d={`M 36 112 L 36 40 L 76 40 M 96 40 L 128 40 M 149 40 L 184 40 L 184 62 L ${px.toFixed(1)} 62 L ${px.toFixed(1)} 72`}
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />

      {/* Voltmeter V strictly across Bulb L (电流表外接) */}
      <path
        d="M 58 40 L 58 14 L 75 14 M 97 14 L 114 14 L 114 40"
        fill="none"
        stroke={BLUE}
        strokeWidth="1.4"
      />
      <circle cx={58} cy={40} r="2.2" fill={BLUE} />
      <circle cx={114} cy={40} r="2.2" fill={BLUE} />
      <MeterCircle cx={86} cy={14} letter="V" color={BLUE} />

      {/* Bulb symbol ⊗ */}
      <circle
        cx={86}
        cy={40}
        r="10"
        fill={glowOpacity > 0.02 ? `rgba(251, 146, 60, ${glowOpacity.toFixed(2)})` : '#ffffff'}
        stroke={AMBER}
        strokeWidth="1.6"
      />
      <line x1={79.2} y1={33.2} x2={92.8} y2={46.8} stroke={AMBER} strokeWidth="1.4" />
      <line x1={92.8} y1={33.2} x2={79.2} y2={46.8} stroke={AMBER} strokeWidth="1.4" />
      <text x={86} y={59} fontSize="8" fontWeight="700" fill={AMBER} textAnchor="middle">
        L
      </text>

      {/* Ammeter A */}
      <MeterCircle cx={138.5} cy={40} letter="A" color={RED} />

      {/* Rheostat R horizontal body */}
      <rect x={72} y={76} width={76} height={12} fill="#ffffff" stroke={INK} strokeWidth="1.5" />
      <text x={110} y={98} fontSize="8" fontWeight="600" fill={INK} textAnchor="middle">
        R
      </text>

      {/* Wiper P arrow pointing onto rheostat */}
      <polygon
        points={`${px.toFixed(1)},76 ${(px - 3.5).toFixed(1)},70 ${(px + 3.5).toFixed(1)},70`}
        fill={BLUE}
      />
      <text
        x={px}
        y={58}
        fontSize="8"
        fontWeight="700"
        fill={BLUE}
        textAnchor="middle"
      >
        P
      </text>

      {/* Rheostat left end a: connected to left rail ONLY in 分压接法 */}
      {isDivider ? (
        <g>
          <line x1={36} y1={82} x2={72} y2={82} stroke={INK} strokeWidth="1.5" />
          <circle cx={36} cy={82} r="2.2" fill={INK} />
          <text x={63} y={78} fontSize="7.5" fontWeight="600" fill={INK} textAnchor="middle">
            a
          </text>
        </g>
      ) : (
        <g>
          <line x1={62} y1={82} x2={72} y2={82} stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="2 2" />
          <circle cx={61} cy={82} r="1.8" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
        </g>
      )}

      {/* Rheostat right end b connected to right power rail */}
      <path
        d="M 148 82 L 184 82 L 184 112 L 144 112 M 120 112 L 94 112 M 86 112 L 36 112"
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />
      <text x={156} y={78} fontSize="7.5" fontWeight="600" fill={INK} textAnchor="middle">
        b
      </text>

      {/* Horizontal Battery E on bottom rail (- on left at x=86, + on right at x=94) */}
      <line x1={86} y1={106} x2={86} y2={118} stroke={INK} strokeWidth="2.8" />
      <line x1={94} y1={102} x2={94} y2={122} stroke={INK} strokeWidth="1.6" />
      <text x={99} y={107} fontSize="8" fontWeight="700" fill={RED}>
        +
      </text>
      <text x={90} y={129} fontSize="8" fontWeight="600" fill={INK} textAnchor="middle">
        E
      </text>

      {/* Closed switch S on bottom right */}
      <SwitchH x1={120} x2={144} y={112} closed={true} />
    </svg>
  );
};
