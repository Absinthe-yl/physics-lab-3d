import { PhysicsModuleDefinition } from '../../../core/types';
import { HeartPrismView } from './HeartPrismView';

export const t8Jm01HeartPrismModule: PhysicsModuleDefinition = {
  id: '2026-t8-jm01-heart-prism',
  title: '心形透明工件全反射光路',
  category: 'exam',
  subject: 'optics',
  tag: '第13题',
  examMeta: {
    paperName: '2027届高三T8联考（八省12月联考）物理试卷（JM01）',
    questionNumber: '第13题',
    year: 2027,
    source: 'T8联考',
    keywords: [
      '2027届',
      '几何光学',
      '折射率',
      '全反射',
      '临界角',
      '心形玻璃砖',
      '等边三角形',
      '光程时间',
      'T8联考',
      'JM01',
    ],
  },
  formula: 't = 5√6 R / (2c)',
  summary: '折射求 n  60° 全反射  垂直 bc 边出射',
  component: HeartPrismView,
};
