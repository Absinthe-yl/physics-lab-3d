import { PhysicsModuleDefinition } from '../core/types';
import { jiangxiDecayFieldModule } from './exams/2026-jiangxi-decay-field';
import { jiangxiSpringConveyorModule } from './exams/2026-jiangxi-spring-conveyor';
import { dryingRackModule } from './experiments/drying-rack';
import { leverBalanceModule } from './experiments/lever-balance';
import { unequalDoubleRodModule } from './experiments/unequal-double-rod';

/**
 * 物理实验与试卷压轴题统一注册表
 * 新增模块只需：
 * 1. 在 src/modules/experiments/<slug>/ 或 src/modules/exams/<slug>/ 创建模块目录
 * 2. 导出 PhysicsModuleDefinition 并在下方数组中登记即可自动接入导航与路由
 */
export const PHYSICS_MODULES: PhysicsModuleDefinition[] = [
  leverBalanceModule,
  dryingRackModule,
  unequalDoubleRodModule,
  jiangxiSpringConveyorModule,
  jiangxiDecayFieldModule,
];

export const DEFAULT_MODULE_ID = leverBalanceModule.id;

export function findModuleById(id: string): PhysicsModuleDefinition {
  return PHYSICS_MODULES.find((m) => m.id === id) ?? PHYSICS_MODULES[0];
}
