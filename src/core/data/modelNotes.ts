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
