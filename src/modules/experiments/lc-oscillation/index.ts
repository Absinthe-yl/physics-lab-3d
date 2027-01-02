import { PhysicsModuleDefinition } from '../../../core/types';
import { LCOscillationExperiment } from './LCOscillationExperiment';

export const lcOscillationModule: PhysicsModuleDefinition = {
  id: 'lc-oscillation',
  title: 'LC 电磁振荡电路',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'T = 2π√(LC)',
  summary: '电场能与磁场能转化 q-t 与 i-t 联动',
  component: LCOscillationExperiment,
};
