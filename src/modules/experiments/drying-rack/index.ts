import { PhysicsModuleDefinition } from '../../../core/types';
import { DryingRackExperiment } from './DryingRackExperiment';

export const dryingRackModule: PhysicsModuleDefinition = {
  id: 'drying-rack',
  title: '晾衣杆模型',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'T = mg / (2cosθ)',
  summary: '活结动态平衡 死结对比 拖拽调距',
  component: DryingRackExperiment,
};
