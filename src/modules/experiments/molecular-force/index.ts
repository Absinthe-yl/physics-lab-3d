import { PhysicsModuleDefinition } from '../../../core/types';
import { MolecularForceExperiment } from './MolecularForceExperiment';

export const molecularForceModule: PhysicsModuleDefinition = {
  id: 'molecular-force',
  title: '分子力与分子势能',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'r = r₀ → Eₚ 最小',
  summary: '拖拽间距 引斥分解 F-r 与 Ep-r',
  component: MolecularForceExperiment,
};
