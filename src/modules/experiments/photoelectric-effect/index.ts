import { PhysicsModuleDefinition } from '../../../core/types';
import { PhotoelectricExperiment } from './PhotoelectricExperiment';

export const photoelectricEffectModule: PhysicsModuleDefinition = {
  id: 'photoelectric-effect',
  title: '光电效应实验',
  category: 'experiment',
  subject: 'atomic',
  tag: '原子物理',
  formula: 'Eₖ = hν - W₀',
  summary: '遏止电压 光电子轨迹 I-U 曲线',
  component: PhotoelectricExperiment,
};
