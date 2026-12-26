import { PhysicsModuleDefinition } from '../../../core/types';
import { ProjectileView } from './ProjectileView';

export const projectileMotionModule: PhysicsModuleDefinition = {
  id: 'projectile-motion',
  title: '平抛与竖直上抛运动',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'tanα = 2 tanβ',
  summary: '速度反向延长线 运动分解 竖直上抛对称',
  component: ProjectileView,
};
