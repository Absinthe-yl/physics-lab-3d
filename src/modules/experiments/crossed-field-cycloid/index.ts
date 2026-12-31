import { PhysicsModuleDefinition } from '../../../core/types';
import { CrossedFieldCycloidExperiment } from './CrossedFieldCycloidExperiment';

export const crossedFieldCycloidModule: PhysicsModuleDefinition = {
  id: 'crossed-field-cycloid',
  title: '正交电磁场与配速法',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'v配 = E / B',
  summary: '摆线轨迹 匀速与圆周拆解 最低点速度',
  component: CrossedFieldCycloidExperiment,
};
