import { PhysicsModuleDefinition } from '../../../core/types';
import { MechanicalEnergyExperiment } from './MechanicalEnergyExperiment';

export const mechanicalEnergyConservationModule: PhysicsModuleDefinition = {
  id: 'mechanical-energy-conservation',
  title: '验证机械能守恒定律',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'mgh = ½mv²',
  summary: '自由落体纸带 ΔEp 与 ΔEk ½v²-h 图像',
  component: MechanicalEnergyExperiment,
};
