import { PhysicsModuleDefinition } from '../../../core/types';
import { DecayCloudChamberView } from './DecayCloudChamberView';

export const decayCloudChamberModule: PhysicsModuleDefinition = {
  id: 'decay-cloud-chamber',
  title: 'α 与 β 衰变磁场双圆',
  category: 'experiment',
  subject: 'atomic',
  tag: '原子物理',
  formula: 'R = mv / (qB)',
  summary: '外切圆内切圆 电荷反比 动量守恒',
  component: DecayCloudChamberView,
};
