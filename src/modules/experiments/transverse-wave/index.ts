import { PhysicsModuleDefinition } from '../../../core/types';
import { TransverseWaveView } from './TransverseWaveView';

export const transverseWaveModule: PhysicsModuleDefinition = {
  id: 'transverse-wave',
  title: '横波传播与质点振动',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v = λ / T',
  summary: '拖拽观测质点P 波动与振动双图联动 上下坡法',
  component: TransverseWaveView,
};
