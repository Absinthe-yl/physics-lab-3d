import { PhysicsModuleDefinition } from '../../../core/types';
import { BoatRecoilExperiment } from './BoatRecoilExperiment';

export const boatRecoilModule: PhysicsModuleDefinition = {
  id: 'boat-recoil',
  title: '人船模型与反冲运动',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'm x人 = M x船',
  summary: '水平动量守恒 质心不动 位移反比',
  component: BoatRecoilExperiment,
};
