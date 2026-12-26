import { PhysicsModuleDefinition } from '../../../core/types';
import { OverweightView } from './OverweightView';

export const overweightWeightlessModule: PhysicsModuleDefinition = {
  id: 'overweight-weightless',
  title: '超重与失重',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F = m(g ± a)',
  summary: '电梯视重 台秤示数 完全失重',
  component: OverweightView,
};
