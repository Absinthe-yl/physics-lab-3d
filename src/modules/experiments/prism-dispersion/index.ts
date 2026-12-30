import { PhysicsModuleDefinition } from '../../../core/types';
import { PrismDispersionView } from './PrismDispersionView';

export const prismDispersionModule: PhysicsModuleDefinition = {
  id: 'prism-dispersion',
  title: '三棱镜折射与色散',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'n = sin i / sin r',
  summary: '白光七色色散 直角全反射棱镜 拖拽光源 临界角',
  component: PrismDispersionView,
};
