import { PhysicsModuleDefinition } from '../../../core/types';
import { EddyCurrentDampingExperiment } from './EddyCurrentDampingExperiment';

export const eddyCurrentDampingModule: PhysicsModuleDefinition = {
  id: 'eddy-current-damping',
  title: '涡流与电磁阻尼驱动',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'F阻 = k B² v',
  summary: '闭合与切缝铜管 涡流环 电磁驱动铝盘',
  component: EddyCurrentDampingExperiment,
};
