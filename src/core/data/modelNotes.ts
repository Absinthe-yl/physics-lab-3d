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

const STORAGE_PREFIX = 'physics-lab-notes-v4:';

/**
 * 精炼高中物理课堂笔记（纯自然课本写法，零下划线、零 Markdown 符号）
 */
export const DEFAULT_MODEL_NOTES: Record<string, PhysicsNoteItem[]> = {
  'unequal-double-rod': [
    {
      id: 'udr-1',
      kind: 'conclusion',
      title: '安培力不等，总动量不守恒',
      body:
        '轨宽 L₁ ≠ L₂，两杆电流相同但安培力不同：F₁ = BIL₁，F₂ = BIL₂\n' +
        '合外力不为 0，不能直接列 m₁v₀ = m₁v₁ + m₂v₂',
    },
    {
      id: 'udr-2',
      kind: 'formula',
      title: '稳态速度比与动量定理',
      body:
        '稳定时无电流：BL₁v₁ = BL₂v₂ ⇒ v₁ : v₂ = L₂ : L₁\n' +
        '两杆动量定理消去 BIΔt：m₁L₂v₁ + m₂L₁v₂ = m₁L₂v₀',
    },
    {
      id: 'udr-3',
      kind: 'note',
      title: '电荷量、焦耳热与恒力拉动',
      body:
        '电荷量 q = ΔΦ / R总 = m₂v₂ / (BL₂)，热量按电阻正比分配\n' +
        '恒力拉动稳态时电流恒定：BL₁a₁ = BL₂a₂ ⇒ a₁ : a₂ = L₂ : L₁',
    },
  ],
  'drying-rack': [
    {
      id: 'dr-1',
      kind: 'conclusion',
      title: '晾衣杆活结两条铁律',
      body:
        '① 杆距 d 不变，上下移绳端：夹角 θ 不变，拉力 T 不变\n' +
        '② 杆距 d 减小：夹角 θ 减小，拉力 T = mg / (2cosθ) 减小',
    },
    {
      id: 'dr-2',
      kind: 'formula',
      title: '几何约束与受力平衡',
      body:
        '活结两侧绳张力相等，与竖直夹角相等：sinθ = d / L\n' +
        '竖直平衡：2T cosθ = mg ⇒ T = mg / (2cosθ)',
    },
    {
      id: 'dr-3',
      kind: 'note',
      title: '活结与死结区别',
      body:
        '衣架挂钩可自由滑动属活结，绳长 L 定值，挂点轨迹为椭圆\n' +
        '打死结固定一点时，两侧绳张力一般不相等',
    },
  ],
  'lever-balance': [
    {
      id: 'lb-1',
      kind: 'conclusion',
      title: '杠杆平衡条件',
      body:
        '水平静止或匀速转动时，顺时针力矩等于逆时针力矩\n' +
        '多个砝码分别求力矩再代数相加',
    },
    {
      id: 'lb-2',
      kind: 'formula',
      title: '力矩平衡方程',
      body: 'F₁L₁ = F₂L₂（水平平衡时力臂 L 直接在标尺读出）',
    },
    {
      id: 'lb-3',
      kind: 'note',
      title: '调平与力臂提醒',
      body:
        '实验前调节平衡螺母使杠杆水平，可消除自重影响并直接读力臂',
    },
  ],
  '2026-jiangxi-spring-conveyor': [
    {
      id: 'jx15-1',
      kind: 'conclusion',
      title: '三问核心答案速记',
      body:
        '① 刚滑上传送带速度 v₀ = 6 m/s\n' +
        '② 弹簧原长处最大动能 Ekm = 10.125 J\n' +
        '③ 第一次滑回斜槽最远距 B 点 1.1 m',
    },
    {
      id: 'jx15-2',
      kind: 'formula',
      title: '弹射与传送带共速',
      body:
        '弹射：Ep = ½mv₀² + μ₁mgx₀，得 v₀ = 6 m/s\n' +
        '滑上传送带（v带 = 3 m/s）先向右减速至 0，再向左加速至共速 3 m/s 返回',
    },
    {
      id: 'jx15-3',
      kind: 'note',
      title: '最大动能与滑回最远点',
      body:
        '弹簧弹力等于摩擦力处（kx = μ₁mg）合力为 0，动能最大\n' +
        '从 B 以 3 m/s 滑回粗糙槽，全程用动能定理即可求最远距离',
    },
  ],
  '2026-jiangxi-decay-field': [
    {
      id: 'jx14-1',
      kind: 'conclusion',
      title: '衰变与双场相切核心结论',
      body:
        '衰变方程：²³⁸₉₂U → ²³⁴₉₀Th + ⁴₂He\n' +
        '反冲核 Th 在圆筒磁场内做螺旋线，α 粒子在电容器内做斜抛',
    },
    {
      id: 'jx14-2',
      kind: 'formula',
      title: '恰好相切临界条件',
      body:
        '动量守恒：m₁v₁ = m₂v₂\n' +
        '磁场圆筒相切：2R = d / 2（R = m₁v₁ sinθ / q₁B）\n' +
        '极板相切：ymax = (v₂ sinθ)² / (2a) = d / 2',
    },
    {
      id: 'jx14-3',
      kind: 'note',
      title: '易错点提醒',
      body:
        '圆筒内速度需分解为沿轴匀速与垂直轴圆周两分量\n' +
        '电荷量必须代入衰变后新核的电荷数（90e 与 2e）',
    },
  ],
  'isochronous-circle': [
    {
      id: 'iso-1',
      kind: 'conclusion',
      title: '等时圆核心结论',
      body:
        '从竖直圆最高点沿任意光滑弦静止滑下，或沿各弦滑到最低点\n' +
        '下滑时间全部相等，且与弦的倾角无关！',
    },
    {
      id: 'iso-2',
      kind: 'formula',
      title: '等时公式推导',
      body:
        '弦长 L = 2R cosθ，加速度 a = g cosθ\n' +
        '由 L = ½at² 得 t = √(4R / g) = 2√(R / g)',
    },
    {
      id: 'iso-3',
      kind: 'note',
      title: '比时间秒杀技巧',
      body:
        '过公共起点或终点作辅助圆：圆内斜面用时更短，圆外用时更长',
    },
  ],
  'hall-effect': [
    {
      id: 'he-1',
      kind: 'conclusion',
      title: '正负电荷偏转方向相同，电势相反',
      body:
        '左手定则判断：同向电流下，正电荷与自由电子受洛伦兹力同侧偏转\n' +
        '电子聚集侧电势低，正载流子聚集侧电势高，可借此判断载流子电性',
    },
    {
      id: 'he-2',
      kind: 'formula',
      title: '霍尔电压公式',
      body:
        '平衡条件：q U / b = q v B，结合 I = n q v b d\n' +
        '霍尔电压 U = B I / (n q d)（与宽度 b 无关，与厚度 d 成反比）',
    },
    {
      id: 'he-3',
      kind: 'note',
      title: '审题防错',
      body:
        '金属导体载流子为自由电子（负电），P 型半导体为正空穴，N 型为电子',
    },
  ],
  'photoelectric-effect': [
    {
      id: 'pe-1',
      kind: 'conclusion',
      title: '光电效应四条核心规律',
      body:
        '① 只有入射光频率 ν ≥ ν₀ 才能发生光电效应\n' +
        '② 最大初动能只与频率 ν 有关，与光强无关\n' +
        '③ 饱和光电流与光强成正比，遏止电压只随频率增大',
    },
    {
      id: 'pe-2',
      kind: 'formula',
      title: '爱因斯坦光电效应方程',
      body:
        'Ek = hν - W₀ = eUc\n' +
        'Uc - ν 图像斜率恒为 h / e，横截距为截止频率 ν₀',
    },
    {
      id: 'pe-3',
      kind: 'note',
      title: '伏安特性曲线看图',
      body:
        '反向电压增至 -Uc 时光电流减为 0；正向电压增至饱和后电流不再增大',
    },
  ],
  'newtons-rings': [
    {
      id: 'nr-1',
      kind: 'conclusion',
      title: '牛顿环条纹特点：内疏外密',
      body:
        '平凸透镜与平板间空气膜由内向外变厚得越来越快\n' +
        '条纹为同心圆环，中央是暗斑（半波损失），越往外越密集',
    },
    {
      id: 'nr-2',
      kind: 'formula',
      title: '暗环半径与压紧变化',
      body:
        '暗环半径 rk = √(k R λ)（与曲率半径 R、波长 λ 有关）\n' +
        '向下压紧透镜或改用红光（λ 变大），条纹向外扩张变疏',
    },
    {
      id: 'nr-3',
      kind: 'note',
      title: '薄膜干涉光路来源',
      body:
        '相干光来自空气膜上下两表面的反射光，不是透镜上表面的反射光',
    },
  ],
  'molecular-force': [
    {
      id: 'mf-1',
      kind: 'conclusion',
      title: '分子力与分子势能随间距变化',
      body:
        'r = r₀ 时：分子力 F = 0，分子势能 Ep 最小\n' +
        'r < r₀ 表现为斥力；r > r₀ 表现为引力（先增后减）',
    },
    {
      id: 'mf-2',
      kind: 'formula',
      title: '做功与分子势能关系',
      body:
        '分子力做正功，Ep 减小；克服分子力做功，Ep 增大\n' +
        '无论压缩还是拉伸，偏离 r₀ 时 Ep 都增大',
    },
    {
      id: 'mf-3',
      kind: 'note',
      title: '图像辨析',
      body:
        'F - r 曲线过 (r₀, 0) 且 r > r₀ 有极小值；Ep - r 曲线在 r = r₀ 处取最低点',
    },
  ],
  'dynamic-equilibrium': [
    {
      id: 'de-1',
      kind: 'conclusion',
      title: '三力动态平衡三法口诀',
      body:
        '① 矢量三角形：一力恒定、一力方向不变\n' +
        '② 相似三角形：力三角形与几何结构相似\n' +
        '③ 辅助圆法：一力恒定、另两力夹角不变',
    },
    {
      id: 'de-2',
      kind: 'formula',
      title: '正弦定理与垂直极值',
      body:
        'F₁ / sinα = F₂ / sinβ = mg / sinγ\n' +
        '变方向力与定方向力垂直时，该变方向力取得最小值',
    },
    {
      id: 'de-3',
      kind: 'note',
      title: '辅助圆秒判变化趋势',
      body:
        '外接圆中弦长对应力的大小，弦过直径时该力达到最大值',
    },
  ],
  'binary-star': [
    {
      id: 'bs-1',
      kind: 'conclusion',
      title: '双星系统四同三反',
      body:
        '四同：周期 T、角速度 ω、向心力 F、绕行中心 O 均相同\n' +
        '三反：轨道半径 r、线速度 v、向心加速度 a 均与质量成反比',
    },
    {
      id: 'bs-2',
      kind: 'formula',
      title: '双星核心方程',
      body:
        'r₁ + r₂ = L，m₁r₁ = m₂r₂\n' +
        'G m₁ m₂ / L² = m₁ ω² r₁ ⇒ ω² = G(m₁ + m₂) / L³',
    },
    {
      id: 'bs-3',
      kind: 'note',
      title: '审题防错',
      body:
        '万有引力分母是两星间距 L²，向心力半径是各自到质心的 r₁ 或 r₂',
    },
  ],
  'simple-pendulum': [
    {
      id: 'sp-1',
      kind: 'conclusion',
      title: '单摆周期与振幅、质量无关',
      body:
        '小摆角（θ ≤ 5°）下做简谐运动，周期只与摆长 L 和重力加速度 g 有关\n' +
        '最低点速度最大、回复力为 0，但合外力不为 0（提供向心力）',
    },
    {
      id: 'sp-2',
      kind: 'formula',
      title: '周期公式与测 g',
      body:
        'T = 2π√(L / g) ⇒ g = 4π²L / T²\n' +
        '摆长 L = 摆线长 + 摆球半径',
    },
    {
      id: 'sp-3',
      kind: 'note',
      title: '实验计时要点',
      body:
        '必须从平衡位置（最低点）开始计时，测 30 到 50 次全振动求平均周期',
    },
  ],
  'dual-charge-field': [
    {
      id: 'dcf-1',
      kind: 'conclusion',
      title: '等量同种与等量异种对比',
      body:
        '等量异种：连线中点场强最小（不为 0），中垂线为等势面（φ = 0）\n' +
        '等量同种：连线中点场强为 0，中垂线上场强从 0 先增后减',
    },
    {
      id: 'dcf-2',
      kind: 'formula',
      title: '点电荷场强与电势',
      body: 'E = kQ / r²（矢量叠加），φ = kQ / r（标量直接代数相加）',
    },
    {
      id: 'dcf-3',
      kind: 'note',
      title: '沿电场线方向电势降低',
      body:
        '场强为 0 处电势不一定为 0；电势为 0 处场强不一定为 0',
    },
  ],
  'ac-generator': [
    {
      id: 'ac-1',
      kind: 'conclusion',
      title: '中性面与垂直中性面',
      body:
        '中性面（线圈 ⊥ B）：Φ 最大，e = 0，电流换向（每周期 2 次）\n' +
        '垂直中性面（线圈 ∥ B）：Φ = 0，e 达峰值 Em = NBSω',
    },
    {
      id: 'ac-2',
      kind: 'formula',
      title: '瞬时值与有效值',
      body:
        '从中性面计时：e = Em sin(ωt)，i = Im sin(ωt)\n' +
        '正弦交流电有效值：E = Em / √2，I = Im / √2',
    },
    {
      id: 'ac-3',
      kind: 'note',
      title: '四值用法口诀',
      body:
        '算受力用瞬时值，耐压看最大值\n' +
        '电表读数与电热用有效值，算电荷量 q = NΔΦ / R总 用平均值',
    },
  ],
  'block-plank': [
    {
      id: 'bp-1',
      kind: 'conclusion',
      title: '板块临界拉力速判法',
      body:
        '找“只靠摩擦力加速”的被动块算最大加速度 ac：\n' +
        '拉下板（光滑地）：木块 ac = μ₁g，临界力 F₂ = (M + m)μ₁g\n' +
        '拉上块（光滑地）：木板 ac = μ₁mg / M，临界力 F₂ = (M + m)μ₁mg / M',
    },
    {
      id: 'bp-2',
      kind: 'formula',
      title: 'a - F 折线两段规律',
      body:
        'F ≤ F₂：共速一起加速，aA = aB = F / (M + m)\n' +
        'F > F₂：发生相对滑动，被动块加速度水平封顶，主动块斜率变陡',
    },
    {
      id: 'bp-3',
      kind: 'note',
      title: '地面有摩擦（μ₂ ≠ 0）',
      body:
        '先过启动门槛 F₁ = μ₂(M + m)g，再过滑离拐点 F₂ = (μ₁ + μ₂)(M + m)g',
    },
  ],
  'inclined-conveyor': [
    {
      id: 'ic-1',
      kind: 'conclusion',
      title: '共速后是否继续加速',
      body:
        'μ ≥ tanθ：共速后随传送带匀速运动\n' +
        'μ < tanθ：下滑共速后继续加速，a 从 g sinθ + μg cosθ 变为 g sinθ - μg cosθ',
    },
    {
      id: 'ic-2',
      kind: 'formula',
      title: '划痕、生热与电机多做功',
      body:
        '相对位移 x相 = |x带 - x物|，摩擦生热 Q = f s相\n' +
        '电机多耗电能 W电 = Q + ΔEk + ΔEp = f x带',
    },
    {
      id: 'ic-3',
      kind: 'note',
      title: '往返滑动划痕易错点',
      body:
        '算热量用总相对路程 s相；算划痕看两段相对位移是否重叠（重叠取较大值）',
    },
  ],
  'bullet-block-ramp': [
    {
      id: 'bbr-1',
      kind: 'conclusion',
      title: '嵌入共速 vs 冲曲面最高点',
      body:
        '水平动量守恒：mv₀ = (m + M)v共\n' +
        '子弹嵌入木块：损失动能全变内能 Q = fd相对\n' +
        '滑块冲光滑曲面到最高点：两者水平共速，损失动能全变 mgh',
    },
    {
      id: 'bbr-2',
      kind: 'formula',
      title: '最高点高度与返回底端',
      body:
        '最高点：mgh = ½ mMv₀² / (m + M)\n' +
        '滑回光滑底端等价一维弹性碰撞：v₁ = (m - M)v₀ / (m + M)',
    },
    {
      id: 'bbr-3',
      kind: 'note',
      title: '审题提醒',
      body:
        '打穿木块时未共速，生热 Q = fL；曲面最高点滑块速度不为 0 而是 v共',
    },
  ],
  'single-rod-rail': [
    {
      id: 'srr-1',
      kind: 'conclusion',
      title: '单棒接电阻 vs 接电容',
      body:
        '接电阻 R（初速 v₀）：做减速运动停稳，总位移 x = mv₀R / (B²L²)\n' +
        '接电容 C（恒力 F 拉）：电流 I = CBLa 恒定，做匀加速直线运动！',
    },
    {
      id: 'srr-2',
      kind: 'formula',
      title: '三大核心公式',
      body:
        '接电阻恒力拉稳态：vm = FR / (B²L²)\n' +
        '接电容恒力拉：a = F / (m + CB²L²)\n' +
        '带电电容放电稳态：vm = BLCU₀ / (m + CB²L²)',
    },
    {
      id: 'srr-3',
      kind: 'note',
      title: '电荷量与能量',
      body:
        '纯电阻回路 q = ΔΦ / R = BLx / R；纯电容无电阻回路不产焦耳热',
    },
  ],
  'self-induction-bulb': [
    {
      id: 'sib-1',
      kind: 'conclusion',
      title: '断电自感“闪亮”充要条件',
      body:
        '断开前若 IL > I灯（即 RL < R灯）：灯泡先闪亮一下再熄灭\n' +
        '若 IL ≤ I灯（即 RL ≥ R灯）：不闪亮，直接逐渐熄灭',
    },
    {
      id: 'sib-2',
      kind: 'formula',
      title: '自感电动势与衰减规律',
      body:
        'EL = L |ΔI / Δt|（增反减同，阻碍原电流变化）\n' +
        '断电后电流从原 IL 指数衰减，时间常数 τ = L / (RL + R灯)',
    },
    {
      id: 'sib-3',
      kind: 'note',
      title: '电流方向反向提醒',
      body:
        '断电瞬间通过并联灯泡的电流方向反转，i - t 图像跳到负半轴！',
    },
  ],
  'linked-rod-projectile': [
    {
      id: 'lrp-1',
      kind: 'conclusion',
      title: '关联速度铁律：沿杆分速度相等',
      body:
        '分解实际合速度，投影到沿杆方向必相等：\n' +
        'v₁ cosθ = v₂ sinθ ⇒ v₁ = v₂ tanθ（θ 为杆与竖直墙夹角）',
    },
    {
      id: 'lrp-2',
      kind: 'formula',
      title: '斜面平抛三大推论',
      body:
        '运动时间 t = 2v₀ tanθ / g（正比于 v₀）\n' +
        '落点水平位移 x = 2v₀² tanθ / g（正比于 v₀²）\n' +
        '速度偏角 α 恒定：tanα = 2 tanθ（与 v₀ 无关！）',
    },
    {
      id: 'lrp-3',
      kind: 'note',
      title: '中点推论秒证',
      body:
        '平抛速度反向延长线必过水平位移中点，直接可得 tanα = 2 tanθ',
    },
  ],
  'optical-diffraction': [
    {
      id: 'od-1',
      kind: 'conclusion',
      title: '明显衍射条件与条纹特征',
      body:
        '孔或障碍物尺寸 d 与波长 λ 相当或更小时，衍射最明显\n' +
        '单缝条纹中央最宽最亮，两侧不等间距且迅速变暗',
    },
    {
      id: 'od-2',
      kind: 'formula',
      title: '条纹宽度与爱里斑',
      body:
        '单缝中央亮纹全宽 Δx₀ = 2Lλ / d\n' +
        '圆孔第一暗环半径 r₁ = 1.22Lλ / d（缝越窄、波长越长，条纹越宽）',
    },
    {
      id: 'od-3',
      kind: 'note',
      title: '泊松亮斑意义',
      body:
        '不透明小圆盘影子正中心出现亮斑，有力证明了光的波动性',
    },
  ],
  'decay-cloud-chamber': [
    {
      id: 'dcc-1',
      kind: 'conclusion',
      title: '磁场双圆：α 外切，β 内切',
      body:
        '静止母核衰变，两子核动量等大反向（p₁ = p₂）：\n' +
        'α 衰变两核均带正电 ⇒ 外切圆；β 衰变电性相反 ⇒ 内切圆',
    },
    {
      id: 'dcc-2',
      kind: 'formula',
      title: '半径比与动能分配',
      body:
        '由 R = p / (|q|B) 得半径与电荷量成反比：R轻 : R重 = |q重| : |q轻|\n' +
        '大圆必为轻粒子，小圆必为重核；动能与质量成反比',
    },
    {
      id: 'dcc-3',
      kind: 'note',
      title: '配平易错点',
      body:
        '电荷量代入衰变后新核的电荷数（如铀 238 α 衰变半径比 90 : 2 = 45 : 1）',
    },
  ],
  'brick-clamping': [
    {
      id: 'bc-1',
      kind: 'conclusion',
      title: '夹砖块奇偶对称口诀',
      body:
        'N 块相同砖被夹住，两侧夹板摩擦力最大：f = Nmg / 2\n' +
        '偶数块：最中间接触面摩擦力为 0\n' +
        '奇数块：正中间砖左右各受向上摩擦力 mg / 2',
    },
    {
      id: 'bc-2',
      kind: 'formula',
      title: '任意接触面摩擦力通式',
      body:
        '第 k 个接触面静摩擦力：fk = |N/2 - k| mg\n' +
        '最小夹紧力由最易滑动面决定：μ₁F ≥ Nmg / 2',
    },
    {
      id: 'bc-3',
      kind: 'note',
      title: '整体法 + 隔离法两步解',
      body:
        '先整体法求两夹板各分担 Nmg / 2，再取前 k 块整体立刻得第 k 面摩擦力',
    },
  ],
  'locomotive-startup': [
    {
      id: 'ls-1',
      kind: 'conclusion',
      title: '两种启动方式核心区别',
      body:
        '恒定功率启动：v 增 → F 减 → a 减，一直变加速至 vm = P额 / f\n' +
        '恒定加速度启动：先匀加速至 P = P额（此时 v₁ < vm），再变加速至 vm',
    },
    {
      id: 'ls-2',
      kind: 'formula',
      title: '恒定加速度关键节点',
      body:
        '匀加速阶段：F = f + ma₀，v₁ = P额 / (f + ma₀)，t₁ = v₁ / a₀\n' +
        '最终最大速度：vm = P额 / f（两种启动方式 vm 相同）',
    },
    {
      id: 'ls-3',
      kind: 'note',
      title: '高频易错点',
      body:
        '功率刚达到 P额 时速度只是 v₁，远未达到最大速度 vm；变加速位移用动能定理求',
    },
  ],
  'sliding-chain': [
    {
      id: 'sc-1',
      kind: 'conclusion',
      title: '链条滑离斜面：重心位移法',
      body:
        '光滑斜面下滑机械能守恒，不必求变加速度\n' +
        '直接算重心下降高度 Δh，由 ½mv² = mgΔh 一步求末速度',
    },
    {
      id: 'sc-2',
      kind: 'formula',
      title: '分段等效法与 30° 特例',
      body:
        '保留原悬垂段不动，把斜面上的链段平移到下端算重心下降\n' +
        '一半悬垂、θ = 30° 完全滑离时：Δh = 5L / 16，v = √(5gL / 8)',
    },
    {
      id: 'sc-3',
      kind: 'note',
      title: '临界平衡比例',
      body:
        '当初始悬垂比例 l₀ / L = sinθ / (1 + sinθ) 时两侧拉力平衡',
    },
  ],
  'fluid-impulse': [
    {
      id: 'fi-1',
      kind: 'conclusion',
      title: '流量守恒与风车立方律',
      body:
        '喷泉水柱越往上越慢越粗，但单位时间撞板质量流量仍由喷口决定：Δm / Δt = ρSv₀\n' +
        '风车发电功率与风速立方成正比：P ∝ v³（风速翻倍，功率变 8 倍）',
    },
    {
      id: 'fi-2',
      kind: 'formula',
      title: '喷泉托板与风车功率公式',
      body:
        '高 h 处水速 v₁ = √(v₀² - 2gh)\n' +
        '平溅：F = ρSv₀v₁ = Mg；竖直反弹：F = 2ρSv₀v₁ = Mg\n' +
        '风车发电：P电 = ½ η ρ π R² v³',
    },
    {
      id: 'fi-3',
      kind: 'note',
      title: '微元法三步模板',
      body:
        '取 Δt 流体质量 Δm = ρSvΔt → 列动量定理 FΔt = ΔmΔv（反弹取 2v）→ 牛三得冲击力',
    },
  ],
  'circuit-measurement': [
    {
      id: 'cm-1',
      kind: 'conclusion',
      title: '测电阻：大内偏大，小外偏小',
      body:
        '内接（电流表分压）：R测 = Rx + RA > R真，适合 Rx > √(RA RV)\n' +
        '外接（电压表分流）：R测 < R真，适合 Rx < √(RA RV)',
    },
    {
      id: 'cm-2',
      kind: 'formula',
      title: '测电动势与内阻误差对比',
      body:
        '相对电源外接：E测 < E真，r测 < r真（短接点 I短 不变）\n' +
        '相对电源内接：E测 = E真，r测 = r + RA > r真（纵截距 E 不变）',
    },
    {
      id: 'cm-3',
      kind: 'note',
      title: '等效电源法秒记',
      body:
        '电压表并电源 ⇒ 外接双小；电流表串电源 ⇒ 内接 E 准 r 大',
    },
  ],
  'caliper-micrometer': [
    {
      id: 'cal-1',
      kind: 'conclusion',
      title: '估读铁律：卡尺不估，千分尺必估',
      body:
        '游标卡尺不估读：10 分度 1 位小数，20/50 分度 2 位小数\n' +
        '螺旋测微器必须估读到 0.001 mm（以 mm 计永远保留 3 位小数）',
    },
    {
      id: 'cal-2',
      kind: 'formula',
      title: '两仪读数公式',
      body:
        '游标卡尺 = 主尺整毫米（0 线左侧）+ 对齐格数 × 精确度\n' +
        '螺旋测微器 = 固定刻度（注意 0.5 mm 半线）+ 可动刻度 × 0.01 mm',
    },
    {
      id: 'cal-3',
      kind: 'note',
      title: '考场避坑提醒',
      body:
        '卡尺读游标 0 线而非左边缘；测微器可动刻度近 0 或 49 时务必核对半毫米线是否露出',
    },
  ],
  'vertical-circle': [
    {
      id: 'vc-1',
      kind: 'conclusion',
      title: '绳模型与杆模型临界对比',
      body:
        '轻绳/单侧内轨（无支承）：最高点最小速度 v临 = √(gR)，最低点至少 √(5gR)\n' +
        '轻杆/光滑双轨（有支承）：最高点最小速度 v临 = 0，此时受向上支持力 N = mg',
    },
    {
      id: 'vc-2',
      kind: 'formula',
      title: '高低点拉力差与脱落判据',
      body:
        '完整圆周最低点与最高点拉力差恒为 ΔF = F低 - F高 = 6mg\n' +
        '轻绳模型在上半圆若 T = mv²/R - mg cosα ≤ 0，小球立刻脱离轨道做斜抛',
    },
    {
      id: 'vc-3',
      kind: 'note',
      title: '等效重力场找物理最高点',
      body:
        '存在水平电场 qE 时，等效重力加速度 g等效 = √(g² + (qE/m)²)\n' +
        '物理最低点与最高点沿等效重力方向，临界速度公式将 g 换为 g等效 即可',
    },
  ],
  'projectile-motion': [
    {
      id: 'pm-1',
      kind: 'conclusion',
      title: '平抛两大切线推论',
      body:
        '任意时刻速度偏转角 α 与位移偏转角 β 满足：tanα = 2 tanβ\n' +
        '任意时刻速度的反向延长线，必经过此时水平位移的中点（x/2）',
    },
    {
      id: 'pm-2',
      kind: 'formula',
      title: '平抛分解与竖直上抛公式',
      body:
        '平抛：x = v₀t，y = gt² / 2，落地时间 t = √(2H / g) 仅由高度 H 决定\n' +
        '竖直上抛：上升最大高度 H = v₀² / (2g)，上升时间 t上 = v₀ / g',
    },
    {
      id: 'pm-3',
      kind: 'note',
      title: '竖直上抛对称性',
      body:
        '上升与下落经过同一高度时速度等大反向，经过同一段位移用时相等\n' +
        '全过程加速度恒为 -g，可直接用矢量式 y = v₀t - gt² / 2 一步求解',
    },
  ],
  'overweight-weightless': [
    {
      id: 'ow-1',
      kind: 'conclusion',
      title: '超失重只看加速度方向',
      body:
        '加速度向上（加速上升或减速下降）⇒ 超重，视重 FN = m(g + a) > mg\n' +
        '加速度向下（加速下降或减速上升）⇒ 失重，视重 FN = m(g - a) < mg',
    },
    {
      id: 'ow-2',
      kind: 'formula',
      title: '完全失重临界条件',
      body:
        '当向下加速度 a = g 时：FN = m(g - g) = 0，物体处于完全失重状态\n' +
        '此时台秤示数归零，弹簧测力计恢复原长，物体实重 mg 始终不变',
    },
    {
      id: 'ow-3',
      kind: 'note',
      title: '系统重心法抓本质',
      body:
        '只要系统重心在竖直方向有加速度 ay，整体即表现为超重或失重\n' +
        '判断超失重切忌只看速度方向，务必先确定加速度 ay 的方向',
    },
  ],
  'collision-lab': [
    {
      id: 'cl-1',
      kind: 'conclusion',
      title: '一动一静弹性碰撞速判',
      body:
        '等质量（m₁ = m₂）：两球速度完全交换\n' +
        '大碰小（m₁ > m₂）：碰后一起向前；小碰大（m₁ < m₂）：主动球反弹',
    },
    {
      id: 'cl-2',
      kind: 'formula',
      title: '弹性与完全非弹性通解',
      body:
        '弹性碰撞：v₁′ = [(m₁ - m₂)v₁ + 2m₂v₂] / (m₁ + m₂)，总动能守恒\n' +
        '完全非弹性：v共 = (m₁v₁ + m₂v₂) / (m₁ + m₂)，损失 E损 = m₁m₂(v₁ - v₂)² / [2(m₁ + m₂)]',
    },
    {
      id: 'cl-3',
      kind: 'note',
      title: '弹簧类碰撞与三原则',
      body:
        '弹簧压缩至最短时两滑块共速 v₁ = v₂ = v共，此时弹性势能达最大值\n' +
        '检验碰撞结果必查三关：动量守恒、动能不增、碰后位置不穿模',
    },
  ],
  'satellite-orbit': [
    {
      id: 'so-1',
      kind: 'conclusion',
      title: '高轨低速大周期',
      body:
        '轨道半径 r 越大：线速度 v、角速度 ω、向心加速度 a 越小，周期 T 越大\n' +
        '同步卫星定位于赤道正上方，周期 24 h，高度约 3.58 万 km（r ≈ 6.62 R地）',
    },
    {
      id: 'so-2',
      kind: 'formula',
      title: '黄金代换与霍曼变轨',
      body:
        '万有引力充当向心力：GMm / r² = mv² / r = mω²r，黄金代换 GM = gR地²\n' +
        '低轨升至高轨需两次顺向加速点火：近地点加速离心，远地点再加速入圆轨',
    },
    {
      id: 'so-3',
      kind: 'note',
      title: '变轨前后能量与速度比较',
      body:
        '升轨后线速度变小、动能减小，但引力势能增加更多，总机械能增大\n' +
        '同一切点处加速度 a = GM / r² 仅由距地心距离决定，与所在轨道无关',
    },
  ],
  'connected-bodies': [
    {
      id: 'cb-1',
      kind: 'conclusion',
      title: '内力分配与摩擦无关',
      body:
        '两物体共加速时，接触面弹力或绳拉力按质量反比/正比分配，与动摩擦因数 μ 无关\n' +
        '不论水平、斜面还是竖直提升，只要摩擦因数相同，内力分配公式完全一致',
    },
    {
      id: 'cb-2',
      kind: 'formula',
      title: '整体法求 a，隔离法求内力',
      body:
        '双力推挤：a = (F₁ - F₂ - f总) / (m₁ + m₂)，内力 N = (m₂F₁ + m₁F₂) / (m₁ + m₂)\n' +
        '单力拉绳：T = m₁F / (m₁ + m₂)（m₁ 为后方被拉物体质量）',
    },
    {
      id: 'cb-3',
      kind: 'note',
      title: '跨滑轮连接体注意点',
      body:
        '跨定滑轮连接体加速度大小相等但方向不同，整体沿绳方向列牛顿第二定律\n' +
        'm₁ 在水平面、m₂ 竖直下挂时：a = (m₂g - μm₁g) / (m₁ + m₂)',
    },
  ],
  'inclined-plane': [
    {
      id: 'ip-1',
      kind: 'conclusion',
      title: '固定斜面的 μ 与 tanθ 判据',
      body:
        'tanθ < μ 时滑块静止，静摩擦力 f = mg sinθ（不能用 μmg cosθ 计算）\n' +
        'tanθ = μ 为临界匀速/静止；tanθ > μ 加速下滑，a = g(sinθ - μ cosθ)',
    },
    {
      id: 'ip-2',
      kind: 'formula',
      title: '重力分解与加速脱离临界',
      body:
        '沿斜面分力 Gx = mg sinθ，垂直斜面分力 Gy = mg cosθ = N\n' +
        '光滑斜面水平向右加速时：N = m(g cosθ - a sinθ)，临界脱离 a临 = g cotθ',
    },
    {
      id: 'ip-3',
      kind: 'note',
      title: '向左加速与相对静止临界',
      body:
        '光滑斜面水平向左加速至 a = g tanθ 时，合外力水平向左，滑块与斜面相对静止\n' +
        '处理斜面问题先判运动状态，再决定摩擦力取静摩擦还是滑动摩擦',
    },
  ],
  '2025-hlj-jl-ln-nm-kepler-field': [
    {
      id: 'hlj25-1',
      kind: 'conclusion',
      title: '三问标准答案速查',
      body:
        '(1) v₁ = 2qBy₀ / m，t₁ = πm / (3qB)\n' +
        '(2) 负电荷固定于圆心 O₁(-√3 y₀, 0)，v₂ = 6kq / (By₀²)\n' +
        '(3) 首次速度反向位于椭圆远点，t₂ = 2√3πBy₀³ / (3kq)',
    },
    {
      id: 'hlj25-2',
      kind: 'formula',
      title: '同轨双力与开普勒半周期',
      body:
        '轨迹半径 R = y₀ / sin30° = 2y₀，圆心角 60°\n' +
        '复合场向心力：qv₂B + k(48q)q / R² = mv₂² / R ⇒ v₂ = 6kq / (By₀²)\n' +
        '出磁场后机械能 E = mv₂²/2 - 48kq²/R = -48kq²/(2a) ⇒ a = 4y₀，t₂ = T / 2',
    },
    {
      id: 'hlj25-3',
      kind: 'note',
      title: '破题关键：N 点即椭圆近点',
      body:
        '负电荷在圆心 O₁ 处，故在 N 点速度与连线 O₁N 垂直，且 rN = 2y₀ < a = 4y₀\n' +
        '因此 N 点恰好是椭圆近点，首次速度与 N 点反向的位置必为远点，用时恰为半周期',
    },
  ],
  'vertical-cylinder-piston': [
    {
      id: 'vcp-1',
      kind: 'conclusion',
      title: '活塞受力平衡求封闭气压',
      body:
        '无弹簧正放：p = p₀ + (m + Δm)g / S\n' +
        '联动栓接弹簧：p = p₀ + [(m + Δm)g + k(h - l₀)] / S，p - V 图为斜率 k / S² 的斜直线',
    },
    {
      id: 'vcp-2',
      kind: 'formula',
      title: '气体方程与热力学第一定律',
      body:
        '状态方程：pV / T = C（T = t + 273 K）\n' +
        '热一：ΔU = Q + W（压缩外界做正功 W > 0，膨胀对外做功 W < 0）\n' +
        '弹簧过程对外做功看 p - V 梯形面积：W对外 = ½(p₁ + p₂)(V₂ - V₁)',
    },
    {
      id: 'vcp-3',
      kind: 'note',
      title: '高考两大高频易错点',
      body:
        '膨胀做功须用封闭气压 p 而非大气压 p₀；活塞碰到限位卡槽后立刻转为等容过程（p - V 图变竖直线）',
    },
  ],
  'semicircle-refraction': [
    {
      id: 'sr-1',
      kind: 'conclusion',
      title: '全反射两个必要条件',
      body:
        '① 光从光密介质射向光疏介质（如玻璃 → 空气）\n' +
        '② 入射角大于等于临界角：i ≥ C（sin C = 1 / n）',
    },
    {
      id: 'sr-2',
      kind: 'formula',
      title: '半圆玻璃砖与折射定律',
      body:
        '沿半径从弧面射向圆心 O 时垂直入射不偏折，直接在平界面 O 处折射或全反射\n' +
        '玻璃射向空气：n sin i = sin r；n = √2 时 C = 45°，n = 1.5 时 C ≈ 41.8°',
    },
    {
      id: 'sr-3',
      kind: 'note',
      title: '红紫复色光临界角对比',
      body:
        '折射率 n紫 > n红 ⇒ 临界角 C紫 < C红\n' +
        '增大入射角时，紫光最先发生全反射而消失，红光最后消失',
    },
  ],
  'bohr-hydrogen-atom': [
    {
      id: 'bha-1',
      kind: 'conclusion',
      title: '轨道变大时的五量变化',
      body:
        'n 增大（向高能级跃迁）：轨道半径 rn 增大、速度 vn 减小\n' +
        '动能 Ek 减小、电势能 Ep 增大、总能量 En 增大（吸收光子）',
    },
    {
      id: 'bha-2',
      kind: 'formula',
      title: '能级公式与跃迁频率条件',
      body:
        'En = -13.6 / n² eV（E₁ = -13.6 eV，E₂ = -3.4 eV，E₃ = -1.51 eV，E₄ = -0.85 eV）\n' +
        '跃迁光子：hν = |Em - En|，巴耳末系（n → 2）前四条为可见光',
    },
    {
      id: 'bha-3',
      kind: 'note',
      title: '一群与一个；光子与电子',
      body:
        '一群氢原子最多发出 n(n - 1) / 2 种光，一个氢原子最多 n - 1 种\n' +
        '光子激发须严格满足 hν = Em - En（或电离）；电子碰撞只需 Ek ≥ Em - En 即可',
    },
  ],
  '2024-chengdu-yizhen-trough-collision': [
    {
      id: 'cd15-1',
      kind: 'conclusion',
      title: '三问标准答案速记',
      body:
        '① 竖直平衡电场：Ey0 = mg / q\n' +
        '② 第 5 次过 G₁G₂ 动能：Ek = (81/32) mg²t₀² + qE₀R\n' +
        '③ 5 次弹性碰撞后乙落地速度：v乙 = (√247 / 2) g t₀',
    },
    {
      id: 'cd15-2',
      kind: 'formula',
      title: '运动分解与周期性交换速度',
      body:
        '水平沿凹槽往复（半周期 t₀），竖直甲匀加速 a = g / 2、乙自由落体 g\n' +
        '等质量弹性碰撞交换竖直速度，每经 Δt = 2t₀ 必在 B₁B₂ 线再相碰一次',
    },
    {
      id: 'cd15-3',
      kind: 'note',
      title: '归纳碰撞次数关键不等式',
      body:
        '第 k + 1 次碰前总下落 y = [1/4 + 3k(k + 1)/2] g t₀² ≤ 40 g t₀²\n' +
        '解得 k 最大取 4（共碰 5 次，第 5 碰深度 30.25 g t₀²，第 6 碰前落地）',
    },
  ],
  '2024-chengdu-yizhen-cylinder-overflow': [
    {
      id: 'cd14-1',
      kind: 'conclusion',
      title: '三问标准答案速记',
      body:
        '① 初始 B 气压：pB0 = 1.1 × 10⁵ Pa\n' +
        '② 关 K₁ 开 K₂ 液柱下降：Δh = 10 cm\n' +
        '③ 溢出过程 B 最高温度：Tm = 661.5 K（剩余液柱 x = 10 cm 时取到）',
    },
    {
      id: 'cd14-2',
      kind: 'formula',
      title: '溢出过程二次函数配方求极值',
      body:
        '剩液柱高 x（单位 m）时，pB = p₀ + ρgx，hB = 2.2 - x\n' +
        '由状态方程得 T = (1 + x/2)(2.2 - x)T₀ = [-½(x - 0.1)² + 2.205]T₀\n' +
        'x = 0.1 m 时温度取峰值 Tm = 2.205 × 300 = 661.5 K',
    },
    {
      id: 'cd14-3',
      kind: 'note',
      title: '热学溢出题防错要点',
      body:
        '液柱全部流出过程中，pB 减小而 VB 增大，乘积 pBVB 先增后减，最高温不在“刚到顶”也不在“流光时”，而在中间极值点！',
    },
  ],
  'bungee-elastic-cord': [
    {
      id: 'bec-1',
      kind: 'conclusion',
      title: '速度最大点与最低点易错辨析',
      body:
        '绳刚绷直（x = l₀）时速度并非最大，此后弹力小于重力仍继续加速\n' +
        '当 k(x - l₀) = mg 时 a = 0、动能 Ek 最大；最低点速度为 0 且向上加速度 a > g！',
    },
    {
      id: 'bec-2',
      kind: 'formula',
      title: '四条核心图像特征速记',
      body:
        'a - x：0 到 l₀ 水平为 g，之后 V 形折线过零点升至大于 g\n' +
        'Ep - x：过原点向下斜直线；E球 - x：0 到 l₀ 水平，此后因弹力做负功抛物线下降',
    },
    {
      id: 'bec-3',
      kind: 'note',
      title: '系统守恒 vs 小球机械能',
      body:
        '小球与弹性绳组成的系统机械能守恒，但小球自身机械能（Ek + Ep重）在绳伸长后持续减小',
    },
  ],
  'turntable-bowl-blocks': [
    {
      id: 'tbb-1',
      kind: 'conclusion',
      title: '偏心半球碗内外物块受力差异',
      body:
        '外侧乙支持力水平分力指向转轴，ω 较小时摩擦力沿壁向上，达临界 ω₀ 时 f乙 = 0，更大时翻转向壁下\n' +
        '内侧甲支持力水平分力背离转轴，因此摩擦力始终沿壁向上且随 ω 增大而增大',
    },
    {
      id: 'tbb-2',
      kind: 'formula',
      title: '临界角速度与正交平衡方程',
      body:
        '外侧乙零摩擦临界：mg tanα = mω₀²r乙 ⇒ ω₀ = √(g tanα / r乙)\n' +
        '内侧甲：f甲 = mg sinα + mω²r甲 cosα（成都一诊特例 d = 2.5R、θ = 60° 时 f甲 = 5mg / 6）',
    },
    {
      id: 'tbb-3',
      kind: 'note',
      title: '审题高频防错',
      body:
        '务必先画清转轴 OO′ 位置，区分旋转半径 r甲 = d - R sinα 与 r乙 = d + R sinα，切忌把碗半径 R 当旋转半径',
    },
  ],
  'parallelogram-force-law': [
    {
      id: 'pfl-1',
      kind: 'conclusion',
      title: '核心实验思想：等效替代法',
      body:
        '两次把橡皮筋与细绳结点拉到同一位置 O，保证两分力共同作用效果与单力 F′ 完全相同\n' +
        '弹簧测力计必须与木板平面平行，读数估读到最小分度下一位（如 3.40 N）',
    },
    {
      id: 'pfl-2',
      kind: 'formula',
      title: '动态旋转 90° 力三角形规律',
      body:
        '保持结点 O 不变（F合 恒定）、b 示数不变并顺时针向 PO 方向缓转 90°：\n' +
        'Fa = √(F合² + Fb² - 2 F合 Fb sinφ)，随 φ 增大 Fa 一直减小',
    },
    {
      id: 'pfl-3',
      kind: 'note',
      title: '理论值与实验值区分',
      body:
        '用平行四边形作出的对角线是理论值 F，单测力计直接拉到 O 点的是实验值 F′（方向必沿 PO）',
    },
  ],
  'lenz-law-induction': [
    {
      id: 'lli-1',
      kind: 'conclusion',
      title: '楞次定律八字口诀',
      body:
        '增反减同：原磁通量 Φ 增大时，感应磁场 B感 与原磁场 B原 反向；Φ 减小时同向\n' +
        '来拒去留：磁铁靠近线圈受斥力阻碍进入，远离线圈受引力阻碍离开',
    },
    {
      id: 'lli-2',
      kind: 'formula',
      title: '法拉第电磁感应定律',
      body:
        '感应电动势 E = N |ΔΦ / Δt|，磁铁插拔越快、线圈匝数 N 越多，指针偏角越大\n' +
        '磁铁静止在螺线管内时 ΔΦ = 0，虽然磁通量最大但感应电流为 0！',
    },
    {
      id: 'lli-3',
      kind: 'note',
      title: '四步判断感应电流方向',
      body:
        '① 明确原磁场 B原 方向 → ② 判断 Φ 增还是减 → ③ 由增反减同定 B感 方向 → ④ 安培定则定电流方向',
    },
  ],
  'bulb-iv-curve': [
    {
      id: 'bic-1',
      kind: 'conclusion',
      title: '为何必须用分压式与外接法',
      body:
        '分压接法：电压与电流可从 0 开始连续调节，测出完整 I - U 曲线（限流法无法归零）\n' +
        '电流表外接法：小电珠电阻仅几欧到十几欧（小电阻），外接误差远小于内接',
    },
    {
      id: 'bic-2',
      kind: 'formula',
      title: '灯丝 I - U 曲线向下弯曲原因',
      body:
        '电压升高 → 功率增大 → 灯丝温度升高 → 金属电阻率增大 → 电阻 R = U / I 增大\n' +
        'I - U 图像上某点与原点连线的斜率倒数等于该态电阻（切忌用切线斜率算电阻！）',
    },
    {
      id: 'bic-3',
      kind: 'note',
      title: '开关前滑片保护位置',
      body:
        '闭合开关前，分压电路滑片应置于使小电珠分得电压为 0 的一端，保护灯泡与电表',
    },
  ],
  'lc-oscillation': [
    {
      id: 'lco-1',
      kind: 'conclusion',
      title: 'LC 振荡同步量与反步量口诀',
      body:
        '同增同减（电容侧）：电荷量 q、板间电压 u、场强 E、电场能 EE 同步变化\n' +
        '同增同减（电感侧）：振荡电流 i、磁感应强度 B、磁场能 EB 同步变化，与电容侧刚好相反',
    },
    {
      id: 'lco-2',
      kind: 'formula',
      title: '固有周期与能量守恒',
      body:
        '固有周期 T = 2π√(LC)，频率 f = 1 / (2π√(LC))（仅由电路本身 L、C 决定）\n' +
        '理想电路无阻尼：EE + EB = ½ C U₀² = ½ L Im² = 恒量',
    },
    {
      id: 'lco-3',
      kind: 'note',
      title: '放电与充电判断法',
      body:
        'q 减小时为放电过程（电场能 → 磁场能，i 增大）；q 增大时为充电过程（磁场能 → 电场能，i 减小）',
    },
  ],
  'gas-pump-variable-mass': [
    {
      id: 'gpv-1',
      kind: 'conclusion',
      title: '打气等差增长 vs 抽气等比衰减',
      body:
        '等温打气：每次压入等量空气，容器压强线性等差增加，pn = p₀(1 + nΔV / V)\n' +
        '等温抽气：每次抽出空气越来越少，压强按等比衰减，pn = p₀[V / (V + ΔV)]ⁿ（永不归零）',
    },
    {
      id: 'gpv-2',
      kind: 'formula',
      title: '克拉伯龙等效定质量法',
      body:
        '打气：把原有气体与 n 筒空气合为整体，p₀V + n p₀ΔV = pnV\n' +
        '抽气：每次把容器气体等温膨胀到 V + ΔV，p前 V = p后 (V + ΔV)',
    },
    {
      id: 'gpv-3',
      kind: 'note',
      title: '审题高频防错',
      body:
        '打气法可将 n 次合并一步算，但抽气法每次抽出的质量不同，必须逐次列式连乘！',
    },
  ],
  'parallel-glass-refraction': [
    {
      id: 'pgr-1',
      kind: 'conclusion',
      title: '平行出射且不发生全反射',
      body:
        '上下表面平行，下表面入射角等于上表面折射角 r，由光路可逆得出射角恒等于入射角 i\n' +
        '因 r < C 恒成立，光线穿过平行玻璃砖不会发生全反射，仅产生平行侧移 Δx',
    },
    {
      id: 'pgr-2',
      kind: 'formula',
      title: '折射率与平行侧移量公式',
      body:
        '折射率 n = sin i / sin r（作 sin i - sin r 图像，直线斜率即 n）\n' +
        '侧移量 Δx = d sin(i - r) / cos r（砖越厚 d 越大、入射角 i 越大、n 越大，侧移越明显）',
    },
    {
      id: 'pgr-3',
      kind: 'note',
      title: '插针法误差速判',
      body:
        '若下边界 bb′ 画得向外偏宽，则作图折射角 r测 > r真 ⇒ 测得折射率 n测 偏小',
    },
  ],
  'transverse-wave': [
    {
      id: 'tw-1',
      kind: 'conclusion',
      title: '质点不随波迁移',
      body:
        '机械波向前传播的是振动形式与能量，各质点只在各自平衡位置上下往复振动\n' +
        '波速由介质决定，周期与频率由波源决定，波长由波源和介质共同决定',
    },
    {
      id: 'tw-2',
      kind: 'formula',
      title: '波速波长与上下坡法',
      body:
        '波速关系：v = λ / T = λf，一个周期内波形向前平移一个波长 λ\n' +
        '上下坡法：顺着波的传播方向看，上坡质点向下振动，下坡质点向上振动',
    },
    {
      id: 'tw-3',
      kind: 'note',
      title: '区分 y-x 图与 y-t 图',
      body:
        'y-x 图是某一时刻所有质点的空间合影，相邻波峰间距为波长 λ\n' +
        'y-t 图是某一质点随时间的振动记录，相邻波峰间隔为周期 T',
    },
  ],
  'magnetic-dynamic-circle': [
    {
      id: 'mdc-1',
      kind: 'conclusion',
      title: '三大动态圆圆心规律',
      body:
        '旋转圆（定速率变方向）：半径 R 相同，圆心落在以入射点为圆心、R 为半径的圆弧上\n' +
        '放缩圆（定方向变速）：圆心共线；平移圆（定速度移狭缝）：轨道全等，圆心沿狭缝平移',
    },
    {
      id: 'mdc-2',
      kind: 'formula',
      title: '半径、周期与偏转时间',
      body:
        '轨道半径 R = mv / (qB)，回旋周期 T = 2πm / (qB)（与速率 v 无关）\n' +
        '场内运动时间 t = (θ / 2π) T，右边界相切临界满足 R(1 - sinα) = d',
    },
    {
      id: 'mdc-3',
      kind: 'note',
      title: '弦长与最长时间判定',
      body:
        '半径一定时，弦越长对应圆心角 θ 越大，运动时间越长（直径对应半周期 T/2）\n' +
        '右边界恰好相切时往往是从左边界射出与右边界射出的分界临界点',
    },
  ],
  'capacitor-dynamics': [
    {
      id: 'cd-1',
      kind: 'conclusion',
      title: '断电拉远极板场强不变',
      body:
        '充电后断开开关（Q 恒定）：E = 4πkQ / (εrS)，与极板间距 d 无关\n' +
        '拉开极板时电容 C 减小、静电计示数 U 增大，但板间场强 E 不变，带电油滴仍悬停',
    },
    {
      id: 'cd-2',
      kind: 'formula',
      title: '决定式与定义式联立',
      body:
        '决定式 C = εrS / (4πkd)，定义式 C = Q / U，匀强场强 E = U / d\n' +
        '闭合连电源（U 恒定）：d 增大则 C 减小、Q 减小、E = U / d 减小，油滴向下加速',
    },
    {
      id: 'cd-3',
      kind: 'note',
      title: '电介质与正对面积影响',
      body:
        '插入电介质（εr 增大）或增大正对面积 S 均使电容 C 增大\n' +
        'Q 恒定时插入电介质会使 U 与 E 同时减小，带电油滴立即向下加速',
    },
  ],
  'magnetic-focusing': [
    {
      id: 'mf-1',
      kind: 'conclusion',
      title: '磁聚焦与磁发散条件',
      body:
        '圆形匀强磁场半径为 R₀，当粒子轨道半径 R = R₀ 时满足聚焦条件\n' +
        '平行粒子束必汇聚于磁场边界同一点；从边界同一点发散射入必平行射出',
    },
    {
      id: 'mf-2',
      kind: 'formula',
      title: '菱形几何证明要点',
      body:
        '连接磁场圆心 O、入射点 P、轨道圆心 O\' 与出射点 Q\n' +
        '因 OP = OQ = O\'P = O\'Q = R₀，构成菱形，故 OQ ∥ O\'P 垂直于入射方向',
    },
  ],
  'oscilloscope-tube': [
    {
      id: 'osc-1',
      kind: 'conclusion',
      title: '偏转量与比荷无关',
      body:
        '先经 U₁ 加速再经 U₂ 偏转，最终屏上偏移量仅取决于 U₂ / U₁ 与极板几何尺寸\n' +
        '电子出射速度的反向延长线必经过偏转极板中点，仿佛从极板中心直线射出',
    },
    {
      id: 'osc-2',
      kind: 'formula',
      title: '侧移量与扫描原理',
      body:
        '极板内侧移 y = U₂L² / (4dU₁)，屏上总偏移 Y = (U₂L / (2dU₁))(L/2 + D)\n' +
        'Y 偏转板加待测信号、X 偏转板加锯齿扫描电压，荧光屏即可展开稳定波形',
    },
  ],
  'mercury-u-tube': [
    {
      id: 'mut-1',
      kind: 'conclusion',
      title: '加汞压缩与液面差陷阱',
      body:
        '向开口管注入长度 H 的水银，左液面上升 x，新液面差 Δh = H - 2x < H\n' +
        '切忌把注入水银长度直接当成液面高度差，须联立 p₁L₁ = p₂L₂ 求解',
    },
    {
      id: 'mut-2',
      kind: 'conclusion',
      title: '双封闭气柱假设法',
      body:
        '两端封闭气柱同升高 ΔT 时，先假设体积不变：Δp = (p / T) ΔT\n' +
        '初始压强大的（或初温低的）一侧 Δp 更大，水银柱必被推向另一侧',
    },
    {
      id: 'mut-3',
      kind: 'formula',
      title: '超重失重与倾斜公式',
      body:
        '加速运动 p = p₀ + ρ(g + a)Δh，自由落体（a = -g）时水银柱失重，p = p₀\n' +
        '管身倾斜 θ 时只看竖直高差：p = p₀ + ρgΔh cosθ，倾斜后气体压强减小而膨胀',
    },
  ],
  'ideal-gas-cycle': [
    {
      id: 'igc-1',
      kind: 'conclusion',
      title: 'p-V 图像面积与净功',
      body:
        'p-V 图中曲线下方与 V 轴围成的面积表示做功大小，膨胀对外做功 W < 0\n' +
        '顺时针循环一周：ΔU总 = 0，气体净对外做功等于闭合图形面积，总体吸热',
    },
    {
      id: 'igc-2',
      kind: 'formula',
      title: '热力学第一定律符号',
      body:
        'ΔU = Q + W：升温 ΔU > 0，降温 ΔU < 0；吸热 Q > 0，放热 Q < 0\n' +
        '等容过程 W = 0（ΔU = Q）；等压膨胀同时升温，既对外做功又增内能，必吸热',
    },
  ],
  'double-slit-interference': [
    {
      id: 'dsi-1',
      kind: 'conclusion',
      title: '条纹间距影响因素',
      body:
        '相邻亮纹或暗纹间距 Δx = (L / d) λ：增大缝屏距 L 或波长 λ，条纹变宽\n' +
        '白光双缝干涉中央为白色亮纹，两侧为内紫外红的彩色干涉条纹',
    },
    {
      id: 'dsi-2',
      kind: 'formula',
      title: '多条纹放大测波长',
      body:
        '测出第 1 条到第 n 条亮纹中心距离 x，则 Δx = x / (n - 1)（注意不是除以 n）\n' +
        '代入 λ = (d / L) Δx 计算波长，单缝与双缝必须平行且与遮光筒共轴',
    },
  ],
  'prism-dispersion': [
    {
      id: 'pd-1',
      kind: 'conclusion',
      title: '红紫光色散规律',
      body:
        '同种玻璃中，红光频率低、折射率 n 最小、光速 v 最大、全反射临界角 C 最大\n' +
        '白光经三棱镜两次向底边偏折，红光偏折最小在上方，紫光偏折最大在下方',
    },
    {
      id: 'pd-2',
      kind: 'formula',
      title: '全反射棱镜条件',
      body:
        '玻璃折射率约 1.5，临界角 C = arcsin(1/n) ≈ 41.8° < 45°\n' +
        '光垂直射入等腰直角棱镜直角边时，在斜面入射角为 45° > C，发生 90° 全反射',
    },
  ],
  'rutherford-scattering': [
    {
      id: 'rs-1',
      kind: 'conclusion',
      title: '三大现象与核式结构',
      body:
        '绝大多数 α 粒子几乎直行，少数发生较大偏转，极少数偏转超过 90° 甚至 180° 弹回\n' +
        '表明原子全部正电荷和几乎全部质量都集中在体积极小的原子核内',
    },
    {
      id: 'rs-2',
      kind: 'formula',
      title: '正碰最近距离估算',
      body:
        'α 粒子正对金核运动至速度为零时，动能全部转化为电势能\n' +
        'Ek = k (2e)(Ze) / rmin ⇒ rmin = 2kZe² / Ek，由此可估算原子核半径数量级 10⁻¹⁵ m',
    },
  ],
  'nuclear-fission-fusion': [
    {
      id: 'nff-1',
      kind: 'conclusion',
      title: '比结合能与核能释放',
      body:
        '中等质量原子核比结合能最大最稳定；重核裂变与轻核聚变均向比结合能增大方向进行\n' +
        '轻核聚变平均每个核子释放的核能远大于重核裂变，但需超高温克服库仑斥力',
    },
    {
      id: 'nff-2',
      kind: 'formula',
      title: '反应方程与控制棒作用',
      body:
        '核反应遵循质量数守恒与电荷数守恒，释放核能 ΔE = Δm c²（1 u 对应 931.5 MeV）\n' +
        '核电站用镉棒吸收中子控制链式反应速率，用石墨或重水将快中子慢化为热中子',
    },
  ],
  'cyclotron-mass-spec': [
    {
      id: 'cms-1',
      kind: 'conclusion',
      title: '回旋加速器最大动能',
      body:
        '粒子射出最大动能 Ekmax = q²B²R² / 2m，只由磁场 B、D形盒半径 R 与比荷决定\n' +
        '增大加速电压 U 仅减少加速圈数并缩短加速时间，不改变最终最大动能',
    },
    {
      id: 'cms-2',
      kind: 'formula',
      title: '交变电场同步条件',
      body:
        '带电粒子在匀强磁场中的回旋周期 T = 2πm / (qB)，与速度大小和轨道半径无关\n' +
        '高频交流电源周期必须等于回旋周期 T，才能保证每次过狭缝均被正向加速',
    },
    {
      id: 'cms-3',
      kind: 'note',
      title: '速度选择器与质谱打点',
      body:
        '正交电磁场中满足 qE = qv₀B₁ 的粒子直线通过，筛选速度 v₀ = E / B₁ 与比荷及电性无关\n' +
        '进入偏转磁场 B₂ 后打点直径 d = 2mv₀ / (qB₂)，不同同位素按 m/q 从小到大依次分离',
    },
  ],
  'transformer-transmission': [
    {
      id: 'tt-1',
      kind: 'conclusion',
      title: '理想变压器因果逻辑',
      body:
        '原副线圈电压比由匝数比决定：U₁ / U₂ = n₁ / n₂，副电压不随负载变化\n' +
        '输出功率决定输入功率（P₁ = P₂），副电流决定原电流，负载电阻减小则 I₂ 与 I₁ 同增',
    },
    {
      id: 'tt-2',
      kind: 'formula',
      title: '高压输电降损原理',
      body:
        '输电线电流 I线 = P₁ / U₂，线损功率 P损 = I线² R线 = (P₁ / U₂)² R线\n' +
        '输送功率一定时，输电电压 U₂ 提高为 k 倍，电流降为 1/k，线损骤降为 1/k²',
    },
    {
      id: 'tt-3',
      kind: 'note',
      title: '用电高峰灯泡变暗分析',
      body:
        '用户端并联用电器增多使总电阻减小，导致 I₄ 与输电电流 I线 同步增大\n' +
        '线路电压损失 ΔU = I线 R线 增大，降压端输入 U₃ = U₂ − ΔU 下降，用户端 U₄ 降低灯变暗',
    },
  ],
  'crossed-field-cycloid': [
    {
      id: 'cfc-1',
      kind: 'conclusion',
      title: '配速法抵消电场力',
      body:
        '构造水平匀速分速度 v配 = E / B，使其对应洛伦兹力 qv配B 与电场力 qE 等大反向\n' +
        '剩余分速度 v圆 = v₀ − v配 仅受洛伦兹力，做角速度 ω = qB / m 的匀速圆周运动',
    },
    {
      id: 'cfc-2',
      kind: 'formula',
      title: '初速为零的极值结论',
      body:
        '粒子静止释放（v₀ = 0）时，圆周分速度等于 v配，辅助圆半径 r = mE / (qB²)\n' +
        '经半周期 ωt = π 到达最低点，最大深度 |ymin| = 2mE / (qB²)，最低点速度 vmax = 2E / B',
    },
    {
      id: 'cfc-3',
      kind: 'note',
      title: '三类典型初速工况',
      body:
        'v₀ = E / B 时受力平衡做水平直线运动；v₀ < E / B 向下弯曲；v₀ > E / B 向上凸起\n' +
        '无论初速多大，相邻两极值点间的水平跨度恒满足 Δx = v配 T = 2πmE / (qB²)',
    },
  ],
  'wireframe-magnetic-field': [
    {
      id: 'wmf-1',
      kind: 'conclusion',
      title: '进出磁场电流方向与波形',
      body:
        '进入磁场磁通量增加，感应电流逆时针；完全在磁场内 ΔΦ = 0 则 I感 = 0；穿出时反向顺时针\n' +
        '矩形线框有效切割长度恒定呈方波；三角线框有效长度线性变化呈三角波',
    },
    {
      id: 'wmf-2',
      kind: 'formula',
      title: '电荷量与焦耳热公式',
      body:
        '单次进或出磁场通过截面的电荷量 q = ΔΦ / R = BS / R，与运动快慢及是否匀速无关\n' +
        '安培力始终阻碍相对运动：F安 = B²l²v / R，克服安培力做的功全部转化为焦耳热 Q',
    },
    {
      id: 'wmf-3',
      kind: 'note',
      title: '竖直下落三种运动状态',
      body:
        '线框进磁场瞬时速度 v₁ = √(2gh)，与收尾速度 vm = mgR / (B²L²) 比较决定加速度方向\n' +
        'v₁ < vm 加速进入；v₁ = vm 匀速进入；v₁ > vm 减速进入，最终均趋近平衡状态',
    },
  ],
  'equivalent-gravity-field': [
    {
      id: 'egf-1',
      kind: 'conclusion',
      title: '等效重力与偏角确定',
      body:
        '重力 mg 与恒定电场力 qE 合成等效重力 mg等，大小 g等 = √(g² + (qE/m)²)\n' +
        '平衡位置沿合力方向偏离竖直线，偏角满足 tanθ = qE / mg，即为等效最低点',
    },
    {
      id: 'egf-2',
      kind: 'formula',
      title: '物理最高点与临界速',
      body:
        '绳球在复合场做竖直圆周运动时，速度最小点在等效最高点而非几何最高点\n' +
        '临界条件绳拉力 T = 0：等效最高点 vmin = √(g等L)，等效最低点需满足 v₀ ≥ √(5g等L)',
    },
    {
      id: 'egf-3',
      kind: 'note',
      title: '等效斜单摆与脱轨',
      body:
        '在等效最低点附近小幅摆动做等效斜单摆简谐运动，周期 T = 2π√(L / g等)\n' +
        '若圆周初速不足，进入等效上半圆后绳拉力先归零，小球将松绳脱轨做类抛体运动',
    },
  ],
  'eddy-current-damping': [
    {
      id: 'ecd-1',
      kind: 'conclusion',
      title: '来拒去留与电磁阻尼',
      body:
        '强磁铁在闭合铜管内下落时，下方涡流排斥磁铁、上方涡流吸引磁铁，合力均竖直向上\n' +
        '阻尼力 F阻 = k B² σ v 随速度增大而增大，最终与重力平衡并以很小收尾速度 vt 匀速下落',
    },
    {
      id: 'ecd-2',
      kind: 'note',
      title: '切缝铜管为何无阻尼',
      body:
        '闭合导电回路是形成宏观涡流的前提；将铜管纵向切缝后，环形涡流通道被切断\n' +
        '电磁阻尼力骤降，磁铁在切缝铜管中的下落速度接近绝缘塑料管中的自由落体',
    },
    {
      id: 'ecd-3',
      kind: 'formula',
      title: '电磁驱动与异步跟随',
      body:
        '旋转 U 形磁铁使铝盘内磁通量变化产生涡流，铝盘受安培力矩驱动同向跟随转动\n' +
        '必须存在相对转速差 Δω 才能维持感应涡流，故稳态时铝盘转速始终小于磁铁：ω盘 < ω磁',
    },
  ],
  '2026-t8-jm01-heart-prism': [
    {
      id: 't8hp-1',
      kind: 'conclusion',
      title: '标准答案汇总',
      body:
        '(1) 透明材料折射率 n = √2，全反射临界角 C = 45°\n' +
        '(2) 光线在透明材料中传播时间 t = 5√6 R / (2c)',
    },
    {
      id: 't8hp-2',
      kind: 'formula',
      title: '分步解答思路',
      body:
        '圆弧面法线为半径 O₁e，折射光垂直 aO₁ 得 r = 90° - 60° = 30°，n = sin 45° / sin 30° = √2\n' +
        'ab 边 f 点入射角 60° > 45° 全反射，反射光垂直射向 bc 边 g 点，s = √3 R + 3√3/2 R = 5√3/2 R，t = ns / c',
    },
    {
      id: 't8hp-3',
      kind: 'note',
      title: '高频避坑提醒',
      body:
        '圆弧边界的法线一定过圆心 O₁，切勿把竖直方向当法线\n' +
        '第二段光程算完记得检查是否在 bc 边垂直出射，无需再算折射角',
    },
  ],
  '2027-t8-jm01-trough-launch': [
    {
      id: 't8tl-1',
      kind: 'conclusion',
      title: '标准答案汇总',
      body:
        '(1) C 点小球速度 vC = 2√(gR/3) = √(4gR/3)\n' +
        '(2) C 点时滑板位移 x板 = 2R/3，方向向左\n' +
        '(3) 最高点距 D 点高度 h = (6+3√2)R/8',
    },
    {
      id: 't8tl-2',
      kind: 'formula',
      title: '分步关键方程',
      body:
        'A→C：mg(2R) = ½mvC² + ½Mv板²，0 = mvC - Mv板\n' +
        'A→C 位移：mx球 = Mx板，x球 + x板 = R\n' +
        'D 点：vy = vx + v板，v板 = 2vx，mg(R + √2R/2) = ½m(vx² + vy²) + ½Mv板²',
    },
    {
      id: 't8tl-3',
      kind: 'note',
      title: '三个易错点',
      body:
        'C 点速度是相对地面的速度，滑板反冲速度不能漏掉\n' +
        'D 点 45° 是相对速度方向，vx、vy 都是对地分速度\n' +
        '最高点只把竖直分速度减为 0，水平分速度仍保持不变',
    },
  ],
  '2026-t8-jm01-frame-bounce': [
    {
      id: 't8fb-1',
      kind: 'conclusion',
      title: '标准答案汇总',
      body:
        '(1) 进入磁场电荷量 q = 2.5 C（B = 1 T）\n' +
        '(2) 第一次落地弹起竖直速度 vy₃ = 6 m/s\n' +
        '(3) 全过程总焦耳热 Q = 239/32 J（约 7.47 J）',
    },
    {
      id: 't8fb-2',
      kind: 'formula',
      title: '分步解答关键方程',
      body:
        '匀速进入：B²l²vy₁ / R = mg ⇒ B = 1 T，q = Bl² / R = 2.5 C，Q₁ = mgl = 5 J\n' +
        '触地瞬间仍在磁场内（xbc = 4.2 m < 4.3 m），摩擦冲量 If = μm(vy₃ + vy₂) = 1.4 N s ⇒ vx₁ = 2.6 m/s\n' +
        '空中穿出 NP：-B²l³ / R = m(vx₂ - vx₁) ⇒ vx₂ = 1.35 m/s，Q₂ = ½m(2.6² - 1.35²) = 79/32 J',
    },
    {
      id: 't8fb-3',
      kind: 'note',
      title: '压轴题两大隐藏陷阱',
      body:
        '陷阱一：必须先算触地时 bc 边横坐标 xbc = 4.2 m < 4.3 m，确认碰地时尚未碰到右边界 NP\n' +
        '陷阱二：弹起总滞空时间 1.2 s 远大于穿出 NP 所需时间（约 0.30 s），不会二次触地',
    },
  ],
  'kinematics-pursuit': [
    {
      id: 'kp-1',
      kind: 'conclusion',
      title: '共速瞬间是距离极值点',
      body:
        '追及过程中，后车速度小于前车时间距拉大，大于前车时间距缩小\n' +
        '两车速度相等 vA = vB 的瞬间必然对应最大或最小间距，也是判断能否追上或相撞的临界点',
    },
    {
      id: 'kp-2',
      kind: 'formula',
      title: '刹车追及先算停车时间',
      body:
        '匀减速刹车必须先求停稳时间 t停 = v₀ / |a|，速度归零后车辆保持静止绝不倒车\n' +
        '若在停稳前达到共速且此时间距 Δx ≥ 0，则安全不相撞',
    },
    {
      id: 'kp-3',
      kind: 'note',
      title: 'v-t 面积差与 x-t 交点',
      body:
        'v-t 图像中两图线围成的面积差等于位移差 Δx，两线交点对应共速时刻\n' +
        'x-t 图像中交点直接表示两车相遇，斜率相等处对应共速瞬间',
    },
  ],
  'river-crossing-pulley': [
    {
      id: 'rcp-1',
      kind: 'conclusion',
      title: '最短渡河时间只看垂直分速',
      body:
        '渡河时间 t = d / (v船 sinθ)，仅由垂直河岸的分速度决定，与水流速度 v水 无关\n' +
        '船头垂直河岸（θ = 90°）时渡河时间最短：tmin = d / v船，下游漂移 x = v水 tmin',
    },
    {
      id: 'rcp-2',
      kind: 'formula',
      title: '最短位移分清船速与水速',
      body:
        'v船 > v水 时偏向上游 cosθ = v水 / v船，垂直渡河最短位移 smin = d\n' +
        'v船 = v水 时无法垂直渡河（θ→0° 停在原地），航程 s > d 随 θ 减小逼近 d\n' +
        'v船 < v水 时由速度圆切线得 cosθ = v船 / v水，最短位移 smin = d v水 / v船',
    },
    {
      id: 'rcp-3',
      kind: 'note',
      title: '绳端速度分解必分实际速度',
      body:
        '岸边拉船时小船实际水平速度 v船 是合速度，正交分解得沿绳分速 v绳 = v船 cosθ\n' +
        '恒速收绳靠岸过程中 θ 增大、cosθ 减小，由 v船 = v绳 / cosθ 可知小船做加速运动',
    },
  ],
  'spring-separation': [
    {
      id: 'ss-1',
      kind: 'conclusion',
      title: '分离临界双条件',
      body:
        'A 与 B 刚好分离瞬间同时满足两物块间弹力 N = 0 且加速度相等 aA = aB\n' +
        '此后 B 受弹簧制约加速度减小，A 保持原加速度，两物块立即分开',
    },
    {
      id: 'ss-2',
      kind: 'formula',
      title: '两种考法分离位置',
      body:
        '向上匀加速拉 A 时，对 B 列式得 F弹 = mB(g + a)，分离瞬间弹簧仍处于压缩态\n' +
        '下压静止释放弹起时，仅当初始压缩量 x₀ ≥ 2x平衡 才会在弹簧原长处恰好分离',
    },
    {
      id: 'ss-3',
      kind: 'note',
      title: '竖直振子回复力与能量',
      body:
        '竖直弹簧振子平衡位置在原长下方 x平衡 = mg / k 处，回复力仍严格满足 F回 = -kx\n' +
        '简谐振动周期 T = 2π√(m / k)，运动中动能、重力势能与弹性势能总和守恒',
    },
  ],
  'boat-recoil': [
    {
      id: 'br-1',
      kind: 'conclusion',
      title: '质心不动与位移反比',
      body:
        '系统初动量为零且水平合外力为零，人船水平动量始终守恒，系统总质心纹丝不动\n' +
        '任意时刻人船对地位移均满足 m x人 = M x船，即 x人 : x船 = M : m，质量越大位移越小',
    },
    {
      id: 'br-2',
      kind: 'formula',
      title: '位移只看相对距离',
      body:
        '无论人匀速、变速还是中途停顿，人停船即停，人走船即退\n' +
        '人相对船走过 L 时，由 x人 + x船 = L 直接解得 x人 = ML/(m+M)、x船 = mL/(m+M)',
    },
    {
      id: 'br-3',
      kind: 'note',
      title: '气球爬梯竖直反冲',
      body:
        '静止悬浮的气球浮力等于人球总重力，竖直合外力为零，同样严格适用人船模型\n' +
        '人沿软梯相对爬升 L 时气球同步下沉，满足 m x人 = M x球 且系统竖直质心不动',
    },
  ],
  'wave-interference': [
    {
      id: 'wi-1',
      kind: 'conclusion',
      title: '波程差决定加强与减弱',
      body:
        '同相双波源叠加时，波程差 Δr = kλ 处振动加强（合振幅 2A），Δr = (k + 0.5)λ 处振动减弱\n' +
        '若两波源反相（Δφ = π），加强与减弱条件恰好互换，中垂线变为振动减弱线',
    },
    {
      id: 'wi-2',
      kind: 'note',
      title: '加强点并非总在波峰',
      body:
        '振动加强是指合振幅最大，该质点仍在平衡位置附近做简谐振动，位移随时间周期变化\n' +
        '拖动水面浮标 P 移到加强线与减弱线上，可直接对比两者振幅与波程差',
    },
    {
      id: 'wi-3',
      kind: 'formula',
      title: '多普勒频移与波前压缩',
      body:
        '声源靠近观察者时前方波前被压缩、波长变短，接收频率 fA = v f₀ / (v - vs) 升高\n' +
        '远离观察者时后方波长拉长，接收频率 fB = v f₀ / (v + vs) 降低，波源固有频率 f₀ 不变',
    },
  ],
  'newton-second-law-lab': [
    {
      id: 'nsl-1',
      kind: 'conclusion',
      title: '平衡摩擦力与图像截距',
      body:
        '平衡摩擦力时不挂槽码，垫高木板使 tanθ = μ，让小车拖着纸带匀速运动\n' +
        '未平衡或倾角偏小时 a - F 图像有横轴正截距；平衡过度时出现纵轴正截距',
    },
    {
      id: 'nsl-2',
      kind: 'formula',
      title: '槽码过重与末端弯曲',
      body:
        '系统精确加速度 a = mg / (M + m)，细绳真实拉力 T = Mmg / (M + m)\n' +
        '只有满足 m ≪ M 时才能近似 T ≈ mg；m 接近 M 时 a - mg 图像末端向下弯曲',
    },
    {
      id: 'nsl-3',
      kind: 'note',
      title: '纸带逐差法求加速度',
      body:
        '打点计时器频率 50 Hz，每 5 个间隔取计数点则 T = 0.10 s，相邻位移差 Δx = aT²\n' +
        '用逐差法 a = [(x₃ + x₄) - (x₁ + x₂)] / 4T² 计算加速度，可减小偶然误差',
    },
  ],
  'mechanical-energy-conservation': [
    {
      id: 'mec-1',
      kind: 'conclusion',
      title: 'ΔEp 略大于 ΔEk',
      body:
        '重锤下落时需克服空气阻力与纸带摩擦做功，部分势能转化为内能，故总有 ΔEp 略大于 ΔEk\n' +
        '选用质量大、体积小的金属重锤并保持纸带竖直，可有效减小系统误差',
    },
    {
      id: 'mec-2',
      kind: 'formula',
      title: '平均速度法求瞬时速度',
      body:
        '必须用纸带数据 vₙ = (hₙ₊₁ - hₙ₋₁) / (2T) 计算瞬时速度\n' +
        '严禁直接套用 v = gt 或 v² = 2gh，否则相当于默认守恒陷入循环论证',
    },
    {
      id: 'mec-3',
      kind: 'note',
      title: '½v² - h 图像斜率含义',
      body:
        '由 mgh = ½mv² 消去质量 m，实验无需天平测重锤质量\n' +
        '½v² - h 图像为过原点的倾斜直线，斜率即为实测加速度 g测 = g - f/m',
    },
  ],
  'multimeter-ohmmeter': [
    {
      id: 'mo-1',
      kind: 'formula',
      title: '欧姆表原理与中值电阻',
      body:
        '闭合电路欧姆定律 I = E / (R内 + Rx)，短接满偏时 Ig = E / R内\n' +
        '指针半偏 (I = Ig / 2) 时 Rx = R内 = R中，中央刻度 15 乘倍率即为中值电阻',
    },
    {
      id: 'mo-2',
      kind: 'conclusion',
      title: '刻度非均匀与换挡调零',
      body:
        '欧姆刻度左 ∞ 右 0、左密右疏，中央 1/3 至 2/3 区域读数最准\n' +
        '偏角过小换大倍率挡，偏角过大换小倍率挡，每次换挡后都必须短接重新欧姆调零',
    },
    {
      id: 'mo-3',
      kind: 'note',
      title: '表笔极性与电流红进黑出',
      body:
        '欧姆挡内部电池正极接黑表笔 (− 孔)、负极接红表笔 (+ 孔)，外电路电流黑出红进\n' +
        '电池用久电动势 E 减小，重新调零后 R内 变小，测同一电阻偏角变小、读数偏大',
    },
  ],
  'capacitor-charge-discharge': [
    {
      id: 'ccd-1',
      kind: 'conclusion',
      title: '充放电电流瞬间反向',
      body:
        '开关由充电(1)打向放电(2)瞬间，极板电压 Uc 不能突变，但电流 I 立刻反向突变为 -Uc / R\n' +
        '双向电流表指针迅速越过零刻度向反方向偏转，随后按指数规律衰减至零',
    },
    {
      id: 'ccd-2',
      kind: 'formula',
      title: 'I - t 面积求电荷量与电容',
      body:
        'I - t 图像与时间轴围成的面积等于充入或放出的总电荷量 Q = ∫I dt，可用数格子法估算\n' +
        '结合满充电压 Uc，即可由定义式 C = Q / Uc 算出待测电容器的电容值',
    },
    {
      id: 'ccd-3',
      kind: 'note',
      title: '时间常数决定充放快慢',
      body:
        'RC 电路充放电快慢由时间常数 τ = RC 决定，R 或 C 越大衰减越平缓\n' +
        '无论 R 取何值，满充总电量 Q = CE 只由电动势 E 和电容 C 决定，充放电面积相等',
    },
  ],
  'oil-film-molecule': [
    {
      id: 'ofm-1',
      kind: 'conclusion',
      title: '单分子层理想化模型',
      body:
        '将油酸分子视为紧挨排列的球体并忽略分子间隙，油酸在水面充分散开成单分子层\n' +
        '由此可得油酸分子直径 d = V纯 / S，真实结果落在 10⁻¹⁰ m 数量级',
    },
    {
      id: 'ofm-2',
      kind: 'formula',
      title: '纯油酸体积与数格法',
      body:
        '1 滴纯油酸体积 V纯 = c × (1 mL / N)，代入计算务必先统一换算为 m³\n' +
        '数 1 cm × 1 cm 坐标方格求面积 S 时，占格大于等于半格算 1 格，不足半格舍去',
    },
    {
      id: 'ofm-3',
      kind: 'note',
      title: '高考常见误差判断',
      body:
        '痱子粉撒太厚或油膜未充分散开，使测得面积 S 偏小，算出的 d 偏大\n' +
        '溶液久置酒精挥发导致实际浓度偏高，油膜面积 S 偏大，按标称 V纯 算出的 d 偏小',
    },
  ],
  'battery-emf-internal-resistance': [
    {
      id: 'emf-1',
      kind: 'conclusion',
      title: '内外接系统误差对比',
      body:
        '相对电源外接法（电压表直接测路端电压）：误差来自电压表分流，导致 E测 < E真、r测 < r真，但短路电流准确\n' +
        '相对电源内接法（电流表与电源串联）：误差来自电流表分压，导致 E测 = E真、r测 = r真 + RA > r真',
    },
    {
      id: 'emf-2',
      kind: 'formula',
      title: '伏安法与安阻法直线方程',
      body:
        '伏安法：U = E - Ir，纵截距为 E，斜率绝对值 |k| = r（纵轴不从 0 起步时须用 ΔU / ΔI 求 r）\n' +
        '安阻法：1/I = (1/E) R + (r + RA)/E，斜率为 1/E（无系统误差），截距含 RA',
    },
    {
      id: 'emf-3',
      kind: 'note',
      title: '新旧干电池选型考法',
      body:
        '优先选用旧干电池（内阻较大），否则路端电压变化极小，U-I 图线几乎水平且纵轴必须截断起点',
    },
  ],
  'air-track-newton-law': [
    {
      id: 'atn-1',
      kind: 'conclusion',
      title: '调水平与 m ≪ M 弯曲本质',
      body:
        '不挂钩码轻推滑块，两光电门遮光时间 Δt₁ = Δt₂ 即表明气垫导轨已调水平\n' +
        '真实绳拉力 T = Mmg / (M + m) < mg，当钩码质量 m 增大到不再远小于 M 时，a-mg 图像明显向下弯曲',
    },
    {
      id: 'atn-2',
      kind: 'formula',
      title: '光电门瞬时速度与加速度',
      body:
        '遮光片通过光电门平均速度近似瞬时速度：v₁ = d / Δt₁，v₂ = d / Δt₂\n' +
        '匀加速直线运动：a = (v₂² - v₁²) / (2x)，遮光片宽度 d 越窄测速越精确',
    },
    {
      id: 'atn-3',
      kind: 'note',
      title: '消除弯曲的高考改进法',
      body:
        '若在滑块端加装力传感器直接读出绳拉力 T，或把滑块与钩码作为整体（保持 M + m 总质量不变），则无需满足 m ≪ M',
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
