import { PhysicsModuleDefinition } from '../../../core/types';
import { NewtonsRingsExperiment } from './NewtonsRingsExperiment';

export const newtonsRingsModule: PhysicsModuleDefinition = {
  id: 'newtons-rings',
  title: '牛顿环与薄膜干涉',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'r = √(kRλ)',
  summary: '内疏外密 波长调环 压紧微调',
  component: NewtonsRingsExperiment,
};
