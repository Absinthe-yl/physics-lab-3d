import { PhysicsModuleDefinition } from '../../../core/types';
import { CapacitorDynamicsView } from './CapacitorDynamicsView';

export const capacitorDynamicsModule: PhysicsModuleDefinition = {
  id: 'capacitor-dynamics',
  title: '平行板电容器动态分析',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'C = εrS / (4πkd)',
  summary: '拖拽极板与电介质 开关通断 静电计指针 油滴悬停',
  component: CapacitorDynamicsView,
};
