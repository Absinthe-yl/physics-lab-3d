import { PhysicsModuleDefinition } from '../../../core/types';
import { LocomotiveStartupView } from './LocomotiveStartupView';

export const locomotiveStartupModule: PhysicsModuleDefinition = {
  id: 'locomotive-startup',
  title: '机车启动（恒定功率与恒定加速度）',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'P = Fv',
  summary: '两阶段启动 功率限制 v-t 曲线',
  component: LocomotiveStartupView,
};
