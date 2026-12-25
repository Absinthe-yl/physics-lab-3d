export type NoteInkKind = 'conclusion' | 'formula' | 'note';

export interface PhysicsNoteItem {
  id: string;
  kind: NoteInkKind;
  title: string;
  body: string;
  updatedAt?: string;
}

export const NOTE_KIND_META: Record<
  NoteInkKind,
  {
    label: string;
    shortLabel: string;
    accentBar: string;
    titleColor: string;
    badgeBg: string;
  }
> = {
  conclusion: {
    label: '红笔 结论',
    shortLabel: '结论',
    accentBar: 'bg-rose-600',
    titleColor: 'text-rose-700',
    badgeBg: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  },
  formula: {
    label: '蓝笔 公式',
    shortLabel: '公式',
    accentBar: 'bg-blue-600',
    titleColor: 'text-blue-700',
    badgeBg: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  },
  note: {
    label: '黑笔 笔记',
    shortLabel: '笔记',
    accentBar: 'bg-slate-600',
    titleColor: 'text-slate-800',
    badgeBg: 'bg-slate-100 text-slate-700 ring-slate-200/80',
  },
};

export const QUICK_PHYSICS_SYMBOLS = [
  'Δ',
  'Φ',
  'θ',
  'μ',
  'Ω',
  'α',
  'β',
  '⇒',
  '≠',
  '≤',
  '≥',
  '₁',
  '₂',
  '²',
];

const STORAGE_PREFIX = 'physics-lab-notes-v3:';

/**
 * Curated high-school physics notes in clean plain-text (txt) textbook style
 * (no markdown/code underscores; red = key conclusions/answers, blue = derivations).
 */
export const DEFAULT_MODEL_NOTES: Record<string, PhysicsNoteItem[]> = {
  'unequal-double-rod': [
    {
      id: 'udr-1',
      kind: 'conclusion',
      title: '安培力不等，系统总动量不守恒',
      body:
        '两杆串联流过相同电流 I，因轨宽 L₁ ≠ L₂，两杆安培力大小不等：\n' +
        '杆 1 安培力 F₁ = BIL₁，杆 2 安培力 F₂ = BIL₂\n' +
        '系统合外力不为 0，总动量不守恒，不能直接列 m₁v₀ = m₁v₁ + m₂v₂',
    },
    {
      id: 'udr-2',
      kind: 'formula',
      title: '无外力稳态与动量定理推导',
      body:
        '稳定时回路总电动势 E = E₁ - E₂ = 0，即 BL₁v₁ = BL₂v₂，速度比 v₁ : v₂ = L₂ : L₁\n' +
        '分别对两杆列动量定理：\n' +
        '杆 1：-BIL₁Δt = m₁v₁ - m₁v₀\n' +
        '杆 2：BIL₂Δt = m₂v₂ - 0\n' +
        '消去 BIΔt 得守恒量：m₁L₂v₁ + m₂L₁v₂ = m₁L₂v₀',
    },
    {
      id: 'udr-3',
      kind: 'formula',
      title: '电荷量 q 与焦耳热 Q',
      body:
        '电荷量：q = IΔt = ΔΦ / (R₁ + R₂) = B|L₁x₁ - L₂x₂| / (R₁ + R₂)\n' +
        '由单杆动量定理也可速算：q = m₂v₂ / (BL₂)\n' +
        '焦耳热（无外力）：Q = 初动能 - 末动能，两杆热量按电阻正比分配 Q₁ : Q₂ = R₁ : R₂',
    },
    {
      id: 'udr-4',
      kind: 'conclusion',
      title: '恒力拉动稳定时加速度关系',
      body:
        '电流恒定时电动势不再变化，因此 BL₁a₁ = BL₂a₂\n' +
        '两杆稳定加速度不相等，与棒长成反比：a₁ : a₂ = L₂ : L₁',
    },
  ],
  'drying-rack': [
    {
      id: 'dr-1',
      kind: 'conclusion',
      title: '晾衣杆模型两条核心结论（活结）',
      body:
        '① 若两杆水平间距 d 不变，上下移动绳端 A、B，两绳与竖直方向夹角 θ 不变，绳拉力不变\n' +
        '② 若两杆水平间距 d 减小，则夹角 θ 减小，绳拉力 T = mg / (2cosθ) 减小',
    },
    {
      id: 'dr-2',
      kind: 'formula',
      title: '活结受力平衡与几何约束',
      body:
        '同一根光滑轻绳跨过活结，两侧拉力相等：T₁ = T₂ = T\n' +
        '竖直方向受力平衡：2Tcosθ = mg，解得 T = mg / (2cosθ)\n' +
        '几何关系：sinθ = d / L（L 为绳总长，夹角 θ 仅由杆距 d 和绳长决定）',
    },
    {
      id: 'dr-3',
      kind: 'conclusion',
      title: '活结与死结的区别',
      body:
        '活结（光滑挂钩）：同一根绳两侧拉力必相等，两绳与竖直方向夹角相等（θ₁ = θ₂）\n' +
        '死结（打结固定）：左右两段为两根绳，拉力 T₁ 与 T₂ 一般不相等，满足水平分力相等 T₁sinθ₁ = T₂sinθ₂',
    },
  ],
  'lever-balance': [
    {
      id: 'lb-1',
      kind: 'conclusion',
      title: '调平口诀与力臂易错点',
      body:
        '空杆调平口诀：左偏右调，右偏左调（哪端翘高，平衡螺母就向哪端调）\n' +
        '力臂是支点 O 到力的作用线的垂直距离，杆倾斜角为 θ 时水平力臂 L = dcosθ',
    },
    {
      id: 'lb-2',
      kind: 'formula',
      title: '杠杆平衡条件',
      body:
        '动力 × 动力臂 = 阻力 × 阻力臂，即 F₁L₁ = F₂L₂\n' +
        '实验时让杠杆水平平衡，是为了直接从刻度尺上读出力臂大小',
    },
  ],
  '2026-jiangxi-spring-conveyor': [
    {
      id: 'jx15-ans',
      kind: 'conclusion',
      title: '标准答案总览',
      body:
        '(1) 滑块 a 滑上传送带的速度 va = 2 m/s\n' +
        '(2) 弹簧原长 L = 0.289 m，滚轮角速度 ω = 34 rad/s\n' +
        '(3) 滑块 b 最终静止时距高台右端的水平距离 d₀ = 0.58 m',
    },
    {
      id: 'jx15-q1',
      kind: 'formula',
      title: '(1) 平抛与动量守恒求 va',
      body:
        '滑块 b 离开高台做平抛运动：\n' +
        'H = ½gt₁²，代入 0.8 = 5t₁²，解得 t₁ = 0.4 s\n' +
        '由第 1 次落点水平距离 d₁ = 0.4 m 得：vb = d₁ / t₁ = 1 m/s\n' +
        '弹开过程摩擦力：f₁ = μ₁m₁g = 5 N，f₂ = μ₂m₂g = 5 N\n' +
        '两摩擦力等大反向，系统水平合外力为 0，动量守恒：\n' +
        'm₁va = m₂vb，解得 va = 2 m/s',
    },
    {
      id: 'jx15-q2',
      kind: 'formula',
      title: '(2) 能量守恒求原长 L 与角速度 ω',
      body:
        '弹开过程满足 m₁x₁ = m₂x₂，即 x₁ = 2x₂\n' +
        '由能量守恒：Ep = ½m₁va² + ½m₂vb² + f₁x₁ + f₂x₂\n' +
        '代入 4.2 = 2 + 1 + 5(x₁ + x₂)，得 x₁ + x₂ = 0.24 m（x₁ = 0.16 m，x₂ = 0.08 m）\n' +
        '弹簧原长（即高台长度）：L = l + x₁ + x₂ = 0.049 + 0.24 = 0.289 m\n' +
        '滑块 a 返回高台恰停在右端：μ₁m₁gL = ½m₁v₀²\n' +
        '解得共速 v₀ = √2.89 = 1.7 m/s（小于 va，说明已与传送带共速）\n' +
        '滚轮角速度：ω = v₀ / r = 1.7 / 0.05 = 34 rad/s',
    },
    {
      id: 'jx15-q3',
      kind: 'formula',
      title: '(3) 三次碰地冲量求总距离 d₀',
      body:
        '每次碰地瞬间，水平摩擦冲量等于 μ₃ 乘竖直支持力冲量，水平速度减小量 Δvx = μ₃(vy前 + vy后)\n' +
        '第 1 次碰地：竖直速度由 4 变为 2 m/s，水平减速 0.1 × (4 + 2) = 0.6 m/s，剩 0.4 m/s\n' +
        '第 1 次弹跳：空中时间 t₂ = 2 × 2 / 10 = 0.4 s，水平前进 Δx₂ = 0.4 × 0.4 = 0.16 m\n' +
        '第 2 次碰地：竖直速度由 2 变为 1 m/s，水平减速 0.1 × (2 + 1) = 0.3 m/s，剩 0.1 m/s\n' +
        '第 2 次弹跳：空中时间 t₃ = 2 × 1 / 10 = 0.2 s，水平前进 Δx₃ = 0.1 × 0.2 = 0.02 m\n' +
        '第 3 次碰地：竖直速度由 1 变为 0.5 m/s，最大可减 0.15 m/s > 0.1 m/s，水平速度减为 0\n' +
        '总水平距离：d₀ = d₁ + Δx₂ + Δx₃ = 0.4 + 0.16 + 0.02 = 0.58 m',
    },
  ],
  '2026-jiangxi-decay-field': [
    {
      id: 'jx14-ans',
      kind: 'conclusion',
      title: '标准答案总览',
      body:
        '(1) 核反应方程：²³⁸₉₂U → ²³⁴₉₀Th + ⁴₂He\n' +
        '新核质量为 234m，电荷量为 90e\n' +
        '(2) 衰变瞬间新核速度：v₁ = 5eBd / (52m sinθ)\n' +
        '(3) 电容器极板间场强：E = 2025eB²d / (32m)',
    },
    {
      id: 'jx14-q1',
      kind: 'formula',
      title: '(1) α 衰变核反应与动量守恒',
      body:
        '由质量数守恒（238 = 234 + 4）和电荷数守恒（92 = 90 + 2）得：\n' +
        '²³⁸₉₂U → ²³⁴₉₀Th + ⁴₂He\n' +
        '新核质量 M = 234m，电荷量 Q = 90e\n' +
        '衰变瞬间系统动量守恒：234m v₁ = 4m v₂（v₂ 为 α 粒子速度）\n' +
        '解得速度比：v₂ : v₁ = 117 : 2\n' +
        '动能分配比：新核动能 : α 粒子动能 = 2 : 117',
    },
    {
      id: 'jx14-q2',
      kind: 'formula',
      title: '(2) 磁场螺旋运动与筒壁相切求 v₁',
      body:
        '新核在匀强磁场中做等距螺旋运动，垂直磁场方向分速度为 v₁sinθ\n' +
        '截面投影圆过中心轴并与圆筒内壁相切：2R = d / 2，回旋半径 R = d / 4\n' +
        '洛伦兹力提供向心力：Q(v₁sinθ)B = M(v₁sinθ)² / R\n' +
        '代入 Q = 90e、M = 234m、R = d / 4，解得：\n' +
        'v₁ = 5eBd / (52m sinθ)',
    },
    {
      id: 'jx14-q3',
      kind: 'formula',
      title: '(3) α 粒子电场偏转相切求场强 E',
      body:
        'α 粒子进入匀强电场，竖直加速度：a = 2eE / (4m) = eE / (2m)\n' +
        '恰与上极板相切（竖直上升距离 d / 2）：\n' +
        '(v₂sinθ)² = 2a(d / 2) = eEd / (2m)\n' +
        '由此得 α 粒子初动能：Ek₂ = ½ × 4m × v₂² = eEd / sin²θ\n' +
        '结合动能比 ½ × 234m × v₁² = (2 / 117) Ek₂，代入 v₁ 消去 sinθ 得：\n' +
        'E = 2025eB²d / (32m)（结果与入射角 θ 无关）',
    },
  ],
};

export function getDefaultNotesForModule(moduleId: string): PhysicsNoteItem[] {
  const list = DEFAULT_MODEL_NOTES[moduleId] ?? [];
  return list.map((item) => ({ ...item }));
}

export function loadNotesForModule(moduleId: string): PhysicsNoteItem[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${moduleId}`);
    if (!raw) return getDefaultNotesForModule(moduleId);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as PhysicsNoteItem[];
  } catch {
    // Ignore storage read failures in restricted environments
  }
  return getDefaultNotesForModule(moduleId);
}

export function saveNotesForModule(
  moduleId: string,
  notes: PhysicsNoteItem[]
): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${moduleId}`, JSON.stringify(notes));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetNotesForModule(moduleId: string): PhysicsNoteItem[] {
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${moduleId}`);
  } catch {
    // Ignore
  }
  return getDefaultNotesForModule(moduleId);
}
