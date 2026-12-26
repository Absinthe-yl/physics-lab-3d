import { PhysicsModuleDefinition } from '../../../core/types';
import { BlockPlankExperiment } from './BlockPlankExperiment';

export const blockPlankModule: PhysicsModuleDefinition = {
  id: 'block-plank',
  title: '板块模型与 a-F 临界折线',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'F临界 = μ₁(M + m)g',
  summary: '三阶段演化 相对滑动 a-F 折线',
  component: BlockPlankExperiment,
};
