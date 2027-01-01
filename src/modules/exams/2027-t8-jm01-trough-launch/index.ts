import { PhysicsModuleDefinition } from '../../../core/types';
import { TroughLaunchView } from './TroughLaunchView';

export const t8Jm01TroughLaunchModule: PhysicsModuleDefinition = {
  id: '2027-t8-jm01-trough-launch',
  title: 'L形滑板凹弧与小球斜抛',
  category: 'exam',
  subject: 'mechanics',
  tag: '第14题',
  examMeta: {
    paperName: '2027届高三T8联考（八省12月联考）物理试卷（JM01）',
    questionNumber: '第14题',
    year: 2027,
    source: 'T8联考',
    keywords: [
      '2027届',
      'T8联考',
      '八省12月联考',
      'JM01',
      'L形滑板',
      '圆弧凹坑',
      '动量守恒',
      '机械能守恒',
      '斜抛运动',
      '相对速度',
      '最高点',
    ],
  },
  formula: 'h = (6+3√2)R/8',
  summary: '球板反冲动量守恒 圆弧最低点 相对速度45° 斜抛最高点',
  component: TroughLaunchView,
};
