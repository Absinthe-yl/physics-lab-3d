import { PhysicsModuleDefinition } from '../../../core/types';
import { MagneticDynamicCircleView } from './MagneticDynamicCircleView';

export const magneticDynamicCircleModule: PhysicsModuleDefinition = {
  id: 'magnetic-dynamic-circle',
  title: '磁场动态圆',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'R = mv / (qB)',
  summary: '旋转圆 放缩圆 平移圆 拖拽发射枪 相切临界',
  component: MagneticDynamicCircleView,
};
