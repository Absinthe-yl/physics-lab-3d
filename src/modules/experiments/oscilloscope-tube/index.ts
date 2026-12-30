import { PhysicsModuleDefinition } from '../../../core/types';
import { OscilloscopeTubeView } from './OscilloscopeTubeView';

export const oscilloscopeTubeModule: PhysicsModuleDefinition = {
  id: 'oscilloscope-tube',
  title: '示波管',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '电磁学',
  formula: 'y = U₂L² / (4dU₁)',
  summary: '电子枪 XY正交偏转 直流拖光斑 交流扫描正弦波',
  component: OscilloscopeTubeView,
};
