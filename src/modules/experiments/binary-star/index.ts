import { PhysicsModuleDefinition } from '../../../core/types';
import { BinaryStarExperiment } from './BinaryStarExperiment';

export const binaryStarModule: PhysicsModuleDefinition = {
  id: 'binary-star',
  title: '双星模型',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'm₁r₁ = m₂r₂',
  summary: '共质心绕转 质量比调节 轨道半径',
  component: BinaryStarExperiment,
};
