import { PhysicsModuleDefinition } from '../../../core/types';
import { BungeeElasticCordExperiment } from './BungeeElasticCordExperiment';

export const bungeeElasticCordModule: PhysicsModuleDefinition = {
  id: 'bungee-elastic-cord',
  title: '蹦极弹性绳下落与四图',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'a = (mg - kΔx) / m',
  summary: '自由落体 变加速 最低点与四图像联动',
  component: BungeeElasticCordExperiment,
};
