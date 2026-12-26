import { PhysicsModuleDefinition } from '../../../core/types';
import { SelfInductionExperiment } from './SelfInductionExperiment';

export const selfInductionBulbModule: PhysicsModuleDefinition = {
  id: 'self-induction-bulb',
  title: '自感与小灯泡闪亮',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'E_L = L ΔI / Δt',
  summary: '通电缓亮 断电闪亮 电流反向',
  component: SelfInductionExperiment,
};
