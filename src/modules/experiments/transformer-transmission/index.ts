import { PhysicsModuleDefinition } from '../../../core/types';
import { TransformerTransmissionExperiment } from './TransformerTransmissionExperiment';

export const transformerTransmissionModule: PhysicsModuleDefinition = {
  id: 'transformer-transmission',
  title: '理想变压器与远距离输电',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'P损 = (P / U)² R线',
  summary: '升压降压铁芯 输电损耗 动态负载',
  component: TransformerTransmissionExperiment,
};
