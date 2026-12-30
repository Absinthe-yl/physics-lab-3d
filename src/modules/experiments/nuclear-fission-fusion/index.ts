import { PhysicsModuleDefinition } from '../../../core/types';
import { NuclearReactionView } from './NuclearReactionView';

export const nuclearFissionFusionModule: PhysicsModuleDefinition = {
  id: 'nuclear-fission-fusion',
  title: '重核裂变与轻核聚变',
  category: 'experiment',
  subject: 'atomic',
  tag: '原子物理',
  formula: 'ΔE = Δm c²',
  summary: '拖拽镉控制棒 链式反应 氘氚热核聚变 比结合能',
  component: NuclearReactionView,
};
