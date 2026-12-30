import { PhysicsModuleDefinition } from '../../../core/types';
import { MercuryUTubeView } from './MercuryUTubeView';

export const mercuryUTubeModule: PhysicsModuleDefinition = {
  id: 'mercury-u-tube',
  title: 'U型管水银柱平衡',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'p = p₀ + ρgΔh cosθ',
  summary: '拖拽倾斜管身 注入水银 变温膨胀 液面差平衡',
  component: MercuryUTubeView,
};
