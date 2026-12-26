import { PhysicsModuleDefinition } from '../../../core/types';
import { VerticalCylinderExperiment } from './VerticalCylinderExperiment';

export const verticalCylinderPistonModule: PhysicsModuleDefinition = {
  id: 'vertical-cylinder-piston',
  title: '竖直气缸与活塞模型',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'pV / T = C',
  summary: '砝码 弹簧联动 p-V 图与热力学第一定律',
  component: VerticalCylinderExperiment,
};
