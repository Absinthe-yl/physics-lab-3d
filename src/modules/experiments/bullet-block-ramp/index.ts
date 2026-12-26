import { PhysicsModuleDefinition } from '../../../core/types';
import { BulletBlockRampExperiment } from './BulletBlockRampExperiment';

export const bulletBlockRampModule: PhysicsModuleDefinition = {
  id: 'bullet-block-ramp',
  title: '子弹打木块与滑块冲曲面',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'Q = f x相对',
  summary: '嵌入击穿 光滑曲面 水平动量',
  component: BulletBlockRampExperiment,
};
