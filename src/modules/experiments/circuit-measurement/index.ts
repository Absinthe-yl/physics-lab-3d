import { PhysicsModuleDefinition } from '../../../core/types';
import { CircuitMeasurementExperiment } from './CircuitMeasurementExperiment';

export const circuitMeasurementModule: PhysicsModuleDefinition = {
  id: 'circuit-measurement',
  title: '伏安法测电阻与测电动势',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'U = E - Ir',
  summary: '内接外接误差对比 U-I 图像偏移',
  component: CircuitMeasurementExperiment,
};
