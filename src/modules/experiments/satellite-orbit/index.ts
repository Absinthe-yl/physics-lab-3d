import { PhysicsModuleDefinition } from '../../../core/types';
import { SatelliteView } from './SatelliteView';

export const satelliteOrbitModule: PhysicsModuleDefinition = {
  id: 'satellite-orbit',
  title: '万有引力与卫星变轨',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'GMm / r² = mv² / r',
  summary: '高轨低速大周期 同步卫星 霍曼变轨',
  component: SatelliteView,
};
