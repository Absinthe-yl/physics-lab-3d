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
  // Keep projected pills inside the viewport: anchors near an edge would
  // otherwise push part of the label (or the whole text) off-screen. If the
  // anchor itself is clearly outside the view, hide the pill instead of
  // cluttering the edge.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const pad = 6;
  if (
    pt.x < -w / 2 - pad ||
    pt.x > vw + w / 2 + pad ||
    pt.y < -h / 2 - pad ||
    pt.y > vh + h / 2 + pad
  ) {
    el.style.opacity = '0';
    return;
  }
  const halfW = Math.min(w / 2, vw / 2 - pad);
  const halfH = Math.min(h / 2, vh / 2 - pad);
  const x = Math.min(Math.max(pt.x, halfW + pad), vw - halfW - pad);
  const y = Math.min(Math.max(pt.y, halfH + pad), vh - halfH - pad);
  el.style.opacity = '1';
  // Center with the standalone `translate` property. Tailwind v4 emits
  // -translate-x-1/2 / -translate-y-1/2 as that same property, so keeping
  // it inline here overrides any utility class and prevents the label from
  // being offset twice (once by CSS, once by this function).
  el.style.translate = '-50% -50%';
  el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}
