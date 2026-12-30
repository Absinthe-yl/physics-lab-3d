import { PhysicsModuleDefinition } from '../../../core/types';
import { TroughCollisionView } from './TroughCollisionView';

export const chengduYizhenTroughCollisionModule: PhysicsModuleDefinition = {
  id: '2024-chengdu-yizhen-trough-collision',
  title: '半圆凹槽双电场与弹性碰撞',
  category: 'exam',
  subject: 'electromagnetism',
  tag: '第15题',
  examMeta: {
    paperName: '成都市2024级高中毕业班第一次诊断性检测',
    questionNumber: '第15题',
    year: 2026,
    source: '成都一诊',
    keywords: [
      '成都一诊',
      '2024级成都一诊',
      '半圆凹槽',
      '匀强电场',
      '弹性碰撞',
      '交换速度',
      '周期性碰撞',
      '动能定理',
    ],
  },
  formula: 'v乙 = √247 g t₀ / 2',
  summary: '半圆柱折返下落 等质量弹性碰撞 5 次相碰',
  component: TroughCollisionView,
};
