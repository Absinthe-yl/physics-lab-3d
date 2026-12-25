# 高中物理 3D 实验与压轴题建模平台

基于 **React + TypeScript + Tailwind CSS + Three.js** 构建的模块化 3D 物理交互实验与高考压轴题建模动画平台。

## 目录结构

```text
src/
├── App.tsx                         # 顶层外壳：Hash 路由 (#/<module-id>) + 极简顶部切换器
├── core/                           # 跨模块复用的底层引擎与 UI 组件
│   ├── types.ts                    # 统一模块协议 (PhysicsModuleDefinition)
│   ├── three/
│   │   ├── studioStage.ts          # 统一 Studio 灯光、PBR 环境、阴影地面与实验室网格
│   │   ├── cameraRig.ts            # 统一 OrbitControls + 平滑预设视角过渡
│   │   └── projection.ts           # 3D 世界坐标 -> 2D DOM 悬浮标注零重绘投影
│   └── ui/
│       ├── FloatingCard.tsx        # 标准毛玻璃浮层容器
│       ├── SegmentedControl.tsx    # 分段切换控件
│       ├── BottomStageBar.tsx      # 通用底部视角栏 + 时间轴插槽 + 只看装置按钮
│       ├── TimelineBar.tsx         # 通用播放/暂停/慢放/时间轴拖拽条（供动画与压轴题复用）
│       └── ModuleSwitcher.tsx      # 顶部极简切换器（经典实验 / 试卷压轴建模分组）
└── modules/                        # 业务模块（按场景分类，高度内聚，互不干扰）
    ├── registry.ts                 # 统一注册表：新增模块只需在此登记
    ├── experiments/                # 经典物理实验
    │   └── lever-balance/          # 杠杆平衡
    └── exams/                      # 热门试卷压轴题 3D 建模动画
```

## 快速启动

```bash
npm install
npm run dev
```

## 新增一个实验或一道压轴题

1. 在 `src/modules/experiments/<名称>/` 或 `src/modules/exams/<名称>/` 下新建独立目录。
2. 复用 `src/core/three/`（`createStudioStage`、`CameraRig`、`projectWorldToScreen`）与 `src/core/ui/`（`FloatingCard`、`BottomStageBar`、`TimelineBar`）。
3. 在 `index.ts` 导出 `PhysicsModuleDefinition`，并在 `src/modules/registry.ts` 中注册即可自动上线。
