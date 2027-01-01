import { PhysicsModuleDefinition } from '../../../core/types';
import { OilFilmMoleculeExperiment } from './OilFilmMoleculeExperiment';

export const oilFilmMoleculeModule: PhysicsModuleDefinition = {
  id: 'oil-film-molecule',
  title: '用油膜法估测油酸分子的大小',
  category: 'experiment',
  subject: 'thermodynamics',
  tag: '热学',
  formula: 'd = V / S',
  summary: '油膜散开 坐标方格数格 单分子层模型',
  component: OilFilmMoleculeExperiment,
};
