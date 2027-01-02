import { PhysicsModuleDefinition } from '../../../core/types';
import { GasPumpExperiment } from './GasPumpExperiment';

export const gasPumpVariableMassModule: PhysicsModuleDefinition = {
  id: 'gas-pump-variable-mass',
  title: '变质量气体打气与抽气',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'pV = nRT',
  summary: '等差增压 等比衰减 克拉伯龙变质量',
  component: GasPumpExperiment,
};
