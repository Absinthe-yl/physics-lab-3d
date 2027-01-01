import { PhysicsModuleDefinition } from '../../../core/types';
import { CapacitorChargeDischargeExperiment } from './CapacitorChargeDischargeExperiment';

export const capacitorChargeDischargeModule: PhysicsModuleDefinition = {
  id: 'capacitor-charge-discharge',
  title: '观察电容器的充放电',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'Q = ∫I dt = CU',
  summary: '单刀双掷开关 I-t 面积求 Q 充放电反向',
  component: CapacitorChargeDischargeExperiment,
};
