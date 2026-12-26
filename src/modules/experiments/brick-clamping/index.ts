import { PhysicsModuleDefinition } from '../../../core/types';
import { BrickClampingExperiment } from './BrickClampingExperiment';

export const brickClampingModule: PhysicsModuleDefinition = {
  id: 'brick-clamping',
  title: '夹砖块模型（奇偶数块）',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'f_k = |N/2 - k| mg',
  summary: '整体法隔离法 奇偶对称 内外滑落临界',
  component: BrickClampingExperiment,
};
