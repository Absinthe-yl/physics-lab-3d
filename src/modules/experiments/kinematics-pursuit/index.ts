import { PhysicsModuleDefinition } from '../../../core/types';
import { KinematicsPursuitExperiment } from './KinematicsPursuitExperiment';

export const kinematicsPursuitModule: PhysicsModuleDefinition = {
  id: 'kinematics-pursuit',
  title: '追及相遇与运动学图像',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v₁ = v₂（共速极值）',
  summary: '双车追及 刹车临界 v-t 与 x-t 联动',
  component: KinematicsPursuitExperiment,
};
