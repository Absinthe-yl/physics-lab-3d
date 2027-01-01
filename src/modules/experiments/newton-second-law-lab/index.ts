import { PhysicsModuleDefinition } from '../../../core/types';
import { NewtonSecondLawExperiment } from './NewtonSecondLawExperiment';

export const newtonSecondLawLabModule: PhysicsModuleDefinition = {
  id: 'newton-second-law-lab',
  title: '探究加速度与力、质量的关系',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'a = F / M（m ≪ M）',
  summary: '平衡摩擦力 打点纸带 a-F 弯曲误差',
  component: NewtonSecondLawExperiment,
};
