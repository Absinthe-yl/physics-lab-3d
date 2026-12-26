import { PhysicsModuleDefinition } from '../../../core/types';
import { BohrHydrogenAtomView } from './BohrHydrogenAtomView';

export const bohrHydrogenAtomModule: PhysicsModuleDefinition = {
  id: 'bohr-hydrogen-atom',
  title: '玻尔氢原子能级跃迁',
  category: 'experiment',
  subject: 'atomic',
  tag: '原子物理',
  formula: 'hν = Em - En',
  summary: '3D 电子轨道 能级图双向联动与光电子激发',
  component: BohrHydrogenAtomView,
};
