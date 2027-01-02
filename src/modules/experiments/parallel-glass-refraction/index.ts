import { PhysicsModuleDefinition } from '../../../core/types';
import { ParallelGlassExperiment } from './ParallelGlassExperiment';

export const parallelGlassRefractionModule: PhysicsModuleDefinition = {
  id: 'parallel-glass-refraction',
  title: '平行玻璃砖与插针法',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'n = sin i / sin r',
  summary: '插针法测折射率 平行出射与侧移量 Δx',
  component: ParallelGlassExperiment,
};
