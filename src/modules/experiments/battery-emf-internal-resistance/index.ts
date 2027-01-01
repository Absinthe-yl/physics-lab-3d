import { PhysicsModuleDefinition } from '../../../core/types';
import { EmfLabView } from './EmfLabView';

export const batteryEmfInternalResistanceModule: PhysicsModuleDefinition = {
  id: 'battery-emf-internal-resistance',
  title: '测定电源电动势和内阻',
  category: 'experiment',
  subject: 'electromagnetism',
  tag: '必考实验',
  formula: 'U = E - Ir',
  summary: '伏安法内外接  安阻法  U-I 误差对比',
  component: EmfLabView,
};
