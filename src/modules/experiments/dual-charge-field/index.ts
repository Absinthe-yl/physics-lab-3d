import { PhysicsModuleDefinition } from '../../../core/types';
import { DualChargeExperiment } from './DualChargeExperiment';

export const dualChargeFieldModule: PhysicsModuleDefinition = {
  id: 'dual-charge-field',
  title: '等量点电荷电场与电势',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'E = kQ / r²',
  summary: '同异种切换 3D 电势曲面 探针拖拽',
  component: DualChargeExperiment,
};
