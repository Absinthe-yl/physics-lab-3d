import { PhysicsModuleDefinition } from '../../../core/types';
import { IsochronousCircleExperiment } from './IsochronousCircleExperiment';

export const isochronousCircleModule: PhysicsModuleDefinition = {
  id: 'isochronous-circle',
  title: '等时圆与同底斜面',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 't = √(4R / g)',
  summary: '等时弦轨 同底对比 拖拽倾角',
  component: IsochronousCircleExperiment,
};
