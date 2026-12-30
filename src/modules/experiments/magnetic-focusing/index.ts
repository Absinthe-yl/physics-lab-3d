import { PhysicsModuleDefinition } from '../../../core/types';
import { MagneticFocusingView } from './MagneticFocusingView';

export const magneticFocusingModule: PhysicsModuleDefinition = {
  id: 'magnetic-focusing',
  title: '磁聚焦与磁发散',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'R = R₀',
  summary: '平行束汇聚 点源变平行 拖拽圆心 菱形几何证明',
  component: MagneticFocusingView,
};
