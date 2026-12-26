import { PhysicsModuleDefinition } from '../../../core/types';
import { InclinedConveyorExperiment } from './InclinedConveyorExperiment';

export const inclinedConveyorModule: PhysicsModuleDefinition = {
  id: 'inclined-conveyor',
  title: '倾斜传送带与划痕生热',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'Q = μmg cosθ x相对',
  summary: '双向滑行 划痕生热 电机耗能',
  component: InclinedConveyorExperiment,
};
