import { PhysicsModuleDefinition } from '../../../core/types';
import { RutherfordScatteringView } from './RutherfordScatteringView';

export const rutherfordScatteringModule: PhysicsModuleDefinition = {
  id: 'rutherford-scattering',
  title: '卢瑟福 α 粒子散射',
  category: 'experiment',
  subject: 'atomic',
  tag: '原子物理',
  formula: 'Ek = 2kZe² / rmin',
  summary: '拖拽瞄准距b 库仑斥力双曲线 金银铜靶核 核式结构',
  component: RutherfordScatteringView,
};
