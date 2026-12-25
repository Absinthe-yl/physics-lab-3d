import { PhysicsModuleDefinition } from '../../../core/types';
import { DynamicEquilibriumExperiment } from './DynamicEquilibriumExperiment';

export const dynamicEquilibriumModule: PhysicsModuleDefinition = {
  id: 'dynamic-equilibrium',
  title: '动态平衡（相似三角形与动态圆）',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'mg / OC = T / OB',
  summary: '相似三角形 动态外接圆 拖拽受力',
  component: DynamicEquilibriumExperiment,
};
