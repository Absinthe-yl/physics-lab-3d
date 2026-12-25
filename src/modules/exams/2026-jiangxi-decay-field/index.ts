import { PhysicsModuleDefinition } from '../../../core/types';
import { DecayExamView } from './DecayExamView';

export const jiangxiDecayFieldModule: PhysicsModuleDefinition = {
  id: '2026-jiangxi-decay-field',
  title: '铀核衰变与电磁双场',
  category: 'exam',
  subject: 'electromagnetism',
  tag: '第14题',
  examMeta: {
    paperName: '2026届江西省名校联盟高三阶段性教学质量监测卷(一)',
    questionNumber: '第14题',
    year: 2026,
    source: '江西省名校联盟',
    keywords: ['α衰变', '核反应', '铀238', '动量守恒', '匀强磁场', '螺旋运动', '平行板电容器', '带电粒子偏转'],
  },
  formula: '2R = d / 2',
  summary: 'α 衰变 磁场螺旋 电场相切',
  component: DecayExamView,
};
