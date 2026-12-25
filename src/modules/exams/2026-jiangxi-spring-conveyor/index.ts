import { PhysicsModuleDefinition } from '../../../core/types';
import { ExamView } from './ExamView';

export const jiangxiSpringConveyorModule: PhysicsModuleDefinition = {
  id: '2026-jiangxi-spring-conveyor',
  title: '弹簧弹射与传送带弹跳',
  category: 'exam',
  subject: 'mechanics',
  tag: '第15题',
  examMeta: {
    paperName: '2026届江西省名校联盟高三阶段性教学质量监测卷(一)',
    questionNumber: '第15题',
    year: 2026,
    source: '江西省名校联盟',
    keywords: ['弹簧', '动量守恒', '能量守恒', '传送带', '平抛运动', '碰撞冲量', '压轴题'],
  },
  formula: 'Eₚ = Eₖ + Q',
  summary: '弹簧动量 传送带返程 多次碰地',
  component: ExamView,
};
