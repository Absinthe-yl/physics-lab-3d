import { PhysicsModuleDefinition } from '../../../core/types';
import { FrameBounceView } from './FrameBounceView';

export const t8Jm01FrameBounceModule: PhysicsModuleDefinition = {
  id: '2026-t8-jm01-frame-bounce',
  title: '线框平抛入磁场触地反弹',
  category: 'exam',
  subject: 'electromagnetism',
  tag: '第15题',
  examMeta: {
    paperName: '2027届高三T8联考（八省12月联考）物理试卷（JM01）',
    questionNumber: '第15题',
    year: 2027,
    source: 'T8联考',
    keywords: [
      '2027届',
      '电磁感应',
      '线框进出磁场',
      '平抛运动',
      '匀速进入',
      '触地反弹',
      '摩擦冲量',
      '动量定理',
      '焦耳热',
      'T8联考',
      'JM01',
    ],
  },
  formula: 'Q = 239/32 J ≈ 7.47 J',
  summary: '匀速进磁场  触地摩擦冲量  空中穿出 NP',
  component: FrameBounceView,
};
