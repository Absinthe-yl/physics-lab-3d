import * as THREE from 'three';
import { ProjectedPoint } from '../types';

const _tempVec = new THREE.Vector3();

/**
 * Projects a 3D world position onto 2D viewport pixel coordinates.
 */
export function projectWorldToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  container: HTMLElement
): ProjectedPoint {
  _tempVec.copy(worldPos).project(camera);
  const w = container.clientWidth;
  const h = container.clientHeight;
  return {
    x: (_tempVec.x * 0.5 + 0.5) * w,
    y: (-_tempVec.y * 0.5 + 0.5) * h,
    visible: _tempVec.z < 1 && _tempVec.z > -1,
  };
}

/**
 * Imperatively positions a floating 2D DOM badge at 60fps with zero React re-renders.
 */
export function applyProjectedStyle(
  el: HTMLElement | null,
  pt: ProjectedPoint
): void {
  if (!el) return;
  if (!pt.visible) {
    el.style.opacity = '0';
    return;
  }
  el.style.opacity = '1';
  el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -50%)`;
}
