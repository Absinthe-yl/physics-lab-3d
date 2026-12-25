import { PhysicsModuleDefinition } from '../../../core/types';
import { AcGeneratorExperiment } from './AcGeneratorExperiment';

export const acGeneratorModule: PhysicsModuleDefinition = {
  id: 'ac-generator',
  title: '交变电流与中性面',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'e = NBSω sinωt',
  summary: '线圈旋转 中性面切换 Φ-t 与 e-t',
  component: AcGeneratorExperiment,
};
