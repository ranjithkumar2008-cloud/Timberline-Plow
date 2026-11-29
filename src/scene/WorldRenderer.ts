import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/soundEngine';
import {
  computeSnowIntensityParams,
  getWeatherProfile,
  SnowIntensityParams,
  stepSimulation,
} from '../game/simulation';
import {
  GamePhase,
  HudSnapshot,
  InputState,
  LevelDef,
  SimEvent,
  SimState,
  UpgradeLevels,
} from '../game/types';
import {
  createCozyBuilding,
  createParkBench,
  createPineTree,
  createSnowman,
  createSnowplowTruck,
  createStreetLamp,
  TruckVisualRefs,
} from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';

// Reusable scratch math objects (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

export interface WorldCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseRequest: (phase: GamePhase) => void;
  onRestartRequest: () => void;
  onOutcome: (state: SimState) => void;
}

export class WorldRenderer {
  private container: HTMLElement;
  private callbacks: WorldCallbacks;
  private sound: SoundEngine;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private levelGroup: THREE.Group;
  private truck: TruckVisualRefs;

  private snowInstanced: THREE.InstancedMesh | null = null;
  private snowVisualScale: Float32Array = new Float32Array(0);
  private snowTargetScale: Float32Array = new Float32Array(0);
  private priorityRingMeshes: Map<string, THREE.Mesh> = new Map();
  private snowmanMeshes: THREE.Group[] = [];
  private chimneyPositions: { x: number; y: number; z: number }[] = [];

  // Pooled particle ring buffer
  private readonly particleCount = 420;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;

  private keyLight!: THREE.DirectionalLight;
  private sceneFog!: THREE.FogExp2;
  private bgColor!: THREE.Color;

  // Dynamic atmospheric snowfall
  private readonly flakeCount = 960;
  private snowPoints: THREE.Points;
  private snowPointsMat: THREE.PointsMaterial;
  private snowPositions: Float32Array;
  private snowFlakeSeeds: Float32Array;
  private snowIntensity = 0;
  private roosterTailAccum = 0;
  private streakMoteAccum = 0;

  // Game & input state references
  private phase: GamePhase = 'title';
  private simState: SimState;
  private upgrades: UpgradeLevels;
  private keysHeld = new Set<string>();
  private boostJustPressed = false;
  private touchInput = { throttle: 0, steer: 0, boost: false };
  private cameraTarget = new THREE.Vector3(0, 0, 0);
  private cameraShakeTrauma = 0;
  private titleAngle = 0.65;
  private smokeTimer = 0;
  private hudThrottleTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private toastKey = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private resizeObserver: ResizeObserver;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisibilityBound: () => void;

  constructor(
    container: HTMLElement,
    initialSim: SimState,
    initialUpgrades: UpgradeLevels,
    sound: SoundEngine,
    callbacks: WorldCallbacks,
  ) {
    this.container = container;
    this.simState = initialSim;
    this.upgrades = initialUpgrades;
    this.sound = sound;
    this.callbacks = callbacks;

    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Scene & twilight cozy atmosphere
    this.scene = new THREE.Scene();
    this.bgColor = new THREE.Color(0x1b283c);
    this.scene.background = this.bgColor;
    this.sceneFog = new THREE.FogExp2(0x1b283c, 0.011);
    this.scene.fog = this.sceneFog;

    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.5, 180);
    this.camera.position.set(22, 23, 22);
    this.camera.lookAt(0, 0, 0);

    // Studio procedural IBL via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(
      this.isSoftwareGl ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy()),
    );

    this.setupLighting();
    this.buildOuterValley();

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    this.truck = createSnowplowTruck(this.textures);
    this.truck.applyUpgrades(this.upgrades);
    this.scene.add(this.truck.root);

    // Pooled Particle InstancedMesh
    const pGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        gravity: 9.8,
        r: 1,
        g: 1,
        b: 1,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      _color.setRGB(1, 1, 1);
      this.particleMesh.setColorAt(i, _color);
    }
    this.scene.add(this.particleMesh);

    // Dynamic atmospheric falling & wind-swept snow points
    this.snowPositions = new Float32Array(this.flakeCount * 3);
    this.snowFlakeSeeds = new Float32Array(this.flakeCount);
    for (let i = 0; i < this.flakeCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.snowPositions[i * 3 + 1] = Math.random() * 20;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
      this.snowFlakeSeeds[i] = 0.65 + Math.random() * 0.7;
    }
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPointsMat = new THREE.PointsMaterial({
      color: 0xf0f6ff,
      size: 0.2,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(flakeGeo, this.snowPointsMat);
    this.scene.add(this.snowPoints);

    this.loadLevelVisuals(this.simState);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // ResizeObserver for crisp viewport fitting
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Input listeners
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => this.clearHeldKeys();
    this.onVisibilityBound = () => {
      if (document.hidden) this.clearHeldKeys();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private detectSoftwareWebGL(): boolean {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private setupLighting(): void {
    // Cool dusk sky / deep slate ground hemisphere fill for cozy winter twilight contrast
    const hemi = new THREE.HemisphereLight(0x88b3eb, 0x263448, 0.72);
    this.scene.add(hemi);

    // Warm golden-alpenglow key sunlight
    const keyLight = new THREE.DirectionalLight(0xffcf9b, 1.75);
    keyLight.position.set(22, 34, 18);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 90;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    // Warm cozy town square glow lights (<= 2 unshadowed point lights)
    const warm1 = new THREE.PointLight(0xffa43d, 18, 26, 1.5);
    warm1.position.set(-7, 4.2, -7);
    this.scene.add(warm1);

    const warm2 = new THREE.PointLight(0xffad52, 18, 26, 1.5);
    warm2.position.set(7, 4.2, 7);
    this.scene.add(warm2);
  }

  private buildOuterValley(): void {
    // Broad snowy valley terrain extending far into fog
    const valleyGeo = new THREE.PlaneGeometry(180, 180);
    const valleyMat = new THREE.MeshStandardMaterial({
      color: 0xd4e2f4,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.06,
    });
    const valley = new THREE.Mesh(valleyGeo, valleyMat);
    valley.rotation.x = -Math.PI / 2;
    valley.position.y = -0.04;
    valley.receiveShadow = true;
    this.scene.add(valley);

    // Outer evergreen pine forest ring (InstancedMesh for low draw calls)
    const treePositions: { x: number; z: number; s: number; tint: number }[] = [];
    for (let i = 0; i < 88; i++) {
      const angle = (i / 88) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const radius = 27.5 + Math.random() * 18;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      treePositions.push({
        x,
        z,
        s: 0.95 + Math.random() * 0.55,
        tint: 0.85 + Math.random() * 0.25,
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x513624, roughness: 0.92 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

    const coneGeo = new THREE.ConeGeometry(1.35, 3.3, 8);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x2a5648, roughness: 0.86 });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, treePositions.length);

    const snowConeGeo = new THREE.ConeGeometry(0.95, 1.6, 8);
    const snowConeMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fc, roughness: 0.88 });
    const snowCones = new THREE.InstancedMesh(snowConeGeo, snowConeMat, treePositions.length);

    treePositions.forEach((tp, i) => {
      _scale.setScalar(tp.s);
      _quat.setFromEuler(_euler.set(0, i * 0.7, 0));

      _vec3.set(tp.x, 0.5 * tp.s, tp.z);
      _mat4.compose(_vec3, _quat, _scale);
      trunks.setMatrixAt(i, _mat4);

      _vec3.set(tp.x, 2.3 * tp.s, tp.z);
      _mat4.compose(_vec3, _quat, _scale);
      cones.setMatrixAt(i, _mat4);
      _color.setRGB(0.16 * tp.tint, 0.34 * tp.tint, 0.28 * tp.tint);
      cones.setColorAt(i, _color);

      _vec3.set(tp.x, 3.2 * tp.s, tp.z);
      _mat4.compose(_vec3, _quat, _scale);
      snowCones.setMatrixAt(i, _mat4);
    });

    trunks.computeBoundingSphere();
    cones.computeBoundingSphere();
    snowCones.computeBoundingSphere();
    this.scene.add(trunks, cones, snowCones);
  }

  private clearLevelVisuals(): void {
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    this.snowInstanced = null;
    this.priorityRingMeshes.clear();
    this.snowmanMeshes = [];
    this.chimneyPositions = [];
  }

  public loadLevelVisuals(sim: SimState): void {
    this.simState = sim;
    this.clearLevelVisuals();

    const level: LevelDef = sim.level;
    const half = level.arenaHalfSize;

    // 1. Raised town block snow pad (cooler slate-ice snow so unplowed streets read distinctly)
    const padGeo = new THREE.BoxGeometry(half * 2, 0.08, half * 2);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xc2d2e8,
      roughness: 0.92,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.04,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = -0.02;
    pad.receiveShadow = true;
    this.levelGroup.add(pad);

    // 2. Perimeter low timber & snowbank curb border (natural outdoor town fence)
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x674934, roughness: 0.88 });
    const railH = 0.45;
    const sideLen = half * 2 + 1.0;
    [
      { x: 0, z: -half - 0.5, w: sideLen, d: 0.5 },
      { x: 0, z: half + 0.5, w: sideLen, d: 0.5 },
      { x: -half - 0.5, z: 0, w: 0.5, d: sideLen },
      { x: half + 0.5, z: 0, w: 0.5, d: sideLen },
    ].forEach((b) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(b.w, railH, b.d), fenceMat);
      rail.position.set(b.x, railH * 0.5, b.z);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.levelGroup.add(rail);
    });

    // 3. Asphalt road segments with crisp dark-slate curb trim (y = 0.03)
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.asphaltMap,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.08,
    });
    const curbBorderMat = new THREE.MeshStandardMaterial({ color: 0x4b586e, roughness: 0.85 });
    for (const r of level.roads) {
      const borderMesh = new THREE.Mesh(
        new THREE.BoxGeometry(r.halfW * 2 + 0.45, 0.045, r.halfD * 2 + 0.45),
        curbBorderMat,
      );
      borderMesh.position.set(r.x, 0.008, r.z);
      borderMesh.receiveShadow = true;
      this.levelGroup.add(borderMesh);

      const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.06, r.halfD * 2), roadMat);
      roadMesh.position.set(r.x, 0.02, r.z);
      roadMesh.receiveShadow = true;
      this.levelGroup.add(roadMesh);
    }

    // 4. Ice patches (y = 0.06, glossy translucent ice sheen)
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x9bd6ff,
      roughness: 0.08,
      metalness: 0.28,
      transparent: true,
      opacity: 0.82,
    });
    for (const ice of level.icePatches) {
      const iceMesh = new THREE.Mesh(new THREE.BoxGeometry(ice.halfW * 2, 0.03, ice.halfD * 2), iceMat);
      iceMesh.position.set(ice.x, 0.06, ice.z);
      iceMesh.receiveShadow = true;
      this.levelGroup.add(iceMesh);
    }

    // 5. Priority Curb Zone markers (visible glowing gold beacon posts + frame above snow height)
    for (const curb of level.priorityCurbs) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xffc145,
        emissive: 0xff9a14,
        emissiveIntensity: 1.8,
        roughness: 0.25,
        transparent: true,
        opacity: 0.9,
      });
      const ringGroup = new THREE.Group();
      ringGroup.position.set(curb.x, 0.05, curb.z);

      const padBorder = new THREE.Mesh(
        new THREE.BoxGeometry(curb.halfW * 2 + 0.45, 0.08, curb.halfD * 2 + 0.45),
        ringMat,
      );
      ringGroup.add(padBorder);

      // 2 small glowing beacon bollards visible above snow drifts
      [-curb.halfW + 0.2, curb.halfW - 0.2].forEach((bx) => {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 8), ringMat);
        bollard.position.set(bx, 0.36, curb.halfD + 0.15);
        ringGroup.add(bollard);
      });

      this.levelGroup.add(ringGroup);
      this.priorityRingMeshes.set(curb.id, padBorder);
    }

    // 6. Dynamic Road Snow Cells (1 InstancedMesh)
    const cellGeo = new THREE.BoxGeometry(0.96, 0.26, 0.96);
    const cellMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.025,
    });

    const count = sim.cells.length;
    const inst = new THREE.InstancedMesh(cellGeo, cellMat, Math.max(1, count));
    inst.receiveShadow = true;
    inst.castShadow = !this.isSoftwareGl;
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.snowVisualScale = new Float32Array(count);
    this.snowTargetScale = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const cell = sim.cells[i];
      const baseScale = cell.depth > 0 ? 1 : 0;
      this.snowVisualScale[i] = baseScale;
      this.snowTargetScale[i] = baseScale;
      this.writeSnowCellMatrix(inst, i, cell.x, cell.z, cell.isDeep, baseScale);

      if (cell.priorityId) {
        _color.setHex(0xffe9b5);
      } else if (cell.isDeep) {
        _color.setHex(0xafd3ff);
      } else {
        const shade = 0.95 + ((cell.gx * 13 + cell.gz * 7) & 3) * 0.015;
        _color.setRGB(shade * 0.97, shade * 0.99, shade);
      }
      inst.setColorAt(i, _color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();

    this.snowInstanced = inst;
    this.levelGroup.add(inst);

    // 7. Cozy Buildings + chimney smoke emitters
    for (const b of level.buildings) {
      const building = createCozyBuilding(b);
      this.levelGroup.add(building);
      this.chimneyPositions.push({
        x: b.x + b.w * 0.24,
        y: b.h + 1.0,
        z: b.z - b.d * 0.18,
      });
    }

    // 8. Town Props (lamps, hero pines, snowmen, benches)
    for (const p of level.props) {
      if (p.type === 'lamp') {
        this.levelGroup.add(createStreetLamp(p.x, p.z));
      } else if (p.type === 'pine') {
        this.levelGroup.add(createPineTree(p.x, p.z, p.scale ?? 1));
      } else if (p.type === 'snowman') {
        const sm = createSnowman(p.x, p.z, this.textures);
        this.levelGroup.add(sm);
        this.snowmanMeshes.push(sm);
      } else if (p.type === 'bench') {
        this.levelGroup.add(createParkBench(p.x, p.z, p.rotationY ?? 0));
      }
    }

    // Reset truck & camera immediately to level spawn
    this.syncTruckTransform(0);
    this.cameraTarget.set(sim.plow.x, 0.5, sim.plow.z);
  }

  private writeSnowCellMatrix(
    inst: THREE.InstancedMesh,
    index: number,
    x: number,
    z: number,
    isDeep: boolean,
    visScale: number,
  ): void {
    if (visScale <= 0.01) {
      _mat4.makeScale(0, 0, 0);
      inst.setMatrixAt(index, _mat4);
      return;
    }
    const yScale = (isDeep ? 2.8 : 1.05) * visScale;
    const h = 0.26 * yScale;
    _vec3.set(x, 0.05 + h * 0.5, z);
    _quat.setFromEuler(_euler.set(0, ((index * 19) % 7) * 0.05 - 0.15, 0));
    _scale.set(visScale, yScale, visScale);
    _mat4.compose(_vec3, _quat, _scale);
    inst.setMatrixAt(index, _mat4);
  }

  public setPhase(nextPhase: GamePhase): void {
    this.phase = nextPhase;
    if (nextPhase !== 'playing') {
      this.clearHeldKeys();
      this.sound.silenceLoops();
    }
  }

  public updateUpgrades(upgrades: UpgradeLevels): void {
    this.upgrades = upgrades;
    this.truck.applyUpgrades(upgrades);
  }

  public resetSimState(nextSim: SimState): void {
    this.toastText = null;
    this.toastTimer = 0;
    this.loadLevelVisuals(nextSim);
  }

  public setTouchInput(next: { throttle?: number; steer?: number; boost?: boolean }): void {
    const nextBoost = Boolean(next.boost);
    if (nextBoost && !this.touchInput.boost && this.phase === 'playing') {
      this.sound.unlock();
      this.boostJustPressed = true;
    }
    this.touchInput.throttle = Math.max(-1, Math.min(1, next.throttle ?? this.touchInput.throttle));
    this.touchInput.steer = Math.max(-1, Math.min(1, next.steer ?? this.touchInput.steer));
    this.touchInput.boost = nextBoost;
  }

  public clearHeldKeys(): void {
    this.keysHeld.clear();
    this.boostJustPressed = false;
    this.touchInput.throttle = 0;
    this.touchInput.steer = 0;
    this.touchInput.boost = false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      if (this.phase === 'playing' || this.phase === 'title') {
        e.preventDefault();
      }
    }

    if (e.repeat) return;

    if (code === 'KeyM') {
      this.sound.unlock();
      this.sound.toggleMute();
      this.pushHudSnapshot();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.callbacks.onPhaseRequest('paused');
        return;
      } else if (this.phase === 'paused') {
        this.callbacks.onPhaseRequest('playing');
        return;
      }
    }

    if (code === 'KeyR' && this.phase === 'playing') {
      this.callbacks.onRestartRequest();
      return;
    }

    if (this.phase === 'playing') {
      this.sound.unlock();
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.boostJustPressed = true;
      }
    }
    this.keysHeld.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysHeld.delete(e.code);
  }

  private readInput(): InputState {
    let throttle = this.touchInput.throttle;
    let steer = this.touchInput.steer;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) throttle -= 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steer += 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steer -= 1;

    throttle = Math.max(-1, Math.min(1, throttle));
    steer = Math.max(-1, Math.min(1, steer));

    const boost =
      this.touchInput.boost ||
      this.keysHeld.has('Space') ||
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight');
    const just = this.boostJustPressed;
    this.boostJustPressed = false;

    return { throttle, steer, boost, boostJustPressed: just };
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    maxLife: number,
    gravity: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particleCount;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.size = size;
    slot.gravity = gravity;
    slot.r = r;
    slot.g = g;
    slot.b = b;
  }

  private handleSimEvents(events: SimEvent[]): void {
    const plow = this.simState.plow;
    const fwdX = Math.sin(plow.heading);
    const fwdZ = Math.cos(plow.heading);
    const rightX = Math.cos(plow.heading);
    const rightZ = -Math.sin(plow.heading);
    const speed = Math.hypot(plow.vx, plow.vz);
    const snowParams = computeSnowIntensityParams({
      multiplier: this.simState.multiplier,
      isDrifting: plow.isDrifting,
      isBoosting: plow.isBoosting,
      speed,
      weatherDensity: this.simState.weather.density,
    });

    for (const ev of events) {
      if (ev.type === 'snow_cleared' || ev.type === 'deep_drift') {
        const isDeep = ev.type === 'deep_drift';
        this.sound.playSnowScoop(this.simState.multiplier, isDeep);

        const baseCount = isDeep ? 10 : 4;
        const burstCount = Math.min(24, Math.round(baseCount * snowParams.sprayBurstScale));
        const velBoost = 1 + snowParams.intensity * 0.45;
        for (let i = 0; i < burstCount; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const speedSide = (2.6 + Math.random() * 3.4) * side * velBoost;
          const speedUp = (2.5 + Math.random() * 3.5 + (isDeep ? 1.6 : 0)) * (0.9 + snowParams.intensity * 0.25);
          this.spawnParticle(
            ev.x + rightX * side * 0.9 + (Math.random() - 0.5) * 0.6,
            0.35,
            ev.z + rightZ * side * 0.9 + (Math.random() - 0.5) * 0.6,
            rightX * speedSide + fwdX * (1 + Math.random() * 1.6) * velBoost,
            speedUp,
            rightZ * speedSide + fwdZ * (1 + Math.random() * 1.6) * velBoost,
            (isDeep ? 1.35 : 0.95) * (0.92 + snowParams.intensity * 0.22),
            0.48 + Math.random() * 0.28,
            13.5,
            isDeep ? 0.8 : 0.95,
            isDeep ? 0.92 : 0.98,
            1.0,
          );
        }
        if (isDeep) {
          this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.18);
        }
      } else if (ev.type === 'combo_up') {
        this.sound.playComboUp(this.simState.multiplier);
        this.showToast(ev.label ?? `${this.simState.multiplier}x Combo`);
        const novaCount = 14 + this.simState.multiplier * 2;
        for (let i = 0; i < novaCount; i++) {
          const a = (i / novaCount) * Math.PI * 2;
          const spd = 4.2 + Math.random() * 3.2;
          const isGold = i % 3 === 0;
          this.spawnParticle(
            plow.x + Math.cos(a) * 1.1,
            0.65,
            plow.z + Math.sin(a) * 1.1,
            Math.cos(a) * spd + plow.vx * 0.4,
            3.2 + Math.random() * 2.8,
            Math.sin(a) * spd + plow.vz * 0.4,
            1.05,
            0.52 + Math.random() * 0.2,
            10.5,
            isGold ? 1.0 : 0.86,
            isGold ? 0.85 : 0.95,
            isGold ? 0.4 : 1.0,
          );
        }
      } else if (ev.type === 'curb_complete') {
        this.sound.playCurbComplete();
        this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.22);
        this.showToast(ev.label ?? 'Priority Curb Cleared +4s');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.spawnParticle(
            ev.x,
            0.5,
            ev.z,
            Math.cos(a) * 4.5,
            4.5 + Math.random() * 2.5,
            Math.sin(a) * 4.5,
            1.1,
            0.65,
            9.5,
            1.0,
            0.82,
            0.32,
          );
        }
      } else if (ev.type === 'boost_start') {
        this.sound.playBoost();
        this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.24);
      } else if (ev.type === 'bump_wall') {
        this.sound.playBump(ev.intensity);
        this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.38 * ev.intensity);
      } else if (ev.type === 'bump_snowman') {
        this.sound.playBump(0.6);
        this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.26);
        this.showToast('Frosty Bonus +75');
        for (let i = 0; i < 12; i++) {
          this.spawnParticle(
            ev.x,
            1.0,
            ev.z,
            (Math.random() - 0.5) * 6,
            3 + Math.random() * 4,
            (Math.random() - 0.5) * 6,
            1.1,
            0.6,
            11,
            0.96,
            0.98,
            1.0,
          );
        }
      } else if (ev.type === 'weather_change') {
        this.sound.playWeatherShift(ev.intensity);
        this.showToast(ev.label ?? 'Weather Shifting');
      }
    }
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 1.9;
    this.toastKey += 1;
  }

  private syncTruckTransform(dt: number): void {
    const plow = this.simState.plow;
    this.truck.root.position.set(plow.x, 0, plow.z);
    this.truck.root.rotation.y = plow.heading;

    this.truck.bodyGroup.rotation.z = plow.bodyRoll;
    this.truck.bodyGroup.rotation.x = plow.bodyPitch;
    this.truck.bladeGroup.position.y = 0.38 + plow.bladeBounce;

    // Spin wheels & steer front pair
    this.truck.wheels.fl.rotation.y = plow.steerAngle;
    this.truck.wheels.fr.rotation.y = plow.steerAngle;
    for (const w of this.truck.wheels.spinMeshes) {
      w.rotation.x = plow.wheelSpin;
    }

    // Spin amber warning beacon
    this.truck.beaconGroup.rotation.y += dt * 7.5;
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08 && p.gravity > 0) {
        p.y = 0.08;
        p.vx *= 0.6;
        p.vz *= 0.6;
        p.vy = Math.abs(p.vy) * 0.2;
      }

      const lifeT = 1 - p.life / p.maxLife;
      const s = p.size * (0.35 + 0.65 * lifeT);
      _vec3.set(p.x, p.y, p.z);
      _quat.setFromEuler(_euler.set(p.life * 4, p.life * 3, 0));
      _scale.setScalar(s);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      _color.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, _color);
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateSnowCells(dt: number): void {
    if (!this.snowInstanced) return;
    for (const idx of this.simState.lastClearedCells) {
      this.snowTargetScale[idx] = 0;
    }

    let anyUpdated = false;
    const damp = 1 - Math.exp(-20 * dt);
    for (let i = 0; i < this.snowVisualScale.length; i++) {
      const cur = this.snowVisualScale[i];
      const tgt = this.snowTargetScale[i];
      if (Math.abs(cur - tgt) > 0.01) {
        const next = cur + (tgt - cur) * damp;
        this.snowVisualScale[i] = next < 0.02 ? 0 : next;
        const cell = this.simState.cells[i];
        this.writeSnowCellMatrix(
          this.snowInstanced,
          i,
          cell.x,
          cell.z,
          cell.isDeep,
          this.snowVisualScale[i],
        );
        anyUpdated = true;
      }
    }
    if (anyUpdated) {
      this.snowInstanced.instanceMatrix.needsUpdate = true;
    }

    // Update Priority Curb ring colors when completed
    for (const curb of this.simState.priorityProgress) {
      const mesh = this.priorityRingMeshes.get(curb.id);
      if (mesh && curb.completed) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0x4be39a);
        mat.emissive.setHex(0x1fae6e);
        mat.opacity = 0.45;
      }
    }

    // Update snowman wobble
    for (let i = 0; i < this.snowmanMeshes.length; i++) {
      const smState = this.simState.snowmen[i];
      const smMesh = this.snowmanMeshes[i];
      if (smState && smMesh) {
        smMesh.rotation.z = Math.sin(performance.now() * 0.022) * smState.wobble * 0.28;
      }
    }
  }

  private updateAmbientEnvironment(dt: number, snowParams?: SnowIntensityParams): void {
    const targetIntensity = snowParams ? snowParams.intensity : 0;
    this.snowIntensity += (targetIntensity - this.snowIntensity) * (1 - Math.exp(-5.5 * dt));

    const fallBase = snowParams ? snowParams.fallSpeed : 2.2;
    const windBase = snowParams ? snowParams.windSpeed : 0.6;
    const targetSize = snowParams ? snowParams.flakeSize : 0.2;
    const targetOpacity = snowParams ? snowParams.flakeOpacity : 0.72;

    this.snowPointsMat.size += (targetSize - this.snowPointsMat.size) * (1 - Math.exp(-6 * dt));
    this.snowPointsMat.opacity += (targetOpacity - this.snowPointsMat.opacity) * (1 - Math.exp(-6 * dt));
    // Shift gently toward crisp ice-cyan highlight at peak combo intensity
    _color.setRGB(
      0.94 - this.snowIntensity * 0.08,
      0.96 + this.snowIntensity * 0.03,
      1.0,
    );
    this.snowPointsMat.color.copy(_color);

    // Wind vector opposes truck motion during active driving for vivid speed sensation
    const plow = this.simState.plow;
    const speed = Math.hypot(plow.vx, plow.vz);
    let windX = -windBase * 0.65;
    let windZ = windBase * 0.45;
    if (this.phase === 'playing' && speed > 0.5) {
      windX = -(plow.vx / speed) * windBase + Math.cos(this.titleAngle) * 1.1;
      windZ = -(plow.vz / speed) * windBase + Math.sin(this.titleAngle) * 1.1;
    }

    const centerX = this.phase === 'playing' ? this.cameraTarget.x : 0;
    const centerZ = this.phase === 'playing' ? this.cameraTarget.z : 0;
    const halfSpan = 31;

    // Weather fog, sky tint, and sunlight response
    const weatherProfile =
      this.phase === 'title'
        ? getWeatherProfile('calm')
        : getWeatherProfile(this.simState.weather.kind);
    const weatherDamp = 1 - Math.exp(-2.2 * dt);
    this.sceneFog.density += (weatherProfile.fogDensity - this.sceneFog.density) * weatherDamp;
    _color.setHex(weatherProfile.fogColorHex);
    this.bgColor.lerp(_color, weatherDamp);
    this.sceneFog.color.copy(this.bgColor);
    const targetKeyIntensity = 1.75 * weatherProfile.keyLightScale;
    this.keyLight.intensity += (targetKeyIntensity - this.keyLight.intensity) * weatherDamp;

    const targetFlakeRatio = snowParams ? snowParams.activeFlakeRatio : 0.4;
    const activeFlakes = Math.max(240, Math.min(this.flakeCount, Math.round(this.flakeCount * targetFlakeRatio)));
    this.snowPoints.geometry.setDrawRange(0, activeFlakes);

    // Wind-swept atmospheric snowflakes wrapped seamlessly around camera view
    const arr = this.snowPositions;
    for (let i = 0; i < activeFlakes; i++) {
      const idx = i * 3;
      const seed = this.snowFlakeSeeds[i];
      arr[idx] += (windX * seed + Math.sin(this.titleAngle + i) * 0.45) * dt;
      arr[idx + 1] -= fallBase * seed * dt;
      arr[idx + 2] += (windZ * seed + Math.cos(this.titleAngle + i * 0.7) * 0.45) * dt;

      if (arr[idx + 1] < 0) {
        arr[idx + 1] = 18 + Math.random() * 3;
        arr[idx] = centerX + (Math.random() - 0.5) * halfSpan * 2;
        arr[idx + 2] = centerZ + (Math.random() - 0.5) * halfSpan * 2;
      } else {
        if (arr[idx] < centerX - halfSpan) arr[idx] += halfSpan * 2;
        else if (arr[idx] > centerX + halfSpan) arr[idx] -= halfSpan * 2;

        if (arr[idx + 2] < centerZ - halfSpan) arr[idx + 2] += halfSpan * 2;
        else if (arr[idx + 2] > centerZ + halfSpan) arr[idx + 2] -= halfSpan * 2;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    // Emit rear-tire drift rooster-tail snow plumes & combo speed-streak snow motes
    if (this.phase === 'playing' && snowParams) {
      const fwdX = Math.sin(plow.heading);
      const fwdZ = Math.cos(plow.heading);
      const rightX = Math.cos(plow.heading);
      const rightZ = -Math.sin(plow.heading);

      if (snowParams.roosterTailPerSec > 0) {
        this.roosterTailAccum += snowParams.roosterTailPerSec * dt;
        while (this.roosterTailAccum >= 1) {
          this.roosterTailAccum -= 1;
          const side = Math.random() < 0.5 ? -1 : 1;
          const wheelX = plow.x - fwdX * 0.85 + rightX * side * 0.78;
          const wheelZ = plow.z - fwdZ * 0.85 + rightZ * side * 0.78;
          const lateralKick = plow.isDrifting ? side * (2.2 + Math.random() * 2.5) : side * 0.9;
          this.spawnParticle(
            wheelX + (Math.random() - 0.5) * 0.25,
            0.22,
            wheelZ + (Math.random() - 0.5) * 0.25,
            -fwdX * (2.6 + Math.random() * 2.8) + rightX * lateralKick,
            1.8 + Math.random() * 2.4 + snowParams.intensity * 1.3,
            -fwdZ * (2.6 + Math.random() * 2.8) + rightZ * lateralKick,
            0.78 + snowParams.intensity * 0.42,
            0.38 + Math.random() * 0.22,
            10.5,
            0.88,
            0.95,
            1.0,
          );
        }
      } else {
        this.roosterTailAccum = 0;
      }

      if (snowParams.streakMotesPerSec > 0 && speed > 2) {
        this.streakMoteAccum += snowParams.streakMotesPerSec * dt;
        const dirX = plow.vx / speed;
        const dirZ = plow.vz / speed;
        while (this.streakMoteAccum >= 1) {
          this.streakMoteAccum -= 1;
          const spread = (Math.random() - 0.5) * 14;
          const ahead = 5 + Math.random() * 7;
          this.spawnParticle(
            plow.x + dirX * ahead - dirZ * spread,
            0.8 + Math.random() * 3.8,
            plow.z + dirZ * ahead + dirX * spread,
            -dirX * (8 + snowParams.intensity * 9),
            -0.6 - Math.random() * 0.8,
            -dirZ * (8 + snowParams.intensity * 9),
            0.48 + snowParams.intensity * 0.26,
            0.42 + Math.random() * 0.22,
            0.2,
            0.9,
            0.97,
            1.0,
          );
        }
      } else {
        this.streakMoteAccum = 0;
      }
    }

    // Gentle chimney smoke puffs
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.28 && this.chimneyPositions.length > 0) {
      this.smokeTimer = 0;
      const ch = this.chimneyPositions[Math.floor(Math.random() * this.chimneyPositions.length)];
      this.spawnParticle(
        ch.x + (Math.random() - 0.5) * 0.2,
        ch.y,
        ch.z + (Math.random() - 0.5) * 0.2,
        (Math.random() - 0.5) * 0.4,
        1.1 + Math.random() * 0.4,
        (Math.random() - 0.5) * 0.4,
        1.25,
        1.9,
        -0.18, // rises upward
        0.82,
        0.86,
        0.92,
      );
    }
  }

  private pushHudSnapshot(): void {
    const plow = this.simState.plow;
    const curbsCompleted = this.simState.priorityProgress.filter((c) => c.completed).length;
    const maxGrace = 3.6 + this.upgrades.heatedTires * 0.55;
    this.callbacks.onHudUpdate({
      round: this.simState.round,
      levelName: this.simState.level.name,
      clearedPct: this.simState.clearedPct,
      targetPct: this.simState.targetPct,
      timeRemaining: this.simState.timeRemaining,
      score: this.simState.score,
      bestScore: this.simState.bestScore,
      snowBucks: this.simState.snowBucks,
      roundBucksEarned: this.simState.roundBucksEarned,
      multiplier: this.simState.multiplier,
      comboTimerRatio: Math.max(0, Math.min(1, this.simState.comboTimer / maxGrace)),
      isDrifting: plow.isDrifting,
      isBoosting: plow.isBoosting,
      boostEnergy: plow.boostEnergy,
      peakCombo: this.simState.peakCombo,
      blocksCleared: this.simState.blocksCleared,
      curbsCompleted,
      curbsTotal: this.simState.priorityProgress.length,
      toastText: this.toastText,
      toastKey: this.toastKey,
      weatherKind: this.simState.weather.kind,
      weatherLabel: this.simState.weather.label,
      weatherSpeedPct: Math.round(this.simState.weather.speedMultiplier * 100),
      weatherVisibilityPct: Math.round(this.simState.weather.visibility * 100),
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) {
        this.toastText = null;
      }
    }

    if (this.phase === 'title') {
      this.titleAngle += dt * 0.12;
      this.syncTruckTransform(dt);
      this.updateAmbientEnvironment(dt);
      this.updateParticles(dt);

      const radius = 29;
      _vec3.set(
        Math.cos(this.titleAngle) * radius,
        20,
        Math.sin(this.titleAngle) * radius + 4,
      );
      this.camera.position.lerp(_vec3, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(-4.5, 0.8, 3.5);
    } else if (this.phase === 'playing') {
      const input = this.readInput();
      const events = stepSimulation(this.simState, input, this.upgrades, dt);
      this.handleSimEvents(events);

      // Boost exhaust & drift spray particles
      const plow = this.simState.plow;
      if (plow.isBoosting) {
        const fwdX = Math.sin(plow.heading);
        const fwdZ = Math.cos(plow.heading);
        this.spawnParticle(
          plow.x - fwdX * 1.4,
          0.4,
          plow.z - fwdZ * 1.4,
          -fwdX * 3.5 + (Math.random() - 0.5) * 1.5,
          1.2 + Math.random() * 1.0,
          -fwdZ * 3.5 + (Math.random() - 0.5) * 1.5,
          0.75,
          0.32,
          2,
          1.0,
          0.78,
          0.35,
        );
      }

      const speed = Math.hypot(plow.vx, plow.vz);
      const snowParams = computeSnowIntensityParams({
        multiplier: this.simState.multiplier,
        isDrifting: plow.isDrifting,
        isBoosting: plow.isBoosting,
        speed,
        weatherDensity: this.simState.weather.density,
      });

      const speedNorm = speed / 14;
      this.sound.updateContinuous(
        speedNorm,
        this.simState.lastClearedCells.length > 0,
        plow.isBoosting,
        true,
      );

      this.syncTruckTransform(dt);
      this.updateSnowCells(dt);
      this.updateAmbientEnvironment(dt, snowParams);
      this.updateParticles(dt);

      // Smooth damped isometric follow camera with look-ahead + trauma shake
      const lookAheadX = plow.x + plow.vx * 0.28;
      const lookAheadZ = plow.z + plow.vz * 0.28;
      const camDamp = 1 - Math.exp(-7.5 * dt);
      this.cameraTarget.x += (lookAheadX - this.cameraTarget.x) * camDamp;
      this.cameraTarget.z += (lookAheadZ - this.cameraTarget.z) * camDamp;
      this.cameraTarget.y = 0.6;

      this.cameraShakeTrauma = Math.max(0, this.cameraShakeTrauma - 2.2 * dt);
      const shake = this.cameraShakeTrauma * this.cameraShakeTrauma * 0.55;
      const shakeX = (Math.random() - 0.5) * shake;
      const shakeY = (Math.random() - 0.5) * shake;

      const targetFov = plow.isBoosting ? 32.5 : 30.0;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }

      _vec3b.set(
        this.cameraTarget.x + 21 + shakeX,
        22.5 + shakeY,
        this.cameraTarget.z + 21,
      );
      this.camera.position.lerp(_vec3b, 1 - Math.exp(-9 * dt));
      this.camera.lookAt(this.cameraTarget);

      // Throttle React HUD updates (~12Hz or immediately on outcome/toast)
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.08 || events.length > 0 || this.simState.outcome !== 'none') {
        this.hudThrottleTimer = 0;
        this.pushHudSnapshot();
      }

      if (this.simState.outcome !== 'none') {
        this.sound.silenceLoops();
        if (this.simState.outcome === 'victory') {
          this.sound.playRoundClear();
        } else {
          this.sound.playTimeUp();
        }
        this.callbacks.onOutcome(this.simState);
      }
    } else {
      // Paused or GameOver: freeze sim, silence loops, gentle render
      this.sound.silenceLoops();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
