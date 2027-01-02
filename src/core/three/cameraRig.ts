import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CameraPresetConfig } from '../types';

export interface CameraRigOptions {
  minDistance?: number;
  maxDistance?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  /** Minimum horizontal half-span (world units) kept framed on narrow/portrait screens */
  minHorizontalHalfSpan?: number;
}

/**
 * Reusable OrbitControls wrapper with smooth cubic-eased preset camera transitions
 * and automatic distance adaptation for tablet & mobile portrait aspect ratios.
 */
export class CameraRig {
  public readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private presets = new Map<string, CameraPresetConfig>();
  private activePresetId: string;
  private baseMaxDistance: number;
  private minHorizontalHalfSpan: number;

  private transition: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    progress: number;
  } | null = null;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    presets: CameraPresetConfig[],
    initialPresetId: string,
    options: CameraRigOptions = {}
  ) {
    this.camera = camera;
    this.activePresetId = initialPresetId;
    this.baseMaxDistance = options.maxDistance ?? 36;
    this.minHorizontalHalfSpan = options.minHorizontalHalfSpan ?? 0;
    presets.forEach((p) => this.presets.set(p.id, p));

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = options.minDistance ?? 4.0;
    this.controls.maxDistance = this.baseMaxDistance;
    this.controls.minPolarAngle = options.minPolarAngle ?? 0.12;
    this.controls.maxPolarAngle = options.maxPolarAngle ?? Math.PI * 0.49;

    const initial = this.presets.get(initialPresetId) ?? presets[0];
    if (initial) {
      const adapted = this.computeAdaptedPose(initial);
      this.camera.position.copy(adapted.position);
      this.controls.target.copy(adapted.target);
    }
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.transition = null;
    });
  }

  /**
   * Scales camera distance back smoothly when the viewport is narrower than desktop
   * so horizontal lab apparatuses never get clipped on portrait tablets or phones.
   */
  private computeAdaptedPose(preset: CameraPresetConfig): {
    position: THREE.Vector3;
    target: THREE.Vector3;
  } {
    const pos = new THREE.Vector3(...preset.position);
    const target = new THREE.Vector3(...preset.target);

    const requiredHalfSpan = preset.minHorizontalHalfSpan ?? this.minHorizontalHalfSpan;
    if (requiredHalfSpan <= 0 || preset.id === 'pivot') {
      this.controls.maxDistance = this.baseMaxDistance;
      return { position: pos, target };
    }

    const aspect = Math.max(this.camera.aspect, 0.35);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const halfHeightAtUnit = Math.tan(vFovRad / 2);
    const requiredDist = requiredHalfSpan / (halfHeightAtUnit * aspect);

    const offset = pos.clone().sub(target);
    const baseDist = offset.length();

    if (requiredDist > baseDist) {
      offset.multiplyScalar(requiredDist / baseDist);
      // Slightly lower target on very tall portrait screens so apparatus clears bottom dock
      if (aspect < 0.72) {
        target.y -= 0.75;
      } else if (aspect < 1.0) {
        target.y -= 0.3;
      }
      this.controls.maxDistance = Math.max(this.baseMaxDistance, requiredDist * 1.45);
      return { position: target.clone().add(offset), target };
    }

    this.controls.maxDistance = this.baseMaxDistance;
    return { position: pos, target };
  }

  public setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  public goToPreset(presetId: string): void {
    const preset = this.presets.get(presetId);
    if (!preset) return;
    this.activePresetId = presetId;
    const adapted = this.computeAdaptedPose(preset);
    this.transition = {
      fromPos: this.camera.position.clone(),
      toPos: adapted.position,
      fromTarget: this.controls.target.clone(),
      toTarget: adapted.target,
      progress: 0,
    };
  }

  public handleResize(): void {
    const preset = this.presets.get(this.activePresetId);
    if (!preset) return;
    const adapted = this.computeAdaptedPose(preset);
    this.camera.position.copy(adapted.position);
    this.controls.target.copy(adapted.target);
    this.transition = null;
    this.controls.update();
  }

  public update(dt: number): void {
    if (this.transition) {
      this.transition.progress = Math.min(1, this.transition.progress + dt * 2.8);
      const t = this.transition.progress;
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.transition.fromPos, this.transition.toPos, ease);
      this.controls.target.lerpVectors(
        this.transition.fromTarget,
        this.transition.toTarget,
        ease
      );
      if (t >= 1) this.transition = null;
    }
    this.controls.update();
  }

  public dispose(): void {
    this.controls.dispose();
  }
}
