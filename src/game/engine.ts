import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createInitialSurvivor,
  normalizeSurvivorState,
  RESIDENT_TUNIC_PALETTE,
  rollStarterSquadDraft,
  runValleyElection,
  separateCrowdedSettlers,
  stepSurvivorAI,
  stepWildlifeAI,
} from './ai';
import { SoundEngine } from './audio';
import { GodToolVfxSystem } from './godEffects';
import {
  buildResourceMesh,
  buildStructureMesh,
  buildSurvivorRig,
  buildWildlifeRig,
  createMaterialLibrary,
  type SharedMaterialLibrary,
  type SurvivorRig,
  type WildlifeRig,
} from './models';
import {
  createTerrain,
  groundHeightAt,
  isInWater,
  isWalkable,
  PLAYABLE_RADIUS,
  VALLEY_ZONES,
  WATER_LEVEL,
  type TerrainBundle,
} from './terrain';
import { getSeasonFromDay } from './terrainMath';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  formatDurationCompact,
  JOB_LABELS,
  STRUCTURE_BLUEPRINTS,
  TRAIT_CATALOG,
  type ActiveWorldEvent,
  type BrainStatus,
  type ChronicleEntry,
  type ClimateForecastPoint,
  type GamePhase,
  type GazetteIssue,
  type GodTool,
  type HomeZone,
  type HudSettlerOpinion,
  type HudSnapshot,
  type InspectTarget,
  type LiveWeatherPayload,
  type PlacementMode,
  type RealMapProfile,
  type ResourceKind,
  type SeasonType,
  type ServerFxEvent,
  type ServerWorldState,
  type SquadMemberDraft,
  type SurvivorState,
  type WeatherMode,
  type WeatherType,
  type WildlifeEntity,
  type WildlifeKind,
  type WorldResource,
  type WorldStructure,
} from './types';

export interface PlayerActionResult {
  action:
    | 'spawnSurvivor'
    | 'spawnSquad'
    | 'renameSurvivor'
    | 'renameZone'
    | 'claimZone'
    | 'disbandTribe'
    | 'whisper';
  ok: boolean;
  error?: string;
  survivorId?: string;
  survivorIds?: string[];
  zone?: HomeZone;
}

export interface PlacementDraft {
  survivorName: string;
  tunicColor: string;
  zoneLabel: string;
  members?: SquadMemberDraft[];
}

const HOME_ZONE_DEFAULT_RADIUS = 11.5;

// Pre-allocated scratch objects to guarantee zero GC pressure in the render loop
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

const STORAGE_KEY = 'hearthvale_realtime_world_v2';
const SECONDS_PER_DAY = 86400;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
}

interface FallingMeteor {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  vx: number;
  vy: number;
  vz: number;
  visualOnly?: boolean;
}

interface LightningFlash {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface PersistedWorld {
  version: number;
  savedAtMs: number;
  startedAtMs: number;
  day: number;
  timeOfDay: number;
  weather: WeatherType;
  weatherMode: WeatherMode;
  snowCover: number;
  iceCover: number;
  idCounter: number;
  survivor: SurvivorState | null;
  survivors?: SurvivorState[];
  homeZones?: HomeZone[];
  resources: WorldResource[];
  structures: WorldStructure[];
  chronicle: ChronicleEntry[];
  lastCoords?: { lat: number; lng: number } | null;
  coordsSource?: 'manual' | 'gps' | 'auto';
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function getLocalTimeOfDayInZone(timeZoneId: string, date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZoneId,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
    return (h * 3600 + m * 60 + s) / SECONDS_PER_DAY;
  } catch {
    return (date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds()) / SECONDS_PER_DAY;
  }
}

export class HearthvaleEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private materials: SharedMaterialLibrary;
  private terrain: TerrainBundle;
  private sound = new SoundEngine();

  // Lighting & Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private campfireLight: THREE.PointLight;
  private torchLight: THREE.PointLight;
  private flashLight: THREE.PointLight;
  private starPoints: THREE.Points;
  private sunDisc: THREE.Mesh;
  private moonDisc: THREE.Mesh;

  // Dynamic Scene Meshes
  private resourceMeshes = new Map<string, THREE.Group>();
  private structureMeshes = new Map<string, THREE.Group>();
  private perimeterTrunks: THREE.InstancedMesh | null = null;
  private perimeterCrowns: THREE.InstancedMesh | null = null;
  private survivorRigs = new Map<
    string,
    { rig: SurvivorRig; vx: number; vz: number; facing: number; appearanceKey: string }
  >();
  private wildlifeRigs = new Map<
    string,
    { rig: WildlifeRig; vx: number; vz: number; facing: number; kind: WildlifeKind }
  >();
  private zoneVisuals = new Map<string, { group: THREE.Group; key: string }>();
  private hoverReticle: THREE.Mesh;
  private reticleMat: THREE.MeshBasicMaterial;

  // Weather & Particle InstancedMeshes
  private rainMesh: THREE.InstancedMesh;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private snowMesh: THREE.InstancedMesh;
  private snowMat: THREE.MeshBasicMaterial;
  private snowFlakes: { x: number; y: number; z: number; speed: number; drift: number }[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private godVfx: GodToolVfxSystem;
  private recentLocalClicks: { tool: GodTool; x: number; z: number; at: number }[] = [];
  private meteors: FallingMeteor[] = [];
  private lightnings: LightningFlash[] = [];

  // Living Valley Atmosphere (Clouds, Cliff Birds, Chimney Smoke, Fireflies, Autumn Leaves, Dirt Footpaths)
  private cloudMat!: THREE.MeshStandardMaterial;
  private clouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
  private cliffBirds: {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    radius: number;
    angle: number;
    speed: number;
    altitude: number;
    flapPhase: number;
    tilt: number;
  }[] = [];
  private smokeMesh!: THREE.InstancedMesh;
  private smokePuffs: {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
  }[] = [];
  private smokeSpawnTimer = 0;
  private fireflyMesh!: THREE.InstancedMesh;
  private fireflies: { x: number; y: number; z: number; phase: number; radius: number }[] = [];
  private leafMesh!: THREE.InstancedMesh;
  private autumnLeaves: { x: number; y: number; z: number; speed: number; drift: number; rot: number }[] = [];
  private footpathMesh!: THREE.InstancedMesh;
  private footpaths: { x: number; z: number; rot: number; scale: number }[] = [];
  private footpathCursor = 0;
  private footpathStampTimer = 0;

  // Raycasting & Input
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;
  private hoverPoint = new THREE.Vector3();
  private hoverValid = false;

  // Real-Time & Live Weather State
  private phase: GamePhase = 'title';
  private startedAtMs = Date.now();
  private day = 1;
  private timeZoneId = getBrowserTimeZone();
  private timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
  private realTimeSynced = true;
  private speed = 1; // 0 = Pause, 1 = Live 1:1 Real-Time, 60 = 1m/hr, 600 = 10m/s

  private weather: WeatherType = 'clear';
  private weatherMode: WeatherMode = 'live';
  private weatherTimer = 14400; // 4h fallback segment in Auto mode
  private weatherQueue: { weather: WeatherType; durationSec: number }[] = [];
  private liveWeather: LiveWeatherPayload | null = null;
  private mapProfile: RealMapProfile | null = null;
  private appliedMapKey = '';
  private locationStatus: 'detecting' | 'live' | 'fallback' = 'detecting';
  private locationName = 'Detecting location…';
  private locationLocked = false;
  private savedCoords: { lat: number; lng: number } | null = null;
  private coordsSource: 'manual' | 'gps' | 'auto' = 'auto';
  private weatherPollIntervalId = 0;

  private snowCover = 0;
  private iceCover = 0;
  private wetness = 0;
  private season: SeasonType = 'spring';
  private seasonOverride: SeasonType | null = null;
  private activeWorldEvent: ActiveWorldEvent | null = null;
  private activeTool: GodTool = 'observe';
  private placementMode: PlacementMode = 'none';
  private pendingPlacementDraft: PlacementDraft | null = null;
  private zoneNotice: string | null = null;
  private zoneNoticeTimer = 0;
  private followSurvivor = false;
  private followCamMode: 'orbit' | 'shoulder' = 'orbit';
  private cinematicMode = false;
  private cinematicAngle = 0.6;
  private idCounter = 1;

  private resources: WorldResource[] = [];
  private structures: WorldStructure[] = [];
  private survivors: SurvivorState[] = [];
  private wildlife: WildlifeEntity[] = [];
  private leaderId: string | null = null;
  private electionTimer = 75;
  private selectedSurvivorId = '';
  private homeZones: HomeZone[] = [];
  private chronicle: ChronicleEntry[] = [];
  private gazette: GazetteIssue[] = [];
  private brainStatus: BrainStatus | null = null;
  private inspected: InspectTarget | null = null;

  // Juice / Loop Timers & 24/7 Server WebSocket Sync + Firebase Auth Session
  private ws: WebSocket | null = null;
  private wsReconnectTimer = 0;
  private wsReconnectAttempt = 0;
  private serverConnected = false;
  private serverAutoLocationRequested = false;
  private authToken: string | null = null;
  private currentUserUid: string | null = null;
  private onPlayerActionResult?: (result: PlayerActionResult) => void;

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private titleOrbitAngle = 0.45;
  private simTime = 0;
  private lastFrameMs = 0;
  private lastHudPush = 0;
  private lastSaveMs = 0;
  private frameId = 0;
  private disposed = false;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onContextLostCb?: () => void;

  // Event handler refs
  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundVisibilityChange: () => void;
  private boundBeforeUnload: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onContextLost?: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLostCb = onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment Reflection
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8cb5d8');
    this.scene.fog = new THREE.FogExp2('#8cb5d8', 0.0046);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera & OrbitControls (sized for expandable 5–10 tribe Hearthvale Valley)
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.4, 380);
    this.camera.position.set(30, 25, 32);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.22;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 108;
    this.controls.target.set(4, 1.2, 0);
    this.controls.addEventListener('start', () => {
      let changed = false;
      if (this.followSurvivor) {
        this.followSurvivor = false;
        this.followCamMode = 'orbit';
        changed = true;
      }
      if (this.cinematicMode) {
        this.cinematicMode = false;
        changed = true;
      }
      if (changed) this.pushHud(true);
    });

    // Procedural Textures & Shared PBR Materials
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createMaterialLibrary(this.textures);

    // Terrain & Water
    this.terrain = createTerrain(this.textures.terrainAlbedo, this.textures.terrainBump);
    this.scene.add(this.terrain.mesh);
    this.scene.add(this.terrain.waterMesh);
    this.scene.add(this.terrain.mapOverlayGroup);

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#a6d2f5', '#4a5c3c', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 2.2);
    this.sunLight.position.set(42, 54, 28);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 54;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 185;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.campfireLight = new THREE.PointLight('#ff8b33', 0, 16, 1.8);
    this.scene.add(this.campfireLight);

    this.torchLight = new THREE.PointLight('#ffaa4a', 0, 9, 2.0);
    this.scene.add(this.torchLight);

    this.flashLight = new THREE.PointLight('#d8ecff', 0, 48, 1.4);
    this.scene.add(this.flashLight);

    // Sky Celestial Bodies & Starfield
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false })
    );
    this.scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#dce8f7', fog: false })
    );
    this.scene.add(this.moonDisc);

    this.starPoints = this.createStarfield();
    this.scene.add(this.starPoints);

    // Distant perimeter mountain forest
    this.createPerimeterForest();

    // Hover ground reticle for God powers
    const retGeo = new THREE.RingGeometry(0.95, 1.25, 32);
    retGeo.rotateX(-Math.PI / 2);
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: '#5eead4',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hoverReticle = new THREE.Mesh(retGeo, this.reticleMat);
    this.hoverReticle.visible = false;
    this.hoverReticle.renderOrder = 5;
    this.scene.add(this.hoverReticle);

    // Instanced Rain, Snow/Sleet & Particle Pools
    const rainGeo = new THREE.BoxGeometry(0.035, 0.9, 0.035);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#c9dff0',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, 420);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < 420; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 62,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 62,
        speed: 24 + Math.random() * 10,
      });
    }
    this.scene.add(this.rainMesh);

    const snowGeo = new THREE.DodecahedronGeometry(0.09, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: '#f2f8ff',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.snowMesh = new THREE.InstancedMesh(snowGeo, this.snowMat, 360);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;
    for (let i = 0; i < 360; i++) {
      this.snowFlakes.push({
        x: (Math.random() - 0.5) * 62,
        y: Math.random() * 26,
        z: (Math.random() - 0.5) * 62,
        speed: 2.4 + Math.random() * 1.8,
        drift: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.snowMesh);

    const partGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, 180);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < 180; i++) {
      this.particles.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        rotX: 0, rotY: 0,
        scale: 0,
        life: 0, maxLife: 1,
        gravity: 14,
        color: new THREE.Color('#ffffff'),
      });
      _mat4.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.set('#ffffff'));
    }
    this.scene.add(this.particleMesh);

    // Dedicated God Tool particle & shockwave visual feedback system
    this.godVfx = new GodToolVfxSystem(this.scene);

    // Living Valley Atmosphere: clouds, circling cliff birds, chimney smoke, fireflies, autumn leaves & dirt footpaths
    this.initLivingAtmosphere();

    // Restore persistent always-running world OR seed a fresh valley
    const initialAlden = createInitialSurvivor(1, { name: 'Alden', tunicColor: RESIDENT_TUNIC_PALETTE[0] });
    this.survivors = [initialAlden];
    this.selectedSurvivorId = initialAlden.id;
    const restored = this.restorePersistedWorld();
    if (!restored) {
      this.seedInitialWorld();
    }
    this.reconcileSurvivorRigs(true);
    this.syncHomeZoneMeshes(true);

    // Pre-warm shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind DOM events
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.onContextLostCb?.();
    };
    this.boundVisibilityChange = () => {
      if (document.hidden) {
        this.saveWorldState();
      } else {
        // When user switches back to tab after leaving it in background, catch up elapsed real-time!
        this.catchUpFromVisibilityReturn();
      }
    };
    this.boundBeforeUnload = () => {
      this.saveWorldState();
    };

    window.addEventListener('resize', this.boundResize);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    window.addEventListener('beforeunload', this.boundBeforeUnload);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);

    // Connect to the 24/7 authoritative server simulation via WebSocket
    this.connectToServer();

    // Fallback periodic weather poll only when disconnected from 24/7 server
    this.weatherPollIntervalId = window.setInterval(() => {
      if (!this.disposed && !this.serverConnected && this.weatherMode === 'live') {
        this.fetchWeatherForCoords(this.savedCoords?.lat, this.savedCoords?.lng, true);
      }
    }, 10 * 60 * 1000);

    this.lastFrameMs = performance.now();
    this.lastSaveMs = Date.now();
    this.pushHud(true);
    this.scheduleNextFrame();
  }

  // =========================================================================
  // 24/7 SERVER-AUTHORITATIVE WEBSOCKET SYNC
  // =========================================================================

  private connectToServer() {
    if (this.disposed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.serverConnected = true;
        this.wsReconnectAttempt = 0;
        if (this.authToken) {
          this.sendToServer({ type: 'auth:token', token: this.authToken });
        }
      };

      ws.onmessage = (event) => {
        if (this.disposed) return;
        try {
          const msg = JSON.parse(String(event.data));
          if (msg?.type === 'world:init' && msg.state) {
            this.applyServerWorldState(msg.state as ServerWorldState, true);
          } else if (msg?.type === 'world:tick' && msg.state) {
            this.applyServerWorldState(msg.state as ServerWorldState, false);
          } else if (msg?.type === 'world:map') {
            this.applyMapProfile((msg.mapProfile ?? null) as RealMapProfile | null);
          } else if (msg?.type === 'world:fx' && msg.fx) {
            this.applyServerFx(msg.fx as ServerFxEvent);
          } else if (msg?.type === 'player:actionResult') {
            const action: PlayerActionResult['action'] =
              msg.action === 'claimZone'
                ? 'claimZone'
                : msg.action === 'spawnSquad'
                  ? 'spawnSquad'
                  : msg.action === 'renameSurvivor'
                    ? 'renameSurvivor'
                    : msg.action === 'renameZone'
                      ? 'renameZone'
                      : msg.action === 'disbandTribe'
                        ? 'disbandTribe'
                        : msg.action === 'whisper'
                          ? 'whisper'
                          : 'spawnSurvivor';
            const survivorIds = Array.isArray(msg.survivorIds)
              ? (msg.survivorIds as string[])
              : undefined;
            const result: PlayerActionResult = {
              action,
              ok: Boolean(msg.ok),
              error: typeof msg.error === 'string' ? msg.error : undefined,
              survivorId: typeof msg.survivorId === 'string' ? msg.survivorId : survivorIds?.[0],
              survivorIds,
              zone: msg.zone as HomeZone | undefined,
            };
            if (result.ok && result.survivorId) {
              this.selectSurvivor(result.survivorId, true);
            } else if (result.ok && result.zone) {
              this.focusCameraAt(result.zone.x, result.zone.z);
            }
            this.onPlayerActionResult?.(result);
            this.pushHud(true);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.serverConnected = false;
        if (this.ws === ws) this.ws = null;
        if (!this.disposed) {
          const delay = Math.min(10000, 1000 * Math.pow(2, this.wsReconnectAttempt));
          this.wsReconnectAttempt = Math.min(4, this.wsReconnectAttempt + 1);
          window.clearTimeout(this.wsReconnectTimer);
          this.wsReconnectTimer = window.setTimeout(() => this.connectToServer(), delay);
        }
      };

      ws.onerror = () => {
        // Handled cleanly by onclose reconnect backoff
      };
    } catch {
      this.serverConnected = false;
      this.detectLocationAndWeather(false);
    }
  }

  private sendToServer(payload: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  private get activeSurvivor(): SurvivorState | null {
    const found = this.survivors.find((s) => s.id === this.selectedSurvivorId);
    if (found) return found;
    const firstAlive = this.survivors.find((s) => s.alive);
    if (firstAlive) {
      this.selectedSurvivorId = firstAlive.id;
      return firstAlive;
    }
    if (this.survivors.length > 0) {
      this.selectedSurvivorId = this.survivors[0].id;
      return this.survivors[0];
    }
    this.selectedSurvivorId = '';
    return null;
  }

  private getLocalBlockingHomeZone(x: number, z: number, margin = 0): HomeZone | null {
    for (const zItem of this.homeZones) {
      if (Math.hypot(x - zItem.x, z - zItem.z) <= zItem.radius + margin) {
        if (!this.currentUserUid || zItem.ownerUid !== this.currentUserUid) {
          return zItem;
        }
      }
    }
    return null;
  }

  private canPlaceZoneAt(x: number, z: number): boolean {
    if (!isWalkable(x, z)) return false;
    if (Math.hypot(x, z) > PLAYABLE_RADIUS - 3.5) return false;
    for (const zItem of this.homeZones) {
      if (this.currentUserUid && zItem.ownerUid === this.currentUserUid) continue;
      if (Math.hypot(x - zItem.x, z - zItem.z) < zItem.radius + HOME_ZONE_DEFAULT_RADIUS - 3.0) {
        return false;
      }
    }
    return true;
  }

  private reconcileSurvivorRigs(snapVisuals: boolean) {
    const keepIds = new Set<string>();
    for (const s of this.survivors) {
      keepIds.add(s.id);
      const app = s.appearance;
      const appearanceKey = app
        ? `${app.tunicColor}|${app.skinColor}|${app.hairColor}|${app.hairStyle}|${app.hatStyle}`
        : s.tunicColor;
      const existing = this.survivorRigs.get(s.id);
      if (!existing || existing.appearanceKey !== appearanceKey) {
        if (existing) {
          this.scene.remove(existing.rig.root);
          existing.rig.disposeCustom();
        }
        const rig = buildSurvivorRig(this.materials, app ?? s.tunicColor);
        rig.root.userData = { entityKind: 'survivor', entityId: s.id };
        this.scene.add(rig.root);
        this.survivorRigs.set(s.id, {
          rig,
          vx: s.x,
          vz: s.z,
          facing: s.facing,
          appearanceKey,
        });
      } else if (snapVisuals) {
        existing.vx = s.x;
        existing.vz = s.z;
        existing.facing = s.facing;
      }
    }

    for (const [id, entry] of this.survivorRigs.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.disposeCustom();
        this.survivorRigs.delete(id);
      }
    }
  }

  private reconcileWildlifeRigs(snapVisuals: boolean) {
    const keepIds = new Set<string>();
    for (const w of this.wildlife) {
      if (!w.alive) continue;
      keepIds.add(w.id);
      const existing = this.wildlifeRigs.get(w.id);
      if (!existing || existing.kind !== w.kind) {
        if (existing) {
          this.scene.remove(existing.rig.root);
          existing.rig.disposeCustom();
        }
        const rig = buildWildlifeRig(w.kind, this.materials);
        rig.root.userData = { entityKind: 'wildlife', entityId: w.id };
        rig.root.position.set(w.x, groundHeightAt(w.x, w.z), w.z);
        rig.root.rotation.y = w.facing;
        this.scene.add(rig.root);
        this.wildlifeRigs.set(w.id, {
          rig,
          vx: w.x,
          vz: w.z,
          facing: w.facing,
          kind: w.kind,
        });
      } else if (snapVisuals) {
        existing.vx = w.x;
        existing.vz = w.z;
        existing.facing = w.facing;
      }
    }

    for (const [id, entry] of this.wildlifeRigs.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.disposeCustom();
        this.wildlifeRigs.delete(id);
        if (this.inspected?.id === id) this.inspected = null;
      }
    }
  }

  private disposeZoneGroup(group: THREE.Group) {
    const disposeMat = (mat: THREE.Material) => {
      const withMap = mat as THREE.Material & { map?: THREE.Texture | null };
      if (withMap.map) withMap.map.dispose();
      mat.dispose();
    };
    group.traverse((obj) => {
      const m = obj as THREE.Mesh | THREE.Line | THREE.Sprite;
      if ('geometry' in m && m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach(disposeMat);
      } else if (m.material) {
        disposeMat(m.material);
      }
    });
  }

  private buildTribeBannerSprite(label: string, ownerName: string, hexColor: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const pad = 16;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      ctx.fillStyle = 'rgba(18, 22, 19, 0.86)';
      ctx.strokeStyle = hexColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(pad, pad, w, h, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f7f4ec';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 26), canvas.width / 2, pad + 32);

      ctx.fillStyle = '#c5c1b4';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Tribe of ${ownerName.slice(0, 24)}`, canvas.width / 2, pad + 62);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(6.8, 1.5, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  private buildHomeZoneGroup(zone: HomeZone): THREE.Group {
    const group = new THREE.Group();
    const isOwn = Boolean(this.currentUserUid && zone.ownerUid === this.currentUserUid);
    const ringColor = new THREE.Color(zone.color || '#e5a94c');

    const segs = 64;
    const outerPts: THREE.Vector3[] = [];
    const innerPts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ox = zone.x + Math.cos(a) * zone.radius;
      const oz = zone.z + Math.sin(a) * zone.radius;
      outerPts.push(new THREE.Vector3(ox, groundHeightAt(ox, oz) + 0.16, oz));

      const ix = zone.x + Math.cos(a) * Math.max(1, zone.radius - 0.35);
      const iz = zone.z + Math.sin(a) * Math.max(1, zone.radius - 0.35);
      innerPts.push(new THREE.Vector3(ix, groundHeightAt(ix, iz) + 0.14, iz));
    }

    const outerGeo = new THREE.BufferGeometry().setFromPoints(outerPts);
    const outerMat = new THREE.LineBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: isOwn ? 0.92 : 0.72,
    });
    group.add(new THREE.LineLoop(outerGeo, outerMat));

    const innerGeo = new THREE.BufferGeometry().setFromPoints(innerPts);
    const innerMat = new THREE.LineBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: isOwn ? 0.42 : 0.25,
    });
    group.add(new THREE.LineLoop(innerGeo, innerMat));

    // Four cardinal boundary stakes so tribe borders read clearly in 3D daylight & night
    const stakeGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.78, 6);
    const orbGeo = new THREE.OctahedronGeometry(0.15, 0);
    const stakeMat = new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.9 });
    const orbMat = new THREE.MeshBasicMaterial({ color: ringColor });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
      const sx = zone.x + Math.cos(a) * zone.radius;
      const sz = zone.z + Math.sin(a) * zone.radius;
      const sy = groundHeightAt(sx, sz);
      const stake = new THREE.Mesh(stakeGeo, stakeMat);
      stake.position.set(sx, sy + 0.36, sz);
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(sx, sy + 0.88, sz);
      group.add(stake, orb);
    }

    // Floating Tribe Banner above the zone's northern edge
    const bannerZ = zone.z - zone.radius * 0.78;
    const bannerY = groundHeightAt(zone.x, bannerZ) + 4.4;
    const banner = this.buildTribeBannerSprite(
      zone.label,
      zone.ownerName,
      zone.color || '#e5a94c'
    );
    banner.position.set(zone.x, bannerY, bannerZ);
    group.add(banner);

    return group;
  }

  private syncHomeZoneMeshes(forceRebuild = false) {
    const keepIds = new Set<string>();
    for (const zItem of this.homeZones) {
      keepIds.add(zItem.id);
      const isOwn = Boolean(this.currentUserUid && zItem.ownerUid === this.currentUserUid);
      const key = `${zItem.x.toFixed(2)},${zItem.z.toFixed(2)},${zItem.radius.toFixed(2)},${zItem.color},${zItem.label},${isOwn ? 1 : 0}`;
      const existing = this.zoneVisuals.get(zItem.id);
      if (forceRebuild || !existing || existing.key !== key) {
        if (existing) {
          this.scene.remove(existing.group);
          this.disposeZoneGroup(existing.group);
        }
        const group = this.buildHomeZoneGroup(zItem);
        this.scene.add(group);
        this.zoneVisuals.set(zItem.id, { group, key });
      }
    }

    for (const [id, entry] of this.zoneVisuals.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(entry.group);
        this.disposeZoneGroup(entry.group);
        this.zoneVisuals.delete(id);
      }
    }
  }

  private applyServerWorldState(state: ServerWorldState, isInit: boolean) {
    this.startedAtMs = state.startedAtMs;
    this.day = state.day;
    this.season = state.season ?? getSeasonFromDay(state.day);
    this.seasonOverride = state.seasonOverride ?? null;
    this.activeWorldEvent = state.activeWorldEvent ?? null;
    this.timeOfDay = state.timeOfDay;
    this.realTimeSynced = state.realTimeSynced;
    this.speed = state.speed;
    this.weather = state.weather;
    this.weatherMode = state.weatherMode;
    this.weatherTimer = state.weatherTimer;
    this.weatherQueue = state.weatherQueue;
    this.snowCover = state.snowCover;
    this.iceCover = state.iceCover;
    this.wetness = state.wetness;
    this.locationName = state.locationName;
    this.timeZoneId = state.timeZoneId || getBrowserTimeZone();
    this.locationStatus = state.locationStatus;
    this.locationLocked = Boolean(state.locationLocked);
    this.coordsSource = state.coordsSource;
    this.savedCoords = state.savedCoords;
    this.liveWeather = state.liveWeather;
    this.chronicle = state.chronicle;
    this.gazette = Array.isArray(state.gazette) ? state.gazette : [];
    this.brainStatus = state.brainStatus ?? null;
    this.homeZones = Array.isArray(state.homeZones) ? state.homeZones : [];

    const prevAnyAlive = this.survivors.some((s) => s.alive);
    const prevPhases = new Map<string, { walk: number; swing: number }>();
    for (const prev of this.survivors) {
      prevPhases.set(prev.id, { walk: prev.walkCycle, swing: prev.workSwingPhase });
    }

    const incoming = Array.isArray(state.survivors)
      ? state.survivors.map((s, idx) => normalizeSurvivorState(s, idx))
      : state.survivor
        ? [normalizeSurvivorState(state.survivor, 0)]
        : [];

    if (!isInit) {
      for (const s of incoming) {
        const p = prevPhases.get(s.id);
        if (p) {
          s.walkCycle = p.walk;
          s.workSwingPhase = p.swing;
        }
      }
    }

    this.survivors = incoming;
    this.leaderId = state.leaderId ?? this.survivors.find((s) => s.isLeader && s.alive)?.id ?? null;
    this.wildlife = Array.isArray(state.wildlife) ? state.wildlife : [];
    if (!this.survivors.some((s) => s.id === this.selectedSurvivorId)) {
      const nextSelected = this.survivors.find((s) => s.alive) ?? this.survivors[0] ?? null;
      this.selectedSurvivorId = nextSelected ? nextSelected.id : '';
    }

    this.reconcileSurvivorRigs(isInit);
    this.reconcileWildlifeRigs(isInit);
    this.syncHomeZoneMeshes(false);

    const anyAliveNow = this.survivors.some((s) => s.alive);
    if (this.phase === 'playing' && this.survivors.length > 0 && !anyAliveNow && prevAnyAlive) {
      this.phase = 'fallen';
    } else if (this.phase === 'fallen' && (anyAliveNow || this.survivors.length === 0)) {
      this.phase = 'playing';
    }

    if (state.mapProfile !== undefined) {
      this.applyMapProfile(state.mapProfile);
    }

    // Idempotent Resource Mesh Reconciliation
    const nextResIds = new Set<string>();
    this.resources = state.resources;
    for (const r of state.resources) {
      nextResIds.add(r.id);
      const existing = this.resourceMeshes.get(r.id);
      if (!existing) {
        const mesh = buildResourceMesh(r.kind, this.materials);
        mesh.position.set(r.x, groundHeightAt(r.x, r.z), r.z);
        mesh.rotation.y = r.rotation;
        const s = r.scale * Math.max(0.05, r.growth || 1);
        mesh.scale.set(s, s, s);
        mesh.userData = { entityKind: 'resource', entityId: r.id };
        this.scene.add(mesh);
        this.resourceMeshes.set(r.id, mesh);
      } else if (Math.abs(existing.position.x - r.x) > 0.05 || Math.abs(existing.position.z - r.z) > 0.05) {
        existing.position.set(r.x, groundHeightAt(r.x, r.z), r.z);
      }
    }
    for (const [id, mesh] of this.resourceMeshes.entries()) {
      if (!nextResIds.has(id)) {
        this.scene.remove(mesh);
        this.resourceMeshes.delete(id);
        if (this.inspected?.id === id) this.inspected = null;
      }
    }

    // Idempotent Structure Mesh Reconciliation
    const nextStructIds = new Set<string>();
    this.structures = state.structures;
    for (const st of state.structures) {
      nextStructIds.add(st.id);
      const existing = this.structureMeshes.get(st.id);
      if (!existing) {
        this.addStructureMesh(st);
      } else if (Math.abs(existing.position.x - st.x) > 0.05 || Math.abs(existing.position.z - st.z) > 0.05) {
        const yPos =
          st.kind === 'bridge'
            ? Math.max(groundHeightAt(st.x, st.z), WATER_LEVEL + 0.08)
            : groundHeightAt(st.x, st.z);
        existing.position.set(st.x, yPos, st.z);
      }
    }
    for (const [id, mesh] of this.structureMeshes.entries()) {
      if (!nextStructIds.has(id)) {
        this.scene.remove(mesh);
        this.structureMeshes.delete(id);
        if (this.inspected?.id === id) this.inspected = null;
      }
    }

    // If the 24/7 server hasn't locked onto a user location yet, share browser GPS or timezone once
    if (
      isInit &&
      !this.serverAutoLocationRequested &&
      !state.locationLocked &&
      state.coordsSource === 'auto' &&
      !state.liveWeather
    ) {
      this.serverAutoLocationRequested = true;
      void this.detectLocationAndWeather(false);
    }

    this.pushHud(isInit);
  }

  private consumeLocalClickFx(tool: GodTool, x: number, z: number): boolean {
    const now = performance.now();
    this.recentLocalClicks = this.recentLocalClicks.filter((c) => now - c.at < 700);
    const idx = this.recentLocalClicks.findIndex(
      (c) => c.tool === tool && Math.hypot(c.x - x, c.z - z) < 0.85
    );
    if (idx >= 0) {
      this.recentLocalClicks.splice(idx, 1);
      return true;
    }
    return false;
  }

  private applyServerFx(fx: ServerFxEvent) {
    const canPlaySound = this.phase === 'playing';
    switch (fx.type) {
      case 'spawn': {
        const toolForKind: GodTool =
          fx.kind === 'berries'
            ? 'berries'
            : fx.kind === 'rock'
              ? 'rock'
              : fx.kind === 'crate'
                ? 'crate'
                : 'tree';
        const alreadyPlayedLocally = fx.blessed && this.consumeLocalClickFx(toolForKind, fx.x, fx.z);
        if (!alreadyPlayedLocally) {
          this.godVfx.triggerBlessing(fx.kind, fx.x, fx.z);
        }
        if (fx.kind === 'berries') {
          if (canPlaySound) this.sound.playBless(1.18);
        } else if (fx.kind === 'rock') {
          if (canPlaySound) this.sound.playChop();
        } else if (fx.kind === 'crate') {
          if (canPlaySound) this.sound.playBless(1.32);
        } else {
          if (canPlaySound) this.sound.playBless(1.0);
        }
        break;
      }
      case 'smite': {
        const alreadyPlayedLocally = this.consumeLocalClickFx('smite', fx.x, fx.z);
        const gy = groundHeightAt(fx.x, fx.z);
        if (!alreadyPlayedLocally) {
          this.godVfx.triggerSmite(fx.x, fx.z);
        }
        this.flashLight.position.set(fx.x, gy + 4, fx.z);
        this.flashLight.intensity = 20;
        if (canPlaySound) this.sound.playSmite(false);
        this.hitstopTimer = 0.055;
        this.shakeIntensity = 0.55;
        if (fx.hitStructure) {
          this.godVfx.triggerStructureShatter(fx.hitStructure.x, fx.hitStructure.z);
        } else if (fx.hitResource) {
          const ry = groundHeightAt(fx.hitResource.x, fx.hitResource.z);
          const col = fx.hitResource.kind === 'rock' ? '#8c9398' : '#7b5332';
          this.emitParticles(fx.hitResource.x, ry + 1.1, fx.hitResource.z, 26, col, 6.2, 6.8, 15, 1.1);
        }
        break;
      }
      case 'meteor_launch': {
        const alreadyPlayedLocally = this.consumeLocalClickFx('meteor', fx.x, fx.z);
        if (!alreadyPlayedLocally) {
          this.godVfx.triggerMeteorTarget(fx.x, fx.z);
        }
        this.spawnMeteorVisual(fx.x, fx.z, true);
        break;
      }
      case 'meteor_impact': {
        const gy = groundHeightAt(fx.x, fx.z);
        if (canPlaySound) this.sound.playSmite(true);
        this.hitstopTimer = 0.075;
        this.shakeIntensity = 1.05;
        this.flashLight.position.set(fx.x, gy + 3.5, fx.z);
        this.flashLight.intensity = 24;
        this.godVfx.triggerMeteorImpact(fx.x, fx.z);
        for (const st of fx.destroyedStructures) {
          this.godVfx.triggerStructureShatter(st.x, st.z);
        }
        break;
      }
      case 'harvest': {
        const gy = groundHeightAt(fx.x, fx.z);
        const col = fx.kind === 'berries' ? '#d43b51' : fx.kind === 'rock' ? '#959ba0' : '#8a623f';
        this.emitParticles(fx.x, gy + 0.9, fx.z, fx.depleted ? 18 : 7, col, 3.6, 4.2, 13, 0.72);
        break;
      }
      case 'structure_completed': {
        const gy = groundHeightAt(fx.x, fx.z);
        this.emitParticles(fx.x, gy + 1.4, fx.z, 22, '#f0c966', 4.5, 6.2, 11, 0.85);
        if (canPlaySound) this.sound.playBuildComplete();
        break;
      }
      case 'natural_lightning': {
        this.godVfx.triggerSmite(fx.x, fx.z);
        const gy = groundHeightAt(fx.x, fx.z);
        this.flashLight.position.set(fx.x, gy + 4, fx.z);
        this.flashLight.intensity = 18;
        if (canPlaySound) this.sound.playSmite(false);
        break;
      }
      case 'social': {
        this.godVfx.triggerSocialFx(fx.x, fx.z, fx.kind);
        if (canPlaySound && (fx.kind === 'partner' || fx.kind === 'child')) {
          this.sound.playBless(1.25);
        }
        break;
      }
      case 'zone_denied': {
        this.godVfx.triggerZoneDenied(fx.x, fx.z);
        this.zoneNotice = `Protected Home Zone of ${fx.ownerName}`;
        this.zoneNoticeTimer = 3.5;
        this.pushHud(true);
        break;
      }
      case 'sound': {
        if (!canPlaySound) break;
        if (fx.kind === 'complete') this.sound.playBuildComplete();
        else if (fx.kind === 'bless') this.sound.playBless(1.1);
        else this.sound.playChop();
        break;
      }
    }
  }

  // =========================================================================
  // LIVE LOCATION & GOOGLE MAPS PLATFORM WEATHER SYNC
  // =========================================================================

  public setLocationLocked(locked: boolean) {
    this.locationLocked = locked;
    if (this.sendToServer({ type: 'world:setLocationLock', locked })) {
      this.pushHud(true);
      return;
    }
    this.pushHud(true);
  }

  public async detectLocationAndWeather(
    forceBrowserGps: boolean
  ): Promise<{ ok: boolean; message: string }> {
    if (this.locationLocked) {
      return {
        ok: false,
        message: 'Home location is locked — unlock first to change it.',
      };
    }
    this.locationStatus = 'detecting';
    this.pushHud(true);

    // If user explicitly set a city and didn't click GPS refresh, keep their chosen location
    if (!forceBrowserGps && this.savedCoords && this.coordsSource === 'manual') {
      await this.fetchWeatherForCoords(this.savedCoords.lat, this.savedCoords.lng, false);
      return { ok: true, message: `Synced to ${this.locationName}` };
    }

    // 1. Try browser Geolocation API (most accurate when user grants location access)
    const gpsResult = await new Promise<
      { coords: { lat: number; lng: number } } | { error: string }
    >((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve({ error: 'Browser geolocation is not available.' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            coords: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            },
          }),
        (err) => {
          const msg =
            err.code === err.PERMISSION_DENIED
              ? 'Location access blocked — type your city above.'
              : 'Could not read GPS — type your city above.';
          resolve({ error: msg });
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 5 * 60 * 1000 }
      );
    });

    if ('coords' in gpsResult) {
      this.savedCoords = gpsResult.coords;
      this.coordsSource = 'gps';
      if (
        this.sendToServer({
          type: 'world:setLocation',
          lat: gpsResult.coords.lat,
          lng: gpsResult.coords.lng,
          source: 'gps',
        })
      ) {
        return { ok: true, message: 'Synced server to your GPS location' };
      }
      await this.fetchWeatherForCoords(gpsResult.coords.lat, gpsResult.coords.lng, false);
      this.saveWorldState();
      return { ok: true, message: `Synced via GPS to ${this.locationName}` };
    }

    // 2. Fallback: Visitor IP + Browser IANA Timezone (never Cloud Run's datacenter IP)
    if (!forceBrowserGps) {
      this.coordsSource = 'auto';
      if (this.sendToServer({ type: 'world:syncAutoLocation', tz: getBrowserTimeZone() })) {
        return { ok: true, message: 'Syncing server to your local region' };
      }
      await this.fetchWeatherForCoords(undefined, undefined, false);
      return { ok: true, message: `Estimated location: ${this.locationName}` };
    }

    // If the user explicitly pressed GPS and permission failed, still refresh by visitor IP/TZ if needed
    if (!this.liveWeather) {
      this.coordsSource = 'auto';
      if (!this.sendToServer({ type: 'world:syncAutoLocation', tz: getBrowserTimeZone() })) {
        await this.fetchWeatherForCoords(undefined, undefined, false);
      }
    } else {
      this.locationStatus = 'live';
      this.pushHud(true);
    }
    return { ok: false, message: gpsResult.error };
  }

  public async setLocationByCity(query: string): Promise<{ ok: boolean; message: string }> {
    if (this.locationLocked) {
      return { ok: false, message: 'Home location is locked — unlock first to change it.' };
    }
    const trimmed = query.trim();
    if (!trimmed) return { ok: false, message: 'Enter a city name.' };
    this.locationStatus = 'detecting';
    this.pushHud(true);

    try {
      const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`);
      const geoData = await geoRes.json();
      if (!geoRes.ok || !Number.isFinite(geoData?.lat)) {
        this.locationStatus = this.liveWeather ? 'live' : 'fallback';
        this.pushHud(true);
        return { ok: false, message: geoData?.error || 'Could not find that location.' };
      }
      this.savedCoords = { lat: geoData.lat, lng: geoData.lng };
      this.coordsSource = 'manual';
      this.weatherMode = 'live';
      this.realTimeSynced = true;
      this.speed = 1;
      if (
        this.sendToServer({
          type: 'world:setLocation',
          lat: geoData.lat,
          lng: geoData.lng,
          source: 'manual',
        })
      ) {
        return { ok: true, message: `Synced 24/7 server to ${geoData.locationName || trimmed}` };
      }
      await this.fetchWeatherForCoords(geoData.lat, geoData.lng, false);
      this.saveWorldState();
      return { ok: true, message: `Synced to ${this.locationName}` };
    } catch {
      this.locationStatus = this.liveWeather ? 'live' : 'fallback';
      this.pushHud(true);
      return { ok: false, message: 'Network error looking up location.' };
    }
  }

  private async fetchWeatherForCoords(lat?: number, lng?: number, silent = false) {
    try {
      const browserTz = getBrowserTimeZone();
      const url =
        lat !== undefined && lng !== undefined
          ? `/api/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          : `/api/weather?tz=${encodeURIComponent(browserTz)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LiveWeatherPayload;

      this.liveWeather = data;
      if (lat !== undefined && lng !== undefined) {
        this.savedCoords = { lat: data.lat, lng: data.lng };
      }
      this.locationName = data.locationName || 'Local Area';
      this.timeZoneId = data.timeZoneId || browserTz;
      this.locationStatus = 'live';

      if (this.weatherMode === 'live') {
        const prevWeather = this.weather;
        this.weather = data.current.weather;
        if (this.realTimeSynced) {
          this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
        }
        // Immediately reflect snow/ice cover if the real world is already snowy or icy on load
        if (!silent) {
          if (this.weather === 'snow') this.snowCover = Math.max(this.snowCover, 0.72);
          if (this.weather === 'icy') this.iceCover = Math.max(this.iceCover, 0.8);
          if (this.weather === 'rain' || this.weather === 'storm') this.wetness = Math.max(this.wetness, 0.75);
        }
        if (!silent || prevWeather !== this.weather) {
          this.addChronicle(
            `Synced with ${this.locationName}: ${data.current.tempC}°C · ${data.current.conditionText}.`,
            this.weather === 'storm' || this.weather === 'icy' || this.weather === 'snow'
              ? 'disaster'
              : 'blessing'
          );
        }
      }
      if (!this.serverConnected) {
        void this.fetchMapProfileFallback(data.lat, data.lng, this.locationName);
      }
      this.pushHud(true);
    } catch {
      this.locationStatus = 'fallback';
      this.locationName = this.timeZoneId.split('/').pop()?.replace(/_/g, ' ') || 'Local Timezone';
      if (this.realTimeSynced) {
        this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
      }
      this.pushHud(true);
    }
  }

  // =========================================================================
  // ALWAYS-RUNNING WORLD PERSISTENCE & OFFLINE CATCH-UP
  // =========================================================================

  private saveWorldState() {
    if (this.disposed) return;
    try {
      const payload: PersistedWorld = {
        version: 2,
        savedAtMs: Date.now(),
        startedAtMs: this.startedAtMs,
        day: this.day,
        timeOfDay: this.timeOfDay,
        weather: this.weather,
        weatherMode: this.weatherMode,
        snowCover: this.snowCover,
        iceCover: this.iceCover,
        idCounter: this.idCounter,
        survivor: this.activeSurvivor,
        survivors: this.survivors,
        homeZones: this.homeZones,
        resources: this.resources,
        structures: this.structures,
        chronicle: this.chronicle.slice(0, 28),
        lastCoords: this.coordsSource === 'manual' || this.coordsSource === 'gps' ? this.savedCoords : null,
        coordsSource: this.coordsSource,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      this.lastSaveMs = Date.now();
    } catch {
      // Ignore storage quota errors
    }
  }

  private restorePersistedWorld(): boolean {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw) as PersistedWorld;
      if (!saved || saved.version !== 2 || !saved.survivor) return false;

      this.clearDynamicEntities();
      this.startedAtMs = saved.startedAtMs || Date.now();
      this.day = saved.day || 1;
      this.timeOfDay = typeof saved.timeOfDay === 'number' ? saved.timeOfDay : getLocalTimeOfDayInZone(this.timeZoneId);
      this.weather = saved.weather || 'clear';
      this.weatherMode = saved.weatherMode || 'live';
      this.snowCover = saved.snowCover || 0;
      this.iceCover = saved.iceCover || 0;
      this.idCounter = saved.idCounter || 100;
      const restoredSurvivors = Array.isArray(saved.survivors)
        ? saved.survivors.map((s, idx) => normalizeSurvivorState(s, idx))
        : saved.survivor
          ? [normalizeSurvivorState(saved.survivor, 0)]
          : [];
      this.survivors = restoredSurvivors;
      const firstPick = this.survivors.find((s) => s.alive) ?? this.survivors[0] ?? null;
      this.selectedSurvivorId = firstPick ? firstPick.id : '';
      this.homeZones = Array.isArray(saved.homeZones) ? saved.homeZones : [];
      this.chronicle = Array.isArray(saved.chronicle) ? saved.chronicle : [];
      if (saved.lastCoords && (saved.coordsSource === 'manual' || saved.coordsSource === 'gps')) {
        this.savedCoords = saved.lastCoords;
        this.coordsSource = saved.coordsSource;
      } else {
        this.savedCoords = null;
        this.coordsSource = 'auto';
      }
      this.ensureForecastQueue();

      for (const r of saved.resources || []) {
        this.resources.push(r);
        const mesh = buildResourceMesh(r.kind, this.materials);
        mesh.position.set(r.x, groundHeightAt(r.x, r.z), r.z);
        mesh.rotation.y = r.rotation;
        const s = r.scale * (r.growth || 1);
        mesh.scale.set(s, s, s);
        mesh.userData = { entityKind: 'resource', entityId: r.id };
        this.scene.add(mesh);
        this.resourceMeshes.set(r.id, mesh);
      }

      for (const st of saved.structures || []) {
        this.structures.push(st);
        this.addStructureMesh(st);
      }

      // Catch up real-world elapsed time while the tab/app was closed!
      const elapsedSec = Math.min(7 * SECONDS_PER_DAY, Math.max(0, (Date.now() - saved.savedAtMs) / 1000));
      if (elapsedSec >= 20 && this.survivors.some((s) => s.alive)) {
        this.simulateOfflineElapsed(elapsedSec);
      }

      if (this.realTimeSynced) {
        this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
      }
      this.reconcileSurvivorRigs(true);
      this.syncHomeZoneMeshes(true);
      this.syncSurvivorMesh(0);
      return true;
    } catch {
      return false;
    }
  }

  private catchUpFromVisibilityReturn() {
    if (this.serverConnected) {
      this.lastFrameMs = performance.now();
      return;
    }
    if (!this.ws && !this.disposed) {
      this.connectToServer();
      return;
    }
    if (this.phase !== 'playing' || !this.survivors.some((s) => s.alive) || this.speed <= 0) return;
    const elapsedRealSec = (Date.now() - this.lastSaveMs) / 1000;
    if (elapsedRealSec >= 15) {
      this.simulateOfflineElapsed(Math.min(24 * 3600, elapsedRealSec * this.speed));
      this.lastFrameMs = performance.now();
      this.pushHud(true);
    }
  }

  private simulateOfflineElapsed(totalSimSec: number) {
    const lead = this.activeSurvivor;
    if (!lead) return;
    const prevStructures = lead.structuresBuilt;
    const stepSize = 30; // 30-second autonomous catch-up chunks
    let remaining = totalSimSec;
    while (remaining > 0 && this.survivors.some((s) => s.alive)) {
      const chunk = Math.min(stepSize, remaining);
      remaining -= chunk;
      this.stepSimulationCore(chunk, 0.05, true);
    }
    const builtDelta = lead.structuresBuilt - prevStructures;
    const durLabel = formatDurationCompact(totalSimSec);
    if (lead.alive) {
      this.addChronicle(
        builtDelta > 0
          ? `While you were away (${durLabel}), ${lead.name} survived and completed ${builtDelta} structure${builtDelta > 1 ? 's' : ''}.`
          : `While you were away (${durLabel}), the valley residents kept living and adapting in Hearthvale.`,
        'milestone'
      );
    }
    this.saveWorldState();
  }

  // =========================================================================
  // SCENE BUILDERS
  // =========================================================================

  private createStarfield(): THREE.Points {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 135;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#f5f8ff',
      size: 1.15,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private applyMapProfile(profile: RealMapProfile | null) {
    const key = profile ? `${profile.lat.toFixed(4)},${profile.lng.toFixed(4)},${profile.fetchedAt}` : 'none';
    if (key === this.appliedMapKey) {
      if (profile) this.mapProfile = profile;
      return;
    }
    this.appliedMapKey = key;
    this.mapProfile = profile;
    this.terrain.rebuildForMapProfile(profile);
    this.resnapEntitiesToTerrain();
    this.pushHud(true);
  }

  private async fetchMapProfileFallback(lat: number, lng: number, name: string) {
    try {
      const res = await fetch(
        `/api/map-profile?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&name=${encodeURIComponent(name)}`
      );
      if (!res.ok) return;
      const profile = (await res.json()) as RealMapProfile;
      if (profile && Array.isArray(profile.elevationValues)) {
        this.applyMapProfile(profile);
      }
    } catch {
      // ignore offline map error
    }
  }

  private resnapEntitiesToTerrain() {
    for (const r of this.resources) {
      const mesh = this.resourceMeshes.get(r.id);
      if (mesh) {
        mesh.position.set(r.x, groundHeightAt(r.x, r.z), r.z);
      }
    }
    for (const st of this.structures) {
      const mesh = this.structureMeshes.get(st.id);
      if (mesh) {
        mesh.position.set(st.x, groundHeightAt(st.x, st.z), st.z);
      }
    }
    this.syncHomeZoneMeshes(true);
    this.createPerimeterForest();
  }

  private createPerimeterForest() {
    if (this.perimeterTrunks) {
      this.scene.remove(this.perimeterTrunks);
      this.perimeterTrunks.geometry.dispose();
      this.perimeterTrunks = null;
    }
    if (this.perimeterCrowns) {
      this.scene.remove(this.perimeterCrowns);
      this.perimeterCrowns.geometry.dispose();
      this.perimeterCrowns = null;
    }

    const count = 220;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.4, 6);
    trunkGeo.translate(0, 1.2, 0);
    const crownGeo = new THREE.ConeGeometry(1.6, 4.9, 7);
    crownGeo.translate(0, 3.9, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, this.materials.bark, count);
    const crowns = new THREE.InstancedMesh(crownGeo, this.materials.pineLeaf, count);
    trunks.receiveShadow = true;
    crowns.receiveShadow = true;

    let placed = 0;
    for (let i = 0; i < count * 2 && placed < count; i++) {
      const angle = (placed / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const radius = PLAYABLE_RADIUS + 4 + Math.random() * 28;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = groundHeightAt(x, z);
      if (y < 0.2 || y > 16.5) continue;

      const s = 0.95 + Math.random() * 0.72;
      _vec3.set(x, y - 0.18, z);
      _euler.set(0, Math.random() * Math.PI * 2, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s * (0.95 + Math.random() * 0.35), s);
      _mat4.compose(_vec3, _quat, _scale);

      trunks.setMatrixAt(placed, _mat4);
      crowns.setMatrixAt(placed, _mat4);
      _color.set('#2b5237').offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.06);
      crowns.setColorAt(placed, _color);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.perimeterTrunks = trunks;
    this.perimeterCrowns = crowns;
    this.scene.add(trunks, crowns);
  }

  private nextId(prefix: string): string {
    return `${prefix}_${this.idCounter++}`;
  }

  private addChronicle(text: string, tone: ChronicleEntry['tone'] = 'neutral') {
    const entry: ChronicleEntry = {
      id: this.nextId('log'),
      day: this.day,
      timeStr: this.formatClock(),
      text,
      tone,
    };
    this.chronicle = [entry, ...this.chronicle].slice(0, 28);
  }

  private seedInitialWorld() {
    this.clearDynamicEntities();
    this.startedAtMs = Date.now();
    this.day = 1;
    this.realTimeSynced = true;
    this.speed = 1;
    this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
    this.weatherMode = 'live';
    this.weather = this.liveWeather ? this.liveWeather.current.weather : 'clear';
    this.weatherTimer = 14400;
    this.weatherQueue = [];
    this.ensureForecastQueue();
    this.snowCover = this.weather === 'snow' ? 0.72 : 0;
    this.iceCover = this.weather === 'icy' ? 0.8 : 0;
    this.wetness = this.weather === 'rain' || this.weather === 'storm' ? 0.75 : 0;
    this.chronicle = [];
    this.inspected = null;
    this.survivors = [];
    this.leaderId = null;
    this.electionTimer = 75;
    this.selectedSurvivorId = '';
    this.homeZones = [];
    this.wildlife = [];
    const spawnAnimal = (kind: WildlifeKind, count: number) => {
      let made = 0;
      let tries = 0;
      while (made < count && tries < count * 12) {
        tries++;
        const a = Math.random() * Math.PI * 2;
        const r = kind === 'wolf' ? 17 + Math.random() * 10 : 9 + Math.random() * 16;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (!isWalkable(x, z)) continue;
        const maxHp = kind === 'deer' ? 40 : kind === 'wolf' ? 50 : 18;
        this.wildlife.push({
          id: this.nextId('wild'),
          kind,
          x,
          z,
          targetX: x,
          targetZ: z,
          facing: Math.random() * Math.PI * 2,
          hp: maxHp,
          maxHp,
          alive: true,
          state: 'grazing',
          stateTimer: 4 + Math.random() * 8,
          walkCycle: 0,
        });
        made++;
      }
    };
    spawnAnimal('deer', 8);
    spawnAnimal('rabbit', 10);
    spawnAnimal('wolf', 4);

    this.reconcileSurvivorRigs(true);
    this.reconcileWildlifeRigs(true);
    this.syncHomeZoneMeshes(true);
    this.syncSurvivorMesh(0);

    const spawnBatch = (kind: ResourceKind, count: number, minR: number, maxR: number) => {
      let tries = 0;
      let made = 0;
      while (made < count && tries < count * 18) {
        tries++;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * (maxR - minR) + minR;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (!isWalkable(x, z)) continue;
        if (VALLEY_ZONES.some((zone) => Math.hypot(zone.x - x, zone.z - z) < 6.4)) continue;
        if (this.resources.some((res) => Math.hypot(res.x - x, res.z - z) < 3.0)) continue;
        this.spawnResource(kind, x, z, false, true);
        made++;
      }
    };

    spawnBatch('pine', 52, 9, PLAYABLE_RADIUS - 3);
    spawnBatch('oak', 28, 8, PLAYABLE_RADIUS - 5);
    spawnBatch('berries', 30, 7, PLAYABLE_RADIUS - 6);
    spawnBatch('rock', 30, 10, PLAYABLE_RADIUS - 3);

    this.addChronicle(
      `Five founders (${this.survivors.map((s) => s.name).join(', ')}) woke up in Hearthvale Valley—10 clearings await new tribes.`,
      'milestone'
    );
    this.saveWorldState();
  }

  private clearDynamicEntities() {
    for (const mesh of this.resourceMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.resourceMeshes.clear();
    for (const mesh of this.structureMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.structureMeshes.clear();
    this.resources = [];
    this.structures = [];
  }

  private spawnResource(
    kind: ResourceKind,
    x: number,
    z: number,
    blessedByGod = false,
    instant = false
  ): WorldResource {
    const maxAmount =
      kind === 'pine' || kind === 'oak' ? 9 : kind === 'rock' ? 8 : kind === 'berries' ? 6 : 1;
    const res: WorldResource = {
      id: this.nextId('res'),
      kind,
      x,
      z,
      rotation: Math.random() * Math.PI * 2,
      scale: 0.88 + Math.random() * 0.28,
      amount: maxAmount,
      maxAmount,
      regrowTimer: 0,
      growth: instant ? 1 : 0.05,
      shakeTimer: 0,
      blessedByGod,
    };
    this.resources.push(res);

    const mesh = buildResourceMesh(kind, this.materials);
    mesh.position.set(x, groundHeightAt(x, z), z);
    mesh.rotation.y = res.rotation;
    const s = res.scale * res.growth;
    mesh.scale.set(s, s, s);
    mesh.userData = { entityKind: 'resource', entityId: res.id };
    this.scene.add(mesh);
    this.resourceMeshes.set(res.id, mesh);
    return res;
  }

  private addStructureMesh(st: WorldStructure) {
    const mesh = buildStructureMesh(st.kind, this.materials);
    const yPos =
      st.kind === 'bridge'
        ? Math.max(groundHeightAt(st.x, st.z), WATER_LEVEL + 0.08)
        : groundHeightAt(st.x, st.z);
    mesh.position.set(st.x, yPos, st.z);
    mesh.rotation.y = st.rotation;
    const s = 0.25 + 0.75 * st.buildProgress;
    mesh.scale.set(1, s, 1);
    mesh.userData = { entityKind: 'structure', entityId: st.id };
    this.scene.add(mesh);
    this.structureMeshes.set(st.id, mesh);
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: string,
    speed = 5,
    upward = 5,
    gravity = 13,
    scale = 1.0
  ) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const r = (0.3 + Math.random() * 0.7) * speed;
      p.vx = Math.cos(a) * r;
      p.vy = upward * (0.5 + Math.random() * 0.7);
      p.vz = Math.sin(a) * r;
      p.rotX = Math.random() * 6;
      p.rotY = Math.random() * 6;
      p.scale = scale * (0.65 + Math.random() * 0.7);
      p.maxLife = 0.55 + Math.random() * 0.65;
      p.life = p.maxLife;
      p.gravity = gravity;
      p.color.set(hexColor);
      spawned++;
    }
  }

  private spawnLightningBolt(x: number, z: number) {
    const groundY = groundHeightAt(x, z);
    const pts: THREE.Vector3[] = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jitter = i === 0 || i === steps ? 0 : 1.15;
      pts.push(
        new THREE.Vector3(
          x + (Math.random() - 0.5) * jitter,
          groundY + (1 - t) * 26,
          z + (Math.random() - 0.5) * jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: '#e6f4ff', transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.lightnings.push({ line, life: 0.28, maxLife: 0.28 });

    this.flashLight.position.set(x, groundY + 4, z);
    this.flashLight.intensity = 18;
  }

  // =========================================================================
  // PUBLIC API CALLED BY REACT HUD
  // =========================================================================

  public setAuthSession(token: string | null, uid: string | null) {
    this.authToken = token;
    this.currentUserUid = uid;
    this.syncHomeZoneMeshes(true);
    this.sendToServer({ type: 'auth:token', token });
    this.pushHud(true);
  }

  public setPlayerActionListener(cb?: (result: PlayerActionResult) => void) {
    this.onPlayerActionResult = cb;
  }

  public focusCameraAt(x: number, z: number) {
    const gy = groundHeightAt(x, z);
    const dx = x - this.controls.target.x;
    const dz = z - this.controls.target.z;
    this.controls.target.set(x, gy + 1.2, z);
    this.camera.position.x += dx;
    this.camera.position.z += dz;
  }

  public selectSurvivor(id: string, focusCamera = true) {
    const found = this.survivors.find((s) => s.id === id);
    if (!found) return;
    this.selectedSurvivorId = found.id;
    this.cinematicMode = false;
    if (focusCamera) {
      this.focusCameraAt(found.x, found.z);
    }
    this.pushHud(true);
  }

  public cycleSurvivor(delta: number) {
    if (this.survivors.length <= 1) return;
    const idx = Math.max(0, this.survivors.findIndex((s) => s.id === this.selectedSurvivorId));
    const nextIdx = (idx + delta + this.survivors.length) % this.survivors.length;
    this.selectSurvivor(this.survivors[nextIdx].id, true);
  }

  public startPlacementMode(mode: PlacementMode, draft: PlacementDraft) {
    this.sound.unlock();
    this.placementMode = mode;
    this.pendingPlacementDraft = draft;
    if (mode !== 'none') {
      this.activeTool = 'observe';
    }
    this.pushHud(true);
  }

  public cancelPlacementMode() {
    this.placementMode = 'none';
    this.pendingPlacementDraft = null;
    this.hoverReticle.visible = false;
    this.pushHud(true);
  }

  public requestAutoSpawnSurvivor(draft: PlacementDraft, x?: number, z?: number): boolean {
    this.sound.unlock();
    this.cancelPlacementMode();
    const hasCoords = typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z);
    if (draft.members && draft.members.length > 0) {
      return this.sendToServer({
        type: 'player:spawnSquad',
        members: draft.members,
        tunicColor: draft.tunicColor,
        zoneColor: draft.tunicColor,
        zoneLabel: draft.zoneLabel,
        ...(hasCoords ? { x, z } : {}),
      });
    }
    return this.sendToServer({
      type: 'player:spawnSurvivor',
      survivorName: draft.survivorName,
      tunicColor: draft.tunicColor,
      zoneLabel: draft.zoneLabel,
      ...(hasCoords ? { x, z } : {}),
    });
  }

  public requestRenameSurvivor(survivorId: string, name: string): boolean {
    const clean = name.trim().slice(0, 24);
    if (!clean) return false;
    return this.sendToServer({
      type: 'player:renameSurvivor',
      survivorId,
      newName: clean,
    });
  }

  public requestRenameZone(label: string, color?: string): boolean {
    const clean = label.trim().slice(0, 32);
    if (!clean) return false;
    return this.sendToServer({
      type: 'zone:rename',
      label: clean,
      ...(color ? { color } : {}),
    });
  }

  public requestDisbandTribe(): boolean {
    this.sound.unlock();
    return this.sendToServer({ type: 'player:disbandTribe' });
  }

  public requestSettlerThought(survivorId: string): boolean {
    if (!survivorId) return false;
    return this.sendToServer({ type: 'brain:think', survivorId });
  }

  public whisperToSettler(survivorId: string, message: string): boolean {
    const clean = message.trim().slice(0, 140);
    if (!survivorId || clean.length < 2) return false;
    if (this.sendToServer({ type: 'world:whisper', survivorId, message: clean })) {
      return true;
    }
    const target = this.survivors.find((s) => s.id === survivorId && s.alive);
    if (target) {
      target.pendingWhisper = clean;
      target.thought = `A quiet gut feeling just crossed my mind: "${clean}"`;
      this.pushHud(true);
      return true;
    }
    return false;
  }

  public startGame() {
    this.sound.unlock();
    const allDead = this.survivors.length > 0 && !this.survivors.some((s) => s.alive);
    this.phase = allDead ? 'fallen' : 'playing';
    this.pushHud(true);
  }

  public setPaused(paused: boolean) {
    if (this.phase === 'title' || this.phase === 'fallen') return;
    this.phase = paused ? 'paused' : 'playing';
    this.pushHud(true);
  }

  public togglePause() {
    if (this.phase === 'playing') this.setPaused(true);
    else if (this.phase === 'paused') this.setPaused(false);
  }

  public setSpeed(speed: number) {
    this.sound.unlock();
    // Strictly real-time 1:1 (or paused 0)
    const clamped = speed <= 0 ? 0 : 1;
    this.speed = clamped;
    if (this.phase === 'paused' && clamped > 0) this.phase = 'playing';
    if (this.sendToServer({ type: 'world:speed', speed: clamped })) {
      this.pushHud(true);
      return;
    }
    if (clamped === 1) {
      this.realTimeSynced = true;
      this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
      if (this.weatherMode === 'live' && this.liveWeather) {
        this.weather = this.liveWeather.current.weather;
      }
    }
    this.pushHud(true);
  }

  public setTool(tool: GodTool) {
    this.sound.unlock();
    if (this.placementMode !== 'none') {
      this.placementMode = 'none';
      this.pendingPlacementDraft = null;
    }
    this.activeTool = tool;
    if (tool === 'observe') {
      this.hoverReticle.visible = false;
    }
    this.pushHud(true);
  }

  public setWeatherMode(mode: WeatherMode) {
    this.sound.unlock();
    this.weatherMode = mode;
    if (this.sendToServer({ type: 'world:weatherMode', mode })) {
      this.pushHud(true);
      return;
    }
    if (mode === 'live') {
      if (this.liveWeather) {
        this.weather = this.liveWeather.current.weather;
        this.addChronicle(
          `Returned to live weather for ${this.locationName} (${this.liveWeather.current.tempC}°C · ${this.liveWeather.current.conditionText}).`,
          'blessing'
        );
      } else {
        void this.detectLocationAndWeather(false);
      }
    } else if (mode !== 'auto') {
      this.weather = mode;
      const labels: Record<WeatherType, string> = {
        clear: 'The clouds parted at a divine whim.',
        rain: 'A steady rain began to fall over Hearthvale.',
        icy: 'A freezing icy glaze swept across the valley and pond!',
        snow: 'Winter snow began blanketing the valley.',
        storm: 'Dark thunderheads gathered across the sky!',
      };
      this.addChronicle(
        labels[mode],
        mode === 'storm' || mode === 'snow' || mode === 'icy' ? 'disaster' : 'blessing'
      );
    }
    this.saveWorldState();
    this.pushHud(true);
  }

  public toggleFollow() {
    this.cinematicMode = false;
    if (!this.followSurvivor) {
      this.followSurvivor = true;
      this.followCamMode = 'orbit';
    } else if (this.followCamMode === 'orbit') {
      this.followCamMode = 'shoulder';
    } else {
      this.followSurvivor = false;
      this.followCamMode = 'orbit';
    }
    this.pushHud(true);
  }

  public setFollowCamMode(mode: 'orbit' | 'shoulder') {
    this.cinematicMode = false;
    this.followSurvivor = true;
    this.followCamMode = mode;
    this.pushHud(true);
  }

  public setCinematicMode(enabled: boolean) {
    this.cinematicMode = enabled;
    if (enabled) {
      this.followSurvivor = false;
      this.followCamMode = 'orbit';
      this.activeTool = 'observe';
      this.hoverReticle.visible = false;
      this.cinematicAngle = Math.atan2(this.camera.position.z, this.camera.position.x);
    }
    this.pushHud(true);
  }

  public toggleCinematicMode() {
    this.setCinematicMode(!this.cinematicMode);
  }

  public toggleMute() {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.pushHud(true);
  }

  public setVolume(level: number) {
    this.sound.unlock();
    this.sound.setVolume(level);
    this.pushHud(true);
  }

  public clearInspect() {
    this.inspected = null;
    this.pushHud(true);
  }

  public reincarnateSurvivor() {
    this.sound.unlock();
    if (this.sendToServer({ type: 'world:reincarnate' })) {
      this.phase = 'playing';
      this.pushHud(true);
      return;
    }
    const lead = this.activeSurvivor;
    const nextGen = (lead?.generation ?? 0) + 1;
    const reborn = createInitialSurvivor(nextGen, {
      x: 1.2,
      z: 1.6,
      tunicColor: lead?.tunicColor ?? RESIDENT_TUNIC_PALETTE[0],
    });
    this.survivors = [reborn, ...this.survivors.filter((s) => s.alive)];
    this.selectedSurvivorId = reborn.id;
    this.reconcileSurvivorRigs(true);
    this.phase = 'playing';
    this.speed = 1;
    this.realTimeSynced = true;
    this.addChronicle(
      `${reborn.name} (Generation ${nextGen}) wandered into the valley to carry on the legacy.`,
      'milestone'
    );
    this.sound.playBless(1.1);
    this.saveWorldState();
    this.pushHud(true);
  }

  public resetWorld() {
    this.sound.unlock();
    if (this.sendToServer({ type: 'world:reset' })) {
      this.phase = 'playing';
      this.pushHud(true);
      return;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    this.seedInitialWorld();
    this.phase = 'playing';
    this.pushHud(true);
  }

  // =========================================================================
  // GOD INTERVENTION ACTIONS
  // =========================================================================

  private applyGodToolAt(point: THREE.Vector3) {
    this.sound.unlock();
    const x = point.x;
    const z = point.z;
    const tool = this.activeTool;
    if (tool === 'observe') return;

    const isDestructive = tool === 'smite' || tool === 'meteor';
    const validTarget = isDestructive
      ? Math.hypot(x, z) <= PLAYABLE_RADIUS + 3
      : isWalkable(x, z);

    if (!validTarget) {
      this.godVfx.triggerInvalidClick(x, z);
      return;
    }

    // Check protected Home Zones locally before showing optimistic tool VFX
    const blockingZone = this.getLocalBlockingHomeZone(x, z, tool === 'meteor' ? 4.8 : 0.4);
    if (blockingZone) {
      this.godVfx.triggerZoneDenied(x, z);
      this.zoneNotice = `Protected Home Zone of ${blockingZone.ownerName}`;
      this.zoneNoticeTimer = 3.5;
      this.pushHud(true);
      return;
    }

    if (this.sendToServer({ type: 'god:power', tool, x, z })) {
      // Zero-latency particle & shockwave visual feedback at the exact click location
      this.godVfx.triggerToolClick(tool, x, z);
      if (tool === 'smite') {
        this.flashLight.position.set(x, groundHeightAt(x, z) + 4, z);
        this.flashLight.intensity = 20;
      }
      this.recentLocalClicks.push({ tool, x, z, at: performance.now() });
      return;
    }

    const lead = this.activeSurvivor;
    if (tool === 'tree') {
      const kind: ResourceKind = Math.random() > 0.45 ? 'pine' : 'oak';
      this.spawnResource(kind, x, z, true, false);
      this.godVfx.triggerBlessing(kind, x, z);
      this.sound.playBless(1.0);
      if (lead) {
        lead.blessingsReceived++;
        if (Math.hypot(lead.x - x, lead.z - z) < 15 && lead.alive) {
          lead.thought = 'A towering tree sprouted right before my eyes!';
          lead.needs.mood = Math.min(100, lead.needs.mood + 6);
        }
      }
      this.addChronicle(`A lush ${kind === 'pine' ? 'pine' : 'oak'} tree sprouted in the meadow.`, 'blessing');
      this.saveWorldState();
      this.pushHud(true);
      return;
    }

    if (tool === 'berries') {
      this.spawnResource('berries', x, z, true, false);
      this.godVfx.triggerBlessing('berries', x, z);
      this.sound.playBless(1.18);
      if (lead) {
        lead.blessingsReceived++;
        if (lead.alive) {
          lead.thought = 'Fresh berry bushes bloomed nearby! I will not starve.';
          lead.needs.mood = Math.min(100, lead.needs.mood + 9);
        }
      }
      this.addChronicle(`A wild berry bush blossomed in the valley.`, 'blessing');
      this.saveWorldState();
      this.pushHud(true);
      return;
    }

    if (tool === 'rock') {
      this.spawnResource('rock', x, z, true, false);
      this.godVfx.triggerBlessing('rock', x, z);
      this.sound.playChop();
      this.addChronicle(`A mossy stone outcrop emerged from the earth.`, 'blessing');
      this.saveWorldState();
      this.pushHud(true);
      return;
    }

    if (tool === 'crate') {
      this.spawnResource('crate', x, z, true, false);
      this.godVfx.triggerBlessing('crate', x, z);
      this.sound.playBless(1.32);
      if (lead && lead.alive) {
        lead.thought = 'A supply crate fell from the heavens! I should open it.';
        lead.decisionCooldown = 0;
      }
      this.addChronicle(`A blessed supply crate descended into the clearing.`, 'blessing');
      this.saveWorldState();
      this.pushHud(true);
      return;
    }

    if (tool === 'smite') {
      this.executeSmite(x, z);
      return;
    }

    if (tool === 'meteor') {
      this.launchMeteor(x, z);
      return;
    }
  }

  private executeSmite(x: number, z: number) {
    this.godVfx.triggerSmite(x, z);
    this.sound.playSmite(false);
    this.hitstopTimer = 0.055;
    this.shakeIntensity = 0.55;
    const gy = groundHeightAt(x, z);
    this.flashLight.position.set(x, gy + 4, z);
    this.flashLight.intensity = 20;

    let hitStructure: WorldStructure | null = null;
    let bestSDist = 3.6;
    for (const st of this.structures) {
      if (st.kind === 'gravestone') continue;
      const d = Math.hypot(st.x - x, st.z - z);
      const hitRadius = STRUCTURE_BLUEPRINTS[st.kind].radius + 1.3;
      if (d < hitRadius && d < bestSDist) {
        bestSDist = d;
        hitStructure = st;
      }
    }

    if (hitStructure) {
      this.destroyStructure(hitStructure, 'struck down by divine lightning');
      this.saveWorldState();
      this.pushHud(true);
      return;
    }

    let hitRes: WorldResource | null = null;
    let bestRDist = 2.6;
    for (const r of this.resources) {
      const d = Math.hypot(r.x - x, r.z - z);
      if (d < bestRDist) {
        bestRDist = d;
        hitRes = r;
      }
    }

    if (hitRes) {
      this.removeResource(hitRes);
      const col = hitRes.kind === 'rock' ? '#8c9398' : '#7b5332';
      this.emitParticles(hitRes.x, groundHeightAt(hitRes.x, hitRes.z) + 1.1, hitRes.z, 26, col, 6.2, 6.8, 15, 1.1);
      this.addChronicle(`Divine lightning shattered a ${hitRes.kind} in the meadow.`, 'disaster');
    }

    this.applyDisasterShockToSurvivor(x, z, 5.2, 26);
    this.saveWorldState();
    this.pushHud(true);
  }

  private spawnMeteorVisual(tx: number, tz: number, visualOnly = false) {
    const ty = groundHeightAt(tx, tz);
    const startX = tx + 16;
    const startY = ty + 32;
    const startZ = tz - 12;

    const meteorGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.95, 1),
      new THREE.MeshStandardMaterial({
        color: '#4a2618',
        emissive: '#ff5500',
        emissiveIntensity: 2.2,
        roughness: 0.7,
      })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 10, 8),
      new THREE.MeshBasicMaterial({
        color: '#ff9429',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    meteorGroup.add(core, halo);
    meteorGroup.position.set(startX, startY, startZ);
    this.scene.add(meteorGroup);

    const duration = 0.72;
    this.meteors.push({
      mesh: meteorGroup,
      x: startX,
      y: startY,
      z: startZ,
      tx,
      ty,
      tz,
      vx: (tx - startX) / duration,
      vy: (ty - startY) / duration,
      vz: (tz - startZ) / duration,
      visualOnly,
    });
  }

  private launchMeteor(tx: number, tz: number) {
    this.godVfx.triggerMeteorTarget(tx, tz);
    this.spawnMeteorVisual(tx, tz, false);
    this.addChronicle(`A blazing meteor streaked out of the heavens!`, 'disaster');
  }

  private detonateMeteor(x: number, y: number, z: number) {
    this.sound.playSmite(true);
    this.hitstopTimer = 0.075;
    this.shakeIntensity = 1.05;
    this.flashLight.position.set(x, y + 3.5, z);
    this.flashLight.intensity = 24;

    this.godVfx.triggerMeteorImpact(x, z);

    const blastRadius = 5.2;
    const doomedStructures = this.structures.filter(
      (s) => s.kind !== 'gravestone' && Math.hypot(s.x - x, s.z - z) < blastRadius + STRUCTURE_BLUEPRINTS[s.kind].radius * 0.6
    );
    doomedStructures.forEach((st) => this.destroyStructure(st, 'obliterated by a falling meteor'));

    const doomedResources = this.resources.filter((r) => Math.hypot(r.x - x, r.z - z) < blastRadius);
    doomedResources.forEach((r) => this.removeResource(r));

    if (isWalkable(x, z)) {
      this.spawnResource('rock', x, z, false, false);
    }

    this.applyDisasterShockToSurvivor(x, z, 7.8, 38);
    this.saveWorldState();
    this.pushHud(true);
  }

  private destroyStructure(st: WorldStructure, reason: string) {
    const idx = this.structures.findIndex((s) => s.id === st.id);
    if (idx >= 0) this.structures.splice(idx, 1);

    const mesh = this.structureMeshes.get(st.id);
    if (mesh) {
      this.scene.remove(mesh);
      this.structureMeshes.delete(st.id);
    }

    this.godVfx.triggerStructureShatter(st.x, st.z);

    const bpName = STRUCTURE_BLUEPRINTS[st.kind].name;
    this.addChronicle(`The ${bpName} was ${reason}!`, 'disaster');

    if (this.inspected?.id === st.id) {
      this.inspected = null;
    }

    for (const s of this.survivors) {
      if (!s.alive) continue;
      if (st.householdId && s.householdId !== st.householdId && Math.hypot(s.x - st.x, s.z - st.z) > 10) {
        continue;
      }
      s.disastersEndured++;
      s.needs.mood = Math.max(5, s.needs.mood - 24);
      s.action = 'grieving';
      s.actionLabel = `Surveying ruined ${bpName}`;
      s.thought = `My ${bpName} is gone! Hours of work shattered... I will have to rebuild.`;
      s.targetX = st.x + 1.8;
      s.targetZ = st.z + 1.8;
      s.targetEntityId = null;
      s.actionTimer = 45;
      s.decisionCooldown = 0.5;
    }
  }

  private applyDisasterShockToSurvivor(x: number, z: number, radius: number, maxDamage: number) {
    for (const s of this.survivors) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < radius) {
        const falloff = 1 - d / radius;
        const dmg = Math.round(maxDamage * falloff);
        if (dmg > 4) {
          s.needs.health = Math.max(0, s.needs.health - dmg);
          s.hitFlash = 1.0;
        }
        s.needs.mood = Math.max(5, s.needs.mood - 18);
        const awayX = s.x - x || 1;
        const awayZ = s.z - z || 1;
        const len = Math.hypot(awayX, awayZ) || 1;
        const fleeX = s.x + (awayX / len) * 6.5;
        const fleeZ = s.z + (awayZ / len) * 6.5;
        if (isWalkable(fleeX, fleeZ)) {
          s.action = 'fleeing';
          s.actionLabel = 'Fleeing divine strike';
          s.thought = 'The heavens are angry! Take cover!';
          s.targetX = fleeX;
          s.targetZ = fleeZ;
          s.actionTimer = 18;
        }
      }
    }
  }

  private removeResource(res: WorldResource) {
    const idx = this.resources.findIndex((r) => r.id === res.id);
    if (idx >= 0) this.resources.splice(idx, 1);
    const mesh = this.resourceMeshes.get(res.id);
    if (mesh) {
      this.scene.remove(mesh);
      this.resourceMeshes.delete(res.id);
    }
    if (this.inspected?.id === res.id) {
      this.inspected = null;
    }
  }

  // =========================================================================
  // TEMPERATURE, FORECAST & SIMULATION CORE
  // =========================================================================

  private computeFallbackTemperatureAt(timeOfDay: number, weather: WeatherType): number {
    const sunCurve = Math.sin((timeOfDay - 0.25) * Math.PI * 2);
    let temp = 12.5 + sunCurve * 8.5;
    if (weather === 'rain') temp -= 4.5;
    if (weather === 'storm') temp -= 6.5;
    if (weather === 'icy') temp -= 13.5;
    if (weather === 'snow') temp -= 15.5;
    return Math.round(temp);
  }

  private computeCurrentTemperatureC(): number {
    if (this.weatherMode === 'live' && this.liveWeather && this.realTimeSynced) {
      return this.liveWeather.current.tempC;
    }
    return this.computeFallbackTemperatureAt(this.timeOfDay, this.weather);
  }

  private getCurrentConditionText(): string {
    if (this.weatherMode === 'live' && this.liveWeather) {
      return this.liveWeather.current.conditionText;
    }
    const labels: Record<WeatherType, string> = {
      clear: 'Clear Skies',
      rain: 'Rainfall',
      icy: 'Freezing Ice',
      snow: 'Snowfall',
      storm: 'Thunderstorm',
    };
    return labels[this.weather];
  }

  private pickNextWeatherSegment(prev: WeatherType): { weather: WeatherType; durationSec: number } {
    const roll = Math.random();
    let next: WeatherType;
    if (prev === 'clear') {
      if (roll < 0.34) next = 'clear';
      else if (roll < 0.66) next = 'rain';
      else if (roll < 0.8) next = 'icy';
      else if (roll < 0.92) next = 'snow';
      else next = 'storm';
    } else if (prev === 'rain') {
      if (roll < 0.4) next = 'clear';
      else if (roll < 0.66) next = 'storm';
      else if (roll < 0.84) next = 'icy';
      else next = 'snow';
    } else if (prev === 'icy') {
      if (roll < 0.45) next = 'snow';
      else if (roll < 0.82) next = 'clear';
      else next = 'rain';
    } else if (prev === 'storm') {
      if (roll < 0.52) next = 'rain';
      else if (roll < 0.84) next = 'clear';
      else next = 'icy';
    } else {
      if (roll < 0.5) next = 'clear';
      else if (roll < 0.78) next = 'icy';
      else next = 'snow';
    }
    // Realistic multi-hour weather fronts (3h to 9h)
    const durationSec = (3 + Math.random() * 6) * 3600;
    return { weather: next, durationSec };
  }

  private ensureForecastQueue() {
    let totalQueued = this.weatherTimer;
    for (const seg of this.weatherQueue) {
      totalQueued += seg.durationSec;
    }
    const minHorizon = SECONDS_PER_DAY * 2.5;
    while (totalQueued < minHorizon) {
      const prev =
        this.weatherQueue.length > 0
          ? this.weatherQueue[this.weatherQueue.length - 1].weather
          : this.weather;
      const seg = this.pickNextWeatherSegment(prev);
      this.weatherQueue.push(seg);
      totalQueued += seg.durationSec;
    }
  }

  private getForecastWeatherAtOffset(offsetSec: number): WeatherType {
    if (this.weatherMode !== 'auto') return this.weather;
    if (offsetSec <= this.weatherTimer) return this.weather;
    let rem = offsetSec - this.weatherTimer;
    for (const seg of this.weatherQueue) {
      if (rem <= seg.durationSec) return seg.weather;
      rem -= seg.durationSec;
    }
    return this.weatherQueue.length > 0
      ? this.weatherQueue[this.weatherQueue.length - 1].weather
      : this.weather;
  }

  private buildClimateForecast(): { points: ClimateForecastPoint[]; advisory: string } {
    // Use real Google Maps Weather API 48-hour hourly forecast when in Live mode!
    if (this.weatherMode === 'live' && this.liveWeather && this.liveWeather.hourly.length > 0) {
      const points: ClimateForecastPoint[] = [];
      const cur = this.liveWeather.current;
      points.push({
        step: 0,
        label: 'Now',
        day: this.day,
        hourLabel: this.formatClock(),
        tempC: cur.tempC,
        weather: cur.weather,
        conditionText: cur.conditionText,
        severity: cur.severity,
        isCurrent: true,
      });

      const hourly = this.liveWeather.hourly;
      const stride = Math.max(1, Math.floor(hourly.length / 16));
      let firstFreeze: ClimateForecastPoint | null = null;
      let firstStorm: ClimateForecastPoint | null = null;
      let firstRain: ClimateForecastPoint | null = null;

      let stepIdx = 1;
      for (let i = stride; i < hourly.length && stepIdx <= 16; i += stride) {
        const h = hourly[i];
        const hh = `${String(h.displayHour).padStart(2, '0')}:00`;
        const pt: ClimateForecastPoint = {
          step: stepIdx++,
          label: hh,
          day: this.day + Math.floor(i / 24),
          hourLabel: hh,
          tempC: h.tempC,
          weather: h.weather,
          conditionText: h.conditionText,
          severity: h.severity,
          isCurrent: false,
        };
        points.push(pt);
        if (!firstFreeze && (h.weather === 'snow' || h.weather === 'icy' || h.tempC <= 0)) firstFreeze = pt;
        if (!firstStorm && h.weather === 'storm') firstStorm = pt;
        if (!firstRain && h.weather === 'rain') firstRain = pt;
      }

      let advisory = `Live local forecast for ${this.locationName} — mild conditions over the next 48h.`;
      if (firstFreeze && (!firstStorm || firstFreeze.step <= firstStorm.step)) {
        advisory = `Freezing / icy conditions forecast in ${this.locationName} around ${firstFreeze.label} (${firstFreeze.tempC}°C).`;
      } else if (firstStorm) {
        advisory = `Stormy conditions forecast in ${this.locationName} near ${firstStorm.label} (${firstStorm.tempC}°C).`;
      } else if (firstRain) {
        advisory = `Rain expected in ${this.locationName} around ${firstRain.label} (${firstRain.tempC}°C).`;
      }
      return { points, advisory };
    }

    // Fallback or Sandbox / Override Forecast
    this.ensureForecastQueue();
    const severityMap: Record<WeatherType, number> = {
      clear: 12,
      rain: 48,
      icy: 72,
      snow: 80,
      storm: 95,
    };

    const steps = 16;
    const hoursPerStep = 3;
    const points: ClimateForecastPoint[] = [];
    let firstFreeze: ClimateForecastPoint | null = null;
    let firstStorm: ClimateForecastPoint | null = null;
    let firstRain: ClimateForecastPoint | null = null;

    for (let i = 0; i <= steps; i++) {
      const hoursAhead = i * hoursPerStep;
      const dayFracAhead = hoursAhead / 24;
      const offsetSec = dayFracAhead * SECONDS_PER_DAY;

      const rawTotalDays = this.day - 1 + this.timeOfDay + dayFracAhead;
      const futureDay = Math.floor(rawTotalDays) + 1;
      const futureTod = rawTotalDays - Math.floor(rawTotalDays);
      const hh = Math.floor(futureTod * 24) % 24;
      const hourLabel = `${String(hh).padStart(2, '0')}:00`;
      const label = i === 0 ? 'Now' : futureDay === this.day ? hourLabel : `D${futureDay} ${hourLabel}`;

      const futureWeather = this.getForecastWeatherAtOffset(offsetSec);
      const tempC = this.computeFallbackTemperatureAt(futureTod, futureWeather);

      const pt: ClimateForecastPoint = {
        step: i,
        label,
        day: futureDay,
        hourLabel,
        tempC,
        weather: futureWeather,
        severity: severityMap[futureWeather],
        isCurrent: i === 0,
      };
      points.push(pt);

      if (i > 0) {
        if (!firstFreeze && (futureWeather === 'snow' || futureWeather === 'icy' || tempC <= 0)) firstFreeze = pt;
        if (!firstStorm && futureWeather === 'storm') firstStorm = pt;
        if (!firstRain && futureWeather === 'rain') firstRain = pt;
      }
    }

    let advisory = 'Mild skies expected across the next 48 hours.';
    if (this.weatherMode !== 'auto' && this.weatherMode !== 'live') {
      advisory = `Manual divine override active (${this.weather}). Switch to Live to follow your area's weather.`;
    } else if (firstFreeze && (!firstStorm || firstFreeze.step <= firstStorm.step)) {
      advisory = `Freeze front expected near ${firstFreeze.label} (${firstFreeze.tempC}°C) — ensure fire & shelter.`;
    } else if (firstStorm) {
      advisory = `Thunderstorm approaching near ${firstStorm.label} (${firstStorm.tempC}°C).`;
    } else if (firstRain) {
      advisory = `Rain showers forecast near ${firstRain.label} — boosts garden growth.`;
    }

    return { points, advisory };
  }

  private stepSimulationCore(simDt: number, visualDt: number, isOfflineCatchup: boolean) {
    this.simTime += visualDt;

    // 1. Advance Real-Time Clock (1:1 synced to user timezone, or accelerated in time-lapse)
    const dayDelta = simDt / SECONDS_PER_DAY;
    for (const s of this.survivors) {
      if (s.alive) {
        s.ageDays += dayDelta;
      }
    }

    if (this.realTimeSynced && !isOfflineCatchup) {
      const prevTod = this.timeOfDay;
      this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
      if (this.timeOfDay < prevTod - 0.5) {
        this.day += 1;
        this.addChronicle(`A new day (Day ${this.day}) dawned over Hearthvale.`, 'neutral');
      }
    } else {
      this.timeOfDay += dayDelta;
      while (this.timeOfDay >= 1) {
        this.timeOfDay -= 1;
        this.day += 1;
        this.addChronicle(`Dawn of Day ${this.day} broke over Hearthvale.`, 'neutral');
      }
    }

    // 2. Weather Progression (Live local weather vs Auto queue)
    if (this.weatherMode === 'auto') {
      this.ensureForecastQueue();
      this.weatherTimer -= simDt;
      if (this.weatherTimer <= 0) {
        const prev = this.weather;
        const nextSeg = this.weatherQueue.shift() ?? this.pickNextWeatherSegment(prev);
        this.weather = nextSeg.weather;
        this.weatherTimer = nextSeg.durationSec;
        this.ensureForecastQueue();
        if (this.weather !== prev) {
          const msg: Record<WeatherType, string> = {
            clear: 'The skies cleared into sunshine.',
            rain: 'Rain clouds drifted over the ridge.',
            icy: 'Freezing air glazed the meadow and pond with ice.',
            snow: 'A cold front brought falling snow to the valley.',
            storm: 'Lightning crackled as a thunderstorm rolled in!',
          };
          this.addChronicle(
            msg[this.weather],
            this.weather === 'storm' || this.weather === 'icy' ? 'disaster' : 'neutral'
          );
        }
      }
    }

    // Occasional natural lightning in storms
    if (!isOfflineCatchup && this.weather === 'storm' && Math.random() < visualDt * 0.14) {
      const a = Math.random() * Math.PI * 2;
      const r = 8 + Math.random() * 20;
      this.spawnLightningBolt(Math.cos(a) * r, Math.sin(a) * r);
      this.sound.playSmite(false);
    }

    // Dynamic snow, ice glaze & wetness transitions (smooth visual adaptation)
    const temperatureC = this.computeCurrentTemperatureC();
    const targetSnow = this.weather === 'snow' ? 1 : 0;
    const targetIce = this.weather === 'icy' || temperatureC <= 0 ? 1 : 0;
    const targetWet = this.weather === 'rain' || this.weather === 'storm' ? 1 : 0;
    const envStep = Math.min(1, (isOfflineCatchup ? simDt * 0.002 : visualDt * 0.16));
    this.snowCover += (targetSnow - this.snowCover) * envStep;
    this.iceCover += (targetIce - this.iceCover) * envStep;
    this.wetness += (targetWet - this.wetness) * envStep;

    // 3. Resources (sustainable berry regrowth, natural saplings & stone outcrops)
    let treeCount = 0;
    let berryCount = 0;
    let productiveBerryCount = 0;
    let rockCount = 0;
    for (const r of this.resources) {
      if (r.kind === 'pine' || r.kind === 'oak') treeCount++;
      if (r.kind === 'berries') {
        berryCount++;
        if (r.amount > 0) productiveBerryCount++;
      }
      if (r.kind === 'rock') rockCount++;
      if (r.growth < 1) {
        r.growth = Math.min(1, r.growth + (isOfflineCatchup ? 1 : visualDt * 2.8));
      }
      if (r.shakeTimer > 0) {
        r.shakeTimer = Math.max(0, r.shakeTimer - visualDt);
      }
      if (r.kind === 'berries' && r.amount < r.maxAmount) {
        const weatherRate = this.weather === 'rain' ? 1.6 : this.weather === 'snow' || this.weather === 'icy' ? 0.65 : 1.0;
        const scarcityBoost = productiveBerryCount < 4 ? 1.8 : 1.0;
        r.regrowTimer += simDt * weatherRate * scarcityBoost;
        if (r.regrowTimer > 2700) {
          r.regrowTimer = 0;
          r.amount = Math.min(r.maxAmount, r.amount + 2);
        }
      }
    }

    if (treeCount < 22 && Math.random() < (simDt / 4800) * (this.weather === 'rain' ? 1.6 : 0.85)) {
      const a = Math.random() * Math.PI * 2;
      const rad = 11 + Math.random() * 14;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (isWalkable(sx, sz) && !this.structures.some((st) => Math.hypot(st.x - sx, st.z - sz) < 4.5)) {
        this.spawnResource(Math.random() > 0.5 ? 'pine' : 'oak', sx, sz, false, isOfflineCatchup);
      }
    }
    if ((berryCount < 12 || productiveBerryCount < 4) && berryCount < 16 && Math.random() < simDt / 3600) {
      const a = Math.random() * Math.PI * 2;
      const rad = 8 + Math.random() * 14;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (isWalkable(sx, sz)) {
        this.spawnResource('berries', sx, sz, false, isOfflineCatchup);
      }
    }
    if (rockCount < 9 && Math.random() < simDt / 7200) {
      const a = Math.random() * Math.PI * 2;
      const rad = 9 + Math.random() * 15;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (isWalkable(sx, sz) && !this.structures.some((st) => Math.hypot(st.x - sx, st.z - sz) < 4.5)) {
        this.spawnResource('rock', sx, sz, false, isOfflineCatchup);
      }
    }

    // 4. Structures (real-time campfire burn ~12 hours per full load, garden crop growth ~8h normal / ~12h winter)
    for (const st of this.structures) {
      if (st.buildProgress < 1) continue;
      if (st.kind === 'campfire' && st.fuel > 0) {
        const rainDrain = this.weather === 'rain' ? 1.3 : this.weather === 'storm' ? 1.6 : 1.0;
        st.fuel = Math.max(0, st.fuel - (100 / 43200) * rainDrain * simDt);
        if (!isOfflineCatchup && st.fuel > 5 && Math.random() < visualDt * 7) {
          const gy = groundHeightAt(st.x, st.z);
          this.emitParticles(
            st.x,
            gy + 0.85,
            st.z,
            1,
            Math.random() > 0.35 ? '#ffb04f' : '#94989c',
            0.45,
            2.2,
            -0.6,
            0.35
          );
        }
      }
      if (st.kind === 'garden' && st.cropGrowth < 1) {
        const rate =
          this.weather === 'rain'
            ? 1 / 18000
            : this.weather === 'snow' || this.weather === 'icy'
              ? 1 / 43200
              : 1 / 28800;
        st.cropGrowth = Math.min(1, st.cropGrowth + rate * simDt);
      }
    }

    // 4.5 Step Wildlife & Democratic Leader Election (Offline Fallback)
    stepWildlifeAI(
      simDt,
      visualDt,
      this.wildlife,
      this.survivors,
      this.structures,
      this.timeOfDay,
      isOfflineCatchup
    );
    this.electionTimer -= simDt;
    const leaderAlive = this.leaderId
      ? this.survivors.some((s) => s.id === this.leaderId && s.alive)
      : false;
    if (!isOfflineCatchup && (this.electionTimer <= 0 || (this.leaderId && !leaderAlive))) {
      const elected = runValleyElection(
        this.survivors,
        (text, tone) => this.addChronicle(text, tone),
        (x, z) => this.godVfx.triggerSocialFx(x, z, 'vote')
      );
      this.leaderId = elected ? elected.id : null;
      this.electionTimer = 86400;
    }

    // 5. Step Autonomous Residents AI (Offline Fallback)
    const snapshotList = [...this.survivors];
    for (const resident of snapshotList) {
      stepSurvivorAI(simDt, visualDt, {
        day: this.day,
        timeOfDay: this.timeOfDay,
        temperatureC,
        weather: this.weather,
        conditionText: this.getCurrentConditionText(),
        snowCover: this.snowCover,
        iceCover: this.iceCover,
        isOfflineCatchup,
        resources: this.resources,
        structures: this.structures,
        wildlife: this.wildlife,
        survivor: resident,
        allSurvivors: this.survivors,
        addChronicle: (text, tone) => this.addChronicle(text, tone),
        onStructurePlanned: (st) => {
          this.structures.push(st);
          this.addStructureMesh(st);
        },
        onStructureCompleted: (st) => {
          if (!isOfflineCatchup) {
            const gy = groundHeightAt(st.x, st.z);
            this.emitParticles(st.x, gy + 1.2, st.z, 22, '#f5d27a', 4.2, 5.5, 11, 0.85);
          }
          this.addChronicle(
            `${resident.name} completed a ${STRUCTURE_BLUEPRINTS[st.kind].name}!`,
            'milestone'
          );
        },
        onResourceHarvested: (res, depleted) => {
          if (!isOfflineCatchup) {
            const gy = groundHeightAt(res.x, res.z);
            const col = res.kind === 'berries' ? '#d43b51' : res.kind === 'rock' ? '#959ba0' : '#8a623f';
            this.emitParticles(res.x, gy + 0.9, res.z, depleted ? 18 : 7, col, 3.6, 4.2, 13, 0.72);
          }
          if (depleted) {
            this.removeResource(res);
          }
        },
        onActionSound: (kind) => {
          if (this.phase !== 'playing' || isOfflineCatchup) return;
          if (kind === 'complete') this.sound.playBuildComplete();
          else this.sound.playChop();
        },
        onSocialEncounter: (a, b, kind) => {
          if (!isOfflineCatchup) {
            this.godVfx.triggerSocialFx((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, kind);
          }
        },
        onWelcomeFamilyMember: (parentA, parentB, x, z) => {
          if (this.survivors.filter((s) => s.alive).length >= 12) return;
          const child = createInitialSurvivor(Math.max(parentA.generation, parentB.generation) + 1, {
            id: this.nextId('survivor'),
            x,
            z,
            tunicColor: RESIDENT_TUNIC_PALETTE[this.survivors.length % RESIDENT_TUNIC_PALETTE.length],
            householdId: parentA.householdId,
            ownerUid: parentA.ownerUid ?? parentB.ownerUid,
            ownerName: parentA.ownerName ?? parentB.ownerName,
          });
          this.survivors.push(child);
          this.reconcileSurvivorRigs(true);
          this.addChronicle(
            `${parentA.name} and ${parentB.name} welcomed ${child.name} into their family homestead!`,
            'milestone'
          );
        },
        onSurvivorDied: (fallen, cause) => {
          this.addChronicle(`${fallen.name} perished from ${cause} on Day ${this.day}.`, 'danger');
          const grave: WorldStructure = {
            id: this.nextId('grave'),
            kind: 'gravestone',
            x: fallen.x,
            z: fallen.z,
            rotation: 0,
            hp: 500,
            maxHp: 500,
            buildProgress: 1,
            woodRequired: 0,
            stoneRequired: 0,
            woodDelivered: 0,
            stoneDelivered: 0,
            cropGrowth: 0,
            fuel: 0,
            builtAtDay: this.day,
            householdId: fallen.householdId,
            label: `${fallen.name} (Day 1–${this.day})`,
          };
          this.structures.push(grave);
          this.addStructureMesh(grave);
          if (!this.survivors.some((s) => s.alive)) {
            this.phase = 'fallen';
          }
          this.saveWorldState();
          this.pushHud(true);
        },
        nextId: (prefix) => this.nextId(prefix),
      });
    }
    separateCrowdedSettlers(this.survivors, isOfflineCatchup);
  }

  private stepSimulation(dt: number) {
    // When synced to the 24/7 authoritative server, the server owns all simulation ticks.
    // We only emit client-side ambient campfire sparks and smooth growth visuals here.
    if (this.serverConnected) {
      for (const r of this.resources) {
        if (r.growth < 1) r.growth = Math.min(1, r.growth + dt * 2.8);
        if (r.shakeTimer > 0) r.shakeTimer = Math.max(0, r.shakeTimer - dt);
      }
      for (const st of this.structures) {
        if (st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel > 5 && Math.random() < dt * 7) {
          const gy = groundHeightAt(st.x, st.z);
          this.emitParticles(
            st.x,
            gy + 0.85,
            st.z,
            1,
            Math.random() > 0.35 ? '#ffb04f' : '#94989c',
            0.45,
            2.2,
            -0.6,
            0.35
          );
        }
      }
      return;
    }

    const effectiveSpeed = this.phase === 'title' ? 1 : this.phase === 'playing' ? this.speed : 0;
    if (effectiveSpeed <= 0) return;

    const simDt = dt * effectiveSpeed;
    this.stepSimulationCore(simDt, dt, false);

    // Periodically persist local fallback state every 6 seconds
    if (Date.now() - this.lastSaveMs > 6000) {
      this.saveWorldState();
    }
  }

  // =========================================================================
  // VISUAL UPDATES & RENDER LOOP
  // =========================================================================

  private updateAtmosphereAndLighting() {
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const sunZ = 0.35;

    const orbitR = 138;
    this.sunDisc.position.set(sunX * orbitR, sunY * orbitR, sunZ * orbitR);
    this.sunDisc.visible = sunY > -0.15;
    this.moonDisc.position.set(-sunX * orbitR, -sunY * orbitR, -sunZ * orbitR);
    this.moonDisc.visible = sunY < 0.15;

    const dayAmount = THREE.MathUtils.smoothstep(sunY, -0.18, 0.28);
    const twilight = Math.exp(-Math.pow((sunY - 0.04) / 0.18, 2));
    const nightAmount = 1 - dayAmount;

    const skyDay = _colorA.set('#8ab9de');
    const skyDusk = _colorB.set('#d98457');
    const skyNight = _color.set('#141d2e');

    const skyFinal = new THREE.Color().copy(skyNight).lerp(skyDay, dayAmount);
    skyFinal.lerp(skyDusk, twilight * 0.58);

    if (this.weather === 'rain') skyFinal.lerp(new THREE.Color('#4c5c6b'), 0.48);
    else if (this.weather === 'storm') skyFinal.lerp(new THREE.Color('#27313d'), 0.68);
    else if (this.weather === 'icy') skyFinal.lerp(new THREE.Color('#95b7cc'), 0.36 * dayAmount + 0.14);
    else if (this.weather === 'snow') skyFinal.lerp(new THREE.Color('#aebdcb'), 0.42 * dayAmount + 0.18);

    (this.scene.background as THREE.Color).copy(skyFinal);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(skyFinal);
      const baseDensity =
        this.weather === 'storm'
          ? 0.0085
          : this.weather === 'snow'
            ? 0.0076
            : this.weather === 'icy'
              ? 0.0062
              : this.weather === 'rain'
                ? 0.0066
                : 0.0044;
      this.scene.fog.density = baseDensity;
    }

    // Center shadow frustum around camera target (snapped to 2u grid to avoid shadow shimmer)
    const anchorX = Math.round(this.controls.target.x * 0.5) * 2;
    const anchorZ = Math.round(this.controls.target.z * 0.5) * 2;
    this.sunLight.target.position.set(anchorX, 0, anchorZ);

    if (sunY >= -0.05) {
      this.sunLight.position.set(anchorX + sunX * 64, Math.max(12, sunY * 68), anchorZ + sunZ * 54);
      this.sunLight.color.set('#fff3d9').lerp(new THREE.Color('#ff9d57'), twilight * 0.65);
      if (this.weather === 'icy') {
        this.sunLight.color.lerp(new THREE.Color('#d2ecff'), 0.35);
      }
      const weatherDim =
        this.weather === 'storm'
          ? 0.35
          : this.weather === 'rain'
            ? 0.55
            : this.weather === 'snow'
              ? 0.68
              : this.weather === 'icy'
                ? 0.82
                : 1.0;
      this.sunLight.intensity = (0.35 + dayAmount * 1.95) * weatherDim;
    } else {
      this.sunLight.position.set(anchorX - sunX * 56, Math.max(14, -sunY * 60), anchorZ - sunZ * 48);
      this.sunLight.color.set('#8cb0e0');
      this.sunLight.intensity = 0.48;
    }

    this.hemiLight.color.copy(skyFinal).lerp(new THREE.Color('#ffffff'), 0.25);
    this.hemiLight.groundColor.set('#3d4e34').lerp(new THREE.Color('#19212c'), nightAmount * 0.7);
    this.hemiLight.intensity = 0.34 + dayAmount * 0.48;

    const starMat = this.starPoints.material as THREE.PointsMaterial;
    const clearSky = this.weather === 'clear' || this.weather === 'icy' ? 1 : 0.2;
    starMat.opacity = nightAmount * 0.88 * clearSky;

    const activeFire = this.structures.find(
      (s) => s.kind === 'campfire' && s.buildProgress >= 1 && s.fuel > 5
    );
    if (activeFire) {
      const flicker = 1 + Math.sin(this.simTime * 15) * 0.14 + Math.cos(this.simTime * 23) * 0.08;
      this.campfireLight.position.set(activeFire.x, groundHeightAt(activeFire.x, activeFire.z) + 1.35, activeFire.z);
      this.campfireLight.intensity = (2.6 + nightAmount * 4.5) * flicker;
    } else {
      this.campfireLight.intensity = 0;
    }

    const activeS = this.activeSurvivor;
    const torchBearer =
      (activeS && activeS.alive && activeS.toolVisual === 'torch'
        ? activeS
        : this.survivors.find((s) => s.alive && s.toolVisual === 'torch')) || null;
    if (torchBearer) {
      const sy = groundHeightAt(torchBearer.x, torchBearer.z);
      this.torchLight.position.set(torchBearer.x, sy + 1.5, torchBearer.z);
      this.torchLight.intensity = 3.2 + Math.sin(this.simTime * 18) * 0.3;
    } else {
      this.torchLight.intensity = 0;
    }

    const currentSeason = this.season || getSeasonFromDay(this.day);
    this.materials.updateAtmosphere(nightAmount, this.snowCover, this.iceCover, currentSeason);
    this.terrain.updateSnowCover(this.snowCover, this.wetness, this.iceCover, currentSeason);
  }

  private syncSurvivorMesh(dt: number) {
    const selectedId = this.activeSurvivor?.id ?? '';
    for (const s of this.survivors) {
      const entry = this.survivorRigs.get(s.id);
      if (!entry) continue;
      const { rig } = entry;
      rig.root.visible = s.alive;
      if (!s.alive) continue;

      if (this.serverConnected && dt > 0) {
        entry.vx = THREE.MathUtils.damp(entry.vx, s.x, 10, dt);
        entry.vz = THREE.MathUtils.damp(entry.vz, s.z, 10, dt);
        const diff = Math.atan2(Math.sin(s.facing - entry.facing), Math.cos(s.facing - entry.facing));
        entry.facing += diff * Math.min(1, dt * 10);
      } else {
        entry.vx = s.x;
        entry.vz = s.z;
        entry.facing = s.facing;
      }

      const gy = groundHeightAt(entry.vx, entry.vz);
      rig.root.position.set(entry.vx, gy, entry.vz);
      rig.root.rotation.y = entry.facing;
      rig.setVisuals(s.carryVisual, s.toolVisual);
      rig.setTraitsAndRole({
        traits: s.traits ?? [],
        isLeader: Boolean(s.isLeader),
        hasFurCloak: Boolean(s.hasFurCloak),
        hasMobilityAid: Boolean(s.hasMobilityAid),
        isStreaking: Boolean(s.isStreaking),
        lifeStage: s.lifeStage ?? 'adult',
        speechText: s.speechText ?? null,
      });
      rig.setSelected(s.id === selectedId);

      const moving = Math.hypot(s.targetX - s.x, s.targetZ - s.z) > 1.0 && s.action !== 'sleeping';
      const working =
        s.action === 'chopping' ||
        s.action === 'mining' ||
        s.action === 'digging' ||
        s.action === 'crafting' ||
        s.action === 'hunting' ||
        s.action === 'building' ||
        s.action === 'repairing' ||
        s.action === 'foraging';
      const social =
        s.action === 'socializing' ||
        s.action === 'trading' ||
        s.action === 'gifting' ||
        s.action === 'arguing' ||
        s.action === 'heckling' ||
        s.action === 'voting';

      if (this.serverConnected && dt > 0) {
        if (moving) s.walkCycle += dt * (s.action === 'streaking' ? 11.5 : 7.5);
        if (working) s.workSwingPhase += dt * 7.0;
      }

      if (s.action === 'sleeping') {
        rig.bodyPivot.position.y = -0.22;
        rig.bodyPivot.rotation.set(0.25, 0, 0);
        rig.leftLeg.rotation.x = -0.8;
        rig.rightLeg.rotation.x = -0.8;
        rig.leftArm.rotation.x = -0.35;
        rig.rightArm.rotation.x = -0.35;
        rig.head.rotation.set(0.32, 0, 0);
      } else if (s.action === 'celebrating') {
        const groove = this.simTime * 6.2 + s.x * 1.1;
        rig.bodyPivot.position.y = Math.abs(Math.sin(groove)) * 0.09;
        rig.bodyPivot.rotation.set(0.06, Math.sin(groove * 0.5) * 0.22, Math.cos(groove * 0.5) * 0.08);
        rig.leftLeg.rotation.x = Math.sin(groove) * 0.16;
        rig.rightLeg.rotation.x = -Math.sin(groove) * 0.16;
        rig.leftArm.rotation.x = -0.85 + Math.sin(groove * 2) * 0.18;
        rig.rightArm.rotation.x = -1.05 + Math.cos(groove * 3) * 0.34;
        rig.head.rotation.set(Math.sin(groove) * 0.14, Math.cos(groove * 0.5) * 0.2, 0);
      } else if (s.action === 'stealing' && !moving) {
        const sneak = Math.sin(this.simTime * 5.0 + s.z);
        rig.bodyPivot.position.y = -0.14;
        rig.bodyPivot.rotation.set(0.32, sneak * 0.12, 0);
        rig.leftLeg.rotation.x = -0.3;
        rig.rightLeg.rotation.x = 0.25;
        rig.leftArm.rotation.x = -0.75 + sneak * 0.25;
        rig.rightArm.rotation.x = -0.85 - sneak * 0.25;
        rig.head.rotation.set(-0.15, Math.sin(this.simTime * 3.8 + s.x) * 0.45, 0);
      } else if (s.action === 'dancing') {
        const beat = this.simTime * 8.6 + s.x * 1.7;
        const bounce = Math.abs(Math.sin(beat));
        rig.bodyPivot.position.y = bounce * 0.17;
        rig.bodyPivot.rotation.x = Math.sin(beat * 0.5) * 0.14;
        rig.bodyPivot.rotation.y = Math.sin(beat * 0.5) * 0.58;
        rig.bodyPivot.rotation.z = Math.cos(beat) * 0.16;
        rig.leftLeg.rotation.x = Math.sin(beat) * 0.55;
        rig.rightLeg.rotation.x = -Math.sin(beat) * 0.55;
        rig.leftArm.rotation.x = -2.35 + Math.sin(beat) * 0.65;
        rig.rightArm.rotation.x = -2.35 - Math.sin(beat) * 0.65;
        rig.head.rotation.x = Math.sin(beat * 2) * 0.16;
        rig.head.rotation.y = Math.cos(beat * 0.5) * 0.25;
      } else if (moving) {
        const stride = Math.sin(s.walkCycle);
        const limp = (s.traits ?? []).includes('one_legged');
        const wildRun = s.action === 'streaking';
        const sneaky = s.action === 'stealing';
        rig.bodyPivot.position.y = sneaky
          ? -0.1 + Math.abs(Math.cos(s.walkCycle)) * 0.04
          : Math.abs(Math.cos(s.walkCycle)) * (wildRun ? 0.14 : limp ? 0.11 : 0.08);
        rig.bodyPivot.rotation.x = sneaky ? 0.26 : wildRun ? 0.14 : 0.08;
        rig.bodyPivot.rotation.y = 0;
        rig.bodyPivot.rotation.z = wildRun
          ? Math.sin(s.walkCycle) * 0.12
          : limp
            ? Math.sin(s.walkCycle) * 0.08
            : 0;
        rig.leftLeg.rotation.x = stride * (wildRun ? 0.85 : 0.65);
        rig.rightLeg.rotation.x = -stride * (limp ? 0.35 : wildRun ? 0.85 : 0.65);
        rig.leftArm.rotation.x = wildRun ? -2.55 + stride * 0.55 : -stride * 0.55;
        rig.rightArm.rotation.x = wildRun
          ? -2.55 - stride * 0.55
          : s.toolVisual === 'torch' || s.toolVisual === 'spear'
            ? -1.05
            : s.toolVisual === 'cane'
              ? -0.35 + stride * 0.25
              : stride * 0.55;
        rig.head.rotation.x = wildRun ? -0.18 : 0;
        rig.head.rotation.y = wildRun ? Math.sin(s.walkCycle * 0.5) * 0.22 : 0;
      } else if (working) {
        const swing = Math.sin(s.workSwingPhase);
        rig.bodyPivot.position.y = 0;
        rig.bodyPivot.rotation.set(0.14 + Math.max(0, swing) * 0.14, 0, 0);
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        rig.rightArm.rotation.x = -1.25 + swing * 0.95;
        rig.leftArm.rotation.x = -0.35 + swing * 0.25;
        rig.head.rotation.set(0.12, 0, 0);
      } else if (social) {
        const fierce = s.action === 'arguing' || s.action === 'heckling';
        const giftOffer = s.action === 'gifting';
        const speed = fierce ? 11.2 : 5.2;
        const nod = Math.sin(this.simTime * speed + s.x);
        rig.bodyPivot.position.y = Math.abs(nod) * (fierce ? 0.07 : 0.03);
        rig.bodyPivot.rotation.set(fierce ? 0.08 : giftOffer ? 0.12 : 0, 0, 0);
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        rig.leftArm.rotation.x = giftOffer ? -0.95 : fierce ? -1.05 + nod * 0.6 : -0.45 + nod * 0.28;
        rig.rightArm.rotation.x = giftOffer ? -0.95 : fierce ? -1.2 - nod * 0.65 : -0.55 - nod * 0.32;
        rig.head.rotation.x = nod * 0.18;
        rig.head.rotation.y = Math.sin(this.simTime * 2.1 + s.z) * 0.22;
      } else if (s.action === 'slacking') {
        const sway = Math.sin(this.simTime * 1.4 + s.x);
        rig.bodyPivot.position.y = -0.05 + sway * 0.02;
        rig.bodyPivot.rotation.set(-0.18, 0, sway * 0.06);
        rig.leftLeg.rotation.x = 0.12;
        rig.rightLeg.rotation.x = -0.08;
        rig.leftArm.rotation.x = 0.25;
        rig.rightArm.rotation.x = 0.25;
        rig.head.rotation.x = -0.36;
        rig.head.rotation.y = Math.sin(this.simTime * 0.6 + s.z) * 0.3;
      } else {
        const breath = Math.sin(this.simTime * 2.4 + s.x * 0.5);
        rig.bodyPivot.position.y = breath * 0.025;
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 8, dt || 0.016);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 8, dt || 0.016);
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 8, dt || 0.016);
        rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0, 8, dt || 0.016);
        rig.head.rotation.y = Math.sin(this.simTime * 0.9 + s.z * 0.3) * 0.18;
        rig.head.rotation.x = s.action === 'praying' ? -0.35 : 0;
      }
    }
  }

  private syncWildlifeMeshes(dt: number) {
    for (const w of this.wildlife) {
      const entry = this.wildlifeRigs.get(w.id);
      if (!entry) continue;
      entry.rig.root.visible = w.alive;
      if (!w.alive) continue;

      if (this.serverConnected && dt > 0) {
        entry.vx = THREE.MathUtils.damp(entry.vx, w.x, 8, dt);
        entry.vz = THREE.MathUtils.damp(entry.vz, w.z, 8, dt);
        const diff = Math.atan2(Math.sin(w.facing - entry.facing), Math.cos(w.facing - entry.facing));
        entry.facing += diff * Math.min(1, dt * 8);
      } else {
        entry.vx = w.x;
        entry.vz = w.z;
        entry.facing = w.facing;
      }

      const gy = groundHeightAt(entry.vx, entry.vz);
      entry.rig.root.position.set(entry.vx, gy, entry.vz);
      entry.rig.root.rotation.y = entry.facing;

      const moving = w.state === 'wandering' || w.state === 'fleeing' || w.state === 'stalking';
      const gaitFreq =
        w.state === 'fleeing'
          ? 14
          : w.kind === 'rabbit' || w.kind === 'chicken'
            ? 11
            : w.kind === 'dog'
              ? 9.5
              : w.kind === 'bear'
                ? 4.6
                : w.kind === 'wanderer'
                  ? 5.8
                  : 7;
      const phase = this.simTime * gaitFreq + w.x * 1.3;

      if (moving) {
        if (w.kind === 'rabbit') {
          entry.rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.22;
          entry.rig.bodyPivot.rotation.x = Math.cos(phase) * 0.14;
        } else if (w.kind === 'chicken') {
          entry.rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.06;
          entry.rig.bodyPivot.rotation.z = Math.sin(phase) * 0.08;
          entry.rig.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.6;
          });
          entry.rig.head.rotation.x = Math.sin(phase * 1.5) * 0.18;
        } else if (w.kind === 'bear') {
          entry.rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.08;
          entry.rig.bodyPivot.rotation.z = Math.sin(phase) * 0.05;
          entry.rig.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.42;
          });
          entry.rig.head.rotation.x = 0;
        } else if (w.kind === 'wanderer') {
          entry.rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.07;
          entry.rig.bodyPivot.rotation.z = 0;
          entry.rig.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.5;
          });
          entry.rig.head.rotation.x = 0;
        } else {
          entry.rig.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.06;
          entry.rig.legs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.55;
          });
          entry.rig.head.rotation.x = 0;
        }
      } else {
        entry.rig.bodyPivot.position.y = 0;
        entry.rig.bodyPivot.rotation.set(0, 0, 0);
        entry.rig.legs.forEach((leg) => {
          leg.rotation.x = 0;
        });
        entry.rig.head.rotation.x =
          w.kind === 'deer' || w.kind === 'sheep'
            ? 0.35 + Math.sin(this.simTime * 2.2 + w.z) * 0.12
            : w.kind === 'chicken'
              ? 0.28 + Math.abs(Math.sin(this.simTime * 5.2 + w.x)) * 0.25
              : w.kind === 'wanderer'
                ? Math.sin(this.simTime * 1.4 + w.x) * 0.1
                : 0.08;
      }
      if (entry.rig.tail) {
        const wagFreq = w.kind === 'dog' ? (w.ownerId ? 13.5 : 8.5) : 4.5;
        const wagAmp = w.kind === 'dog' ? (w.ownerId ? 0.52 : 0.32) : 0.25;
        entry.rig.tail.rotation.y = Math.sin(this.simTime * wagFreq + w.x) * wagAmp;
      }
    }
  }

  private syncDynamicMeshes(dt: number) {
    const windStrength = this.weather === 'storm' ? 0.065 : this.weather === 'rain' ? 0.035 : 0.018;
    for (const r of this.resources) {
      const mesh = this.resourceMeshes.get(r.id);
      if (!mesh) continue;
      const gEase = 1 - Math.pow(1 - r.growth, 3);
      const s = r.scale * Math.max(0.05, gEase);
      mesh.scale.set(s, s, s);

      if (r.kind === 'pine' || r.kind === 'oak') {
        const sway = Math.sin(this.simTime * 2.1 + r.x * 0.7) * windStrength;
        const chopShake = r.shakeTimer > 0 ? Math.sin(r.shakeTimer * 48) * 0.14 : 0;
        mesh.rotation.z = sway + chopShake;
      } else if (r.shakeTimer > 0) {
        mesh.rotation.z = Math.sin(r.shakeTimer * 45) * 0.1;
      } else {
        mesh.rotation.z = 0;
      }

      if (r.kind === 'berries') {
        const fruit = mesh.getObjectByName('berries_fruit');
        if (fruit) fruit.visible = r.amount > 0;
      }
    }

    for (const st of this.structures) {
      const mesh = this.structureMeshes.get(st.id);
      if (!mesh) continue;
      const targetScaleY = 0.25 + 0.75 * st.buildProgress;
      mesh.scale.y = THREE.MathUtils.damp(mesh.scale.y, targetScaleY, 10, dt);

      if (st.kind === 'campfire') {
        const flame = mesh.getObjectByName('flame_group');
        if (flame) {
          const lit = st.buildProgress >= 1 && st.fuel > 5;
          flame.visible = lit;
          if (lit) {
            const flick = 0.86 + Math.sin(this.simTime * 16 + st.x) * 0.18;
            flame.scale.set(flick, 0.85 + Math.cos(this.simTime * 19) * 0.22, flick);
            flame.rotation.y += dt * 2.5;
          }
        }
      } else if (st.kind === 'windmill' && st.buildProgress >= 1) {
        const sails = mesh.getObjectByName('windmill_sails');
        if (sails) {
          const windSpeed = this.weather === 'storm' ? 3.2 : this.weather === 'rain' ? 1.9 : 1.05;
          sails.rotation.z -= dt * windSpeed;
        }
      } else if (st.kind === 'garden') {
        const crops = mesh.getObjectByName('crops_group');
        if (crops) {
          crops.visible = st.buildProgress >= 1;
          const cg = 0.2 + 0.85 * st.cropGrowth;
          crops.scale.set(1, cg, 1);
        }
      } else if (st.kind === 'shrine' && st.buildProgress >= 1) {
        const orb = mesh.getObjectByName('shrine_crystal');
        if (orb) {
          orb.rotation.y += dt * 1.1;
          orb.position.y = 1.65 + Math.sin(this.simTime * 2.2) * 0.16;
        }
      }
    }
  }

  private updateWeatherAndParticles(dt: number) {
    // Rain streaks
    const showRain = this.weather === 'rain' || this.weather === 'storm';
    this.rainMesh.visible = showRain;
    if (showRain) {
      const speedMul = this.weather === 'storm' ? 1.35 : 1.0;
      const windX = this.weather === 'storm' ? -5.5 : -1.8;
      _euler.set(0, 0, this.weather === 'storm' ? -0.18 : -0.06);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * speedMul * dt;
        d.x += windX * dt;
        if (d.y < 0) {
          d.y = 24 + Math.random() * 6;
          d.x = this.controls.target.x + (Math.random() - 0.5) * 58;
          d.z = this.controls.target.z + (Math.random() - 0.5) * 58;
        }
        _vec3.set(d.x, d.y, d.z);
        _mat4.compose(_vec3, _quat, _scale);
        this.rainMesh.setMatrixAt(i, _mat4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Snowflakes OR shimmering drifting ice/sleet crystals
    const showSnowOrIce = this.weather === 'snow' || this.weather === 'icy';
    this.snowMesh.visible = showSnowOrIce;
    if (showSnowOrIce) {
      const isIcy = this.weather === 'icy';
      this.snowMat.color.set(isIcy ? '#bae6fd' : '#f2f8ff');
      this.snowMat.opacity = isIcy ? 0.62 : 0.85;
      _quat.identity();
      _scale.set(isIcy ? 0.72 : 1, isIcy ? 1.55 : 1, isIcy ? 0.72 : 1);
      const fallMul = isIcy ? 2.4 : 1.0;
      for (let i = 0; i < this.snowFlakes.length; i++) {
        const f = this.snowFlakes[i];
        f.y -= f.speed * fallMul * dt;
        f.x += Math.sin(this.simTime * 1.4 + f.drift) * (isIcy ? 0.6 : 1.2) * dt;
        f.z += Math.cos(this.simTime * 1.1 + f.drift) * 0.8 * dt;
        if (f.y < 0) {
          f.y = 22 + Math.random() * 5;
          f.x = this.controls.target.x + (Math.random() - 0.5) * 58;
          f.z = this.controls.target.z + (Math.random() - 0.5) * 58;
        }
        _vec3.set(f.x, f.y, f.z);
        _mat4.compose(_vec3, _quat, _scale);
        this.snowMesh.setMatrixAt(i, _mat4);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }

    // Pooled debris/blessing/smoke particles
    let anyParticleDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -50, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rotX += dt * 5;
      p.rotY += dt * 4;
      const t = p.life / p.maxLife;
      const s = p.scale * t;
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.rotX, p.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyParticleDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    // Falling Meteors
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.mesh.position.set(m.x, m.y, m.z);
      m.mesh.rotation.x += dt * 7;
      m.mesh.rotation.y += dt * 5;
      this.godVfx.emitMeteorTrail(m.x, m.y, m.z);
      if (m.y <= m.ty + 0.3) {
        this.scene.remove(m.mesh);
        this.meteors.splice(i, 1);
        if (!m.visualOnly) {
          this.detonateMeteor(m.tx, m.ty, m.tz);
        }
      }
    }

    // God Tool particle pools, shockwaves, scorches & forked lightning
    this.godVfx.update(dt);

    // Lightning bolts & flash decay
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dt;
      (l.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, l.life / l.maxLife);
      if (l.life <= 0) {
        this.scene.remove(l.line);
        l.line.geometry.dispose();
        (l.line.material as THREE.Material).dispose();
        this.lightnings.splice(i, 1);
      }
    }
    if (this.flashLight.intensity > 0.05) {
      this.flashLight.intensity = THREE.MathUtils.damp(this.flashLight.intensity, 0, 14, dt);
    } else {
      this.flashLight.intensity = 0;
    }
  }

  private initLivingAtmosphere() {
    // 1. Drifting Low-Poly Clouds
    const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#f5f6f2',
      roughness: 0.96,
      metalness: 0,
      flatShading: true,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 14; i++) {
      const group = new THREE.Group();
      const puffCount = 3 + (i % 3);
      for (let p = 0; p < puffCount; p++) {
        const puff = new THREE.Mesh(cloudGeo, this.cloudMat);
        const rx = 2.4 + ((i * 7 + p * 3) % 5) * 0.45;
        const ry = 1.05 + (p === 0 ? 0.5 : 0.15);
        const rz = 1.8 + ((i * 5 + p * 4) % 4) * 0.35;
        puff.scale.set(rx, ry, rz);
        puff.position.set(
          (p - (puffCount - 1) / 2) * 2.2,
          p === 0 ? 0.35 : -0.1,
          ((p % 2) - 0.5) * 1.1
        );
        group.add(puff);
      }
      const x = -85 + ((i * 19.3) % 170);
      const z = -70 + ((i * 29.7) % 140);
      const baseY = 27 + (i % 5) * 2.4;
      group.position.set(x, baseY, z);
      group.rotation.y = (i * 1.1) % (Math.PI * 2);
      this.scene.add(group);
      this.clouds.push({
        group,
        speed: 0.45 + (i % 4) * 0.22,
        baseY,
        phase: i * 1.3,
      });
    }

    // 2. Circling Low-Poly Cliff Birds
    const birdBodyGeo = new THREE.ConeGeometry(0.11, 0.48, 4);
    birdBodyGeo.rotateX(Math.PI / 2);
    const wingGeo = new THREE.BoxGeometry(0.46, 0.03, 0.16);
    const birdMat = new THREE.MeshStandardMaterial({
      color: '#2e3136',
      roughness: 0.9,
      flatShading: true,
    });
    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(birdBodyGeo, birdMat);
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.set(-0.22, 0.02, 0);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.set(0.22, 0.02, 0);
      group.add(body, leftWing, rightWing);
      this.scene.add(group);
      this.cliffBirds.push({
        group,
        leftWing,
        rightWing,
        radius: 42 + (i % 5) * 6.5,
        angle: (i / 10) * Math.PI * 2,
        speed: 0.14 + (i % 3) * 0.045,
        altitude: 15 + (i % 4) * 2.8,
        flapPhase: i * 1.7,
        tilt: (i % 2 === 0 ? 1 : -1) * 0.12,
      });
    }

    // 3. Rising Chimney & Hearth Smoke Puffs
    const smokeGeo = new THREE.IcosahedronGeometry(0.28, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#dfe3e6',
      roughness: 1,
      metalness: 0,
      flatShading: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, 48);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < 48; i++) {
      this.smokePuffs.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      _mat4.makeTranslation(0, -50, 0);
      this.smokeMesh.setMatrixAt(i, _mat4);
    }
    this.scene.add(this.smokeMesh);

    // 4. Dusk & Night Meadow Fireflies (Spring & Summer)
    const fireflyGeo = new THREE.OctahedronGeometry(0.09, 0);
    const fireflyMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.fireflyMesh = new THREE.InstancedMesh(fireflyGeo, fireflyMat, 60);
    this.fireflyMesh.frustumCulled = false;
    this.fireflyMesh.visible = false;
    for (let i = 0; i < 60; i++) {
      const angle = (i / 60) * Math.PI * 2 + (i % 7) * 0.4;
      const dist = 6 + ((i * 11.7) % (PLAYABLE_RADIUS - 12));
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      this.fireflies.push({
        x,
        y: groundHeightAt(x, z) + 0.8 + (i % 5) * 0.35,
        z,
        phase: i * 0.91,
        radius: 0.8 + (i % 4) * 0.45,
      });
    }
    this.scene.add(this.fireflyMesh);

    // 5. Drifting Autumn Leaves
    const leafGeo = new THREE.BoxGeometry(0.16, 0.02, 0.11);
    const leafMat = new THREE.MeshStandardMaterial({
      roughness: 0.85,
      metalness: 0,
      flatShading: true,
    });
    this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, 60);
    this.leafMesh.frustumCulled = false;
    this.leafMesh.visible = false;
    const leafPalette = ['#d97736', '#c84b31', '#e0a43b', '#b5562c'];
    for (let i = 0; i < 60; i++) {
      this.autumnLeaves.push({
        x: (Math.random() - 0.5) * 76,
        y: 2 + Math.random() * 14,
        z: (Math.random() - 0.5) * 76,
        speed: 0.9 + Math.random() * 0.8,
        drift: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
      });
      this.leafMesh.setColorAt(i, _color.set(leafPalette[i % leafPalette.length]));
    }
    if (this.leafMesh.instanceColor) {
      this.leafMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.leafMesh);

    // 6. Worn Dirt Footpaths stamped organically where settlers walk
    const pathGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.03, 7);
    const pathMat = new THREE.MeshStandardMaterial({
      color: '#9a8465',
      roughness: 0.98,
      metalness: 0,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.footpathMesh = new THREE.InstancedMesh(pathGeo, pathMat, 180);
    this.footpathMesh.frustumCulled = false;
    this.footpathMesh.receiveShadow = true;
    for (let i = 0; i < 180; i++) {
      _mat4.makeTranslation(0, -60, 0);
      this.footpathMesh.setMatrixAt(i, _mat4);
    }
    this.scene.add(this.footpathMesh);
  }

  private updateLivingAtmosphere(dt: number) {
    // 1. Drift clouds & softly tint by daylight/weather
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const duskFactor = Math.max(0, 1 - Math.abs(sunElev) * 4.5);
    const nightFactor = THREE.MathUtils.clamp(-sunElev * 2.4, 0, 1);
    _colorA.set(this.weather === 'storm' ? '#7b8792' : '#f5f6f1');
    if (duskFactor > 0.05) {
      _colorB.set('#f4b48a');
      _colorA.lerp(_colorB, duskFactor * 0.55);
    }
    if (nightFactor > 0.05) {
      _colorB.set('#2c3a4c');
      _colorA.lerp(_colorB, nightFactor * 0.75);
    }
    this.cloudMat.color.copy(_colorA);

    const windMul = this.weather === 'storm' ? 2.4 : this.weather === 'rain' ? 1.5 : 1.0;
    for (const c of this.clouds) {
      c.group.position.x += c.speed * windMul * dt;
      if (c.group.position.x > 95) c.group.position.x = -95;
      c.group.position.y = c.baseY + Math.sin(this.simTime * 0.35 + c.phase) * 0.4;
    }

    // 2. Circle cliff birds overhead
    for (const b of this.cliffBirds) {
      b.angle += b.speed * dt;
      const nx = Math.cos(b.angle) * b.radius;
      const nz = Math.sin(b.angle) * (b.radius * 0.88);
      const ny = b.altitude + Math.sin(this.simTime * 0.7 + b.flapPhase) * 1.2;
      b.group.position.set(nx, ny, nz);
      b.group.rotation.y = -b.angle;
      b.group.rotation.z = b.tilt;
      const flap = Math.sin(this.simTime * 7.5 + b.flapPhase) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // 3. Spawn & animate chimney / campfire smoke
    this.smokeSpawnTimer -= dt;
    if (this.smokeSpawnTimer <= 0) {
      this.smokeSpawnTimer = 0.42;
      const emitters = this.structures.filter(
        (st) =>
          st.buildProgress >= 1 &&
          (st.kind === 'cabin' ||
            st.kind === 'cottage' ||
            st.kind === 'grandhall' ||
            (st.kind === 'campfire' && st.fuel > 5))
      );
      if (emitters.length > 0) {
        const st = emitters[Math.floor(Math.random() * emitters.length)];
        const slot = this.smokePuffs.find((p) => !p.active);
        if (slot) {
          const gy = groundHeightAt(st.x, st.z);
          const heightOffset =
            st.kind === 'grandhall'
              ? 4.6
              : st.kind === 'cottage'
                ? 3.8
                : st.kind === 'cabin'
                  ? 3.2
                  : 1.05;
          slot.active = true;
          slot.x = st.x + (Math.random() - 0.5) * 0.25;
          slot.y = gy + heightOffset;
          slot.z = st.z + (Math.random() - 0.5) * 0.25;
          slot.vx = 0.32 + Math.random() * 0.22;
          slot.vy = 0.85 + Math.random() * 0.35;
          slot.vz = (Math.random() - 0.5) * 0.22;
          slot.maxLife = 3.2 + Math.random() * 1.4;
          slot.life = slot.maxLife;
          slot.scale = st.kind === 'campfire' ? 0.55 : 0.72;
        }
      }
    }

    let smokeDirty = false;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      if (!p.active) continue;
      smokeDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -50, 0);
        this.smokeMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const progress = 1 - p.life / p.maxLife;
      const s = p.scale * (0.55 + progress * 1.45) * (1 - progress * 0.65);
      _vec3.set(p.x, p.y, p.z);
      _euler.set(progress * 2, progress * 3, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s * 0.85, s);
      _mat4.compose(_vec3, _quat, _scale);
      this.smokeMesh.setMatrixAt(i, _mat4);
    }
    if (smokeDirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Fireflies at dusk & night during Spring / Summer (calm weather)
    const activeSeason = this.season || getSeasonFromDay(this.day);
    const showFireflies =
      (activeSeason === 'spring' || activeSeason === 'summer') &&
      this.weather === 'clear' &&
      (this.timeOfDay > 0.72 || this.timeOfDay < 0.24);
    this.fireflyMesh.visible = showFireflies;
    if (showFireflies) {
      _quat.identity();
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        const t = this.simTime * 0.85 + f.phase;
        const fx = f.x + Math.cos(t) * f.radius;
        const fz = f.z + Math.sin(t * 1.15) * f.radius;
        const fy = f.y + Math.sin(t * 1.8) * 0.38;
        const pulse = 0.55 + 0.65 * Math.max(0, Math.sin(this.simTime * 3.1 + f.phase * 2));
        _vec3.set(fx, fy, fz);
        _scale.set(pulse, pulse, pulse);
        _mat4.compose(_vec3, _quat, _scale);
        this.fireflyMesh.setMatrixAt(i, _mat4);
      }
      this.fireflyMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Falling Autumn Leaves
    const showLeaves = activeSeason === 'autumn';
    this.leafMesh.visible = showLeaves;
    if (showLeaves) {
      for (let i = 0; i < this.autumnLeaves.length; i++) {
        const lf = this.autumnLeaves[i];
        lf.y -= lf.speed * dt;
        lf.x += Math.sin(this.simTime * 1.2 + lf.drift) * 0.9 * dt + 0.35 * dt;
        lf.z += Math.cos(this.simTime * 0.9 + lf.drift) * 0.6 * dt;
        lf.rot += dt * 2.4;
        if (lf.y < groundHeightAt(lf.x, lf.z) + 0.1) {
          lf.y = 10 + Math.random() * 8;
          lf.x = this.controls.target.x + (Math.random() - 0.5) * 64;
          lf.z = this.controls.target.z + (Math.random() - 0.5) * 64;
        }
        _vec3.set(lf.x, lf.y, lf.z);
        _euler.set(lf.rot * 0.8, lf.rot, Math.sin(lf.rot) * 0.5);
        _quat.setFromEuler(_euler);
        _scale.set(1, 1, 1);
        _mat4.compose(_vec3, _quat, _scale);
        this.leafMesh.setMatrixAt(i, _mat4);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Worn Dirt Footpaths stamped gently under walking settlers
    this.footpathStampTimer -= dt;
    if (this.footpathStampTimer <= 0 && this.survivors.length > 0) {
      this.footpathStampTimer = 1.6;
      let pathDirty = false;
      for (const s of this.survivors) {
        if (!s.alive || s.action === 'sleeping' || s.action === 'dead') continue;
        if (Math.hypot(s.targetX - s.x, s.targetZ - s.z) < 0.7) {
          continue;
        }
        if (isInWater(s.x, s.z)) continue;
        const tooClose = this.footpaths.some((fp) => Math.hypot(fp.x - s.x, fp.z - s.z) < 2.2);
        if (tooClose) continue;

        const idx = this.footpathCursor % 180;
        const rot = s.facing + (Math.random() - 0.5) * 0.6;
        const sc = 0.82 + Math.random() * 0.42;
        const entry = { x: s.x, z: s.z, rot, scale: sc };
        if (this.footpaths.length < 180) {
          this.footpaths.push(entry);
        } else {
          this.footpaths[idx] = entry;
        }
        this.footpathCursor++;

        _vec3.set(s.x, groundHeightAt(s.x, s.z) + 0.03, s.z);
        _euler.set(0, rot, 0);
        _quat.setFromEuler(_euler);
        _scale.set(sc, 1, sc * 1.25);
        _mat4.compose(_vec3, _quat, _scale);
        this.footpathMesh.setMatrixAt(idx, _mat4);
        pathDirty = true;
        break;
      }
      if (pathDirty) {
        this.footpathMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private updateCamera(dt: number) {
    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const r = 30;
      this.camera.position.set(
        Math.cos(this.titleOrbitAngle) * r,
        16.5 + Math.sin(this.titleOrbitAngle * 0.7) * 2.2,
        Math.sin(this.titleOrbitAngle) * r
      );
      this.camera.lookAt(0, 1.5, 0);
      return;
    }

    if (this.cinematicMode) {
      this.cinematicAngle += dt * 0.11;
      const r = 46 + Math.sin(this.cinematicAngle * 0.5) * 5;
      const desiredX = Math.cos(this.cinematicAngle) * r;
      const desiredZ = Math.sin(this.cinematicAngle) * r;
      const desiredY = 21 + Math.sin(this.cinematicAngle * 0.7) * 3.5;

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, 0, 2.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, 1.6, 2.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, 0, 2.5, dt);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 2.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 2.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 2.2, dt);
      this.controls.update();
      return;
    }

    const targetS = this.activeSurvivor;
    if (this.followSurvivor && targetS && targetS.alive) {
      const rigEntry = this.survivorRigs.get(targetS.id);
      const sx = rigEntry ? rigEntry.vx : targetS.x;
      const sz = rigEntry ? rigEntry.vz : targetS.z;
      const facing = rigEntry ? rigEntry.facing : targetS.facing;
      const gy = groundHeightAt(sx, sz);

      if (this.followCamMode === 'shoulder') {
        // Close over-the-shoulder Follow-Cam gliding behind the settler's view
        const lookX = sx + Math.sin(facing) * 2.4;
        const lookZ = sz + Math.cos(facing) * 2.4;
        const desiredCamX = sx - Math.sin(facing) * 7.8 + Math.cos(facing) * 1.4;
        const desiredCamZ = sz - Math.cos(facing) * 7.8 - Math.sin(facing) * 1.4;
        const desiredCamY = Math.max(gy + 4.4, groundHeightAt(desiredCamX, desiredCamZ) + 3.2);

        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, lookX, 5.5, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, gy + 1.45, 5.5, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, lookZ, 5.5, dt);

        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredCamX, 3.8, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 3.8, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredCamZ, 3.8, dt);
      } else {
        _vec3b.set(sx, gy + 1.2, sz);
        const prevTargetX = this.controls.target.x;
        const prevTargetZ = this.controls.target.z;
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _vec3b.x, 5, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _vec3b.y, 5, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _vec3b.z, 5, dt);
        this.camera.position.x += this.controls.target.x - prevTargetX;
        this.camera.position.z += this.controls.target.z - prevTargetZ;
      }
    }

    // Keep camera pan inside the scenic valley rim
    const panDist = Math.hypot(this.controls.target.x, this.controls.target.z);
    const maxPan = PLAYABLE_RADIUS + 8;
    if (panDist > maxPan) {
      const k = maxPan / panDist;
      const nextX = this.controls.target.x * k;
      const nextZ = this.controls.target.z * k;
      this.camera.position.x += nextX - this.controls.target.x;
      this.camera.position.z += nextZ - this.controls.target.z;
      this.controls.target.x = nextX;
      this.controls.target.z = nextZ;
    }

    this.controls.update();

    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 9, dt);
    } else {
      this.shakeIntensity = 0;
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.zoneNoticeTimer > 0) {
      this.zoneNoticeTimer -= dt;
      if (this.zoneNoticeTimer <= 0) {
        this.zoneNotice = null;
        this.zoneNoticeTimer = 0;
        this.pushHud(true);
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.stepSimulation(dt);
    }

    this.updateAtmosphereAndLighting();
    this.updateLivingAtmosphere(dt);
    this.syncSurvivorMesh(dt);
    this.syncWildlifeMeshes(dt);
    this.syncDynamicMeshes(dt);
    this.updateWeatherAndParticles(dt);
    this.updateCamera(dt);
    this.sound.updateWeatherAmbience(this.weather, this.phase !== 'playing');

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudPush > 220) {
      this.pushHud(false);
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  // =========================================================================
  // POINTER INPUT & RAYCASTING
  // =========================================================================

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.phase !== 'playing') return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  private handlePointerMove(e: PointerEvent) {
    if (this.phase !== 'playing' || (this.activeTool === 'observe' && this.placementMode === 'none')) {
      this.hoverReticle.visible = false;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      this.hoverPoint.copy(pt);
      if (this.placementMode !== 'none') {
        this.hoverValid = this.canPlaceZoneAt(pt.x, pt.z);
        this.hoverReticle.visible = true;
        this.hoverReticle.position.set(pt.x, pt.y + 0.14, pt.z);
        const radScale = HOME_ZONE_DEFAULT_RADIUS / 1.1;
        this.hoverReticle.scale.set(radScale, 1, radScale);
        this.reticleMat.color.set(this.hoverValid ? '#34d399' : '#ef4444');
        return;
      }

      const inBounds = Math.hypot(pt.x, pt.z) <= PLAYABLE_RADIUS;
      const isDestructive = this.activeTool === 'smite' || this.activeTool === 'meteor';
      const blocked = Boolean(
        this.getLocalBlockingHomeZone(pt.x, pt.z, this.activeTool === 'meteor' ? 4.8 : 0.4)
      );
      this.hoverValid = !blocked && (isDestructive ? inBounds : isWalkable(pt.x, pt.z));
      this.hoverReticle.visible = true;
      this.hoverReticle.position.set(pt.x, pt.y + 0.08, pt.z);
      const rad = this.activeTool === 'meteor' ? 3.2 : this.activeTool === 'smite' ? 1.5 : 1.05;
      this.hoverReticle.scale.set(rad, 1, rad);
      this.reticleMat.color.set(
        blocked ? '#f59e0b' : !this.hoverValid ? '#94a3b8' : isDestructive ? '#ef4444' : '#34d399'
      );
    } else {
      this.hoverReticle.visible = false;
      this.hoverValid = false;
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (this.phase !== 'playing' || e.button !== 0) return;
    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 6) return;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Placement Mode: Click valley terrain to spawn Player AI or claim/move Home Zone
    if (this.placementMode !== 'none') {
      const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        if (!this.canPlaceZoneAt(pt.x, pt.z)) {
          this.godVfx.triggerZoneDenied(pt.x, pt.z);
          this.zoneNotice = 'Pick an open, walkable area away from other Home Zones';
          this.zoneNoticeTimer = 3.2;
          this.pushHud(true);
          return;
        }
        const draft = this.pendingPlacementDraft;
        if (this.placementMode === 'spawn_agent' && draft) {
          if (draft.members && draft.members.length > 0) {
            this.sendToServer({
              type: 'player:spawnSquad',
              members: draft.members,
              tunicColor: draft.tunicColor,
              zoneLabel: draft.zoneLabel,
              x: pt.x,
              z: pt.z,
            });
          } else {
            this.sendToServer({
              type: 'player:spawnSurvivor',
              survivorName: draft.survivorName,
              tunicColor: draft.tunicColor,
              zoneLabel: draft.zoneLabel,
              x: pt.x,
              z: pt.z,
            });
          }
        } else if (this.placementMode === 'claim_zone' && draft) {
          this.sendToServer({
            type: 'zone:claim',
            label: draft.zoneLabel,
            color: draft.tunicColor,
            x: pt.x,
            z: pt.z,
          });
        }
        this.cancelPlacementMode();
      }
      return;
    }

    if (this.activeTool !== 'observe') {
      const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
      if (hits.length > 0) {
        this.applyGodToolAt(hits[0].point);
      }
      return;
    }

    const targets: THREE.Object3D[] = [
      ...Array.from(this.survivorRigs.values()).map((entry) => entry.rig.root),
      ...Array.from(this.wildlifeRigs.values()).map((entry) => entry.rig.root),
      ...Array.from(this.structureMeshes.values()),
      ...Array.from(this.resourceMeshes.values()),
    ];
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && !obj.userData?.entityKind) {
        obj = obj.parent;
      }
      if (obj?.userData?.entityKind === 'survivor') {
        this.selectSurvivor(obj.userData.entityId, false);
        this.inspectSurvivor(obj.userData.entityId);
      } else if (obj?.userData?.entityKind === 'wildlife') {
        this.inspectWildlife(obj.userData.entityId);
      } else if (obj?.userData?.entityKind === 'structure') {
        this.inspectStructure(obj.userData.entityId);
      } else if (obj?.userData?.entityKind === 'resource') {
        this.inspectResource(obj.userData.entityId);
      }
    } else {
      this.inspected = null;
      this.pushHud(true);
    }
  }

  private inspectSurvivor(id?: string) {
    this.inspectSurvivorQuiet(id);
    this.pushHud(true);
  }

  private inspectWildlife(id: string) {
    const w = this.wildlife.find((item) => item.id === id && item.alive);
    if (!w) return;
    const labels: Record<WildlifeKind, { name: string; role: string; loot: string }> = {
      deer: { name: 'Valley Stag', role: 'Wild Prey', loot: 'Yields 5 Food · 2 Hide' },
      rabbit: { name: 'Meadow Rabbit', role: 'Small Game', loot: 'Yields 3 Food · 1 Hide' },
      wolf: { name: 'Grey Wolf', role: 'Wild Predator', loot: 'Prowls near camp · Yields 2 Food · 2 Hide' },
      bear: { name: 'Mountain Grizzly', role: 'Apex Wildlife', loot: 'Roams cliffside passes · Fearsome predator' },
      wanderer: { name: 'Traveling Merchant', role: 'Valley Peddler', loot: 'Wanders the river fords sharing news & stories' },
      dog: {
        name: w.petName ? `${w.petName} (Camp Dog)` : 'Stray Valley Dog',
        role: w.ownerId ? 'Loyal Companion' : 'Friendly Stray',
        loot: w.ownerId
          ? 'Follows its companion faithfully & boosts settler mood'
          : 'Friendly valley hound waiting for a settler to befriend it',
      },
      sheep: { name: 'Valley Sheep', role: 'Meadow Livestock', loot: 'Peacefully grazes near pastures · Warm wool' },
      chicken: { name: 'Meadow Hen', role: 'Camp Poultry', loot: 'Scratches & pecks around clearings' },
    };
    const meta = labels[w.kind];
    const owner = w.ownerId ? this.survivors.find((s) => s.id === w.ownerId) : null;
    const details = [`Vitality: ${Math.round(w.hp)} / ${w.maxHp}`, meta.loot];
    if (owner) {
      details.unshift(`Companion of ${owner.name}`);
    }
    this.inspected = {
      kind: 'wildlife',
      id: w.id,
      title: meta.name,
      subtitle: `${meta.role} · ${w.state}`,
      details,
    };
    this.pushHud(true);
  }

  private inspectStructure(id: string) {
    this.inspectStructureQuiet(id);
    this.pushHud(true);
  }

  private inspectResource(id: string) {
    const r = this.resources.find((item) => item.id === id);
    if (!r) return;
    const names: Record<ResourceKind, string> = {
      pine: 'Alpine Pine',
      oak: 'Valley Oak',
      berries: 'Wild Berry Bush',
      rock: 'Mossy Stone Outcrop',
      crate: 'Divine Supply Crate',
    };
    this.inspected = {
      kind: 'resource',
      id: r.id,
      title: names[r.kind],
      subtitle: r.blessedByGod ? 'Summoned by God' : 'Natural Resource',
      details: [
        r.kind === 'crate'
          ? 'Contains +6 Wood, +4 Stone, +4 Food, +1 Ore'
          : `Remaining Yield: ${r.amount} / ${r.maxAmount}`,
      ],
    };
    this.pushHud(true);
  }

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  // =========================================================================
  // HUD SNAPSHOT EMITTER
  // =========================================================================

  private formatClock(): string {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60);
    const hh = Math.floor(totalMinutes / 60) % 24;
    const mm = totalMinutes % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  private getDayPhaseLabel(): string {
    const t = this.timeOfDay;
    if (t >= 0.21 && t < 0.31) return 'Dawn';
    if (t >= 0.31 && t < 0.69) return 'Daylight';
    if (t >= 0.69 && t < 0.81) return 'Dusk';
    return 'Night';
  }

  private getActiveBuildStatus(): string | null {
    const site = this.structures.find((st) => st.buildProgress < 1);
    if (!site) return null;
    const bp = STRUCTURE_BLUEPRINTS[site.kind];
    const pct = Math.round(site.buildProgress * 100);
    const remainingSec = (1 - site.buildProgress) * bp.buildDurationSec;
    return `${bp.name} · ${pct}% · ~${formatDurationCompact(remainingSec)} left`;
  }

  private pushHud(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 200) return;
    this.lastHudPush = now;

    if (this.inspected?.kind === 'survivor') {
      this.inspectSurvivorQuiet(this.inspected.id);
    } else if (this.inspected?.kind === 'structure') {
      this.inspectStructureQuiet(this.inspected.id);
    }

    const s = this.activeSurvivor;
    const completedStructures = this.structures.filter(
      (st) => st.buildProgress >= 1 && st.kind !== 'gravestone'
    ).length;

    const { points: climateForecast, advisory: climateAdvisory } = this.buildClimateForecast();
    const tempC = this.computeCurrentTemperatureC();
    const friendsCount = s ? Object.values(s.relationships || {}).filter((v) => v >= 20).length : 0;
    const rivalsCount = s ? Object.values(s.relationships || {}).filter((v) => v <= -25).length : 0;
    const leaderObj = this.survivors.find((res) => res.alive && (res.isLeader || res.id === this.leaderId));

    this.onHudUpdate({
      phase: this.phase,
      day: this.day,
      season: this.season || getSeasonFromDay(this.day),
      seasonOverride: this.seasonOverride,
      activeWorldEvent: this.activeWorldEvent,
      timeOfDay: this.timeOfDay,
      timeString: this.formatClock(),
      dayPhaseLabel: this.getDayPhaseLabel(),
      temperatureC: tempC,
      feelsLikeC:
        this.weatherMode === 'live' && this.liveWeather
          ? this.liveWeather.current.feelsLikeC
          : tempC,
      conditionText: this.getCurrentConditionText(),
      weather: this.weather,
      weatherMode: this.weatherMode,
      snowCover: this.snowCover,
      iceCover: this.iceCover,
      speed: this.speed,
      realTimeSynced: this.realTimeSynced,
      locationName: this.locationName,
      timeZoneId: this.timeZoneId,
      locationStatus: this.locationStatus,
      locationLocked: this.locationLocked,
      activeBuildStatus: this.getActiveBuildStatus(),
      activeTool: this.activeTool,
      placementMode: this.placementMode,
      zoneNotice: this.zoneNotice,
      followSurvivor: this.followSurvivor,
      followCamMode: this.followCamMode,
      cinematicMode: this.cinematicMode,
      muted: this.sound.isMuted(),
      volume: this.sound.getVolume(),
      selectedSurvivorId: s?.id ?? '',
      leaderId: leaderObj?.id ?? null,
      leaderName: leaderObj?.name ?? null,
      survivorsSummary: this.survivors.map((res) => ({
        id: res.id,
        name: res.name,
        nickname: res.nickname,
        alive: res.alive,
        lifeStage: res.lifeStage ?? 'adult',
        generation: res.generation ?? 1,
        tunicColor: res.tunicColor,
        appearance: res.appearance,
        ownerUid: res.ownerUid,
        ownerName: res.ownerName,
        partnerId: res.partnerId ?? null,
        partnerName: res.partnerName,
        parentIds: res.parentIds ?? undefined,
        parentNames: res.parentNames ?? undefined,
        relationships: res.relationships ? { ...res.relationships } : {},
        actionLabel: res.actionLabel,
        householdId: res.householdId,
        factionName: res.factionName || undefined,
        traits: res.traits ?? [],
        job: res.job ?? 'unassigned',
        isLeader: Boolean(res.isLeader),
      })),
      homeZones: this.homeZones,
      gazette: this.gazette,
      survivor: s
        ? {
            id: s.id,
            name: s.name,
            nickname: s.nickname,
            startAge: s.startAge,
            lifeStage: s.lifeStage ?? 'adult',
            parentNames: s.parentNames ?? undefined,
            childhood: s.childhood,
            adulthood: s.adulthood,
            generation: s.generation,
            tunicColor: s.tunicColor,
            appearance: s.appearance,
            householdId: s.householdId,
            factionName: s.factionName || undefined,
            partnerName: s.partnerName,
            ownerUid: s.ownerUid,
            ownerName: s.ownerName,
            friendsCount,
            rivalsCount,
            personalitySummary: s.personalitySummary || '',
            personalGoal: s.personalGoal || '',
            aiFocus:
              s.aiDirective && s.aiDirective.expiresAtMs > Date.now()
                ? s.aiDirective.focus
                : null,
            aiDirectiveReason:
              s.aiDirective && s.aiDirective.expiresAtMs > Date.now()
                ? s.aiDirective.reason
                : null,
            pendingWhisper: s.pendingWhisper ?? null,
            memories: Array.isArray(s.memories) ? s.memories : [],
            opinions: this.buildOpinionsForHud(s),
            traits: s.traits ?? [],
            job: s.job ?? 'unassigned',
            isLeader: Boolean(s.isLeader),
            toolTier: s.toolTier ?? 0,
            hasSpear: Boolean(s.hasSpear),
            hasFurCloak: Boolean(s.hasFurCloak),
            hasMobilityAid: Boolean(s.hasMobilityAid),
            isStreaking: Boolean(s.isStreaking),
            speechText: s.speechText ?? null,
            alive: s.alive,
            causeOfDeath: s.causeOfDeath,
            action: s.action,
            actionLabel: s.actionLabel,
            thought: s.thought,
            stage: s.stage,
            stageName: s.stageName,
            ageDays: s.ageDays,
            structuresBuilt: s.structuresBuilt,
            disastersEndured: s.disastersEndured,
            blessingsReceived: s.blessingsReceived,
            needs: { ...s.needs },
            inventory: { ...s.inventory },
            skills: { ...s.skills },
          }
        : null,
      brainStatus: this.brainStatus,
      settlement: {
        completedStructures,
        treeCount: this.resources.filter((r) => r.kind === 'pine' || r.kind === 'oak').length,
        berryCount: this.resources.filter((r) => r.kind === 'berries').length,
        rockCount: this.resources.filter((r) => r.kind === 'rock').length,
        wildlifeCount: this.wildlife.filter((w) => w.alive).length,
      },
      chronicle: this.chronicle,
      inspected: this.inspected,
      climateForecast,
      climateAdvisory,
      mapData: {
        profile: null,
        worldName: 'Hearthvale Valley',
        playableRadius: PLAYABLE_RADIUS,
        survivorX: s?.x ?? 0,
        survivorZ: s?.z ?? 0,
        survivorFacing: s?.facing ?? 0,
        survivors: this.survivors.map((res) => ({
          id: res.id,
          name: res.name,
          x: res.x,
          z: res.z,
          tunicColor: res.tunicColor,
          alive: res.alive,
          selected: Boolean(s && res.id === s.id),
          ownerName: res.ownerName,
        })),
        homeZones: this.homeZones,
        structures: this.structures
          .filter((st) => st.kind !== 'gravestone')
          .map((st) => ({
            id: st.id,
            x: st.x,
            z: st.z,
            kind: st.kind,
            complete: st.buildProgress >= 1,
          })),
      },
    });
  }

  private buildOpinionsForHud(s: SurvivorState): HudSettlerOpinion[] {
    const peerIds = new Set<string>([
      ...Object.keys(s.relationships || {}),
      ...Object.keys(s.opinions || {}),
    ]);
    const list: HudSettlerOpinion[] = [];
    for (const id of peerIds) {
      if (id === s.id) continue;
      const peer = this.survivors.find((o) => o.id === id);
      if (!peer) continue;
      const score = Math.round(s.relationships?.[id] ?? 0);
      const note =
        s.opinions?.[id] ||
        (s.partnerId === id
          ? 'My partner in this valley.'
          : score >= 45
            ? 'Trusted friend I can count on.'
            : score <= -30
              ? 'We have clashed — keeping my guard up.'
              : 'Still getting to know them.');
      list.push({ id, name: peer.name, score, note });
    }
    list.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
    return list.slice(0, 8);
  }

  private inspectSurvivorQuiet(id?: string) {
    const s = (id ? this.survivors.find((item) => item.id === id) : null) ?? this.activeSurvivor;
    if (!s) {
      this.inspected = null;
      return;
    }
    const traitLabels = (s.traits ?? [])
      .map((t) => TRAIT_CATALOG[t]?.name)
      .filter(Boolean)
      .join(' · ');
    const gear: string[] = [];
    if (s.toolTier >= 2) gear.push('Iron Tools');
    else if (s.toolTier === 1) gear.push('Stone Tools');
    if (s.hasSpear) gear.push('Hunting Spear');
    if (s.hasFurCloak) gear.push('Fur Cloak');
    if (s.hasMobilityAid) gear.push('Mobility Aid');

    const details = [
      `Role: ${s.isLeader ? 'Elected Leader' : JOB_LABELS[s.job ?? 'unassigned']}${traitLabels ? ` · Traits: ${traitLabels}` : ''}`,
      `Carrying ${s.inventory.wood} Wood · ${s.inventory.stone} Stone · ${s.inventory.ore} Ore · ${s.inventory.food} Food · ${s.inventory.hide} Hide`,
      `Skills: Forage ${Math.floor(s.skills.foraging)} · Chop ${Math.floor(s.skills.woodcutting)} · Mine ${Math.floor(s.skills.masonry)} · Build ${Math.floor(s.skills.architecture)}`,
    ];
    if (gear.length > 0) {
      details.push(`Crafted Gear: ${gear.join(', ')}`);
    }
    if (s.parentNames) {
      details.push(`Parents: ${s.parentNames[0]} & ${s.parentNames[1]}`);
    }
    if (s.factionName) {
      details.push(`Camp: ${s.factionName}`);
    }
    if (s.partnerName) {
      details.push(`Partner: ${s.partnerName} (Shared Homestead)`);
    }
    if (s.ownerName) {
      details.push(`Settler of ${s.ownerName}`);
    }
    this.inspected = {
      kind: 'survivor',
      id: s.id,
      title: `${s.name}${s.lifeStage === 'child' ? ' (Child)' : s.isLeader ? ' (Leader)' : ''} · Gen ${s.generation}`,
      subtitle: `${s.stageName} · ${s.actionLabel}`,
      details,
    };
  }

  private inspectStructureQuiet(id: string) {
    const st = this.structures.find((s) => s.id === id);
    if (!st) {
      this.inspected = null;
      return;
    }
    const bp = STRUCTURE_BLUEPRINTS[st.kind];
    const remSec = (1 - st.buildProgress) * bp.buildDurationSec;
    const details: string[] = [
      `Integrity: ${Math.round(st.hp)} / ${st.maxHp}`,
      st.buildProgress < 1
        ? `Construction: ${Math.round(st.buildProgress * 100)}% (~${formatDurationCompact(remSec)} left) · Wood ${st.woodDelivered}/${st.woodRequired}, Stone ${st.stoneDelivered}/${st.stoneRequired}`
        : `Completed on Day ${st.builtAtDay}`,
    ];
    if (st.kind === 'campfire' && st.buildProgress >= 1) details.push(`Fire Fuel: ${Math.round(st.fuel)}%`);
    if (st.kind === 'garden' && st.buildProgress >= 1) details.push(`Crop Growth: ${Math.round(st.cropGrowth * 100)}%`);
    if (st.label) details.push(st.label);
    this.inspected = {
      kind: 'structure',
      id: st.id,
      title: bp.name,
      subtitle: st.buildProgress < 1 ? 'Under Construction' : bp.shelterBonus > 0 ? 'Sheltered Dwelling' : 'Settlement Structure',
      details,
    };
  }

  public dispose() {
    if (!this.serverConnected) {
      this.saveWorldState();
    }
    this.disposed = true;
    window.clearTimeout(this.wsReconnectTimer);
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    clearInterval(this.weatherPollIntervalId);

    window.removeEventListener('resize', this.boundResize);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    window.removeEventListener('beforeunload', this.boundBeforeUnload);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);

    for (const entry of this.survivorRigs.values()) {
      this.scene.remove(entry.rig.root);
      entry.rig.disposeCustom();
    }
    this.survivorRigs.clear();

    for (const entry of this.wildlifeRigs.values()) {
      this.scene.remove(entry.rig.root);
      entry.rig.disposeCustom();
    }
    this.wildlifeRigs.clear();

    for (const entry of this.zoneVisuals.values()) {
      this.scene.remove(entry.group);
      this.disposeZoneGroup(entry.group);
    }
    this.zoneVisuals.clear();

    this.controls.dispose();
    this.godVfx.dispose();
    this.terrain.dispose();
    this.textures.dispose();
    this.materials.dispose();
    this.sound.dispose();

    this.cloudMat?.dispose();
    if (this.smokeMesh?.material instanceof THREE.Material) this.smokeMesh.material.dispose();
    if (this.fireflyMesh?.material instanceof THREE.Material) this.fireflyMesh.material.dispose();
    if (this.leafMesh?.material instanceof THREE.Material) this.leafMesh.material.dispose();
    if (this.footpathMesh?.material instanceof THREE.Material) this.footpathMesh.material.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
