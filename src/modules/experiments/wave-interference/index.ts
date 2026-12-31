import { PhysicsModuleDefinition } from '../../../core/types';
import { WaveInterferenceExperiment } from './WaveInterferenceExperiment';

export const waveInterferenceModule: PhysicsModuleDefinition = {
  id: 'wave-interference',
  title: '机械波的干涉与多普勒效应',
  category: 'experiment',
  subject: 'mechanics',
  tag: '力学',
  formula: 'Δr = kλ（同相加强）',
  summary: '双波源水面干涉 加强减弱区 多普勒频移',
  component: WaveInterferenceExperiment,
};
