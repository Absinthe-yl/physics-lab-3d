import { PhysicsModuleDefinition } from '../../../core/types';
import { LeverExperiment } from './LeverExperiment';

export const leverBalanceModule: PhysicsModuleDefinition = {
  id: 'lever-balance',
  title: '杠杆平衡',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F₁L₁ = F₂L₂',
  summary: '钩码拖拽 调平螺母 力臂矢量',
  component: LeverExperiment,
};
