# 试卷压轴题建模动画目录 (`src/modules/exams/`)

本目录用于存放热门高考真题、名校模考压轴题的 3D 建模动画与分阶段解析（如板块模型、传送带、弹簧碰撞、带电粒子在复合场/电磁场中的运动等）。

## 推荐模块结构

每道压轴题独立一个文件夹，例如 `src/modules/exams/2025-gaokao-plate-block/`：

```text
2025-gaokao-plate-block/
├── index.ts          # 导出 PhysicsModuleDefinition (category: 'exam', tag: '2025 全国卷 压轴')
├── types.ts          # 题目参数（质量、动摩擦因数、初速度、外力等）与关键阶段定义
├── solver.ts         # 精确运动学/动力学解析求解器（支持任意时刻 t 查询状态，便于慢放与拖动）
├── Scene3D.ts        # 复用 src/core/three/studioStage & cameraRig 搭建 3D 场景与受力矢量
├── ExamView.tsx      # 页面组件（可直接使用 BottomStageBar 的 centerSlot 挂载 TimelineBar）
└── components/       # 题干参数微调面板、v-t / a-t 实时曲线与分阶段解析面板
```

完成后在 `src/modules/registry.ts` 中加入一行即可自动出现在顶部「试卷压轴建模」分组与路由 `#/<id>` 中。
