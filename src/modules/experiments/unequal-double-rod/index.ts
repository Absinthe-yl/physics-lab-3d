import { PhysicsModuleDefinition } from '../../../core/types';
import { DoubleRodView } from './DoubleRodView';

export const unequalDoubleRodModule: PhysicsModuleDefinition = {
  id: 'unequal-double-rod',
  title: '不等长双杆模型',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'L₁v₁ = L₂v₂',
  summary: '宽窄导轨 安培力矢量 v-t 曲线',
  component: DoubleRodView,
};
