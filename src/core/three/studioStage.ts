import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StudioStageOptions {
  background?: string;
  fogNear?: number;
  fogFar?: number;
  fov?: number;
  gridSize?: number;
  gridDivisions?: number;
  shadowExtent?: number;
}

export interface StudioStage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pmremGenerator: THREE.PMREMGenerator;
  resize: () => void;
  dispose: () => void;
}

/**
 * Creates a standardized bright laboratory 3D studio stage:
 * ACES Filmic tone mapping, RoomEnvironment PBR reflections, soft 3-point lighting,
 * matte shadow-receiving floor, and subtle architectural grid.
 */
export function createStudioStage(
  container: HTMLElement,
  options: StudioStageOptions = {}
): StudioStage {
  const {
    background = '#eff1f5',
    fogNear = 45,
    fogFar = 135,
    fov = 34,
    gridSize = 84,
    gridDivisions = 84,
    shadowExtent = 10,
  } = options;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1));
  renderer.domElement.style.touchAction = 'none';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  container.appendChild(renderer.domElement);

  const computeFogScale = (aspect: number) => {
    const refAspect = 1.35;
    if (aspect >= refAspect) return 1;
    return Math.min(3.2, refAspect / Math.max(aspect, 0.35));
  };

  const initialAspect = container.clientWidth / Math.max(container.clientHeight, 1);
  const initialFogScale = computeFogScale(initialAspect);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const fog = new THREE.Fog(
    background,
    fogNear * initialFogScale,
    fogFar * initialFogScale
  );
  scene.fog = fog;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.52;

  const camera = new THREE.PerspectiveCamera(
    fov,
    initialAspect,
    0.1,
    220
  );

  // Studio 3-point lighting
  const hemi = new THREE.HemisphereLight('#ffffff', '#d8dee9', 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fffdf8', 1.35);
  keyLight.position.set(6.5, 14.5, 9.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 38;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.radius = 3.2;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#dbeafe', 0.42);
  fillLight.position.set(-9, 6, 5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#ffffff', 0.38);
  rimLight.position.set(0, 8, -10);
  scene.add(rimLight);

  // Matte floor & subtle laboratory grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({
      color: '#f2f4f7',
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(gridSize, gridDivisions, '#cbd5e1', '#e2e8f0');
  grid.position.y = 0.004;
  const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
  mats.forEach((m) => {
    m.transparent = true;
    m.opacity = 0.55;
  });
  scene.add(grid);

  const resize = () => {
    const w = container.clientWidth;
    const h = Math.max(container.clientHeight, 1);
    const aspect = w / h;
    const fogScale = computeFogScale(aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    fog.near = fogNear * fogScale;
    fog.far = fogFar * fogScale;
    renderer.setSize(w, h);
  };

  const dispose = () => {
    pmremGenerator.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return { renderer, scene, camera, pmremGenerator, resize, dispose };
}
