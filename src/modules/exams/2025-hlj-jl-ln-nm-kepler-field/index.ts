import { PhysicsModuleDefinition } from '../../../core/types';
import { KeplerFieldView } from './KeplerFieldView';

export const hljJlLnNmKeplerFieldModule: PhysicsModuleDefinition = {
  id: '2025-hlj-jl-ln-nm-kepler-field',
  title: '磁场与点电荷椭圆轨道',
  category: 'exam',
  subject: 'electromagnetism',
  tag: '第15题',
  examMeta: {
    paperName: '2025年黑龙江、吉林、辽宁、内蒙古高考真题',
    questionNumber: '第15题',
    year: 2025,
    source: '黑吉辽蒙高考物理',
    keywords: [
      '匀强磁场',
      '洛伦兹力',
      '点电荷',
      '库仑力',
      '椭圆轨道',
      '开普勒第三定律',
      '机械能守恒',
      '黑吉辽蒙',
    ],
  },
  formula: 't₂ = 2√3πBy₀³ / (3kq)',
  summary: '磁场圆弧 中心负电荷 开普勒半周期',
  component: KeplerFieldView,
};
