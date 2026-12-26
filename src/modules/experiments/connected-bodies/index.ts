import { PhysicsModuleDefinition } from '../../../core/types';
import { ConnectedBodiesView } from './ConnectedBodiesView';

export const connectedBodiesModule: PhysicsModuleDefinition = {
  id: 'connected-bodies',
  title: '连接体内力模型',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'N = (m₂F₁ + m₁F₂) / (m₁ + m₂)',
  summary: '整体法 隔离法 内力分配',
  component: ConnectedBodiesView,
};
