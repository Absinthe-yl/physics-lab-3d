import { PhysicsModuleDefinition } from '../../../core/types';
import { SpringSeparationExperiment } from './SpringSeparationExperiment';

export const springSeparationModule: PhysicsModuleDefinition = {
  id: 'spring-separation',
  title: '弹簧振子与物块分离临界',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'N = 0 且 aA = aB',
  summary: '叠块分离临界 竖直振子 回复力图像',
  component: SpringSeparationExperiment,
};
