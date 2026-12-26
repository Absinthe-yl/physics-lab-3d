import { PhysicsModuleDefinition } from '../../../core/types';
import { SlidingChainExperiment } from './SlidingChainExperiment';

export const slidingChainModule: PhysicsModuleDefinition = {
  id: 'sliding-chain',
  title: '链条滑离斜面',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v = √(2g Δh_C)',
  summary: '重心位移法 分段等效 机械能守恒',
  component: SlidingChainExperiment,
};
