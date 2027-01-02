import { PhysicsModuleDefinition } from '../../../core/types';
import { LenzLawExperiment } from './LenzLawExperiment';

export const lenzLawInductionModule: PhysicsModuleDefinition = {
  id: 'lenz-law-induction',
  title: '楞次定律与线圈插拔',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'E = N ΔΦ / Δt',
  summary: '增反减同 来拒去留 3D 拖拽磁铁插拔',
  component: LenzLawExperiment,
};
