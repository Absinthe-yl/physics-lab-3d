import { PhysicsModuleDefinition } from '../../../core/types';
import { DoubleSlitView } from './DoubleSlitView';

export const doubleSlitInterferenceModule: PhysicsModuleDefinition = {
  id: 'double-slit-interference',
  title: '双缝干涉测光的波长',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'Δx = (L / d) λ',
  summary: '拖拽光屏调L 红绿紫白光切换 双缝间距d',
  component: DoubleSlitView,
};
