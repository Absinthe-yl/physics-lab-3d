import { PhysicsModuleDefinition } from '../../../core/types';
import { AirTrackView } from './AirTrackView';

export const airTrackNewtonLawModule: PhysicsModuleDefinition = {
  id: 'air-track-newton-law',
  title: '气垫导轨与光电门验证牛顿第二定律',
  category: 'experiment',
  subject: 'mechanics',
  tag: '必考实验',
  formula: 'a = (v₂² - v₁²) / (2x)',
  summary: '调水平检验  光电门测速  m ≪ M 图像弯曲',
  component: AirTrackView,
};
