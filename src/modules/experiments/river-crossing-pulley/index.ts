import { PhysicsModuleDefinition } from '../../../core/types';
import { RiverCrossingPulleyExperiment } from './RiverCrossingPulleyExperiment';

export const riverCrossingPulleyModule: PhysicsModuleDefinition = {
  id: 'river-crossing-pulley',
  title: '小船渡河与绳端关联速度',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v绳 = v船 cosθ',
  summary: '最短时间 最短位移 绳端速度分解',
  component: RiverCrossingPulleyExperiment,
};
