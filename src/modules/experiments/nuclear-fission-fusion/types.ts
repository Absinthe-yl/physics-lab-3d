import { CameraPresetConfig, ProjectedPoint } from '../../../core/types';

export type NuclearMode = 'fission' | 'fusion';

export type NuclearPresetId = 'front' | 'oblique' | 'core';

export interface NuclearReactionConfig {
  mode: NuclearMode;
  /** Graphite/heavy-water moderator ON = slow thermal neutrons trigger U-235 fission; OFF = fast neutrons miss! */
  moderatorOn: boolean;
  /** Cadmium control rod insertion depth (0 = pulled out, 1 = fully inserted) */
  controlRodDepth: number;
  /** Fusion plasma temperature in 10^7 K (2 - 20) */
  plasmaTemp107K: number;
}

export interface NuclearReactionTelemetry {
  mode: NuclearMode;
  moderatorOn: boolean;
  controlRodDepth: number;
  kEff: number;
  fissionState: '无慢化剂 无法裂变' | '次临界 趋于熄灭' | '临界稳态 稳定输出' | '超临界 链式增殖';
  plasmaTemp107K: number;
  fusionIgnited: boolean;
  reactionEquation: string;
  energyReleaseMev: number;
  massDefectU: number;
  energyPerNucleonMev: number;
}

export interface NuclearReactionLabels {
  controlRod: ProjectedPoint;
  coreBadge: ProjectedPoint;
}

export const INITIAL_NUCLEAR_CONFIG: NuclearReactionConfig = {
  mode: 'fission',
  moderatorOn: true,
  controlRodDepth: 0.52,
  plasmaTemp107K: 15,
};

export const NUCLEAR_CAMERA_PRESETS: CameraPresetConfig[] = [
  {
    id: 'front',
    label: '正视',
    position: [0, 2.4, 9.6],
    target: [0, 2.2, 0],
  },
  {
    id: 'oblique',
    label: '斜视',
    position: [5.2, 4.1, 8.2],
    target: [0, 2.15, 0],
  },
  {
    id: 'core',
    label: '堆芯近景',
    position: [0, 2.35, 5.4],
    target: [0, 2.2, 0],
  },
];
