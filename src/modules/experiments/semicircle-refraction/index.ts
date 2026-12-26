import { PhysicsModuleDefinition } from '../../../core/types';
import { SemicircleRefractionExperiment } from './SemicircleRefractionExperiment';

export const semicircleRefractionModule: PhysicsModuleDefinition = {
  id: 'semicircle-refraction',
  title: '半圆形玻璃砖与全反射',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'sin C = 1 / n',
  summary: '拖拽激光笔 临界角 菲涅耳反射与色散',
  component: SemicircleRefractionExperiment,
};
