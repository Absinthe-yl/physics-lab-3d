import * as THREE from 'three';
import { CameraRig } from '../../../core/three/cameraRig';
import { projectWorldToScreen } from '../../../core/three/projection';
import { createStudioStage, StudioStage } from '../../../core/three/studioStage';
import { ProjectedPoint } from '../../../core/types';
import {
  clampIncidentAngleDeg,
  computeSlabRayGeometry,
  solveParallelGlass,
} from './physics';
import {
  createDrawingPaperTexture,
  createNameplateTexture,
  createWoodBoardTexture,
  drawOpticalPaperCanvas,
} from './textures';
import {
  BOARD_D,
  BOARD_H,
  BOARD_W,
  CM_TO_WORLD,
  GLASS_H,
  GLASS_W,
  HANDLE_RADIUS,
  ORIGIN_X,
  PAPER_D,
  PAPER_W,
  PAPER_Y,
  PARALLEL_GLASS_CAMERA_PRESETS,
  ParallelGlassCameraPresetId,
  ParallelGlassConfig,
  ParallelGlassTelemetry,
} from './types';

export interface ParallelGlassLabels {
  incidentLabel: ProjectedPoint;
  refractedLabel: ProjectedPoint;
  exitLabel: ProjectedPoint;
  deltaXLabel: ProjectedPoint;
  errorLabel: ProjectedPoint;
}

export interface ParallelGlassSceneCallbacks {
  onTelemetry: (telemetry: ParallelGlassTelemetry) => void;
  onLabels: (labels: ParallelGlassLabels) => void;
  onConfigDrag: (patch: Partial<ParallelGlassConfig>) => void;
}

const Y_BEAM = PAPER_Y + GLASS_H * 0.46;
const Y_LINE = PAPER_Y + 0.022;
const Y_ARROW = PAPER_Y + 0.036;

export class ParallelGlassScene {
  private container: HTMLElement;
  private stage: StudioStage;
  private cameraRig: CameraRig;
  private callbacks: ParallelGlassSceneCallbacks;

  private config: ParallelGlassConfig;
  private telemetry: ParallelGlassTelemetry;
  private lastThicknessCm: number;

  // Dynamic paper canvas & texture
  private paperCanvas: HTMLCanvasElement;
  private paperTexture: THREE.CanvasTexture;

  // Glass brick
  private glassMesh: THREE.Mesh;
  private glassEdges: THREE.LineSegments;

  // Ray mode objects
  private rayGroup = new THREE.Group();
  private laserGroup = new THREE.Group();
  private incidentBeam: THREE.Mesh;
  private incidentGlow: THREE.Mesh;
  private internalBeam: THREE.Mesh;
  private internalGlow: THREE.Mesh;
  private exitBeam: THREE.Mesh;
  private exitGlow: THREE.Mesh;
  private reflectedBeam: THREE.Mesh;

  // Shared geometric overlays (virtual extension, Δx arrow, angle arcs)
  private virtualLine: THREE.Line;
  private deltaXGroup = new THREE.Group();
  private deltaXShaft: THREE.Mesh;
  private deltaXHeadA: THREE.Mesh;
  private deltaXHeadB: THREE.Mesh;
  private rightAngleMark: THREE.Line;
  private arcIncident: THREE.Line;
  private arcRefracted: THREE.Line;

  // Pin-sighting mode objects
  private pinsGroup = new THREE.Group();
  private pinP1: THREE.Group;
  private pinP2: THREE.Group;
  private pinP3: THREE.Group;
  private pinP4: THREE.Group;
  private pinTraceLine: THREE.Line;

  // Outward boundary shift error overlay
  private errorGroup = new THREE.Group();
  private errorBoundaryLine: THREE.Line;
  private errorRayLine: THREE.Line;
  private errorDotMesh: THREE.Mesh;

  // Direct 3D drag handle (invisible hit sphere + visual ring on paper)
  private dragHitMesh: THREE.Mesh;
  private dragHaloMesh: THREE.Mesh;
  private isDragging = false;
  private isHovering = false;
  private pointerDownOnCanvas = false;

  // Reusable raycaster & vectors
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private paperPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PAPER_Y);
  private intersectPt = new THREE.Vector3();

  // Label anchor world positions
  private anchorIncident = new THREE.Vector3();
  private anchorRefracted = new THREE.Vector3();
  private anchorExit = new THREE.Vector3();
  private anchorDeltaX = new THREE.Vector3();
  private anchorError = new THREE.Vector3();
  private showDeltaXLabel = true;
  private showErrorLabel = false;

  private rafId = 0;
  private lastTime = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: ParallelGlassConfig,
    callbacks: ParallelGlassSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.telemetry = solveParallelGlass(this.config);
    this.lastThicknessCm = this.config.thicknessCm;
    this.callbacks = callbacks;

    this.stage = createStudioStage(container, {
      background: '#eff1f5',
      shadowExtent: 10,
      fov: 34,
    });

    const maxAniso = this.stage.renderer.capabilities.getMaxAnisotropy();

    this.cameraRig = new CameraRig(
      this.stage.camera,
      this.stage.renderer.domElement,
      PARALLEL_GLASS_CAMERA_PRESETS,
      'oblique',
      {
        minDistance: 3.4,
        maxDistance: 24,
        minPolarAngle: 0.08,
        maxPolarAngle: Math.PI * 0.47,
        minHorizontalHalfSpan: 5.8,
      }
    );

    // 1. Wooden drawing board + white paper + thumbtacks + front nameplate
    const { canvas, texture } = createDrawingPaperTexture(
      PAPER_W,
      PAPER_D,
      (this.config.thicknessCm * CM_TO_WORLD) / 2,
      ORIGIN_X,
      maxAniso
    );
    this.paperCanvas = canvas;
    this.paperTexture = texture;
    this.buildBoardAndPaper(maxAniso);

    // 2. Crystal-clear rectangular parallel glass brick
    const glassBuilt = this.buildGlassBrick();
    this.glassMesh = glassBuilt.mesh;
    this.glassEdges = glassBuilt.edges;

    // 3. Laser emitter + optical beams (ray mode)
    const beams = this.buildRayModeObjects();
    this.incidentBeam = beams.incidentBeam;
    this.incidentGlow = beams.incidentGlow;
    this.internalBeam = beams.internalBeam;
    this.internalGlow = beams.internalGlow;
    this.exitBeam = beams.exitBeam;
    this.exitGlow = beams.exitGlow;
    this.reflectedBeam = beams.reflectedBeam;
    this.stage.scene.add(this.rayGroup);

    // 4. Virtual straight extension, Δx emerald double-arrow, angle arcs
    this.virtualLine = this.buildDashedLine('#475569', 0.22, 0.14);
    this.stage.scene.add(this.virtualLine);

    const arrowObjs = this.buildDeltaXArrow();
    this.deltaXShaft = arrowObjs.shaft;
    this.deltaXHeadA = arrowObjs.headA;
    this.deltaXHeadB = arrowObjs.headB;
    this.rightAngleMark = arrowObjs.rightAngleMark;
    this.stage.scene.add(this.deltaXGroup);

    this.arcIncident = this.buildSolidLine('#e11d48');
    this.arcRefracted = this.buildSolidLine('#0284c7');
    this.stage.scene.add(this.arcIncident, this.arcRefracted);

    // 5. Four metallic optical pins (pins mode)
    this.pinP1 = this.createOpticalPin('#e11d48');
    this.pinP2 = this.createOpticalPin('#f43f5e');
    this.pinP3 = this.createOpticalPin('#059669');
    this.pinP4 = this.createOpticalPin('#10b981');
    this.pinTraceLine = this.buildSolidLine('#334155');
    this.pinsGroup.add(
      this.pinP1,
      this.pinP2,
      this.pinP3,
      this.pinP4,
      this.pinTraceLine
    );
    this.stage.scene.add(this.pinsGroup);

    // 6. Outward boundary shift error overlay (pins mode)
    this.errorBoundaryLine = this.buildDashedLine('#ea580c', 0.2, 0.12);
    this.errorRayLine = this.buildDashedLine('#ea580c', 0.18, 0.1);
    this.errorDotMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.03, 20),
      new THREE.MeshBasicMaterial({ color: '#ea580c' })
    );
    this.errorGroup.add(
      this.errorBoundaryLine,
      this.errorRayLine,
      this.errorDotMesh
    );
    this.stage.scene.add(this.errorGroup);

    // 7. Direct 3D drag handle (invisible generous hit sphere + subtle paper ring)
    this.dragHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.stage.scene.add(this.dragHitMesh);

    this.dragHaloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.33, 36),
      new THREE.MeshBasicMaterial({
        color: '#e11d48',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    this.dragHaloMesh.rotation.x = -Math.PI / 2;
    this.stage.scene.add(this.dragHaloMesh);

    // Sync initial geometry & notify React
    this.syncVisuals();
    this.callbacks.onTelemetry(this.telemetry);

    // Pointer interaction listeners
    const dom = this.stage.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => {
      this.stage.resize();
      this.cameraRig.handleResize();
    });
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private buildBoardAndPaper(maxAniso: number): void {
    const woodTex = createWoodBoardTexture(BOARD_W, BOARD_D, maxAniso);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    const sideWoodMat = new THREE.MeshStandardMaterial({
      color: '#c8a77e',
      roughness: 0.82,
      metalness: 0.02,
    });

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_W, BOARD_H, BOARD_D),
      [sideWoodMat, sideWoodMat, woodMat, sideWoodMat, sideWoodMat, sideWoodMat]
    );
    board.position.set(0, BOARD_H / 2, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    this.stage.scene.add(board);

    // White drawing paper with polygonOffset to prevent z-fighting
    const paperMat = new THREE.MeshStandardMaterial({
      map: this.paperTexture,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(PAPER_W, PAPER_D),
      paperMat
    );
    paper.rotation.x = -Math.PI / 2;
    paper.position.set(0, PAPER_Y, 0);
    paper.receiveShadow = true;
    this.stage.scene.add(paper);

    // 4 brass thumbtacks holding the drawing paper
    const tackMat = new THREE.MeshStandardMaterial({
      color: '#d4a648',
      roughness: 0.28,
      metalness: 0.85,
    });
    const tackGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.04, 24);
    const corners: [number, number][] = [
      [-PAPER_W / 2 + 0.32, -PAPER_D / 2 + 0.32],
      [PAPER_W / 2 - 0.32, -PAPER_D / 2 + 0.32],
      [-PAPER_W / 2 + 0.32, PAPER_D / 2 - 0.32],
      [PAPER_W / 2 - 0.32, PAPER_D / 2 - 0.32],
    ];
    corners.forEach(([x, z]) => {
      const tack = new THREE.Mesh(tackGeo, tackMat);
      tack.position.set(x, PAPER_Y + 0.02, z);
      tack.castShadow = true;
      this.stage.scene.add(tack);
    });

    // Dedicated front engraved nameplate (strict 1:1 aspect ratio)
    const plateW = 3.8;
    const plateH = 0.32;
    const plateTex = createNameplateTexture(plateW, plateH, maxAniso);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(plateW, plateH),
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.42,
        metalness: 0.35,
      })
    );
    plate.position.set(0, BOARD_H * 0.52, BOARD_D / 2 + 0.012);
    this.stage.scene.add(plate);
  }

  private buildGlassBrick(): {
    mesh: THREE.Mesh;
    edges: THREE.LineSegments;
  } {
    const geo = new THREE.BoxGeometry(GLASS_W, GLASS_H, 1.0);
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transmission: 0.84,
      opacity: 1,
      transparent: true,
      roughness: 0.04,
      metalness: 0.0,
      ior: 1.5,
      thickness: 1.5,
      attenuationColor: new THREE.Color('#bae6fd'),
      attenuationDistance: 4.8,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, PAPER_Y + GLASS_H / 2 + 0.002, 0);
    mesh.renderOrder = 2;
    this.stage.scene.add(mesh);

    const edgesGeo = new THREE.EdgesGeometry(geo);
    const edgesMat = new THREE.LineBasicMaterial({
      color: '#0284c7',
      transparent: true,
      opacity: 0.52,
    });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    edges.position.copy(mesh.position);
    edges.renderOrder = 3;
    this.stage.scene.add(edges);

    return { mesh, edges };
  }

  private buildRayModeObjects() {
    // Sleek anodized laser pointer body
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.32,
      metalness: 0.72,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.88,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#e11d48',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });

    // Laser oriented along +Z in local space
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.125, 0.86, 24),
      bodyMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -0.43);
    barrel.castShadow = true;

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.122, 0.122, 0.1, 24),
      ringMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, -0.05);

    const emitter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.04, 20),
      tipMat
    );
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, 0, 0.02);

    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, Y_BEAM - PAPER_Y, 20),
      bodyMat
    );
    stand.position.set(0, -(Y_BEAM - PAPER_Y) / 2, -0.42);
    stand.castShadow = true;

    this.laserGroup.add(barrel, collar, emitter, stand);
    this.rayGroup.add(this.laserGroup);

    const makeBeam = (color: string, radius: number, opacity: number) => {
      const geo = new THREE.CylinderGeometry(radius, radius, 1, 14);
      geo.rotateX(Math.PI / 2); // Align along +Z
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 4;
      this.rayGroup.add(mesh);
      return mesh;
    };

    const incidentBeam = makeBeam('#e11d48', 0.028, 1);
    const incidentGlow = makeBeam('#fb7185', 0.068, 0.26);
    const internalBeam = makeBeam('#be123c', 0.026, 0.95);
    const internalGlow = makeBeam('#f43f5e', 0.062, 0.22);
    const exitBeam = makeBeam('#e11d48', 0.028, 1);
    const exitGlow = makeBeam('#fb7185', 0.068, 0.26);
    const reflectedBeam = makeBeam('#f59e0b', 0.018, 0.32);

    return {
      incidentBeam,
      incidentGlow,
      internalBeam,
      internalGlow,
      exitBeam,
      exitGlow,
      reflectedBeam,
    };
  }

  private createOpticalPin(headColor: string): THREE.Group {
    const group = new THREE.Group();
    const shaftH = 1.15;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.016, shaftH, 16),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.22,
        metalness: 0.92,
      })
    );
    shaft.position.y = shaftH / 2;
    shaft.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 20, 20),
      new THREE.MeshStandardMaterial({
        color: headColor,
        roughness: 0.18,
        metalness: 0.1,
      })
    );
    head.position.y = shaftH + 0.05;
    head.castShadow = true;

    // Small ink pinhole ring on paper
    const pinhole = new THREE.Mesh(
      new THREE.RingGeometry(0.04, 0.085, 20),
      new THREE.MeshBasicMaterial({
        color: headColor,
        side: THREE.DoubleSide,
      })
    );
    pinhole.rotation.x = -Math.PI / 2;
    pinhole.position.y = 0.014;

    group.add(shaft, head, pinhole);
    return group;
  }

  private buildDashedLine(
    color: string,
    dashSize: number,
    gapSize: number
  ): THREE.Line {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineDashedMaterial({
      color,
      dashSize,
      gapSize,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 3;
    return line;
  }

  private buildSolidLine(color: string): THREE.Line {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 3;
    return line;
  }

  private buildDeltaXArrow() {
    const emeraldMat = new THREE.MeshBasicMaterial({ color: '#059669' });
    const shaftGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 12);
    shaftGeo.rotateX(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, emeraldMat);

    const coneGeo = new THREE.ConeGeometry(0.078, 0.2, 16);
    coneGeo.rotateX(Math.PI / 2);
    const headA = new THREE.Mesh(coneGeo, emeraldMat);
    const headB = new THREE.Mesh(coneGeo, emeraldMat);

    const rightAngleMark = this.buildSolidLine('#059669');
    this.deltaXGroup.add(shaft, headA, headB, rightAngleMark);
    return { shaft, headA, headB, rightAngleMark };
  }

  private positionCylinderBetween(
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3
  ): void {
    const dist = start.distanceTo(end);
    if (dist < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.scale.set(1, 1, dist);
    mesh.lookAt(end);
  }

  private updateLinePoints(
    line: THREE.Line,
    points: THREE.Vector3[],
    dashed = false
  ): void {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    if (dashed) {
      line.computeLineDistances();
    }
  }

  public updateConfig(nextConfig: ParallelGlassConfig): void {
    this.config = { ...nextConfig };
    this.telemetry = solveParallelGlass(this.config);

    // Redraw paper lines aa' & bb' whenever glass thickness d changes
    if (Math.abs(this.config.thicknessCm - this.lastThicknessCm) > 0.001) {
      this.lastThicknessCm = this.config.thicknessCm;
      const halfD = (this.config.thicknessCm * CM_TO_WORLD) / 2;
      drawOpticalPaperCanvas(
        this.paperCanvas,
        PAPER_W,
        PAPER_D,
        halfD,
        ORIGIN_X
      );
      this.paperTexture.needsUpdate = true;
    }

    this.syncVisuals();
    this.callbacks.onTelemetry(this.telemetry);
  }

  public setCameraPreset(presetId: ParallelGlassCameraPresetId): void {
    this.cameraRig.goToPreset(presetId);
  }

  private syncVisuals(): void {
    const geom = computeSlabRayGeometry(this.telemetry);
    const dWorld = this.telemetry.thicknessCm * CM_TO_WORLD;

    // 1. Scale glass brick thickness along Z
    this.glassMesh.scale.set(1, 1, dWorld);
    this.glassEdges.scale.set(1, 1, dWorld);
    const glassMat = this.glassMesh.material as THREE.MeshPhysicalMaterial;
    glassMat.ior = this.telemetry.refractiveIndex;

    const O = new THREE.Vector3(geom.pointO.x, Y_BEAM, geom.pointO.z);
    const OExit = new THREE.Vector3(geom.pointExit.x, Y_BEAM, geom.pointExit.z);
    const dirInc = new THREE.Vector3(geom.dirIncident.x, 0, geom.dirIncident.z);
    const dirPerp = new THREE.Vector3(geom.dirPerp.x, 0, geom.dirPerp.z);

    // Handle position (laser aperture / P₁)
    const handlePosXZ = new THREE.Vector3(
      geom.pointO.x - HANDLE_RADIUS * geom.dirIncident.x,
      Y_BEAM,
      geom.pointO.z - HANDLE_RADIUS * geom.dirIncident.z
    );

    this.dragHitMesh.position.set(handlePosXZ.x, PAPER_Y + 0.55, handlePosXZ.z);
    this.dragHaloMesh.position.set(handlePosXZ.x, PAPER_Y + 0.018, handlePosXZ.z);

    const isRayMode = this.config.mode === 'ray';
    this.rayGroup.visible = isRayMode;
    this.pinsGroup.visible = !isRayMode;

    // 2. Ray mode: laser + beams
    if (isRayMode) {
      this.laserGroup.position.copy(handlePosXZ);
      this.laserGroup.lookAt(O);

      const exitEnd = OExit.clone().addScaledVector(dirInc, 2.35);
      this.positionCylinderBetween(this.incidentBeam, handlePosXZ, O);
      this.positionCylinderBetween(this.incidentGlow, handlePosXZ, O);
      this.positionCylinderBetween(this.internalBeam, O, OExit);
      this.positionCylinderBetween(this.internalGlow, O, OExit);
      this.positionCylinderBetween(this.exitBeam, OExit, exitEnd);
      this.positionCylinderBetween(this.exitGlow, OExit, exitEnd);

      // Faint Fresnel reflection at upper face
      const reflEnd = new THREE.Vector3(
        O.x + 1.9 * geom.dirIncident.x,
        Y_BEAM,
        O.z - 1.9 * geom.dirIncident.z
      );
      this.positionCylinderBetween(this.reflectedBeam, O, reflEnd);
      this.reflectedBeam.visible = this.telemetry.incidentAngleDeg >= 1;
    }

    // 3. Pins mode: P₁, P₂, P₃, P₄ + ink trace
    if (!isRayMode) {
      const p1X = geom.pointO.x - HANDLE_RADIUS * geom.dirIncident.x;
      const p1Z = geom.pointO.z - HANDLE_RADIUS * geom.dirIncident.z;
      const p2X = geom.pointO.x - 1.08 * geom.dirIncident.x;
      const p2Z = geom.pointO.z - 1.08 * geom.dirIncident.z;
      const p3X = geom.pointExit.x + 1.02 * geom.dirIncident.x;
      const p3Z = geom.pointExit.z + 1.02 * geom.dirIncident.z;
      const p4X = geom.pointExit.x + 2.08 * geom.dirIncident.x;
      const p4Z = geom.pointExit.z + 2.08 * geom.dirIncident.z;

      this.pinP1.position.set(p1X, PAPER_Y, p1Z);
      this.pinP2.position.set(p2X, PAPER_Y, p2Z);
      this.pinP3.position.set(p3X, PAPER_Y, p3Z);
      this.pinP4.position.set(p4X, PAPER_Y, p4Z);

      this.updateLinePoints(this.pinTraceLine, [
        new THREE.Vector3(p1X, Y_LINE, p1Z),
        new THREE.Vector3(geom.pointO.x, Y_LINE, geom.pointO.z),
        new THREE.Vector3(geom.pointExit.x, Y_LINE, geom.pointExit.z),
        new THREE.Vector3(
          geom.pointExit.x + 2.35 * geom.dirIncident.x,
          Y_LINE,
          geom.pointExit.z + 2.35 * geom.dirIncident.z
        ),
      ]);
    }

    // 4. Virtual straight extension of incident ray (O -> past exit)
    const virtLen = dWorld / Math.max(Math.cos((this.telemetry.incidentAngleDeg * Math.PI) / 180), 0.25) + 2.25;
    const virtEnd = new THREE.Vector3(
      geom.pointO.x + Math.min(virtLen, 6.2) * geom.dirIncident.x,
      Y_LINE,
      geom.pointO.z + Math.min(virtLen, 6.2) * geom.dirIncident.z
    );
    this.updateLinePoints(
      this.virtualLine,
      [new THREE.Vector3(geom.pointO.x, Y_LINE, geom.pointO.z), virtEnd],
      true
    );

    // 5. Glowing emerald perpendicular double-arrow for exact lateral shift Δx
    const showDeltaX = this.telemetry.incidentAngleDeg >= 1.5;
    this.deltaXGroup.visible = showDeltaX;
    this.showDeltaXLabel = showDeltaX;
    if (showDeltaX) {
      const sDownstream = 1.18;
      const ptA = new THREE.Vector3(
        geom.pointExit.x + sDownstream * geom.dirIncident.x,
        Y_ARROW,
        geom.pointExit.z + sDownstream * geom.dirIncident.z
      );
      const ptB = ptA.clone().addScaledVector(dirPerp, geom.lateralShiftWorld);

      const arrowHeadLen = Math.min(0.18, geom.lateralShiftWorld * 0.35);
      const shaftStart = ptA.clone().addScaledVector(dirPerp, arrowHeadLen * 0.5);
      const shaftEnd = ptB.clone().addScaledVector(dirPerp, -arrowHeadLen * 0.5);

      this.positionCylinderBetween(this.deltaXShaft, shaftStart, shaftEnd);

      this.deltaXHeadA.position
        .copy(ptA)
        .addScaledVector(dirPerp, arrowHeadLen * 0.5);
      this.deltaXHeadA.lookAt(ptA.clone().addScaledVector(dirPerp, -1));

      this.deltaXHeadB.position
        .copy(ptB)
        .addScaledVector(dirPerp, -arrowHeadLen * 0.5);
      this.deltaXHeadB.lookAt(ptB.clone().addScaledVector(dirPerp, 1));

      // Tiny right-angle corner square at ptA
      const sq = Math.min(0.16, geom.lateralShiftWorld * 0.28);
      const c1 = ptA.clone().addScaledVector(dirInc, -sq);
      const c2 = c1.clone().addScaledVector(dirPerp, sq);
      const c3 = ptA.clone().addScaledVector(dirPerp, sq);
      this.updateLinePoints(this.rightAngleMark, [c1, c2, c3]);

      this.anchorDeltaX
        .copy(ptA)
        .add(ptB)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, 0.28, 0));
    }

    // 6. Angle arcs for i and r
    const iRad = (this.telemetry.incidentAngleDeg * Math.PI) / 180;
    const rRad = (this.telemetry.refractedAngleDeg * Math.PI) / 180;

    if (this.telemetry.incidentAngleDeg >= 2) {
      const ptsI: THREE.Vector3[] = [];
      const rArcI = 0.85;
      for (let k = 0; k <= 24; k++) {
        const a = (iRad * k) / 24;
        ptsI.push(
          new THREE.Vector3(
            geom.pointO.x - rArcI * Math.sin(a),
            Y_LINE,
            geom.pointO.z - rArcI * Math.cos(a)
          )
        );
      }
      this.updateLinePoints(this.arcIncident, ptsI);
      this.arcIncident.visible = true;
    } else {
      this.arcIncident.visible = false;
    }

    if (this.telemetry.refractedAngleDeg >= 2) {
      const ptsR: THREE.Vector3[] = [];
      const rArcR = Math.min(0.75, dWorld * 0.45);
      for (let k = 0; k <= 24; k++) {
        const a = (rRad * k) / 24;
        ptsR.push(
          new THREE.Vector3(
            geom.pointO.x + rArcR * Math.sin(a),
            Y_LINE,
            geom.pointO.z + rArcR * Math.cos(a)
          )
        );
      }
      this.updateLinePoints(this.arcRefracted, ptsR);
      this.arcRefracted.visible = true;
    } else {
      this.arcRefracted.visible = false;
    }

    // 7. Outward boundary shift error visualization (pins mode)
    const showError = !isRayMode && this.config.boundaryShiftError;
    this.errorGroup.visible = showError;
    this.showErrorLabel = showError && this.telemetry.incidentAngleDeg >= 1;
    if (showError) {
      this.updateLinePoints(
        this.errorBoundaryLine,
        [
          new THREE.Vector3(-4.5, Y_LINE + 0.008, geom.zLowerErr),
          new THREE.Vector3(4.5, Y_LINE + 0.008, geom.zLowerErr),
        ],
        true
      );
      this.updateLinePoints(
        this.errorRayLine,
        [
          new THREE.Vector3(geom.pointO.x, Y_LINE + 0.01, geom.pointO.z),
          new THREE.Vector3(
            geom.pointExitErr.x,
            Y_LINE + 0.01,
            geom.pointExitErr.z
          ),
        ],
        true
      );
      this.errorDotMesh.position.set(
        geom.pointExitErr.x,
        Y_LINE + 0.015,
        geom.pointExitErr.z
      );
      this.anchorError.set(
        (geom.pointO.x + geom.pointExitErr.x) * 0.5 + 0.45,
        PAPER_Y + 0.4,
        geom.zLowerErr + 0.25
      );
    }

    // 8. 3D floating label anchors
    const midI = iRad * 0.5;
    this.anchorIncident.set(
      geom.pointO.x - 1.32 * Math.sin(midI) - 0.15,
      PAPER_Y + 0.35,
      geom.pointO.z - 1.32 * Math.cos(midI)
    );
    const midR = rRad * 0.5;
    this.anchorRefracted.set(
      geom.pointO.x + Math.min(0.95, dWorld * 0.52) * Math.sin(midR) + 0.15,
      PAPER_Y + GLASS_H + 0.25,
      geom.pointO.z + Math.min(0.95, dWorld * 0.52) * Math.cos(midR)
    );
    this.anchorExit.set(
      geom.pointExit.x + 1.85 * geom.dirIncident.x,
      PAPER_Y + 0.42,
      geom.pointExit.z + 1.85 * geom.dirIncident.z
    );
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownOnCanvas = true;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hits = this.raycaster.intersectObject(this.dragHitMesh, false);
    if (hits.length > 0) {
      this.isDragging = true;
      this.cameraRig.setEnabled(false);
      this.stage.renderer.domElement.style.cursor = 'grabbing';
      (this.dragHaloMesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDragging) {
      this.updatePointerNDC(e);
      this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
      if (this.raycaster.ray.intersectPlane(this.paperPlane, this.intersectPt)) {
        const halfD = (this.config.thicknessCm * CM_TO_WORLD) / 2;
        const dx = ORIGIN_X - this.intersectPt.x;
        const dz = -halfD - this.intersectPt.z;
        // Clamp to upper-left incident quadrant: i in [0°, 75°]
        const rawAngleDeg = (Math.atan2(Math.max(0, dx), Math.max(0.05, dz)) * 180) / Math.PI;
        const nextDeg = clampIncidentAngleDeg(rawAngleDeg);
        if (Math.abs(nextDeg - this.config.incidentAngleDeg) >= 0.4) {
          this.callbacks.onConfigDrag({ incidentAngleDeg: nextDeg });
        }
      }
      return;
    }

    // Hover feedback on laser / P₁ handle
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.stage.camera);
    const hit = this.raycaster.intersectObject(this.dragHitMesh, false).length > 0;
    if (hit !== this.isHovering) {
      this.isHovering = hit;
      this.stage.renderer.domElement.style.cursor = hit ? 'grab' : '';
      (this.dragHaloMesh.material as THREE.MeshBasicMaterial).opacity = hit
        ? 0.72
        : 0.42;
    }
  };

  private handlePointerUp = (): void => {
    if (!this.pointerDownOnCanvas && !this.isDragging) return;
    this.pointerDownOnCanvas = false;
    if (this.isDragging) {
      this.isDragging = false;
      this.cameraRig.setEnabled(true);
      this.stage.renderer.domElement.style.cursor = this.isHovering ? 'grab' : '';
      (this.dragHaloMesh.material as THREE.MeshBasicMaterial).opacity =
        this.isHovering ? 0.72 : 0.42;
    }
  };

  private animate = (now: number): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.cameraRig.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    // Project 3D label anchors at 60fps
    const cam = this.stage.camera;
    const hiddenPt: ProjectedPoint = { x: -999, y: -999, visible: false };
    this.callbacks.onLabels({
      incidentLabel: projectWorldToScreen(this.anchorIncident, cam, this.container),
      refractedLabel: projectWorldToScreen(this.anchorRefracted, cam, this.container),
      exitLabel: projectWorldToScreen(this.anchorExit, cam, this.container),
      deltaXLabel: this.showDeltaXLabel
        ? projectWorldToScreen(this.anchorDeltaX, cam, this.container)
        : hiddenPt,
      errorLabel: this.showErrorLabel
        ? projectWorldToScreen(this.anchorError, cam, this.container)
        : hiddenPt,
    });
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.paperTexture.dispose();
    this.cameraRig.dispose();
    this.stage.dispose();
  }
}
