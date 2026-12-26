import { PhysicsModuleDefinition } from '../../../core/types';
import { SingleRodView } from './SingleRodView';

export const singleRodRailModule: PhysicsModuleDefinition = {
  id: 'single-rod-rail',
  title: '单棒电容与单棒电阻导轨',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'a = F / (m + B²L²C)',
  summary: '阻尼减速 电容匀加速 放电稳态',
  component: SingleRodView,
};
