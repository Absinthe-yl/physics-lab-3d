import { PhysicsModuleDefinition } from '../../../core/types';
import { InclinedPlaneView } from './InclinedPlaneView';

export const inclinedPlaneModule: PhysicsModuleDefinition = {
  id: 'inclined-plane',
  title: '斜面受力与临界模型',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'a = g(sinθ - μ cosθ)',
  summary: 'μ 与 tanθ 临界 重力分解 脱离临界',
  component: InclinedPlaneView,
};
