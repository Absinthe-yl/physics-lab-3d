import { PhysicsModuleDefinition } from '../../../core/types';
import { MultimeterOhmmeterExperiment } from './MultimeterOhmmeterExperiment';

export const multimeterOhmmeterModule: PhysicsModuleDefinition = {
  id: 'multimeter-ohmmeter',
  title: '多用电表与欧姆表原理',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'I = E / (R内 + Rx)',
  summary: '非均匀欧姆表盘 中值电阻 换挡调零',
  component: MultimeterOhmmeterExperiment,
};
