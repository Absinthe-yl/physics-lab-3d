import { PhysicsModuleDefinition } from '../../../core/types';
import { OpticalDiffractionExperiment } from './OpticalDiffractionExperiment';

export const opticalDiffractionModule: PhysicsModuleDefinition = {
  id: 'optical-diffraction',
  title: '单缝圆孔衍射与泊松亮斑',
  category: 'experiment',
  subject: 'optics',
  tag: '光学',
  formula: 'Δx₀ = 2Lλ / d',
  summary: '单缝条纹 圆孔艾里斑 泊松亮斑',
  component: OpticalDiffractionExperiment,
};
