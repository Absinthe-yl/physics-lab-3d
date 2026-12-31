import { PhysicsModuleDefinition } from '../../../core/types';
import { ParallelogramForceExperiment } from './ParallelogramForceExperiment';

export const parallelogramForceLawModule: PhysicsModuleDefinition = {
  id: 'parallelogram-force-law',
  title: '验证力的平行四边形定则',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F合 = F₁ + F₂',
  summary: '等效替代 拖拽双测力计与动态旋转',
  component: ParallelogramForceExperiment,
};
