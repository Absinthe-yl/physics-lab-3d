import { PhysicsModuleDefinition } from '../core/types';
import { chengduYizhenCylinderOverflowModule } from './exams/2024-chengdu-yizhen-cylinder-overflow';
import { chengduYizhenTroughCollisionModule } from './exams/2024-chengdu-yizhen-trough-collision';
import { hljJlLnNmKeplerFieldModule } from './exams/2025-hlj-jl-ln-nm-kepler-field';
import { jiangxiDecayFieldModule } from './exams/2026-jiangxi-decay-field';
import { jiangxiSpringConveyorModule } from './exams/2026-jiangxi-spring-conveyor';
import { t8Jm01FrameBounceModule } from './exams/2026-t8-jm01-frame-bounce';
import { t8Jm01HeartPrismModule } from './exams/2026-t8-jm01-heart-prism';
import { t8Jm01TroughLaunchModule } from './exams/2027-t8-jm01-trough-launch';
import { acGeneratorModule } from './experiments/ac-generator';
import { airTrackNewtonLawModule } from './experiments/air-track-newton-law';
import { batteryEmfInternalResistanceModule } from './experiments/battery-emf-internal-resistance';
import { binaryStarModule } from './experiments/binary-star';
import { blockPlankModule } from './experiments/block-plank';
import { boatRecoilModule } from './experiments/boat-recoil';
import { bohrHydrogenAtomModule } from './experiments/bohr-hydrogen-atom';
import { brickClampingModule } from './experiments/brick-clamping';
import { bulbIvCurveModule } from './experiments/bulb-iv-curve';
import { bulletBlockRampModule } from './experiments/bullet-block-ramp';
import { bungeeElasticCordModule } from './experiments/bungee-elastic-cord';
import { caliperMicrometerModule } from './experiments/caliper-micrometer';
import { capacitorChargeDischargeModule } from './experiments/capacitor-charge-discharge';
import { capacitorDynamicsModule } from './experiments/capacitor-dynamics';
import { circuitMeasurementModule } from './experiments/circuit-measurement';
import { collisionLabModule } from './experiments/collision-lab';
import { connectedBodiesModule } from './experiments/connected-bodies';
import { crossedFieldCycloidModule } from './experiments/crossed-field-cycloid';
import { cyclotronMassSpecModule } from './experiments/cyclotron-mass-spec';
import { decayCloudChamberModule } from './experiments/decay-cloud-chamber';
import { doubleSlitInterferenceModule } from './experiments/double-slit-interference';
import { dryingRackModule } from './experiments/drying-rack';
import { dualChargeFieldModule } from './experiments/dual-charge-field';
import { dynamicEquilibriumModule } from './experiments/dynamic-equilibrium';
import { eddyCurrentDampingModule } from './experiments/eddy-current-damping';
import { equivalentGravityFieldModule } from './experiments/equivalent-gravity-field';
import { fluidImpulseModule } from './experiments/fluid-impulse';
import { gasPumpVariableMassModule } from './experiments/gas-pump-variable-mass';
import { hallEffectModule } from './experiments/hall-effect';
import { idealGasCycleModule } from './experiments/ideal-gas-cycle';
import { inclinedConveyorModule } from './experiments/inclined-conveyor';
import { inclinedPlaneModule } from './experiments/inclined-plane';
import { isochronousCircleModule } from './experiments/isochronous-circle';
import { kinematicsPursuitModule } from './experiments/kinematics-pursuit';
import { lcOscillationModule } from './experiments/lc-oscillation';
import { lenzLawInductionModule } from './experiments/lenz-law-induction';
import { leverBalanceModule } from './experiments/lever-balance';
import { linkedRodProjectileModule } from './experiments/linked-rod-projectile';
import { locomotiveStartupModule } from './experiments/locomotive-startup';
import { magneticDynamicCircleModule } from './experiments/magnetic-dynamic-circle';
import { magneticFocusingModule } from './experiments/magnetic-focusing';
import { mechanicalEnergyConservationModule } from './experiments/mechanical-energy-conservation';
import { mercuryUTubeModule } from './experiments/mercury-u-tube';
import { molecularForceModule } from './experiments/molecular-force';
import { multimeterOhmmeterModule } from './experiments/multimeter-ohmmeter';
import { newtonSecondLawLabModule } from './experiments/newton-second-law-lab';
import { newtonsRingsModule } from './experiments/newtons-rings';
import { nuclearFissionFusionModule } from './experiments/nuclear-fission-fusion';
import { oilFilmMoleculeModule } from './experiments/oil-film-molecule';
import { opticalDiffractionModule } from './experiments/optical-diffraction';
import { oscilloscopeTubeModule } from './experiments/oscilloscope-tube';
import { overweightWeightlessModule } from './experiments/overweight-weightless';
import { parallelGlassRefractionModule } from './experiments/parallel-glass-refraction';
import { parallelogramForceLawModule } from './experiments/parallelogram-force-law';
import { photoelectricEffectModule } from './experiments/photoelectric-effect';
import { prismDispersionModule } from './experiments/prism-dispersion';
import { projectileMotionModule } from './experiments/projectile-motion';
import { riverCrossingPulleyModule } from './experiments/river-crossing-pulley';
import { rutherfordScatteringModule } from './experiments/rutherford-scattering';
import { satelliteOrbitModule } from './experiments/satellite-orbit';
import { selfInductionBulbModule } from './experiments/self-induction-bulb';
import { semicircleRefractionModule } from './experiments/semicircle-refraction';
import { simplePendulumModule } from './experiments/simple-pendulum';
import { singleRodRailModule } from './experiments/single-rod-rail';
import { slidingChainModule } from './experiments/sliding-chain';
import { springSeparationModule } from './experiments/spring-separation';
import { transformerTransmissionModule } from './experiments/transformer-transmission';
import { transverseWaveModule } from './experiments/transverse-wave';
import { turntableBowlBlocksModule } from './experiments/turntable-bowl-blocks';
import { unequalDoubleRodModule } from './experiments/unequal-double-rod';
import { verticalCircleModule } from './experiments/vertical-circle';
import { verticalCylinderPistonModule } from './experiments/vertical-cylinder-piston';
import { waveInterferenceModule } from './experiments/wave-interference';
import { wireframeMagneticFieldModule } from './experiments/wireframe-magnetic-field';

/**
 * 物理实验与试卷压轴题统一注册表
 * 新增模块只需：
 * 1. 在 src/modules/experiments/<slug>/ 或 src/modules/exams/<slug>/ 创建模块目录
 * 2. 导出 PhysicsModuleDefinition 并在下方数组中登记即可自动接入导航与路由
 */
export const PHYSICS_MODULES: PhysicsModuleDefinition[] = [
  // 力学
  airTrackNewtonLawModule,
  newtonSecondLawLabModule,
  mechanicalEnergyConservationModule,
  kinematicsPursuitModule,
  riverCrossingPulleyModule,
  springSeparationModule,
  boatRecoilModule,
  waveInterferenceModule,
  leverBalanceModule,
  dryingRackModule,
  isochronousCircleModule,
  dynamicEquilibriumModule,
  binaryStarModule,
  simplePendulumModule,
  blockPlankModule,
  inclinedConveyorModule,
  bulletBlockRampModule,
  linkedRodProjectileModule,
  brickClampingModule,
  locomotiveStartupModule,
  slidingChainModule,
  fluidImpulseModule,
  caliperMicrometerModule,
  verticalCircleModule,
  projectileMotionModule,
  overweightWeightlessModule,
  collisionLabModule,
  satelliteOrbitModule,
  connectedBodiesModule,
  inclinedPlaneModule,
  transverseWaveModule,
  bungeeElasticCordModule,
  turntableBowlBlocksModule,
  parallelogramForceLawModule,
  // 电磁学
  lenzLawInductionModule,
  bulbIvCurveModule,
  lcOscillationModule,
  batteryEmfInternalResistanceModule,
  multimeterOhmmeterModule,
  capacitorChargeDischargeModule,
  cyclotronMassSpecModule,
  transformerTransmissionModule,
  crossedFieldCycloidModule,
  wireframeMagneticFieldModule,
  equivalentGravityFieldModule,
  eddyCurrentDampingModule,
  magneticDynamicCircleModule,
  magneticFocusingModule,
  oscilloscopeTubeModule,
  capacitorDynamicsModule,
  unequalDoubleRodModule,
  hallEffectModule,
  dualChargeFieldModule,
  acGeneratorModule,
  singleRodRailModule,
  selfInductionBulbModule,
  circuitMeasurementModule,
  // 热学
  gasPumpVariableMassModule,
  oilFilmMoleculeModule,
  mercuryUTubeModule,
  idealGasCycleModule,
  molecularForceModule,
  verticalCylinderPistonModule,
  // 光学
  parallelGlassRefractionModule,
  doubleSlitInterferenceModule,
  prismDispersionModule,
  newtonsRingsModule,
  opticalDiffractionModule,
  semicircleRefractionModule,
  // 原子物理
  rutherfordScatteringModule,
  nuclearFissionFusionModule,
  photoelectricEffectModule,
  decayCloudChamberModule,
  bohrHydrogenAtomModule,
  // 热门试题模型
  t8Jm01HeartPrismModule,
  t8Jm01TroughLaunchModule,
  t8Jm01FrameBounceModule,
  chengduYizhenTroughCollisionModule,
  chengduYizhenCylinderOverflowModule,
  hljJlLnNmKeplerFieldModule,
  jiangxiSpringConveyorModule,
  jiangxiDecayFieldModule,
];

export const DEFAULT_MODULE_ID = leverBalanceModule.id;

export function findModuleById(id: string): PhysicsModuleDefinition {
  return PHYSICS_MODULES.find((m) => m.id === id) ?? PHYSICS_MODULES[0];
}
