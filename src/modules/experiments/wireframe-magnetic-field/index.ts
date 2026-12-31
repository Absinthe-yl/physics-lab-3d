import { PhysicsModuleDefinition } from '../../../core/types';
import { WireframeMagneticFieldExperiment } from './WireframeMagneticFieldExperiment';

export const wireframeMagneticFieldModule: PhysicsModuleDefinition = {
  id: 'wireframe-magnetic-field',
  title: '线框进出有界磁场',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'q = ΔΦ / R',
  summary: '矩形与三角线框 感应电流 安培力图像',
  component: WireframeMagneticFieldExperiment,
};
