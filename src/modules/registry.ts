import { PhysicsModuleDefinition } from '../core/types';
import { jiangxiDecayFieldModule } from './exams/2026-jiangxi-decay-field';
import { jiangxiSpringConveyorModule } from './exams/2026-jiangxi-spring-conveyor';
import { acGeneratorModule } from './experiments/ac-generator';
import { binaryStarModule } from './experiments/binary-star';
import { dryingRackModule } from './experiments/drying-rack';
import { dualChargeFieldModule } from './experiments/dual-charge-field';
import { dynamicEquilibriumModule } from './experiments/dynamic-equilibrium';
import { hallEffectModule } from './experiments/hall-effect';
import { isochronousCircleModule } from './experiments/isochronous-circle';
import { leverBalanceModule } from './experiments/lever-balance';
import { molecularForceModule } from './experiments/molecular-force';
import { newtonsRingsModule } from './experiments/newtons-rings';
import { photoelectricEffectModule } from './experiments/photoelectric-effect';
import { simplePendulumModule } from './experiments/simple-pendulum';
import { unequalDoubleRodModule } from './experiments/unequal-double-rod';

/**
 * 物理实验与试卷压轴题统一注册表
 * 新增模块只需：
 * 1. 在 src/modules/experiments/<slug>/ 或 src/modules/exams/<slug>/ 创建模块目录
 * 2. 导出 PhysicsModuleDefinition 并在下方数组中登记即可自动接入导航与路由
 */
export const PHYSICS_MODULES: PhysicsModuleDefinition[] = [
  // 力学
  leverBalanceModule,
  dryingRackModule,
  isochronousCircleModule,
  dynamicEquilibriumModule,
  binaryStarModule,
  simplePendulumModule,
  // 电磁学
  unequalDoubleRodModule,
  hallEffectModule,
  dualChargeFieldModule,
  acGeneratorModule,
  // 热学
  molecularForceModule,
  // 光学
  newtonsRingsModule,
  // 原子物理
  photoelectricEffectModule,
  // 热门试题模型
  jiangxiSpringConveyorModule,
  jiangxiDecayFieldModule,
];

export const DEFAULT_MODULE_ID = leverBalanceModule.id;

export function findModuleById(id: string): PhysicsModuleDefinition {
  return PHYSICS_MODULES.find((m) => m.id === id) ?? PHYSICS_MODULES[0];
}
