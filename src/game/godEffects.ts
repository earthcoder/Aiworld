import * as THREE from 'three';
import { groundHeightAt } from './terrainMath';
import type { GodTool, ResourceKind } from './types';

// Pre-allocated scratch math objects (zero per-frame GC allocations)
const _pos = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

interface GlowParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  baseScale: number;
  stretch: number; // Elongates along velocity vector for sparks/embers
  swirl: number; // Tangential orbital swirl for divine blessings
  originX: number;
  originZ: number;
  life: number;
  maxLife: number;
  colorStart: THREE.Color;
  colorEnd: THREE.Color;
}

interface SolidParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotSpeedX: number;
  rotSpeedY: number;
  gravity: number;
  drag: number;
  startScale: number;
  endScale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface ShockwaveRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  startRadius: number;
  endRadius: number;
  startOpacity: number;
  pulse: boolean;
  life: number;
  maxLife: number;
}

interface ScorchDecal {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  hotColor: THREE.Color;
  coolColor: THREE.Color;
  life: number;
  maxLife: number;
}

interface ForkedBolt {
  lines: THREE.Line[];
  life: number;
  maxLife: number;
}

function createRadialScorchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pooled GPU-instanced visual feedback & particle system for Hearthvale's God Tools.
 * Provides distinct layered particle bursts, ground shockwave rings, forked lightning,
 * glowing meteor target beacons, cooling crater scorches, and rising smoke plumes.
 */
export class GodToolVfxSystem {
  private readonly scene: THREE.Scene;

  private readonly glowMesh: THREE.InstancedMesh;
  private readonly glowParticles: GlowParticle[] = [];
  private glowCursor = 0;

  private readonly solidMesh: THREE.InstancedMesh;
  private readonly solidParticles: SolidParticle[] = [];
  private solidCursor = 0;

  private readonly rings: ShockwaveRing[] = [];
  private readonly ringGeo: THREE.RingGeometry;

  private readonly scorches: ScorchDecal[] = [];
  private readonly scorchGeo: THREE.PlaneGeometry;
  private readonly scorchTex: THREE.CanvasTexture;

  private readonly bolts: ForkedBolt[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Additive glowing spark / ember / celestial mote pool
    const glowCount = 360;
    const glowGeo = new THREE.OctahedronGeometry(0.11, 0);
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, glowCount);
    this.glowMesh.frustumCulled = false;
    this.glowMesh.renderOrder = 6;
    for (let i = 0; i < glowCount; i++) {
      this.glowParticles.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 10,
        drag: 1.2,
        baseScale: 0,
        stretch: 1,
        swirl: 0,
        originX: 0,
        originZ: 0,
        life: 0,
        maxLife: 1,
        colorStart: new THREE.Color('#ffffff'),
        colorEnd: new THREE.Color('#ffffff'),
      });
      _mat4.makeTranslation(0, -80, 0);
      this.glowMesh.setMatrixAt(i, _mat4);
      this.glowMesh.setColorAt(i, _color.set('#ffffff'));
    }
    this.glowMesh.instanceMatrix.needsUpdate = true;
    if (this.glowMesh.instanceColor) this.glowMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.glowMesh);

    // 2. Volumetric smoke / ash / debris / leaf / petal pool
    const solidCount = 260;
    const solidGeo = new THREE.IcosahedronGeometry(0.2, 0);
    const solidMat = new THREE.MeshStandardMaterial({
      roughness: 0.9,
      metalness: 0.04,
    });
    this.solidMesh = new THREE.InstancedMesh(solidGeo, solidMat, solidCount);
    this.solidMesh.frustumCulled = false;
    for (let i = 0; i < solidCount; i++) {
      this.solidParticles.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotSpeedX: 0,
        rotSpeedY: 0,
        gravity: 14,
        drag: 0.5,
        startScale: 0,
        endScale: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color('#ffffff'),
      });
      _mat4.makeTranslation(0, -80, 0);
      this.solidMesh.setMatrixAt(i, _mat4);
      this.solidMesh.setColorAt(i, _color.set('#ffffff'));
    }
    this.solidMesh.instanceMatrix.needsUpdate = true;
    if (this.solidMesh.instanceColor) this.solidMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.solidMesh);

    // 3. Pooled expanding ground shockwave / target rings
    this.ringGeo = new THREE.RingGeometry(0.76, 1.0, 36);
    this.ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this.rings.push({
        active: false,
        mesh,
        mat,
        startRadius: 0.4,
        endRadius: 3.0,
        startOpacity: 0.9,
        pulse: false,
        life: 0,
        maxLife: 0.6,
      });
    }

    // 4. Pooled ground scorch / crater glow marks
    this.scorchTex = createRadialScorchTexture();
    this.scorchGeo = new THREE.PlaneGeometry(1, 1);
    this.scorchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.scorchTex,
        color: '#221b18',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.scorchGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.scorches.push({
        active: false,
        mesh,
        mat,
        hotColor: new THREE.Color('#ff6b1a'),
        coolColor: new THREE.Color('#1d1917'),
        life: 0,
        maxLife: 4.5,
      });
    }
  }

  // =========================================================================
  // HIGH-LEVEL GOD TOOL TRIGGERS
  // =========================================================================

  /** Subtle fizzle feedback when the player clicks an unbuildable spot (e.g., deep water). */
  public triggerInvalidClick(x: number, z: number) {
    const gy = groundHeightAt(x, z);
    this.spawnRing(x, gy + 0.1, z, 1.15, 0.35, '#94a3b8', 0.28, 0.55, false);
    this.emitGlowBurst({
      x,
      y: gy + 0.3,
      z,
      count: 8,
      colorStart: '#cbd5e1',
      colorEnd: '#64748b',
      speedMin: 1.2,
      speedMax: 2.8,
      upMin: 1.5,
      upMax: 3.0,
      gravity: 10,
      drag: 2.0,
      scaleMin: 0.45,
      scaleMax: 0.85,
      stretch: 1.4,
      lifeMin: 0.22,
      lifeMax: 0.42,
    });
  }

  /** Instant click-location particle & ring feedback for blessings (Tree, Berries, Rock, Crate). */
  public triggerBlessing(kind: ResourceKind, x: number, z: number) {
    const gy = groundHeightAt(x, z);

    if (kind === 'pine' || kind === 'oak') {
      // Verdant ripple + rising swirling foliage & golden pollen + soil clods
      this.spawnRing(x, gy + 0.1, z, 0.45, 3.2, '#4ade80', 0.55, 0.78, false);
      this.spawnRing(x, gy + 0.12, z, 0.25, 1.9, '#fef08a', 0.4, 0.65, false);
      this.emitGlowBurst({
        x,
        y: gy + 0.35,
        z,
        count: 26,
        colorStart: '#bbf7d0',
        colorEnd: '#22c55e',
        speedMin: 1.2,
        speedMax: 3.4,
        upMin: 2.6,
        upMax: 6.2,
        gravity: 2.5,
        drag: 1.4,
        scaleMin: 0.65,
        scaleMax: 1.2,
        stretch: 1.8,
        swirl: 3.2,
        lifeMin: 0.55,
        lifeMax: 1.05,
      });
      this.emitSolidBurst({
        x,
        y: gy + 0.3,
        z,
        count: 14,
        colors: ['#4f8a42', '#6ea84f', '#6b5139'],
        speedMin: 1.6,
        speedMax: 4.2,
        upMin: 2.8,
        upMax: 5.5,
        gravity: 12,
        drag: 0.8,
        startScale: 0.65,
        endScale: 0.12,
        lifeMin: 0.45,
        lifeMax: 0.85,
      });
      return;
    }

    if (kind === 'berries') {
      // Crimson-rose blossom halo + floating berry petals & emerald sparks
      this.spawnRing(x, gy + 0.1, z, 0.35, 2.7, '#fb7185', 0.52, 0.82, false);
      this.spawnRing(x, gy + 0.12, z, 0.2, 1.8, '#86efac', 0.38, 0.65, false);
      this.emitGlowBurst({
        x,
        y: gy + 0.3,
        z,
        count: 24,
        colorStart: '#fda4af',
        colorEnd: '#e11d48',
        speedMin: 1.0,
        speedMax: 3.2,
        upMin: 2.4,
        upMax: 5.4,
        gravity: 3.2,
        drag: 1.6,
        scaleMin: 0.55,
        scaleMax: 1.05,
        stretch: 1.5,
        swirl: 2.6,
        lifeMin: 0.5,
        lifeMax: 0.95,
      });
      this.emitSolidBurst({
        x,
        y: gy + 0.35,
        z,
        count: 14,
        colors: ['#d94158', '#f472b6', '#4d8a47'],
        speedMin: 1.4,
        speedMax: 3.6,
        upMin: 2.2,
        upMax: 4.8,
        gravity: 11,
        drag: 1.0,
        startScale: 0.55,
        endScale: 0.1,
        lifeMin: 0.45,
        lifeMax: 0.8,
      });
      return;
    }

    if (kind === 'rock') {
      // Seismic stone dust shockwave + slate gravel spray + rising mineral dust
      this.spawnRing(x, gy + 0.1, z, 0.5, 3.1, '#cbd5e1', 0.45, 0.72, false);
      this.emitGlowBurst({
        x,
        y: gy + 0.25,
        z,
        count: 14,
        colorStart: '#f8fafc',
        colorEnd: '#94a3b8',
        speedMin: 2.0,
        speedMax: 4.5,
        upMin: 1.5,
        upMax: 3.5,
        gravity: 9,
        drag: 1.8,
        scaleMin: 0.5,
        scaleMax: 0.9,
        stretch: 2.0,
        lifeMin: 0.3,
        lifeMax: 0.55,
      });
      this.emitSolidBurst({
        x,
        y: gy + 0.35,
        z,
        count: 20,
        colors: ['#8e969c', '#6e757a', '#a89f8e'],
        speedMin: 2.2,
        speedMax: 5.2,
        upMin: 2.5,
        upMax: 5.8,
        gravity: 16,
        drag: 0.4,
        startScale: 0.8,
        endScale: 0.2,
        lifeMin: 0.45,
        lifeMax: 0.9,
      });
      return;
    }

    // Supply Crate: radiant golden celestial ring + ascending gilded motes
    this.spawnRing(x, gy + 0.1, z, 0.4, 3.6, '#fbbf24', 0.65, 0.92, false);
    this.spawnRing(x, gy + 0.14, z, 0.2, 2.2, '#fef9c3', 0.45, 0.85, false);
    this.emitGlowBurst({
      x,
      y: gy + 0.35,
      z,
      count: 34,
      colorStart: '#fef9c3',
      colorEnd: '#f59e0b',
      speedMin: 1.2,
      speedMax: 3.8,
      upMin: 3.0,
      upMax: 7.4,
      gravity: 1.8,
      drag: 1.5,
      scaleMin: 0.7,
      scaleMax: 1.35,
      stretch: 2.4,
      swirl: 4.0,
      lifeMin: 0.6,
      lifeMax: 1.2,
    });
  }

  /** Dramatic electric lightning strike + forked bolts + dual shockwaves + sparks + scorch mark. */
  public triggerSmite(x: number, z: number) {
    const gy = groundHeightAt(x, z);

    // Forked sky-to-ground lightning bolt
    this.spawnForkedLightning(x, gy, z);

    // Dual electric shockwave rings
    this.spawnRing(x, gy + 0.1, z, 0.4, 4.8, '#7dd3fc', 0.44, 0.95, false);
    this.spawnRing(x, gy + 0.13, z, 0.25, 2.8, '#ffffff', 0.28, 1.0, false);

    // Cooling scorch mark at strike epicenter
    this.spawnScorch(x, gy + 0.06, z, 3.4, '#7dd3fc', '#1a1c1e', 4.2);

    // High-velocity streaking electric sparks
    this.emitGlowBurst({
      x,
      y: gy + 0.45,
      z,
      count: 48,
      colorStart: '#ffffff',
      colorEnd: '#38bdf8',
      speedMin: 4.5,
      speedMax: 11.5,
      upMin: 3.5,
      upMax: 10.5,
      gravity: 18,
      drag: 1.4,
      scaleMin: 0.65,
      scaleMax: 1.35,
      stretch: 4.2,
      lifeMin: 0.3,
      lifeMax: 0.78,
    });

    // Secondary golden-amber plasma embers
    this.emitGlowBurst({
      x,
      y: gy + 0.35,
      z,
      count: 18,
      colorStart: '#fef08a',
      colorEnd: '#fb923c',
      speedMin: 2.2,
      speedMax: 6.8,
      upMin: 2.5,
      upMax: 6.5,
      gravity: 11,
      drag: 1.1,
      scaleMin: 0.55,
      scaleMax: 1.0,
      stretch: 2.4,
      lifeMin: 0.45,
      lifeMax: 0.95,
    });

    // Buoyant dark ozone smoke & scorched earth clods
    this.emitSolidBurst({
      x,
      y: gy + 0.4,
      z,
      count: 16,
      colors: ['#3c3a39', '#524f4d', '#292726'],
      speedMin: 0.8,
      speedMax: 2.8,
      upMin: 1.8,
      upMax: 4.2,
      gravity: -1.8, // Rises upward as billowing smoke!
      drag: 1.2,
      startScale: 0.55,
      endScale: 1.65,
      lifeMin: 0.75,
      lifeMax: 1.35,
    });
  }

  /** Immediate ground target-lock beacon & rising heat embers the moment Meteor is clicked. */
  public triggerMeteorTarget(x: number, z: number) {
    const gy = groundHeightAt(x, z);
    // Pulsing warning target ring matching the meteor's 0.72s descent
    this.spawnRing(x, gy + 0.11, z, 3.8, 0.55, '#fb923c', 0.72, 0.92, true);
    this.spawnRing(x, gy + 0.13, z, 0.5, 4.2, '#ef4444', 0.45, 0.72, false);

    // Rising crimson-gold heat sparks at the click location
    this.emitGlowBurst({
      x,
      y: gy + 0.2,
      z,
      count: 20,
      colorStart: '#fde047',
      colorEnd: '#ef4444',
      speedMin: 0.8,
      speedMax: 2.6,
      upMin: 2.4,
      upMax: 5.6,
      gravity: -1.5,
      drag: 1.2,
      scaleMin: 0.55,
      scaleMax: 1.05,
      stretch: 2.2,
      swirl: 2.4,
      lifeMin: 0.45,
      lifeMax: 0.78,
    });
  }

  /** Cataclysmic meteor detonation: massive shockwave, magma fountain, volcanic ash plume, cooling crater. */
  public triggerMeteorImpact(x: number, z: number) {
    const gy = groundHeightAt(x, z);

    // Massive expanding shockwave + inner molten blast ring
    this.spawnRing(x, gy + 0.12, z, 0.6, 8.2, '#fb923c', 0.65, 1.0, false);
    this.spawnRing(x, gy + 0.16, z, 0.4, 5.2, '#fef08a', 0.42, 1.0, false);
    this.spawnRing(x, gy + 0.18, z, 0.8, 9.6, '#ef4444', 0.82, 0.62, false);

    // Molten crater scorch mark that cools to charcoal over 5.5s
    this.spawnScorch(x, gy + 0.06, z, 7.6, '#ff6b1a', '#1b1715', 5.5);

    // Incandescent molten spark & fire fountain
    this.emitGlowBurst({
      x,
      y: gy + 0.55,
      z,
      count: 72,
      colorStart: '#fef9c3',
      colorEnd: '#ea580c',
      speedMin: 4.5,
      speedMax: 13.5,
      upMin: 4.5,
      upMax: 13.5,
      gravity: 16,
      drag: 1.1,
      scaleMin: 0.75,
      scaleMax: 1.65,
      stretch: 3.8,
      lifeMin: 0.45,
      lifeMax: 1.15,
    });

    // High-altitude drifting embers
    this.emitGlowBurst({
      x,
      y: gy + 0.9,
      z,
      count: 26,
      colorStart: '#fb923c',
      colorEnd: '#dc2626',
      speedMin: 1.5,
      speedMax: 5.5,
      upMin: 3.0,
      upMax: 7.5,
      gravity: 2.2,
      drag: 1.6,
      scaleMin: 0.55,
      scaleMax: 1.05,
      stretch: 1.6,
      lifeMin: 0.95,
      lifeMax: 1.85,
    });

    // Heavy rock & earthen crater ejecta
    this.emitSolidBurst({
      x,
      y: gy + 0.5,
      z,
      count: 28,
      colors: ['#5c4c40', '#706861', '#3b332f', '#a85227'],
      speedMin: 4.0,
      speedMax: 10.5,
      upMin: 4.8,
      upMax: 10.2,
      gravity: 19,
      drag: 0.35,
      startScale: 1.05,
      endScale: 0.25,
      lifeMin: 0.65,
      lifeMax: 1.3,
    });

    // Billowing volcanic ash & smoke mushroom plume
    this.emitSolidBurst({
      x,
      y: gy + 0.75,
      z,
      count: 26,
      colors: ['#332e2c', '#453f3c', '#24201f'],
      speedMin: 1.2,
      speedMax: 4.8,
      upMin: 2.5,
      upMax: 6.2,
      gravity: -2.2,
      drag: 1.35,
      startScale: 0.85,
      endScale: 2.45,
      lifeMin: 1.05,
      lifeMax: 1.95,
    });
  }

  /** Fiery glowing trail emitted every frame behind an in-flight falling meteor. */
  public emitMeteorTrail(x: number, y: number, z: number) {
    this.emitGlowBurst({
      x,
      y,
      z,
      count: 3,
      colorStart: '#fef08a',
      colorEnd: '#ea580c',
      speedMin: 0.4,
      speedMax: 1.8,
      upMin: 0.2,
      upMax: 1.4,
      gravity: -0.8,
      drag: 1.8,
      scaleMin: 0.65,
      scaleMax: 1.25,
      stretch: 2.2,
      lifeMin: 0.24,
      lifeMax: 0.48,
    });
    if (Math.random() < 0.45) {
      this.emitSolidBurst({
        x,
        y,
        z,
        count: 1,
        colors: ['#3b3330', '#544945'],
        speedMin: 0.3,
        speedMax: 1.2,
        upMin: 0.2,
        upMax: 1.2,
        gravity: -1.4,
        drag: 1.4,
        startScale: 0.55,
        endScale: 1.4,
        lifeMin: 0.45,
        lifeMax: 0.85,
      });
    }
  }

  /** Splinter & dust burst when a structure is demolished by a God Tool. */
  public triggerStructureShatter(x: number, z: number) {
    const gy = groundHeightAt(x, z);
    this.spawnRing(x, gy + 0.1, z, 0.5, 4.2, '#f59e0b', 0.48, 0.7, false);
    this.emitSolidBurst({
      x,
      y: gy + 1.1,
      z,
      count: 26,
      colors: ['#9b6c43', '#7a5230', '#8d9296', '#b88a58'],
      speedMin: 3.2,
      speedMax: 8.2,
      upMin: 3.5,
      upMax: 8.5,
      gravity: 17,
      drag: 0.45,
      startScale: 0.95,
      endScale: 0.2,
      lifeMin: 0.55,
      lifeMax: 1.25,
    });
    this.emitGlowBurst({
      x,
      y: gy + 1.0,
      z,
      count: 16,
      colorStart: '#fde68a',
      colorEnd: '#f97316',
      speedMin: 2.5,
      speedMax: 6.5,
      upMin: 2.5,
      upMax: 6.5,
      gravity: 12,
      drag: 1.2,
      scaleMin: 0.55,
      scaleMax: 1.0,
      stretch: 2.5,
      lifeMin: 0.35,
      lifeMax: 0.7,
    });
  }

  /** Convenience router for immediate click-location feedback per GodTool. */
  public triggerToolClick(tool: GodTool, x: number, z: number) {
    if (tool === 'smite') {
      this.triggerSmite(x, z);
    } else if (tool === 'meteor') {
      this.triggerMeteorTarget(x, z);
    } else if (tool === 'tree') {
      this.triggerBlessing('pine', x, z);
    } else if (tool === 'berries') {
      this.triggerBlessing('berries', x, z);
    } else if (tool === 'rock') {
      this.triggerBlessing('rock', x, z);
    } else if (tool === 'crate') {
      this.triggerBlessing('crate', x, z);
    }
  }

  /** Warm visual sparks when AI residents chat, trade, gift, steal, celebrate, break away, form a family, argue, or vote. */
  public triggerSocialFx(
    x: number,
    z: number,
    kind:
      | 'chat'
      | 'trade'
      | 'partner'
      | 'child'
      | 'argue'
      | 'vote'
      | 'celebrate'
      | 'steal'
      | 'gift'
      | 'breakaway'
  ) {
    const gy = groundHeightAt(x, z);
    const palette =
      kind === 'trade'
        ? { ring: '#fbbf24', start: '#fef3c7', end: '#f59e0b', count: 22 }
        : kind === 'gift'
          ? { ring: '#34d399', start: '#d1fae5', end: '#10b981', count: 26 }
          : kind === 'celebrate'
            ? { ring: '#f59e0b', start: '#fef08a', end: '#fb7185', count: 32 }
            : kind === 'steal'
              ? { ring: '#e11d48', start: '#fda4af', end: '#9f1239', count: 22 }
              : kind === 'breakaway'
                ? { ring: '#fb923c', start: '#ffedd5', end: '#ea580c', count: 34 }
                : kind === 'partner' || kind === 'child'
                  ? { ring: '#fb7185', start: '#ffe4e6', end: '#f43f5e', count: 34 }
                  : kind === 'argue'
                    ? { ring: '#f87171', start: '#fecaca', end: '#dc2626', count: 20 }
                    : kind === 'vote'
                      ? { ring: '#facc15', start: '#fef9c3', end: '#eab308', count: 36 }
                      : { ring: '#67e8f9', start: '#cffafe', end: '#38bdf8', count: 14 };

    this.spawnRing(
      x,
      gy + 0.12,
      z,
      0.35,
      kind === 'partner' || kind === 'child' || kind === 'vote' || kind === 'celebrate' || kind === 'breakaway'
        ? 4.0
        : 2.3,
      palette.ring,
      0.65,
      0.88,
      kind === 'argue' || kind === 'steal'
    );
    this.emitGlowBurst({
      x,
      y: gy + 1.25,
      z,
      count: palette.count,
      colorStart: palette.start,
      colorEnd: palette.end,
      speedMin: 0.7,
      speedMax: 2.4,
      upMin: 1.8,
      upMax: 4.5,
      gravity: 1.4,
      drag: 1.7,
      scaleMin: 0.55,
      scaleMax: 1.1,
      stretch: 1.5,
      swirl: 2.8,
      lifeMin: 0.55,
      lifeMax: 1.15,
    });
  }

  /** Crisp crimson shield ripple when a God Tool is blocked by another player's Home Zone. */
  public triggerZoneDenied(x: number, z: number) {
    const gy = groundHeightAt(x, z);
    this.spawnRing(x, gy + 0.14, z, 0.4, 2.8, '#f87171', 0.45, 0.9, true);
    this.emitGlowBurst({
      x,
      y: gy + 0.6,
      z,
      count: 16,
      colorStart: '#fecaca',
      colorEnd: '#ef4444',
      speedMin: 1.4,
      speedMax: 3.4,
      upMin: 1.4,
      upMax: 3.6,
      gravity: 8,
      drag: 1.8,
      scaleMin: 0.5,
      scaleMax: 0.95,
      stretch: 1.8,
      lifeMin: 0.28,
      lifeMax: 0.55,
    });
  }

  // =========================================================================
  // LOW-LEVEL POOLED EMITTERS
  // =========================================================================

  private emitGlowBurst(cfg: {
    x: number;
    y: number;
    z: number;
    count: number;
    colorStart: string;
    colorEnd: string;
    speedMin: number;
    speedMax: number;
    upMin: number;
    upMax: number;
    gravity: number;
    drag: number;
    scaleMin: number;
    scaleMax: number;
    stretch: number;
    swirl?: number;
    lifeMin: number;
    lifeMax: number;
  }) {
    const len = this.glowParticles.length;
    for (let k = 0; k < cfg.count; k++) {
      const p = this.glowParticles[this.glowCursor];
      this.glowCursor = (this.glowCursor + 1) % len;

      const angle = Math.random() * Math.PI * 2;
      const spd = cfg.speedMin + Math.random() * (cfg.speedMax - cfg.speedMin);
      const jitterR = Math.random() * 0.35;

      p.active = true;
      p.originX = cfg.x;
      p.originZ = cfg.z;
      p.x = cfg.x + Math.cos(angle) * jitterR;
      p.y = cfg.y + Math.random() * 0.25;
      p.z = cfg.z + Math.sin(angle) * jitterR;
      p.vx = Math.cos(angle) * spd;
      p.vy = cfg.upMin + Math.random() * (cfg.upMax - cfg.upMin);
      p.vz = Math.sin(angle) * spd;
      p.gravity = cfg.gravity;
      p.drag = cfg.drag;
      p.baseScale = cfg.scaleMin + Math.random() * (cfg.scaleMax - cfg.scaleMin);
      p.stretch = cfg.stretch;
      p.swirl = cfg.swirl ?? 0;
      p.maxLife = cfg.lifeMin + Math.random() * (cfg.lifeMax - cfg.lifeMin);
      p.life = p.maxLife;
      p.colorStart.set(cfg.colorStart);
      p.colorEnd.set(cfg.colorEnd);
    }
  }

  private emitSolidBurst(cfg: {
    x: number;
    y: number;
    z: number;
    count: number;
    colors: string[];
    speedMin: number;
    speedMax: number;
    upMin: number;
    upMax: number;
    gravity: number;
    drag: number;
    startScale: number;
    endScale: number;
    lifeMin: number;
    lifeMax: number;
  }) {
    const len = this.solidParticles.length;
    for (let k = 0; k < cfg.count; k++) {
      const p = this.solidParticles[this.solidCursor];
      this.solidCursor = (this.solidCursor + 1) % len;

      const angle = Math.random() * Math.PI * 2;
      const spd = cfg.speedMin + Math.random() * (cfg.speedMax - cfg.speedMin);
      const scaleJitter = 0.75 + Math.random() * 0.55;

      p.active = true;
      p.x = cfg.x + (Math.random() - 0.5) * 0.6;
      p.y = cfg.y + Math.random() * 0.35;
      p.z = cfg.z + (Math.random() - 0.5) * 0.6;
      p.vx = Math.cos(angle) * spd;
      p.vy = cfg.upMin + Math.random() * (cfg.upMax - cfg.upMin);
      p.vz = Math.sin(angle) * spd;
      p.rotX = Math.random() * Math.PI * 2;
      p.rotY = Math.random() * Math.PI * 2;
      p.rotSpeedX = (Math.random() - 0.5) * 9;
      p.rotSpeedY = (Math.random() - 0.5) * 9;
      p.gravity = cfg.gravity;
      p.drag = cfg.drag;
      p.startScale = cfg.startScale * scaleJitter;
      p.endScale = cfg.endScale * scaleJitter;
      p.maxLife = cfg.lifeMin + Math.random() * (cfg.lifeMax - cfg.lifeMin);
      p.life = p.maxLife;
      p.color.set(cfg.colors[k % cfg.colors.length]);
    }
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    startRadius: number,
    endRadius: number,
    colorHex: string,
    duration: number,
    opacity: number,
    pulse: boolean
  ) {
    let slot = this.rings.find((r) => !r.active);
    if (!slot) {
      slot = this.rings.reduce((oldest, cur) => (cur.life < oldest.life ? cur : oldest), this.rings[0]);
    }
    slot.active = true;
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.startOpacity = opacity;
    slot.pulse = pulse;
    slot.maxLife = duration;
    slot.life = duration;
    slot.mat.color.set(colorHex);
    slot.mat.opacity = opacity;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.set(startRadius, 1, startRadius);
    slot.mesh.visible = true;
  }

  private spawnScorch(
    x: number,
    y: number,
    z: number,
    diameter: number,
    hotHex: string,
    coolHex: string,
    duration: number
  ) {
    let slot = this.scorches.find((s) => !s.active);
    if (!slot) {
      slot = this.scorches.reduce(
        (oldest, cur) => (cur.life < oldest.life ? cur : oldest),
        this.scorches[0]
      );
    }
    slot.active = true;
    slot.hotColor.set(hotHex);
    slot.coolColor.set(coolHex);
    slot.maxLife = duration;
    slot.life = duration;
    slot.mat.color.set(hotHex);
    slot.mat.opacity = 0.82;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.set(diameter, 1, diameter);
    slot.mesh.visible = true;
  }

  private spawnForkedLightning(x: number, groundY: number, z: number) {
    const lines: THREE.Line[] = [];
    const mainPts: THREE.Vector3[] = [];
    const segments = 12;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const jitter = (1 - t) * 1.45;
      mainPts.push(
        new THREE.Vector3(
          x + (Math.random() - 0.5) * jitter,
          groundY + (1 - t) * 28,
          z + (Math.random() - 0.5) * jitter
        )
      );
    }
    const mainGeo = new THREE.BufferGeometry().setFromPoints(mainPts);
    const mainMat = new THREE.LineBasicMaterial({
      color: '#f0f9ff',
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    const mainLine = new THREE.Line(mainGeo, mainMat);
    this.scene.add(mainLine);
    lines.push(mainLine);

    // 2–3 electric fork branches off the main bolt
    const branchCount = 2 + (Math.random() > 0.45 ? 1 : 0);
    for (let b = 0; b < branchCount; b++) {
      const startIdx = 2 + Math.floor(Math.random() * (segments - 5));
      const origin = mainPts[startIdx];
      const angle = Math.random() * Math.PI * 2;
      const branchPts: THREE.Vector3[] = [origin.clone()];
      let bx = origin.x;
      let by = origin.y;
      let bz = origin.z;
      for (let s = 1; s <= 4; s++) {
        bx += Math.cos(angle) * (0.65 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.6;
        by -= 1.6 + Math.random() * 1.8;
        bz += Math.sin(angle) * (0.65 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.6;
        branchPts.push(new THREE.Vector3(bx, Math.max(groundY + 0.2, by), bz));
      }
      const bGeo = new THREE.BufferGeometry().setFromPoints(branchPts);
      const bMat = new THREE.LineBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      });
      const bLine = new THREE.Line(bGeo, bMat);
      this.scene.add(bLine);
      lines.push(bLine);
    }

    this.bolts.push({ lines, life: 0.32, maxLife: 0.32 });
  }

  // =========================================================================
  // PER-FRAME UPDATE & CLEAN DISPOSAL
  // =========================================================================

  public update(dt: number) {
    // 1. Update additive glowing spark/mote/ember pool
    let glowDirty = false;
    for (let i = 0; i < this.glowParticles.length; i++) {
      const p = this.glowParticles[i];
      if (!p.active) continue;
      glowDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -80, 0);
        this.glowMesh.setMatrixAt(i, _mat4);
        continue;
      }

      const dragFactor = Math.max(0, 1 - p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy -= p.gravity * dt;

      if (p.swirl !== 0) {
        const dx = p.x - p.originX;
        const dz = p.z - p.originZ;
        const r = Math.hypot(dx, dz) + 0.08;
        p.vx += (-dz / r) * p.swirl * dt;
        p.vz += (dx / r) * p.swirl * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const gy = groundHeightAt(p.x, p.z);
      if (p.y < gy + 0.06 && p.vy < 0) {
        p.y = gy + 0.06;
        p.vy *= -0.35;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      const t = p.life / p.maxLife; // 1 -> 0
      const progress = 1 - t;
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      const s = p.baseScale * Math.pow(t, 0.55);
      const streak = Math.min(p.stretch, 1 + speed * 0.22 * (p.stretch - 1));

      _pos.set(p.x, p.y, p.z);
      if (speed > 0.25 && p.stretch > 1.1) {
        _vel.set(p.vx / speed, p.vy / speed, p.vz / speed);
        _quat.setFromUnitVectors(_up, _vel);
      } else {
        _quat.identity();
      }
      _scale.set(s * 0.72, s * streak, s * 0.72);
      _mat4.compose(_pos, _quat, _scale);
      this.glowMesh.setMatrixAt(i, _mat4);

      _color.copy(p.colorStart).lerp(p.colorEnd, progress).multiplyScalar(Math.min(1, t * 1.45));
      this.glowMesh.setColorAt(i, _color);
    }
    if (glowDirty) {
      this.glowMesh.instanceMatrix.needsUpdate = true;
      if (this.glowMesh.instanceColor) this.glowMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update volumetric smoke / ash / debris / leaf pool
    let solidDirty = false;
    for (let i = 0; i < this.solidParticles.length; i++) {
      const p = this.solidParticles[i];
      if (!p.active) continue;
      solidDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -80, 0);
        this.solidMesh.setMatrixAt(i, _mat4);
        continue;
      }

      const dragFactor = Math.max(0, 1 - p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy -= p.gravity * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rotX += p.rotSpeedX * dt;
      p.rotY += p.rotSpeedY * dt;

      if (p.gravity > 0) {
        const gy = groundHeightAt(p.x, p.z);
        if (p.y < gy + 0.08 && p.vy < 0) {
          p.y = gy + 0.08;
          p.vy *= -0.28;
          p.vx *= 0.55;
          p.vz *= 0.55;
        }
      }

      const t = p.life / p.maxLife; // 1 -> 0
      const progress = 1 - t;
      // For rising smoke (endScale > startScale), expand first then shrink away smoothly near end
      let s: number;
      if (p.endScale > p.startScale) {
        const envelope = t < 0.28 ? t / 0.28 : 1;
        s = (p.startScale + (p.endScale - p.startScale) * Math.sqrt(progress)) * envelope;
      } else {
        s = p.startScale + (p.endScale - p.startScale) * progress;
      }

      _pos.set(p.x, p.y, p.z);
      _euler.set(p.rotX, p.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      this.solidMesh.setMatrixAt(i, _mat4);
      this.solidMesh.setColorAt(i, p.color);
    }
    if (solidDirty) {
      this.solidMesh.instanceMatrix.needsUpdate = true;
      if (this.solidMesh.instanceColor) this.solidMesh.instanceColor.needsUpdate = true;
    }

    // 3. Update expanding shockwave & target-lock rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      const radius = r.startRadius + (r.endRadius - r.startRadius) * eased;
      r.mesh.scale.set(radius, 1, radius);
      if (r.pulse) {
        const flicker = 0.65 + 0.35 * Math.sin(progress * Math.PI * 10);
        r.mat.opacity = r.startOpacity * flicker;
      } else {
        r.mat.opacity = r.startOpacity * Math.pow(1 - progress, 1.4);
      }
    }

    // 4. Update cooling ground scorch marks
    for (let i = 0; i < this.scorches.length; i++) {
      const s = this.scorches[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      const coolT = Math.min(1, progress * 3.2);
      s.mat.color.copy(s.hotColor).lerp(s.coolColor, coolT);
      s.mat.opacity = progress < 0.65 ? 0.78 : 0.78 * (1 - (progress - 0.65) / 0.35);
    }

    // 5. Update forked lightning bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const alpha = Math.max(0, b.life / b.maxLife);
      for (const line of b.lines) {
        (line.material as THREE.LineBasicMaterial).opacity = alpha;
      }
      if (b.life <= 0) {
        for (const line of b.lines) {
          this.scene.remove(line);
          line.geometry.dispose();
          (line.material as THREE.Material).dispose();
        }
        this.bolts.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.scene.remove(this.glowMesh);
    this.glowMesh.geometry.dispose();
    (this.glowMesh.material as THREE.Material).dispose();

    this.scene.remove(this.solidMesh);
    this.solidMesh.geometry.dispose();
    (this.solidMesh.material as THREE.Material).dispose();

    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }
    this.ringGeo.dispose();

    for (const s of this.scorches) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    this.scorchGeo.dispose();
    this.scorchTex.dispose();

    for (const b of this.bolts) {
      for (const line of b.lines) {
        this.scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
    }
    this.bolts.length = 0;
  }
}
