import { PhysicsModuleDefinition } from '../../../core/types';
import { EquivalentGravityFieldExperiment } from './EquivalentGravityFieldExperiment';

export const equivalentGravityFieldModule: PhysicsModuleDefinition = {
  id: 'equivalent-gravity-field',
  title: '等效重力场',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'g等 = √(g² + (qE/m)²)',
  summary: '物理最低点与最高点 绳球圆周 斜单摆',
  component: EquivalentGravityFieldExperiment,
};
