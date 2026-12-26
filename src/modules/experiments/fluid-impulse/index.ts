import { PhysicsModuleDefinition } from '../../../core/types';
import { FluidImpulseExperiment } from './FluidImpulseExperiment';

export const fluidImpulseModule: PhysicsModuleDefinition = {
  id: 'fluid-impulse',
  title: '喷泉托板与风车流体冲击',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F = kρSv₀v₁  P = ½ηρπR²v³',
  summary: '动量定理 喷泉托板 风车发电',
  component: FluidImpulseExperiment,
};
