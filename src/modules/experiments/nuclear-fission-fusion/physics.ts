import { NuclearReactionConfig, NuclearReactionTelemetry } from './types';

export function evaluateNuclearReaction(
  config: NuclearReactionConfig
): NuclearReactionTelemetry {
  // Effective neutron multiplication factor k_eff controlled by cadmium rod depth
  const kEff = Math.max(0.35, 2.15 * (1 - config.controlRodDepth * 0.72));
  let fissionState: NuclearReactionTelemetry['fissionState'] = '临界稳态 稳定输出';
  if (kEff < 0.92) fissionState = '次临界 趋于熄灭';
  else if (kEff > 1.12) fissionState = '超临界 链式增殖';

  const fusionIgnited = config.plasmaTemp107K >= 10;

  if (config.mode === 'fission') {
    return {
      mode: 'fission',
      controlRodDepth: config.controlRodDepth,
      kEff,
      fissionState,
      plasmaTemp107K: config.plasmaTemp107K,
      fusionIgnited,
      reactionEquation: '²³⁵U + ¹n → ¹⁴¹Ba + ⁹²Kr + 3¹n',
      energyReleaseMev: 200.0,
      massDefectU: 0.215,
      energyPerNucleonMev: 0.85,
    };
  }

  return {
    mode: 'fusion',
    controlRodDepth: config.controlRodDepth,
    kEff,
    fissionState,
    plasmaTemp107K: config.plasmaTemp107K,
    fusionIgnited,
    reactionEquation: '²H + ³H → ⁴He + ¹n',
    energyReleaseMev: 17.6,
    massDefectU: 0.0189,
    energyPerNucleonMev: 3.52,
  };
}
