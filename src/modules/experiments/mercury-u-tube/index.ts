import { PhysicsModuleDefinition } from '../../../core/types';
import { MercuryUTubeView } from './MercuryUTubeView';

export const mercuryUTubeModule: PhysicsModuleDefinition = {
  id: 'mercury-u-tube',
  title: 'U型管水银柱平衡',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'p = p₀ + ρ(g+a)Δh cosθ',
  summary: '加汞压缩 双气柱假设法 超重失重 倾斜竖直高差',
  component: MercuryUTubeView,
};
