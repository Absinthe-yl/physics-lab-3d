import { PhysicsModuleDefinition } from '../../../core/types';
import { TurntableBowlView } from './TurntableBowlView';

export const turntableBowlBlocksModule: PhysicsModuleDefinition = {
  id: 'turntable-bowl-blocks',
  title: '旋转转台与偏心半球碗',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F向 = mω²r',
  summary: '偏心圆周运动 摩擦力反向与临界角速度',
  component: TurntableBowlView,
};
