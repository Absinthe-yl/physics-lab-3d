import { PhysicsModuleDefinition } from '../../../core/types';
import { CollisionView } from './CollisionView';

export const collisionLabModule: PhysicsModuleDefinition = {
  id: 'collision-lab',
  title: '碰撞实验台',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'm₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′',
  summary: '弹性碰撞 完全非弹性 弹簧类碰撞',
  component: CollisionView,
};
