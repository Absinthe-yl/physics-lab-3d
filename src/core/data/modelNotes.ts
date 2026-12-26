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
  'isochronous-circle': [
    {
      id: 'iso-1',
      kind: 'conclusion',
      title: '等时圆核心结论与使用限制',
      body:
        '沿竖直圆内任一光滑弦轨由静止下滑，只要所有弦轨共同交于圆的最高点（或共同交于圆的最低点），下滑时间完全相等：t₁ = t₂ = t₃\n' +
        '易错限制：弦轨的交点必须在竖直圆的最高点或最低点，交于圆周其他位置不等时',
    },
    {
      id: 'iso-2',
      kind: 'formula',
      title: '等时圆与同底斜面时间推导',
      body:
        '等时圆（弦与竖直直径夹角为 θ）：\n' +
        '弦长 L = 2Rcosθ，沿弦加速度 a = gcosθ\n' +
        '由 L = ½at² 得：2Rcosθ = ½(gcosθ)t² ⇒ t = √(4R / g)（与倾角 θ 无关）\n' +
        '同底光滑斜面（底边长 d，倾角为 θ）：\n' +
        '斜面长 L = d / cosθ，加速度 a = gsinθ\n' +
        't = √(4d / (g sin2θ))，当 θ = 45° 时 sin2θ = 1，下滑时间最短 t = √(4d / g)',
    },
    {
      id: 'iso-3',
      kind: 'note',
      title: '同高与同底斜面对比规律',
      body:
        '同高光滑斜面（高度 h 一定）：t = (1 / sinθ) √(2h / g)，倾角 θ 越大，用时越短\n' +
        '同底光滑斜面（底边 d 一定）：θ ∈ (0°, 45°) 时 θ 越大 t 越小；θ ∈ (45°, 90°) 时 θ 越大 t 越大',
    },
  ],
  'hall-effect': [
    {
      id: 'hall-1',
      kind: 'conclusion',
      title: '霍尔电压极性与载流子电性判断',
      body:
        '电流方向 I 和磁场方向 B 不变时，电子导电与正离子导电的偏转方向相同（都偏向同一侧面）\n' +
        '因此上下/前后两表面的电势高低恰好相反：\n' +
        '电子导电（金属/N型半导体）：电子聚集侧电势低\n' +
        '正离子/空穴导电（P型半导体）：正电荷聚集侧电势高',
    },
    {
      id: 'hall-2',
      kind: 'formula',
      title: '霍尔电压稳态平衡推导',
      body:
        '稳态时载流子所受电场力与洛伦兹力平衡：q(U / b) = qvB ⇒ U = Bbv\n' +
        '电流微观表达式：I = nqSv = nq(bd)v ⇒ v = I / (nqbd)\n' +
        '代入得霍尔电压：U = BI / (nqd) = k(BI / d)，其中霍尔系数 k = 1 / (nq)\n' +
        '结论：U 与厚度 d 成反比，与沿电场方向的宽度 b 无关',
    },
    {
      id: 'hall-3',
      kind: 'note',
      title: '反求磁感应强度 B 与易错点',
      body:
        '由 U = BI / (nqd) 可反推 B = nqdU / I，常用于磁强计测磁场\n' +
        '注意公式中分母是垂直于磁场方向的厚度 d，不是两霍尔电极间的宽度 b',
    },
  ],
  'photoelectric-effect': [
    {
      id: 'pe-1',
      kind: 'conclusion',
      title: '光电效应四条核心规律',
      body:
        '① 截止频率：只有入射光频率 ν > ν₀（波长 λ < λ₀）才能发生光电效应，与光强无关\n' +
        '② 瞬时性：发生光电效应几乎不需要时间（< 10⁻⁹ s）\n' +
        '③ 最大初动能：仅随入射光频率 ν 增大而增大，与光强无关\n' +
        '④ 饱和光电流：发生光电效应后，饱和电流 Im 随入射光强度增大而增大',
    },
    {
      id: 'pe-2',
      kind: 'formula',
      title: '爱因斯坦光电效应方程与遏止电压',
      body:
        '光子能量：E = hν = hc / λ\n' +
        '爱因斯坦方程：Ekm = hν - W₀（逸出功 W₀ = hν₀，只由阴极金属材料决定）\n' +
        '遏止电压：eUc = Ekm = hν - W₀ ⇒ Uc = (h / e)ν - W₀ / e',
    },
    {
      id: 'pe-3',
      kind: 'note',
      title: '三类经典图像斜率与截距',
      body:
        'Ekm - ν 图像：斜率为普朗克常量 h，横截距为截止频率 ν₀，纵截距为 -W₀（不同金属直线平行）\n' +
        'Uc - ν 图像：斜率为 h / e，横截距仍为 ν₀\n' +
        'I - U 图像：横轴负半轴交点为 -Uc（频率越高越靠左），正向水平平台为饱和电流 Im（光越强越高）',
    },
  ],
  'newtons-rings': [
    {
      id: 'nr-1',
      kind: 'conclusion',
      title: '牛顿环核心特征：中心暗斑、内疏外密',
      body:
        '① 等厚干涉：由平凸透镜下表面与平板玻璃上表面之间的空气薄膜上下两反射光干涉形成\n' +
        '② 中心暗斑：接触点空气膜厚度 e = 0，因下表面反射存在半波损失，光程差 Δ = λ / 2，中心为暗斑\n' +
        '③ 内疏外密：随半径 r 增大，空气膜厚度按 e = r² / (2R) 加速变厚，条纹间距向外越来越密',
    },
    {
      id: 'nr-2',
      kind: 'formula',
      title: '光程差与暗环半径公式',
      body:
        '空气膜厚度：e(r) = e₀ + r² / (2R)\n' +
        '光程差（含半波损失）：Δ = 2ne(r) + λ / 2\n' +
        '暗环条件 2ne = kλ，得第 k 级暗环半径：rk = √(kRλ / n)\n' +
        '推论：换波长更长的光（λ 增大）或曲率半径更大的透镜（R 增大），圆环均向外扩张变疏',
    },
    {
      id: 'nr-3',
      kind: 'note',
      title: '增透膜与工业检平应用',
      body:
        '增透膜厚度取 d = λ膜 / 4，使膜前后表面反射光相消，减少反射光、增强透射光\n' +
        '压紧或抬高透镜改变气隙 e₀ 时，条纹会从中心涌出或向中心收缩；注入水（n 增大）条纹变密',
    },
  ],
  'molecular-force': [
    {
      id: 'mf-1',
      kind: 'conclusion',
      title: '分子力与分子势能临界位置 r₀',
      body:
        '分子间同时存在引力与斥力，二者都随间距 r 增大而减小，且斥力变化得更快\n' +
        '① r < r₀：F斥 > F引，合力表现为斥力；r 减小则斥力做负功，分子势能 Ep 增大\n' +
        '② r = r₀：F斥 = F引，合力 F = 0，此时分子势能 Ep 达到最小值\n' +
        '③ r > r₀：F引 > F斥，合力表现为引力；r 增大则引力做负功，分子势能 Ep 增大',
    },
    {
      id: 'mf-2',
      kind: 'formula',
      title: '分子力做功与热力学第一定律',
      body:
        '分子力做正功，分子势能 Ep 减小；分子力做负功，分子势能 Ep 增大（W分 = -ΔEp）\n' +
        '内能 = 分子热运动平均动能总和 + 分子势能（温度 T 相同，分子平均动能一定相等）\n' +
        '热力学第一定律：ΔU = W + Q',
    },
    {
      id: 'mf-3',
      kind: 'note',
      title: 'F - r 与 Ep - r 图像易错区分',
      body:
        'F - r 曲线与横轴交点在 r = r₀（合力为 0），引力峰值在 r > r₀ 的某处（约 1.11 r₀）\n' +
        'Ep - r 曲线最低点也在 r = r₀（注意不是 Ep = 0 处！r 趋于无穷大时规定 Ep = 0，故 r₀ 处 Ep 为负值）',
    },
  ],
  'dynamic-equilibrium': [
    {
      id: 'de-1',
      kind: 'conclusion',
      title: '相似三角形法与动态圆法口诀',
      body:
        '① 相似三角形法：适用于「一力恒定（mg），另两力方向都变化，但力三角形始终与几何三角形相似」\n' +
        '沿光滑半球缓慢拉起小球：支持力 N = mg(R / H) 大小始终不变，绳拉力 T = mg(OB / H) 随绳长缩短线性减小\n' +
        '② 动态圆法（拉密定理）：适用于「一力恒定（mg），另两力方向都变化但两力夹角 α 恒定」',
    },
    {
      id: 'de-2',
      kind: 'formula',
      title: '相似比与拉密正弦定理',
      body:
        '相似三角形（半球拉球）：mg / OC = N / CB = T / OB\n' +
        '因 OC = H、CB = R 均为定值，故 N = mg(R / H) 不变，T = mg(L / H) 减小\n' +
        '动态圆（两力夹角 α 恒定，系统转角 φ）：\n' +
        'mg / sinα = F₁ / sinφ = F₂ / sin(α - φ) = 外接圆直径 D\n' +
        '当 α - φ = 90° 时，F₂ 恰为外接圆直径，达到最大值 D = mg / sinα',
    },
    {
      id: 'de-3',
      kind: 'note',
      title: '动态平衡三大题型速判',
      body:
        '一力恒定 + 另一力方向不变 ⇒ 用图解法（矢量三角形平移）\n' +
        '一力恒定 + 两力方向变且夹角恒定 ⇒ 用动态外接圆（弦长最大为直径）\n' +
        '一力恒定 + 两力方向变且无定角 ⇒ 找几何相似三角形',
    },
  ],
  'binary-star': [
    {
      id: 'bs-1',
      kind: 'conclusion',
      title: '双星模型四大共同点与反比规律',
      body:
        '两颗星绕连线上的共同质心 O 做匀速圆周运动：\n' +
        '① 同角速度 ω、同周期 T，且双星连线始终过质心 O\n' +
        '② 万有引力互为作用力与反作用力，向心力大小严格相等：F₁ = F₂\n' +
        '③ 轨道半径、线速度、向心加速度均与质量成反比：r₁ : r₂ = v₁ : v₂ = a₁ : a₂ = m₂ : m₁',
    },
    {
      id: 'bs-2',
      kind: 'formula',
      title: '轨道半径与总质量核心公式',
      body:
        '由 m₁ω²r₁ = m₂ω²r₂ 且 r₁ + r₂ = L 得：\n' +
        'r₁ = m₂L / (m₁ + m₂)，r₂ = m₁L / (m₁ + m₂)\n' +
        '万有引力提供向心力：Gm₁m₂ / L² = m₁ω²r₁ = m₂ω²r₂\n' +
        '消去 r₁、r₂ 得双星总质量公式：m₁ + m₂ = ω²L³ / G = 4π²L³ / (GT²)',
    },
    {
      id: 'bs-3',
      kind: 'note',
      title: '易错点：距离 L 与半径 r 不能混淆',
      body:
        '万有引力分母用的是两星间距 L²，而向心力用的是各自绕质心的轨道半径 r₁ 或 r₂\n' +
        '质量越大的恒星离质心越近、轨道越小、转得越慢（线速度越小）',
    },
  ],
  'simple-pendulum': [
    {
      id: 'sp-1',
      kind: 'conclusion',
      title: '单摆测 g 关键操作与系统误差',
      body:
        '① 摆长定义：有效摆长 L = 摆线长 l + 小球半径 R（悬点到球心）\n' +
        '② 计时位置：必须在摆球经过最低点（平衡位置）时开始计时，此处速度最大、计时误差最小\n' +
        '③ 小角度条件：最大摆角 θ₀ ≤ 5°（或小角近似），单摆才近似做简谐运动',
    },
    {
      id: 'sp-2',
      kind: 'formula',
      title: '周期公式与 T² - l 图像处理',
      body:
        '单摆周期公式：T = 2π√(L / g) ⇒ g = 4π²L / T²\n' +
        '展开为直线方程：T² = (4π² / g)l + (4π² / g)R\n' +
        '图像斜率 k = 4π² / g ⇒ g = 4π² / k',
    },
    {
      id: 'sp-3',
      kind: 'note',
      title: '高频误差分析口诀',
      body:
        '直接用公式算 g 时：漏加小球半径 R ⇒ L 偏小 ⇒ g 偏小；摆线松动拉长 ⇒ 实际 L 变大 T 变大 ⇒ 测得 g 偏小；把 n 次全振动误记为 n + 1 次 ⇒ T 偏小 ⇒ g 偏大\n' +
        '用 T² - l 图像斜率求 g 时：漏加小球半径 R 仅使直线向左平移（横截距为 -R），斜率 k 不变，测出的 g 依然准确！',
    },
  ],
  'dual-charge-field': [
    {
      id: 'dc-1',
      kind: 'conclusion',
      title: '等量异种电荷 (+Q, -Q) 分布规律',
      body:
        '① 连线上：场强方向处处由 +Q 指向 -Q，中点 O 处场强最小（不为 0）；电势从 +Q 到 -Q 单调降低，O 点 φ = 0\n' +
        '② 中垂线上：是一条等势线，处处电势 φ = 0；场强方向均垂直中垂线指向 -Q 侧，O 点场强最大，向两侧单调减小至 0',
    },
    {
      id: 'dc-2',
      kind: 'conclusion',
      title: '等量同种正电荷 (+Q, +Q) 分布规律',
      body:
        '① 连线上：中点 O 处场强 E = 0，两侧场强方向相反（背离近端电荷）；中点 O 处电势最低（但仍大于 0）\n' +
        '② 中垂线上：场强方向背离 O 点向外，O 点场强为 0，向两侧先增大后减小，在 y = ±a / √2 处场强达到最大；电势在 O 点最高，向两侧单调减小至 0',
    },
    {
      id: 'dc-3',
      kind: 'formula',
      title: 'φ - x 与 E - x 图像判读技巧',
      body:
        'φ - x 图像的切线斜率绝对值等于电场强度大小：|k| = |Δφ / Δx| = Ex\n' +
        '斜率 k = 0 处必有 Ex = 0；φ = 0 处场强不一定为 0（如异种电荷中点）\n' +
        'E - x 图像与横轴围成的面积等于两点间的电势差 U',
    },
  ],
  'ac-generator': [
    {
      id: 'ac-1',
      kind: 'conclusion',
      title: '中性面与垂直中性面核心对比',
      body:
        '① 中性面（线圈平面 ⊥ 磁场 B，θ = 0°、180°）：\n' +
        '磁通量 Φ 最大（Φm = BS），磁通量变化率 ΔΦ / Δt = 0，感应电动势 e = 0，电流方向在此处发生改变（每周期换向 2 次）\n' +
        '② 垂直中性面（线圈平面 ∥ 磁场 B，θ = 90°、270°）：\n' +
        '磁通量 Φ = 0，磁通量变化率最大，感应电动势达到峰值 Em = NBSω',
    },
    {
      id: 'ac-2',
      kind: 'formula',
      title: '交变电流瞬时值、峰值与有效值',
      body:
        '从中性面开始计时：\n' +
        '磁通量：Φ = BS cos(ωt)\n' +
        '瞬时电动势：e = NBSω sin(ωt) = Em sin(ωt)\n' +
        '瞬时电流：i = Im sin(ωt)，其中 Im = Em / (R + r)\n' +
        '正弦式交变电流有效值：E = Em / √2，I = Im / √2',
    },
    {
      id: 'ac-3',
      kind: 'note',
      title: '四值应用口诀（瞬、峰、有、平）',
      body:
        '算某时刻受力用瞬时值；耐压/击穿看最大值（峰值 Em）\n' +
        '交流电表读数、电热与电功率用有效值；算通过某截面的电荷量 q = NΔΦ / R 总用平均值',
    },
  ],
  'block-plank': [
    {
      id: 'bp-1',
      kind: 'conclusion',
      title: '水平光滑地面板块临界推力判断',
      body:
        '拉上方木块（质量 m，上方动摩擦因数 μ）：\n' +
        '木板最大加速度 a_c = μmg / M，临界拉力 F_c = (M + m) a_c = μmg (M + m) / M\n' +
        '拉下方木板（质量 M）：\n' +
        '木块最大加速度 a_c = μg，临界拉力 F_c = (M + m) μg',
    },
    {
      id: 'bp-2',
      kind: 'formula',
      title: 'a - F 折线分段解析式',
      body:
        '当 F ≤ F_c 时两者相对静止：a_1 = a_2 = F / (M + m)，斜率为 1 / (M + m)\n' +
        '当 F > F_c 时发生相对滑动：\n' +
        '① 拉上方木块：a_块 = (F - μmg) / m（斜率变陡为 1/m），a_板 = μmg / M（水平直线）\n' +
        '② 拉下方木板：a_块 = μg（水平直线），a_板 = (F - μmg) / M（斜率变陡为 1/M）',
    },
    {
      id: 'bp-3',
      kind: 'note',
      title: '解题防错要点',
      body:
        '若地面也有摩擦（μ_2），先算地面最大静摩擦力 μ_2(M + m)g，拉力未超过它前两者均静止\n' +
        '判断谁先达到最大加速度：始终找“只靠摩擦力提供动力”的那一块（被动块）算临界加速度 a_c',
    },
  ],
  'inclined-conveyor': [
    {
      id: 'ic-1',
      kind: 'conclusion',
      title: '倾斜传送带共速后是否继续加速的判据',
      body:
        '设斜面倾角 θ，动摩擦因数 μ：\n' +
        '① 若 μ ≥ tanθ：共速后静摩擦力足以平衡重力沿斜面分力 mg sinθ，物块随传送带匀速运动\n' +
        '② 若 μ < tanθ：下滑传送带共速后物块继续向下加速，加速度由 g sinθ + μg cosθ 突变为 g sinθ - μg cosθ',
    },
    {
      id: 'ic-2',
      kind: 'formula',
      title: '划痕长度、摩擦生热与电机多做功',
      body:
        '相对位移（单向滑动即划痕）：x_相 = |x_带 - x_物|\n' +
        '摩擦生热：Q = f x_相 = μmg cosθ x_相（仅取决于相对路程 s_相）\n' +
        '电动机多消耗的电能：W_电 = Q + ΔE_k + ΔE_p = f x_带（传送带位移与摩擦力的乘积）',
    },
    {
      id: 'ic-3',
      kind: 'note',
      title: '双向往返滑动划痕与生热区别',
      body:
        '物块逆着传送带初速度滑上，先减速至 0 再反向加速至共速：\n' +
        '算热量 Q 用总相对路程 s_相 = x_相1 + x_相2；算划痕长度看两段相对位移是否重叠（同向叠加，反向取大）',
    },
  ],
  'bullet-block-ramp': [
    {
      id: 'bbr-1',
      kind: 'conclusion',
      title: '子弹打木块（共速）与滑块冲曲面（最高点）共性',
      body:
        '两者均满足水平方向动量守恒：m v_0 = (m + M) v_共\n' +
        '① 子弹嵌入木块：系统损失的动能全部转化为内能 Q = f d_相对 = ½ m M v_0² / (m + M)\n' +
        '② 滑块冲光滑曲面到最高点：两者水平共速 v_共，系统损失的动能全部转化为重力势能 mgh',
    },
    {
      id: 'bbr-2',
      kind: 'formula',
      title: '最高点高度与返回底端速度（弹性碰撞等效）',
      body:
        '光滑曲面最高点：mgh = ½ m v_0² - ½ (m + M) v_共² = ½ m M v_0² / (m + M)\n' +
        '若滑块从曲面滑回水平底端，全程水平动量守恒且机械能守恒，完全等价于一维弹性碰撞：\n' +
        'v_1 = (m - M) v_0 / (m + M)，v_2 = 2m v_0 / (m + M)',
    },
    {
      id: 'bbr-3',
      kind: 'note',
      title: '审题高频易错点',
      body:
        '子弹打穿木块（未共速）时，v_弹 > v_木，相对位移恰好等于木块厚度 L，生热 Q = f L\n' +
        '滑块冲上光滑曲面最高点时速度不为 0，而是与斜面体具有共同水平速度 v_共',
    },
  ],
  'single-rod-rail': [
    {
      id: 'srr-1',
      kind: 'conclusion',
      title: '单棒接电阻 vs 单棒接电容核心对比',
      body:
        '① 单棒接电阻 R（有初速度 v_0）：做加速度减小的减速运动直至静止，动量定理得总位移 x = m v_0 R / (B² L²)\n' +
        '② 单棒接电容 C（恒力 F 拉动）：充电电流 I = C ΔU / Δt = C B L a，安培力 F_安 = B² L² C a，导体棒做匀加速直线运动！',
    },
    {
      id: 'srr-2',
      kind: 'formula',
      title: '三大经典方程速记',
      body:
        '接电阻 R（恒力 F 拉）：稳态匀速 v_m = F R / (B² L²)\n' +
        '接电容 C（恒力 F 拉）：恒定加速度 a = F / (m + C B² L²)，等效增加惯性质量 Δm = C B² L²\n' +
        '接带电电容 C_0（无外力放电）：稳定时 U_C = B L v_m，动量定理 B L C (U_0 - B L v_m) = m v_m，得 v_m = B L C U_0 / (m + C B² L²)',
    },
    {
      id: 'srr-3',
      kind: 'note',
      title: '单棒问题能量与电荷量',
      body:
        '任何含纯电阻回路中，通过截面电荷量 q = ΔΦ / R = B L x / R\n' +
        '纯电容无电阻回路中不产生焦耳热，外力做功转化为棒的动能与电容电场能 ½ C U² 之和',
    },
  ],
  'self-induction-bulb': [
    {
      id: 'sib-1',
      kind: 'conclusion',
      title: '断电自感小灯泡是否“闪亮一下”的充要条件',
      body:
        '开关断开瞬间，电感线圈 L 维持原电流 I_L 不突变，与并联支路小灯泡构成闭合回路：\n' +
        '① 若断开前 I_L > I_灯（即 R_L < R_灯）：灯泡电流先突增到 I_L 再衰减，出现“先闪亮后熄灭”\n' +
        '② 若断开前 I_L ≤ I_灯（即 R_L ≥ R_灯）：灯泡不会闪亮，而是逐渐熄灭（电流方向反向！）',
    },
    {
      id: 'sib-2',
      kind: 'formula',
      title: '自感电动势与指数衰减规律',
      body:
        '自感电动势：E_自 = L |ΔI / Δt|（总是阻碍原电流的变化，增反减同）\n' +
        '断电后闭合回路总电阻 R_总 = R_L + R_灯，时间常数 τ = L / R_总\n' +
        '回路电流按指数衰减：i(t) = I_L0 exp(-t / τ)',
    },
    {
      id: 'sib-3',
      kind: 'note',
      title: '通电自感与断电电流方向提醒',
      body:
        '通电瞬间电感支路电流从 0 缓慢增大，与电感串联的灯泡逐渐变亮；并联的纯电阻支路灯泡立即亮\n' +
        '断电瞬间通过并联灯泡的电流方向与断开前相反，画 i - t 图像时纵坐标会跳到负半轴！',
    },
  ],
  'linked-rod-projectile': [
    {
      id: 'lrp-1',
      kind: 'conclusion',
      title: '关联速度唯一铁律：沿绳/沿杆分速度相等',
      body:
        '墙角轻杆两端滑块 A（沿竖直墙下滑 v_1）、B（沿水平地滑行 v_2）：\n' +
        '分解的是“合速度（实际运动方向）”，投影到沿杆与垂直杆方向：\n' +
        'v_1 cosθ = v_2 sinθ  ⇒  v_1 = v_2 tanθ（θ 为杆与竖直墙的夹角）',
    },
    {
      id: 'lrp-2',
      kind: 'formula',
      title: '斜面平抛四大推论（倾角 θ）',
      body:
        '平抛落回同一斜面，位移偏转角恒等于 θ：tanθ = y / x = (½ g t²) / (v_0 t) = g t / (2 v_0)\n' +
        '① 运动时间：t = 2 v_0 tanθ / g（与 v_0 成正比）\n' +
        '② 落点距离：x = 2 v_0² tanθ / g（与 v_0² 成正比）\n' +
        '③ 速度偏转角 α 恒定：tanα = v_y / v_0 = 2 tanθ（与初速度 v_0 无关！）',
    },
    {
      id: 'lrp-3',
      kind: 'note',
      title: '平抛中点推论',
      body:
        '平抛任意时刻速度的反向延长线，必过该段水平位移的中点（x / 2, 0）\n' +
        '由该推论可直接秒证 tanα = 2 tanθ，无需展开复杂代数',
    },
  ],
  'optical-diffraction': [
    {
      id: 'od-1',
      kind: 'conclusion',
      title: '光的明显衍射条件与条纹特征',
      body:
        '发生明显衍射的条件：障碍物或孔/缝的尺寸 d 与波长 λ 相当，或比波长更小\n' +
        '单缝衍射条纹：中央亮纹最宽最亮，两侧亮纹不等间距且亮度迅速减弱（区别于双缝干涉的等间距亮纹）',
    },
    {
      id: 'od-2',
      kind: 'formula',
      title: '单缝中央亮纹宽度与圆孔爱里斑',
      body:
        '单缝衍射暗纹位置：d sinθ = k λ（k = ±1, ±2, ...），中央亮纹半宽 Δx = L λ / d，全宽 Δx_0 = 2 L λ / d\n' +
        '圆孔衍射第一暗环半径（爱里斑）：r_1 = 1.22 L λ / d\n' +
        '规律：缝/孔越窄（d 越小）或波长 λ 越长（红光 > 紫光），衍射条纹越宽！',
    },
    {
      id: 'od-3',
      kind: 'note',
      title: '泊松亮斑历史意义',
      body:
        '用单色光照射不透明小圆盘，在圆盘几何影子的正中心出现一个小亮斑（泊松亮斑）\n' +
        '它是光绕过圆盘边缘发生衍射并相长干涉的结果，有力证明了光的波动性',
    },
  ],
  'decay-cloud-chamber': [
    {
      id: 'dcc-1',
      kind: 'conclusion',
      title: '静止核衰变磁场双圆：α 外切，β 内切',
      body:
        '静止母核衰变，两子核动量等大反向（p_1 = p_2），在匀强磁场中均做匀速圆周运动：\n' +
        '① α 衰变（放出带正电 ⁴₂He）：两子核均带正电，左手定则得洛伦兹力反向，轨迹为外切圆\n' +
        '② β 衰变（放出带负电 ⁰₋₁e）：两子核电性相反，洛伦兹力同向，轨迹为内切圆',
    },
    {
      id: 'dcc-2',
      kind: 'formula',
      title: '双圆半径比与动能分配规律',
      body:
        '由 R = m v / (|q| B) = p / (|q| B)，因 p_1 = p_2，半径与电荷量绝对值成反比：\n' +
        'R_轻 / R_重 = |q_重 / q_轻|（大圆一定是轻粒子 α 或 β，小圆一定是反冲重核！）\n' +
        '动能分配与质量成反比：E_k1 / E_k2 = m_2 / m_1（轻粒子带走绝大部分衰变能）',
    },
    {
      id: 'dcc-3',
      kind: 'note',
      title: 'γ 射线与核反应方程配平',
      body:
        'γ 光子不带电，在磁场中沿直线穿行不偏转；衰变方程配平遵循质量数守恒与电荷数守恒\n' +
        '切记电荷量要代入衰变后的新核电荷数（如 ²³⁸₉₂U → ²³⁴₉₀Th + ⁴₂He 半径比为 90 : 2 = 45 : 1）',
    },
  ],
  'brick-clamping': [
    {
      id: 'bc-1',
      kind: 'conclusion',
      title: '夹砖块模型对称口诀（奇偶区分）',
      body:
        '两竖直夹板用压力 F 夹住 N 块相同砖块（每块重 mg），由整体法与对称性：\n' +
        '① 两侧夹板对最外层砖的静摩擦力最大：f_0 = f_N = N mg / 2\n' +
        '② 若 N 为偶数：最中间接触面摩擦力 f_中 = 0\n' +
        '③ 若 N 为奇数：最中间那块砖左右两侧各受向上的摩擦力 mg / 2',
    },
    {
      id: 'bc-2',
      kind: 'formula',
      title: '任意接触面摩擦力通式与最小夹紧力',
      body:
        '第 k 个接触面（第 k 块与第 k + 1 块之间，0 ≤ k ≤ N）静摩擦力大小：\n' +
        'f_k = |N / 2 - k| mg\n' +
        '不下滑的最小压力由最大摩擦面（通常是夹板与第 1 块砖之间，因数 μ_1）决定：\n' +
        'μ_1 F ≥ N mg / 2 ⇒ F_min1 = N mg / (2 μ_1)；若砖间因数 μ_2 很小，还需检验砖间面 μ_2 F ≥ (N/2 - 1) mg',
    },
    {
      id: 'bc-3',
      kind: 'note',
      title: '整体法 + 隔离法秒解步骤',
      body:
        '第一步：对全部 N 块砖用整体法，立刻得左右夹板各分担 N mg / 2\n' +
        '第二步：把前 k 块砖看成一个整体，竖直平衡即得第 k 面对第 k 块的静摩擦力',
    },
  ],
  'locomotive-startup': [
    {
      id: 'ls-1',
      kind: 'conclusion',
      title: '机车两种启动方式本质对比',
      body:
        '① 恒定功率启动（P = P_额）：速度 v 增大 → 牵引力 F = P_额 / v 减小 → 加速度 a = (F - f) / m 减小，做加速度减小的加速运动，最终匀速 v_m = P_额 / f\n' +
        '② 恒定加速度启动（a = a_0）：先匀加速至实际功率达到 P_额（此时速度 v_1 < v_m），随后保持 P_额 做变加速运动直至 v_m = P_额 / f',
    },
    {
      id: 'ls-2',
      kind: 'formula',
      title: '恒定加速度启动关键节点公式',
      body:
        '第一阶段（匀加速）：牵引力 F = f + m a_0\n' +
        '匀加速末速度：v_1 = P_额 / (f + m a_0)，匀加速时间 t_1 = v_1 / a_0，位移 x_1 = ½ a_0 t_1²\n' +
        '最终最大速度：v_m = P_额 / f（两种启动方式最大速度完全相同！）\n' +
        '变加速阶段求位移/时间必须用动能定理：P_额 t_2 - f x_2 = ½ m v_m² - ½ m v_1²',
    },
    {
      id: 'ls-3',
      kind: 'note',
      title: '图像与易错陷阱',
      body:
        '恒定加速度启动中，功率达到额定功率 P_额 的时刻 t_1 并不是速度最大的时刻！\n' +
        '在 v - t 图像中，第一阶段是过原点的斜直线，第二阶段是斜率逐渐趋近于 0 的上凸曲线',
    },
  ],
  'sliding-chain': [
    {
      id: 'sc-1',
      kind: 'conclusion',
      title: '链条/绳索滑离斜面：重心位移法',
      body:
        '光滑斜面与竖直面交界处放置质量均匀链条，下滑过程支持力不做功，机械能守恒：\n' +
        '不用算变加速度，直接求整体重心下降高度 Δh_C，由 ½ m v² = m g Δh_C 一步出速度！',
    },
    {
      id: 'sc-2',
      kind: 'formula',
      title: '两种等价求法与经典 30° 结论',
      body:
        '设链长 L，初始悬垂段长 l_0，斜面倾角 θ：\n' +
        '① 整体重心法：Δh_C = L / 2 - [l_0² + (L - l_0)² sinθ] / (2 L)\n' +
        '② 分段等效法（保留原悬垂段 l_0 不动，把斜面上 (L - l_0) 段平移到悬垂段下端）：\n' +
        'ΔE_p = [(L - l_0) / L] m g [(l_0 + L) / 2 - (L - l_0) sinθ / 2]\n' +
        '特例（l_0 = L / 2，θ = 30°）：Δh_C = 5 L / 16，完全滑离时 v = √(5 g L / 8)',
    },
    {
      id: 'sc-3',
      kind: 'note',
      title: '临界平衡比例提醒',
      body:
        '当初始悬垂比例 l_0 / L = sinθ / (1 + sinθ) 时，两侧沿链条方向重力分力刚好平衡\n' +
        '大于该临界值时链条向竖直侧加速滑离，小于该值时则沿斜面滑回',
    },
  ],
  'fluid-impulse': [
    {
      id: 'fi-1',
      kind: 'conclusion',
      title: '流体微元动量定理与“质量流量守恒”',
      body:
        '喷泉竖直水柱冲击托板时，水柱上升变慢、横截面积变粗，但单位时间撞击托板的水的质量流量仍由喷口决定：\n' +
        'Δm / Δt = ρ S v_0（切忌错写成 ρ S v_1！）\n' +
        '风车发电功率与风速立方成正比：P ∝ v³，风速翻倍时风能功率变为 8 倍！',
    },
    {
      id: 'fi-2',
      kind: 'formula',
      title: '喷泉托板平衡高度与风车发电功率',
      body:
        '① 喷泉托板（喷口速 v_0，截面积 S，高 h 处水速 v_1 = √(v_0² - 2gh)）：\n' +
        '平溅非弹性（v_y 归零）：F_冲 = ρ S v_0 v_1 = M g\n' +
        '竖直弹性反弹（v_y 反向）：F_冲 = 2 ρ S v_0 v_1 = M g\n' +
        '② 风车流体模型（叶片半径 R，空气密度 ρ，效率 η）：\n' +
        'P_风 = ½ ρ π R² v³，输出电功率 P_电 = ½ η ρ π R² v³',
    },
    {
      id: 'fi-3',
      kind: 'note',
      title: '微元法三步模板',
      body:
        '第一步：取 Δt 时间内流过截面的流体柱，质量 Δm = ρ S v Δt\n' +
        '第二步：对微元列动量定理 F Δt = Δm (v_末 - v_初)（注意反弹时速度变化量为 2v）\n' +
        '第三步：由牛顿第三定律得流体对物体的冲击力大小等于 F',
    },
  ],
  'circuit-measurement': [
    {
      id: 'cm-1',
      kind: 'conclusion',
      title: '伏安法测电阻：“大内偏大，小外偏小”',
      body:
        '① 电流表内接法：误差源于电流表分压，R_测 = R_x + R_A > R_真（偏大），适用于大电阻 R_x > √(R_A R_V)\n' +
        '② 电流表外接法：误差源于电压表分流，R_测 = R_x R_V / (R_x + R_V) < R_真（偏小），适用于小电阻 R_x < √(R_A R_V)',
    },
    {
      id: 'cm-2',
      kind: 'formula',
      title: '测电源电动势与内阻误差对比',
      body:
        '① 相对电源外接（电压表并电源两端，常规接法）：\n' +
        'E_测 = [R_V / (R_V + r)] E < E_真（偏小），r_测 = R_V r / (R_V + r) < r_真（偏小），短接点 I_短 不变\n' +
        '② 相对电源内接（电流表串电源内侧）：\n' +
        'E_测 = E_真（无系统误差），r_测 = r + R_A > r_真（偏大），纵截距 E 不变',
    },
    {
      id: 'cm-3',
      kind: 'note',
      title: '等效电源法秒记测 E 和 r 误差',
      body:
        '把与电源直接并联的电压表并入电源，等效电动势与等效内阻同时变小（外接双小）\n' +
        '把与电源直接串联的电流表并入电源，等效电动势不变、等效内阻增大 R_A（内接 E 准 r 大）',
    },
  ],
  'caliper-micrometer': [
    {
      id: 'cal-1',
      kind: 'conclusion',
      title: '两大精密量具核心读数铁律',
      body:
        '① 游标卡尺不估读：10 分度精确到 0.1 mm（小数点后 1 位），20 分度精确到 0.05 mm（末位为 0 或 5），50 分度精确到 0.02 mm（末位为偶数）\n' +
        '② 螺旋测微器必须估读：精确度 0.01 mm，必须估读到下一位 0.001 mm（以 mm 为单位永远保留 3 位小数！）',
    },
    {
      id: 'cal-2',
      kind: 'formula',
      title: '读数公式与半毫米刻度线排查',
      body:
        '游标卡尺：读数 = 主尺整毫米数（游标 0 线左侧） + 对齐格数 k × 精确度\n' +
        '螺旋测微器：读数 = 固定刻度（看 0.5 mm 半毫米线是否露出！） + 可动刻度（含 1 位估读） × 0.01 mm',
    },
    {
      id: 'cal-3',
      kind: 'note',
      title: '高考实验扣分重灾区',
      body:
        '读游标卡尺时切忌把游标尺左边缘当成 0 刻度线；注意主尺单位常为 cm 需换算成 mm\n' +
        '读螺旋测微器时，若可动刻度接近 0 或 48–49 格，务必仔细核对固定刻度半毫米线是否刚好露出，避免多算或少算 0.5 mm',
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
