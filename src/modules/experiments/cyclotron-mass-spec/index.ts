import { PhysicsModuleDefinition } from '../../../core/types';
import { CyclotronMassSpecExperiment } from './CyclotronMassSpecExperiment';

export const cyclotronMassSpecModule: PhysicsModuleDefinition = {
  id: 'cyclotron-mass-spec',
  title: '回旋加速器与质谱仪',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'Ek = q²B²R² / 2m',
  summary: 'D形盒螺旋加速 速度选择器 质谱打点',
  component: CyclotronMassSpecExperiment,
};
