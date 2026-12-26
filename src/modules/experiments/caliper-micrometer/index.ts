import { PhysicsModuleDefinition } from '../../../core/types';
import { CaliperMicrometerExperiment } from './CaliperMicrometerExperiment';

export const caliperMicrometerModule: PhysicsModuleDefinition = {
  id: 'caliper-micrometer',
  title: '游标卡尺与螺旋测微器读数',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'L = M + k × d',
  summary: '10 20 50 分度游标 螺旋测微估读 出题自测',
  component: CaliperMicrometerExperiment,
};
