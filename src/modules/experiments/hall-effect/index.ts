import { PhysicsModuleDefinition } from '../../../core/types';
import { HallEffectExperiment } from './HallEffectExperiment';

export const hallEffectModule: PhysicsModuleDefinition = {
  id: 'hall-effect',
  title: '霍尔效应',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'U = BI / (nqd)',
  summary: '载流子偏转 极性反转 稳态平衡',
  component: HallEffectExperiment,
};
