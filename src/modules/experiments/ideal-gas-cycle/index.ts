import { PhysicsModuleDefinition } from '../../../core/types';
import { IdealGasCycleView } from './IdealGasCycleView';

export const idealGasCycleModule: PhysicsModuleDefinition = {
  id: 'ideal-gas-cycle',
  title: '理想气体循环过程',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'ΔU = Q + W',
  summary: 'p-V循环做功面积 拖拽活塞 吸放热动态 压强表',
  component: IdealGasCycleView,
};
