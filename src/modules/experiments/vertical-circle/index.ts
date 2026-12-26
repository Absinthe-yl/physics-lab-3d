import { PhysicsModuleDefinition } from '../../../core/types';
import { VerticalCircleView } from './VerticalCircleView';

export const verticalCircleModule: PhysicsModuleDefinition = {
  id: 'vertical-circle',
  title: '水流星与竖直圆周运动',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'v临 = √(gR)',
  summary: '轻绳轻杆双轨 临界脱离 等效重力场',
  component: VerticalCircleView,
};
