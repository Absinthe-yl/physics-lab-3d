import { PhysicsModuleDefinition } from '../../../core/types';
import { SimplePendulumExperiment } from './SimplePendulumExperiment';

export const simplePendulumModule: PhysicsModuleDefinition = {
  id: 'simple-pendulum',
  title: '单摆测重力加速度',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'T = 2π√(l / g)',
  summary: '拖拽释放 最低点计时 T²-l 图像',
  component: SimplePendulumExperiment,
};
