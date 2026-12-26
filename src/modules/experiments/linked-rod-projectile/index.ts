import { PhysicsModuleDefinition } from '../../../core/types';
import { LinkedRodProjectileView } from './LinkedRodProjectileView';

export const linkedRodProjectileModule: PhysicsModuleDefinition = {
  id: 'linked-rod-projectile',
  title: '墙角轻杆与斜面平抛',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v₁cosθ = v₂sinθ',
  summary: '沿杆等速 拖拽倾角 斜面平抛',
  component: LinkedRodProjectileView,
};
