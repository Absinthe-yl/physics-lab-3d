import { PhysicsModuleDefinition } from '../../../core/types';
import { BulbIvExperiment } from './BulbIvExperiment';

export const bulbIvCurveModule: PhysicsModuleDefinition = {
  id: 'bulb-iv-curve',
  title: '描绘小电珠的伏安特性曲线',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'R = U / I (非线性)',
  summary: '分压限流对比 灯丝升温电阻增大 I-U 曲线',
  component: BulbIvExperiment,
};
