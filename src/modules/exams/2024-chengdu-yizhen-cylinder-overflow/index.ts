import { PhysicsModuleDefinition } from '../../../core/types';
import { OverflowExamView } from './OverflowExamView';

export const chengduYizhenCylinderOverflowModule: PhysicsModuleDefinition = {
  id: '2024-chengdu-yizhen-cylinder-overflow',
  title: '双阀门气缸液柱溢出极值',
  category: 'exam',
  subject: 'thermodynamics',
  tag: '第14题',
  examMeta: {
    paperName: '成都市2024级高中毕业班第一次诊断性检测',
    questionNumber: '第14题',
    year: 2026,
    source: '成都一诊',
    keywords: [
      '成都一诊',
      '2024级成都一诊',
      '竖直气缸',
      '双阀门',
      '液柱溢出',
      '理想气体状态方程',
      '二次函数极值',
      '最高温度',
    ],
  },
  formula: 'Tm = 661.5 K',
  summary: '双阀门气缸 液柱下降 溢出二次函数极值',
  component: OverflowExamView,
};
