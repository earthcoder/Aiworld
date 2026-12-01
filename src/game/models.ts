import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type {
  ResourceKind,
  SeasonType,
  SettlerAppearance,
  StructureKind,
  TraitId,
  WildlifeKind,
} from './types';

export interface SharedMaterialLibrary {
  bark: THREE.MeshStandardMaterial;
  pineLeaf: THREE.MeshStandardMaterial;
  oakLeaf: THREE.MeshStandardMaterial;
  bushLeaf: THREE.MeshStandardMaterial;
  berry: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  shingle: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  cropLeaf: THREE.MeshStandardMaterial;
  cropGold: THREE.MeshStandardMaterial;
  clothBlue: THREE.MeshStandardMaterial;
  clothCream: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  updateAtmosphere: (
    nightFactor: number,
    snowCover: number,
    iceCover?: number,
    season?: SeasonType
  ) => void;
  dispose: () => void;
}

export function createMaterialLibrary(textures: ProceduralTextureSet): SharedMaterialLibrary {
  const bark = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: new THREE.Color('#7a593f'),
    flatShading: true,
    roughness: 0.94,
    metalness: 0.0,
  });

  const pineBase = new THREE.Color('#2d5d3d');
  const pineAutumn = new THREE.Color('#315437');
  const pineSnow = new THREE.Color('#c2d6df');
  const pineLeaf = new THREE.MeshStandardMaterial({
    color: pineBase.clone(),
    flatShading: true,
    roughness: 0.85,
    metalness: 0.0,
  });

  const oakBase = new THREE.Color('#538a42');
  const oakSpring = new THREE.Color('#66a34c');
  const oakAutumn = new THREE.Color('#c96e32');
  const oakSnow = new THREE.Color('#cddde2');
  const oakLeaf = new THREE.MeshStandardMaterial({
    color: oakBase.clone(),
    flatShading: true,
    roughness: 0.82,
    metalness: 0.0,
  });

  const bushBase = new THREE.Color('#42783a');
  const bushSpring = new THREE.Color('#569146');
  const bushAutumn = new THREE.Color('#a67536');
  const bushSnow = new THREE.Color('#c0d4da');
  const bushLeaf = new THREE.MeshStandardMaterial({
    color: bushBase.clone(),
    flatShading: true,
    roughness: 0.84,
    metalness: 0.0,
  });

  const berry = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d1354a'),
    flatShading: true,
    roughness: 0.28,
    metalness: 0.05,
  });

  const stone = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: new THREE.Color('#a3a9ad'),
    flatShading: true,
    roughness: 0.88,
    metalness: 0.06,
  });

  const stoneDark = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: new THREE.Color('#686f76'),
    flatShading: true,
    roughness: 0.92,
    metalness: 0.08,
  });

  const moss = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5f8545'),
    flatShading: true,
    roughness: 0.95,
    metalness: 0.0,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    color: new THREE.Color('#bf8f5e'),
    flatShading: true,
    roughness: 0.74,
    metalness: 0.04,
  });

  const woodDark = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    color: new THREE.Color('#704d31'),
    flatShading: true,
    roughness: 0.82,
    metalness: 0.04,
  });

  const shingleBase = new THREE.Color('#99563d');
  const shingleSnow = new THREE.Color('#dfe8f0');
  const shingle = new THREE.MeshStandardMaterial({
    map: textures.shingle,
    color: shingleBase.clone(),
    flatShading: true,
    roughness: 0.86,
    metalness: 0.05,
  });

  const slateBase = new THREE.Color('#4c5e6e');
  const slateSnow = new THREE.Color('#d8e4ed');
  const slateRoof = new THREE.MeshStandardMaterial({
    map: textures.shingle,
    color: slateBase.clone(),
    flatShading: true,
    roughness: 0.64,
    metalness: 0.16,
  });

  const plaster = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2dac9'),
    flatShading: true,
    roughness: 0.9,
    metalness: 0.0,
  });

  const thatchBase = new THREE.Color('#c4a866');
  const thatchSnow = new THREE.Color('#e0e8ef');
  const thatch = new THREE.MeshStandardMaterial({
    color: thatchBase.clone(),
    flatShading: true,
    roughness: 0.96,
    metalness: 0.0,
  });

  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#929ea9'),
    flatShading: true,
    roughness: 0.28,
    metalness: 0.86,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8a84f'),
    flatShading: true,
    roughness: 0.25,
    metalness: 0.88,
  });

  const windowGlass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a7b8c'),
    emissive: new THREE.Color('#ffaa44'),
    emissiveIntensity: 0.08,
    roughness: 0.18,
    metalness: 0.2,
  });

  const flameOuter = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ff7b1c'),
    emissive: new THREE.Color('#ff6a00'),
    emissiveIntensity: 1.8,
    roughness: 0.3,
    metalness: 0.0,
  });

  const flameInner = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe57f'),
    emissive: new THREE.Color('#ffd042'),
    emissiveIntensity: 2.3,
    roughness: 0.2,
    metalness: 0.0,
  });

  const soil = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#543d2b'),
    roughness: 0.96,
    metalness: 0.0,
  });

  const cropLeaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#579642'),
    roughness: 0.78,
    metalness: 0.0,
  });

  const cropGold = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8b34c'),
    roughness: 0.68,
    metalness: 0.04,
  });

  const clothBlue = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#39637a'),
    roughness: 0.85,
    metalness: 0.02,
  });

  const clothCream = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e5decb'),
    roughness: 0.88,
    metalness: 0.0,
  });

  const skin = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2b895'),
    roughness: 0.64,
    metalness: 0.0,
  });

  const leather = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#593b25'),
    roughness: 0.6,
    metalness: 0.06,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const allMats: THREE.Material[] = [
    bark, pineLeaf, oakLeaf, bushLeaf, berry, stone, stoneDark, moss,
    wood, woodDark, shingle, slateRoof, plaster, thatch, metal, brass,
    windowGlass, flameOuter, flameInner, soil, cropLeaf, cropGold,
    clothBlue, clothCream, skin, leather, contactShadow,
  ];

  const iceGlaze = new THREE.Color('#b6d6e6');

  const updateAtmosphere = (
    nightFactor: number,
    snowCover: number,
    iceCover = 0,
    season: SeasonType = 'spring'
  ) => {
    windowGlass.emissiveIntensity = THREE.MathUtils.lerp(0.06, 1.9, nightFactor);
    const winterBoost = season === 'winter' ? 0.28 : 0;
    const frostT = Math.min(1, Math.max(snowCover + winterBoost, iceCover * 0.52));

    const pineTarget = season === 'autumn' ? pineAutumn : pineBase;
    const oakTarget =
      season === 'autumn' ? oakAutumn : season === 'spring' ? oakSpring : oakBase;
    const bushTarget =
      season === 'autumn' ? bushAutumn : season === 'spring' ? bushSpring : bushBase;

    pineLeaf.color.copy(pineTarget).lerp(iceCover > snowCover ? iceGlaze : pineSnow, frostT * 0.55);
    oakLeaf.color.copy(oakTarget).lerp(iceCover > snowCover ? iceGlaze : oakSnow, frostT * 0.52);
    bushLeaf.color.copy(bushTarget).lerp(iceCover > snowCover ? iceGlaze : bushSnow, frostT * 0.54);
    shingle.color.copy(shingleBase).lerp(iceCover > snowCover ? iceGlaze : shingleSnow, frostT * 0.72);
    slateRoof.color.copy(slateBase).lerp(iceCover > snowCover ? iceGlaze : slateSnow, frostT * 0.72);
    thatch.color.copy(thatchBase).lerp(iceCover > snowCover ? iceGlaze : thatchSnow, frostT * 0.68);
    shingle.roughness = THREE.MathUtils.lerp(0.86, 0.34, iceCover);
    slateRoof.roughness = THREE.MathUtils.lerp(0.62, 0.24, iceCover);
  };

  return {
    bark, pineLeaf, oakLeaf, bushLeaf, berry, stone, stoneDark, moss,
    wood, woodDark, shingle, slateRoof, plaster, thatch, metal, brass,
    windowGlass, flameOuter, flameInner, soil, cropLeaf, cropGold,
    clothBlue, clothCream, skin, leather, contactShadow,
    updateAtmosphere,
    dispose: () => {
      allMats.forEach((m) => m.dispose());
    },
  };
}

function addContactShadow(group: THREE.Group, radius: number, mat: THREE.MeshBasicMaterial) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  group.add(mesh);
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.renderOrder === 1) return; // contact shadow
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
}

// ============================================================================
// RESOURCE COMPOSITE 3D MODELS (3–12 PARTS EACH, BOTTOM-CENTER PIVOT)
// ============================================================================

export function buildResourceMesh(kind: ResourceKind, mats: SharedMaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'pine') {
    addContactShadow(g, 1.65, mats.contactShadow);
    // Root flare
    const roots = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.45, 7), mats.bark);
    roots.position.y = 0.22;
    g.add(roots);
    // Main trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 2.3, 7), mats.bark);
    trunk.position.y = 1.45;
    g.add(trunk);
    // 4 tiered conical pine boughs
    const tiers = [
      { y: 1.9, r: 1.42, h: 1.65 },
      { y: 2.85, r: 1.15, h: 1.5 },
      { y: 3.7, r: 0.85, h: 1.32 },
      { y: 4.45, r: 0.5, h: 1.05 },
    ];
    tiers.forEach((t, idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), mats.pineLeaf);
      cone.position.y = t.y;
      cone.rotation.y = idx * 0.55;
      g.add(cone);
    });
  } else if (kind === 'oak') {
    addContactShadow(g, 1.85, mats.contactShadow);
    const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 0.5, 7), mats.bark);
    flare.position.y = 0.25;
    g.add(flare);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.1, 7), mats.bark);
    trunk.position.y = 1.4;
    g.add(trunk);
    // Angled limbs
    const limb1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.1, 6), mats.bark);
    limb1.position.set(0.36, 2.25, 0.12);
    limb1.rotation.z = -0.65;
    g.add(limb1);
    const limb2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.0, 6), mats.bark);
    limb2.position.set(-0.34, 2.15, -0.18);
    limb2.rotation.z = 0.62;
    g.add(limb2);
    // Multi-lobe canopy
    const lobes = [
      { x: 0, y: 3.25, z: 0, r: 1.28 },
      { x: 0.78, y: 2.9, z: 0.3, r: 0.86 },
      { x: -0.74, y: 2.85, z: -0.25, r: 0.88 },
      { x: 0.12, y: 2.95, z: -0.75, r: 0.82 },
      { x: -0.15, y: 3.85, z: 0.2, r: 0.76 },
    ];
    lobes.forEach((l) => {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(l.r, 1), mats.oakLeaf);
      crown.position.set(l.x, l.y, l.z);
      crown.scale.y = 0.82;
      g.add(crown);
    });
  } else if (kind === 'berries') {
    addContactShadow(g, 1.0, mats.contactShadow);
    // Woody base stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.35, 6), mats.bark);
    stem.position.y = 0.17;
    g.add(stem);
    // 4 foliage lobes
    const foliagePos = [
      [0, 0.62, 0, 0.62],
      [0.42, 0.5, 0.22, 0.44],
      [-0.38, 0.48, 0.24, 0.42],
      [0.05, 0.52, -0.38, 0.46],
    ];
    foliagePos.forEach(([x, y, z, r]) => {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mats.bushLeaf);
      bush.position.set(x, y, z);
      bush.scale.y = 0.86;
      g.add(bush);
    });
    // Berry cluster group (can hide/show when harvested)
    const berryGroup = new THREE.Group();
    berryGroup.name = 'berries_fruit';
    const bGeo = new THREE.SphereGeometry(0.085, 7, 6);
    const bCoords = [
      [0.48, 0.76, 0.26],
      [-0.42, 0.72, 0.3],
      [0.16, 0.98, 0.35],
      [-0.22, 0.94, -0.26],
      [0.35, 0.62, -0.38],
      [-0.5, 0.58, -0.15],
      [0.02, 1.06, -0.05],
      [0.58, 0.52, -0.04],
    ];
    bCoords.forEach(([x, y, z]) => {
      const bm = new THREE.Mesh(bGeo, mats.berry);
      bm.position.set(x, y, z);
      berryGroup.add(bm);
    });
    g.add(berryGroup);
  } else if (kind === 'rock') {
    addContactShadow(g, 1.35, mats.contactShadow);
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.stone);
    main.position.set(0, 0.56, 0);
    main.scale.set(1.15, 0.84, 1.0);
    main.rotation.set(0.2, 0.5, 0.15);
    g.add(main);
    const side1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), mats.stoneDark);
    side1.position.set(0.68, 0.34, 0.32);
    side1.scale.set(1.0, 0.78, 0.9);
    g.add(side1);
    const side2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), mats.stone);
    side2.position.set(-0.62, 0.26, -0.28);
    g.add(side2);
    // Moss cap accent
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), mats.moss);
    cap.position.set(-0.08, 1.06, 0.08);
    cap.scale.set(1.25, 0.36, 1.1);
    g.add(cap);
    // Mineral glint accent
    const ore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mats.brass);
    ore.position.set(0.48, 0.76, -0.32);
    ore.rotation.set(0.4, 0.7, 0.2);
    g.add(ore);
  } else if (kind === 'crate') {
    addContactShadow(g, 0.85, mats.contactShadow);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.95), mats.wood);
    body.position.y = 0.42;
    g.add(body);
    // Timber frame slats
    const trimGeo = new THREE.BoxGeometry(1.02, 0.11, 1.02);
    const topTrim = new THREE.Mesh(trimGeo, mats.woodDark);
    topTrim.position.y = 0.78;
    g.add(topTrim);
    const botTrim = new THREE.Mesh(trimGeo, mats.woodDark);
    botTrim.position.y = 0.08;
    g.add(botTrim);
    // Brass corner clasps + glowing blessing ribbon
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.16, 0.14), mats.brass);
    band.position.y = 0.43;
    g.add(band);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.04), mats.brass);
    band2.position.y = 0.43;
    g.add(band2);
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), mats.flameInner);
    clasp.position.y = 0.92;
    g.add(clasp);
  }

  enableShadows(g);
  return g;
}

// ============================================================================
// STRUCTURE COMPOSITE 3D MODELS (6–12 PARTS EACH, BOTTOM-CENTER PIVOT)
// ============================================================================

export function buildStructureMesh(kind: StructureKind, mats: SharedMaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'campfire') {
    addContactShadow(g, 1.25, mats.contactShadow);
    // Ring of 8 river stones
    const stoneGeo = new THREE.DodecahedronGeometry(0.22, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(stoneGeo, i % 2 === 0 ? mats.stone : mats.stoneDark);
      st.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78);
      st.scale.set(1.15, 0.72, 0.95);
      st.rotation.y = a;
      g.add(st);
    }
    // Ash bed
    const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.7, 0.08, 12), mats.stoneDark);
    ash.position.y = 0.05;
    g.add(ash);
    // Crossed charred logs
    const logGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, mats.woodDark);
      log.position.y = 0.2;
      log.rotation.z = Math.PI / 2 - 0.18;
      log.rotation.y = (i * Math.PI) / 3;
      g.add(log);
    }
    // Multi-layered flame group (animated in engine)
    const flameGroup = new THREE.Group();
    flameGroup.name = 'flame_group';
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 6), mats.flameOuter);
    outer.position.y = 0.56;
    flameGroup.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 6), mats.flameInner);
    inner.position.y = 0.44;
    flameGroup.add(inner);
    g.add(flameGroup);
  } else if (kind === 'leanto') {
    addContactShadow(g, 2.0, mats.contactShadow);
    // Ground bedding mat
    const matBed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.4), mats.thatch);
    matBed.position.set(0, 0.08, 0.15);
    g.add(matBed);
    // 4 support posts
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.9, 6);
    const postCoords: [number, number, number][] = [
      [-1.1, 0.95, 0.75],
      [1.1, 0.95, 0.75],
      [-1.1, 0.42, -0.85],
      [1.1, 0.42, -0.85],
    ];
    postCoords.forEach(([x, y, z], idx) => {
      const p = new THREE.Mesh(postGeo, mats.bark);
      p.position.set(x, y, z);
      if (idx >= 2) p.scale.y = 0.45;
      g.add(p);
    });
    // Cross ridge beam
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.55, 6), mats.woodDark);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 1.82, 0.72);
    g.add(ridge);
    // Slanted thatched & bark roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 2.3), mats.thatch);
    roof.position.set(0, 1.24, -0.05);
    roof.rotation.x = -0.58;
    g.add(roof);
    // Small stacked log windbreak
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 0.22), mats.wood);
    backWall.position.set(0, 0.3, -0.88);
    g.add(backWall);
  } else if (kind === 'garden') {
    addContactShadow(g, 2.1, mats.contactShadow);
    // Timber raised border
    const borderW = new THREE.BoxGeometry(3.2, 0.26, 0.18);
    const b1 = new THREE.Mesh(borderW, mats.woodDark);
    b1.position.set(0, 0.13, 1.2);
    g.add(b1);
    const b2 = new THREE.Mesh(borderW, mats.woodDark);
    b2.position.set(0, 0.13, -1.2);
    g.add(b2);
    const borderD = new THREE.BoxGeometry(0.18, 0.26, 2.56);
    const b3 = new THREE.Mesh(borderD, mats.woodDark);
    b3.position.set(1.52, 0.13, 0);
    g.add(b3);
    const b4 = new THREE.Mesh(borderD, mats.woodDark);
    b4.position.set(-1.52, 0.13, 0);
    g.add(b4);
    // Tilled soil bed
    const soilBed = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.16, 2.26), mats.soil);
    soilBed.position.y = 0.09;
    g.add(soilBed);
    // Crop rows group (scales dynamically with cropGrowth)
    const cropsGroup = new THREE.Group();
    cropsGroup.name = 'crops_group';
    const sproutGeo = new THREE.ConeGeometry(0.2, 0.52, 5);
    const berryGeo = new THREE.SphereGeometry(0.08, 6, 5);
    for (let r = -1; r <= 1; r++) {
      for (let c = -2; c <= 2; c++) {
        const plant = new THREE.Mesh(sproutGeo, (r + c) % 2 === 0 ? mats.cropLeaf : mats.cropGold);
        plant.position.set(c * 0.56, 0.36, r * 0.68);
        cropsGroup.add(plant);
        if ((r + c) % 2 === 0) {
          const fruit = new THREE.Mesh(berryGeo, mats.berry);
          fruit.position.set(c * 0.56 + 0.08, 0.44, r * 0.68 + 0.08);
          cropsGroup.add(fruit);
        }
      }
    }
    g.add(cropsGroup);
  } else if (kind === 'cabin') {
    addContactShadow(g, 2.85, mats.contactShadow);
    // Stone foundation plinth
    const found = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.38, 2.95), mats.stone);
    found.position.y = 0.19;
    g.add(found);
    // Main timber cabin walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.95, 2.7), mats.wood);
    body.position.y = 1.35;
    g.add(body);
    // 4 Corner heavy timber posts
    const cornerGeo = new THREE.BoxGeometry(0.24, 2.02, 0.24);
    [
      [-1.58, -1.32],
      [1.58, -1.32],
      [-1.58, 1.32],
      [1.58, 1.32],
    ].forEach(([cx, cz]) => {
      const post = new THREE.Mesh(cornerGeo, mats.woodDark);
      post.position.set(cx, 1.36, cz);
      g.add(post);
    });
    // Gable pitched roof (2 angled slabs + gable triangles)
    const roofSlabGeo = new THREE.BoxGeometry(3.75, 0.18, 2.05);
    const roofL = new THREE.Mesh(roofSlabGeo, mats.shingle);
    roofL.position.set(0, 2.86, -0.78);
    roofL.rotation.x = -0.62;
    g.add(roofL);
    const roofR = new THREE.Mesh(roofSlabGeo, mats.shingle);
    roofR.position.set(0, 2.86, 0.78);
    roofR.rotation.x = 0.62;
    g.add(roofR);
    // Roof ridge beam
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 0.22), mats.woodDark);
    ridge.position.set(0, 3.44, 0);
    g.add(ridge);
    // Gable infill triangles
    const gableGeo = new THREE.ConeGeometry(1.9, 1.15, 4);
    gableGeo.rotateY(Math.PI / 4);
    const gable = new THREE.Mesh(gableGeo, mats.wood);
    gable.position.set(0, 2.86, 0);
    gable.scale.set(1.18, 1.0, 0.96);
    g.add(gable);
    // Door + steps
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.32, 0.12), mats.woodDark);
    door.position.set(0, 1.04, 1.36);
    g.add(door);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.52), mats.stoneDark);
    step.position.set(0, 0.09, 1.62);
    g.add(step);
    // Glowing windows (front & sides)
    const winGeo = new THREE.BoxGeometry(0.56, 0.56, 0.12);
    const w1 = new THREE.Mesh(winGeo, mats.windowGlass);
    w1.position.set(-0.98, 1.48, 1.36);
    g.add(w1);
    const w2 = new THREE.Mesh(winGeo, mats.windowGlass);
    w2.position.set(0.98, 1.48, 1.36);
    g.add(w2);
    const wSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.58), mats.windowGlass);
    wSide.position.set(1.62, 1.48, 0);
    g.add(wSide);
    // Stone chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.65, 0.54), mats.stoneDark);
    chimney.position.set(-1.1, 3.25, -0.55);
    g.add(chimney);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), mats.stone);
    cap.position.set(-1.1, 4.1, -0.55);
    g.add(cap);
  } else if (kind === 'shed') {
    addContactShadow(g, 2.0, mats.contactShadow);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 1.95), mats.stoneDark);
    base.position.y = 0.11;
    g.add(base);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.55, 1.75), mats.wood);
    walls.position.y = 0.99;
    g.add(walls);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.16, 2.15), mats.shingle);
    roof.position.set(0, 1.92, 0);
    roof.rotation.x = 0.22;
    g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.1), mats.woodDark);
    door.position.set(0, 0.84, 0.88);
    g.add(door);
    // Stacked timber logs beside shed
    const logGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.1, 6);
    logGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, mats.bark);
      log.position.set(1.32, 0.14 + (i === 2 ? 0.18 : 0), i === 2 ? 0 : (i - 0.5) * 0.24);
      g.add(log);
    }
  } else if (kind === 'well') {
    addContactShadow(g, 1.45, mats.contactShadow);
    // Circular stone well base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.82, 10), mats.stone);
    base.position.y = 0.41;
    g.add(base);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.16, 10), mats.stoneDark);
    rim.position.y = 0.84;
    g.add(rim);
    // Dark water interior
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 0.08, 10),
      mats.windowGlass
    );
    water.position.y = 0.65;
    g.add(water);
    // 2 vertical roof posts
    const pGeo = new THREE.BoxGeometry(0.14, 1.45, 0.14);
    const p1 = new THREE.Mesh(pGeo, mats.woodDark);
    p1.position.set(-0.82, 1.45, 0);
    g.add(p1);
    const p2 = new THREE.Mesh(pGeo, mats.woodDark);
    p2.position.set(0.82, 1.45, 0);
    g.add(p2);
    // Windlass axle + metal crank
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.75, 6), mats.wood);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 1.5, 0);
    g.add(axle);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.08), mats.metal);
    crank.position.set(0.95, 1.56, 0);
    g.add(crank);
    // Small pitched roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.85, 4), mats.shingle);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.48;
    g.add(roof);
  } else if (kind === 'lantern') {
    addContactShadow(g, 0.65, mats.contactShadow);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.35, 6), mats.stoneDark);
    plinth.position.y = 0.18;
    g.add(plinth);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.6, 6), mats.woodDark);
    pole.position.y = 1.5;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.1), mats.woodDark);
    arm.position.set(0.26, 2.7, 0);
    g.add(arm);
    // Brass lantern housing + glowing glass
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6), mats.brass);
    cap.position.set(0.5, 2.52, 0);
    g.add(cap);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.32, 6), mats.windowGlass);
    lamp.position.set(0.5, 2.3, 0);
    g.add(lamp);
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.08, 6), mats.metal);
    bot.position.set(0.5, 2.12, 0);
    g.add(bot);
  } else if (kind === 'cottage') {
    addContactShadow(g, 3.1, mats.contactShadow);
    // Stone lower floor
    const lower = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.35, 3.1), mats.stone);
    lower.position.y = 0.68;
    g.add(lower);
    // Half-timbered plaster upper story
    const upper = new THREE.Mesh(new THREE.BoxGeometry(3.96, 1.45, 3.24), mats.plaster);
    upper.position.y = 2.05;
    g.add(upper);
    // Timber cross beams
    const beamH = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.16, 3.34), mats.woodDark);
    beamH.position.y = 1.38;
    g.add(beamH);
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.16, 3.34), mats.woodDark);
    beamTop.position.y = 2.75;
    g.add(beamTop);
    // Steep slate roof
    const rSlab = new THREE.BoxGeometry(4.35, 0.2, 2.45);
    const r1 = new THREE.Mesh(rSlab, mats.slateRoof);
    r1.position.set(0, 3.55, -0.88);
    r1.rotation.x = -0.68;
    g.add(r1);
    const r2 = new THREE.Mesh(rSlab, mats.slateRoof);
    r2.position.set(0, 3.55, 0.88);
    r2.rotation.x = 0.68;
    g.add(r2);
    const gable = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.45, 4), mats.plaster);
    gable.rotation.y = Math.PI / 4;
    gable.position.set(0, 3.45, 0);
    gable.scale.set(1.22, 1.0, 0.98);
    g.add(gable);
    // Arched door + glowing windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.16), mats.woodDark);
    door.position.set(0, 0.68, 1.56);
    g.add(door);
    const winGeo = new THREE.BoxGeometry(0.62, 0.64, 0.14);
    [-1.12, 1.12].forEach((wx) => {
      const w = new THREE.Mesh(winGeo, mats.windowGlass);
      w.position.set(wx, 2.05, 1.62);
      g.add(w);
    });
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.1, 0.64), mats.stoneDark);
    chimney.position.set(1.35, 3.85, -0.6);
    g.add(chimney);
  } else if (kind === 'windmill') {
    addContactShadow(g, 2.6, mats.contactShadow);
    // Stone octagonal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.75, 1.8, 8), mats.stone);
    base.position.y = 0.9;
    g.add(base);
    // Tapered timber tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.4, 2.85, 8), mats.wood);
    tower.position.y = 3.2;
    g.add(tower);
    // Conical slate cap
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.32, 1.35, 8), mats.slateRoof);
    cap.position.y = 5.25;
    g.add(cap);
    // Door + upper window
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.2, 0.25), mats.woodDark);
    door.position.set(0, 0.6, 1.55);
    g.add(door);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.2), mats.windowGlass);
    win.position.set(0, 3.1, 1.25);
    g.add(win);
    // Rotating sails hub
    const sailsHub = new THREE.Group();
    sailsHub.name = 'windmill_sails';
    sailsHub.position.set(0, 4.35, 1.26);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8), mats.metal);
    hub.rotation.x = Math.PI / 2;
    sailsHub.add(hub);
    for (let i = 0; i < 4; i++) {
      const armGroup = new THREE.Group();
      armGroup.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.65, 0.1), mats.woodDark);
      spar.position.y = 1.32;
      armGroup.add(spar);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.05, 0.04), mats.clothCream);
      cloth.position.set(0.36, 1.55, 0.03);
      armGroup.add(cloth);
      sailsHub.add(armGroup);
    }
    g.add(sailsHub);
  } else if (kind === 'watchtower') {
    addContactShadow(g, 2.2, mats.contactShadow);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.3, 2.3), mats.stone);
    base.position.y = 0.65;
    g.add(base);
    // 4 tall timber pillars
    const pGeo = new THREE.BoxGeometry(0.24, 3.5, 0.24);
    [
      [-0.88, -0.88],
      [0.88, -0.88],
      [-0.88, 0.88],
      [0.88, 0.88],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pGeo, mats.woodDark);
      p.position.set(px, 3.0, pz);
      g.add(p);
    });
    // Platform deck + railing
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.24, 2.65), mats.wood);
    deck.position.y = 3.85;
    g.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.65, 2.7), mats.woodDark);
    rail.position.y = 4.25;
    g.add(rail);
    const innerCut = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 2.2), mats.windowGlass);
    innerCut.position.y = 4.7;
    g.add(innerCut);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.35, 4), mats.slateRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.75;
    g.add(roof);
  } else if (kind === 'grandhall') {
    addContactShadow(g, 3.9, mats.contactShadow);
    // Stepped stone foundation
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 3.9), mats.stoneDark);
    plinth.position.y = 0.27;
    g.add(plinth);
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 3.5), mats.plaster);
    body.position.y = 1.72;
    g.add(body);
    // Decorative stone corner buttresses
    const bGeo = new THREE.BoxGeometry(0.44, 2.5, 0.44);
    [
      [-2.35, -1.7],
      [2.35, -1.7],
      [-2.35, 1.7],
      [2.35, 1.7],
    ].forEach(([bx, bz]) => {
      const b = new THREE.Mesh(bGeo, mats.stone);
      b.position.set(bx, 1.75, bz);
      g.add(b);
    });
    // Sweeping grand pitched roof
    const slab = new THREE.BoxGeometry(5.55, 0.24, 2.85);
    const rL = new THREE.Mesh(slab, mats.slateRoof);
    rL.position.set(0, 3.72, -1.0);
    rL.rotation.x = -0.66;
    g.add(rL);
    const rR = new THREE.Mesh(slab, mats.slateRoof);
    rR.position.set(0, 3.72, 1.0);
    rR.rotation.x = 0.66;
    g.add(rR);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.26, 0.28), mats.brass);
    crest.position.set(0, 4.58, 0);
    g.add(crest);
    // Double doors + tall stained/glowing windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.65, 0.16), mats.woodDark);
    door.position.set(0, 1.32, 1.76);
    g.add(door);
    const winGeo = new THREE.BoxGeometry(0.68, 1.05, 0.14);
    [-1.48, 1.48].forEach((wx) => {
      const w = new THREE.Mesh(winGeo, mats.windowGlass);
      w.position.set(wx, 1.75, 1.76);
      g.add(w);
    });
    // Bell cupola on roof
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.95, 6), mats.woodDark);
    cupola.position.y = 4.95;
    g.add(cupola);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.85, 6), mats.brass);
    spire.position.y = 5.82;
    g.add(spire);
  } else if (kind === 'shrine') {
    addContactShadow(g, 2.2, mats.contactShadow);
    // Circular stepped altar dais
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.24, 8), mats.stoneDark);
    step1.position.y = 0.12;
    g.add(step1);
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 0.26, 8), mats.stone);
    step2.position.y = 0.36;
    g.add(step2);
    // 4 carved stone monolith columns
    const colGeo = new THREE.CylinderGeometry(0.18, 0.22, 2.4, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const col = new THREE.Mesh(colGeo, mats.stone);
      col.position.set(Math.cos(a) * 1.12, 1.68, Math.sin(a) * 1.12);
      g.add(col);
    }
    // Overhead celestial ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.13, 8, 20), mats.brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.95;
    g.add(ring);
    // Central floating crystal orb
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mats.flameInner);
    crystal.name = 'shrine_crystal';
    crystal.position.y = 1.65;
    g.add(crystal);
  } else if (kind === 'workbench') {
    addContactShadow(g, 1.55, mats.contactShadow);
    // 4 heavy timber legs
    const legGeo = new THREE.BoxGeometry(0.16, 0.92, 0.16);
    [
      [-0.86, -0.44],
      [0.86, -0.44],
      [-0.86, 0.44],
      [0.86, 0.44],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, mats.woodDark);
      leg.position.set(lx, 0.46, lz);
      g.add(leg);
    });
    // Lower tool shelf
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.1, 0.88), mats.wood);
    shelf.position.set(0, 0.28, 0);
    g.add(shelf);
    // Thick crafting tabletop
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 1.15), mats.wood);
    top.position.set(0, 0.98, 0);
    g.add(top);
    // Backboard tool rack
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 0.1), mats.woodDark);
    back.position.set(0, 1.4, -0.52);
    g.add(back);
    // Mini iron anvil + vice
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.26), mats.metal);
    anvil.position.set(-0.55, 1.18, 0.1);
    g.add(anvil);
    const vice = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22), mats.stoneDark);
    vice.position.set(0.72, 1.08, 0.56);
    g.add(vice);
    // Hanging brass compass / saw accents on rack
    const saw = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.04), mats.metal);
    saw.position.set(0.35, 1.44, -0.44);
    saw.rotation.z = -0.18;
    g.add(saw);
    const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 6), mats.brass);
    mallet.rotation.z = Math.PI / 2;
    mallet.position.set(-0.35, 1.46, -0.44);
    g.add(mallet);
  } else if (kind === 'minepit') {
    addContactShadow(g, 2.35, mats.contactShadow);
    // Excavated outer earth & stone spoil rim
    const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.25, 0.42, 10), mats.soil);
    rimOuter.position.y = 0.2;
    g.add(rimOuter);
    // Dark recessed pit interior
    const pitDark = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.25, 0.46, 10), mats.stoneDark);
    pitDark.position.y = 0.22;
    g.add(pitDark);
    // Stone boulders piled along rim
    const rockGeo = new THREE.DodecahedronGeometry(0.34, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const b = new THREE.Mesh(rockGeo, i % 2 === 0 ? mats.stone : mats.stoneDark);
      b.position.set(Math.cos(a) * 1.72, 0.36, Math.sin(a) * 1.72);
      b.scale.set(1.1, 0.72, 0.95);
      g.add(b);
    }
    // Gleaming iron ore veins embedded on rim
    const oreGeo = new THREE.OctahedronGeometry(0.22, 0);
    [
      [1.35, 0.48, 0.75],
      [-1.25, 0.5, -0.82],
      [0.45, 0.46, -1.42],
    ].forEach(([ox, oy, oz]) => {
      const ore = new THREE.Mesh(oreGeo, mats.brass);
      ore.position.set(ox, oy, oz);
      ore.rotation.set(0.4, 0.6, 0.2);
      g.add(ore);
    });
    // Timber A-frame hoist posts + crossbeam
    const postGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.25, 6);
    const pL = new THREE.Mesh(postGeo, mats.woodDark);
    pL.position.set(-1.18, 1.18, 0);
    g.add(pL);
    const pR = new THREE.Mesh(postGeo, mats.woodDark);
    pR.position.set(1.18, 1.18, 0);
    g.add(pR);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.18, 0.18), mats.wood);
    beam.position.set(0, 2.28, 0);
    g.add(beam);
    // Hanging mine lantern
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.3, 6), mats.flameInner);
    lantern.position.set(0, 1.96, 0);
    g.add(lantern);
    // Wooden ladder descending into pit
    const railGeo = new THREE.BoxGeometry(0.08, 1.35, 0.08);
    const railL = new THREE.Mesh(railGeo, mats.wood);
    railL.position.set(-0.24, 0.65, 0.92);
    railL.rotation.x = 0.42;
    g.add(railL);
    const railR = new THREE.Mesh(railGeo, mats.wood);
    railR.position.set(0.24, 0.65, 0.92);
    railR.rotation.x = 0.42;
    g.add(railR);
  } else if (kind === 'bridge') {
    // Low-poly arched Timber Footbridge spanning a river ford along the X axis
    const span = 8.4;
    const width = 2.4;
    // Stone bank abutments
    [-span / 2 + 0.3, span / 2 - 0.3].forEach((ax) => {
      const abut = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, width + 0.45), mats.stoneDark);
      abut.position.set(ax, 0.16, 0);
      g.add(abut);
    });
    // Twin arched side support beams
    [-width / 2 + 0.14, width / 2 - 0.14].forEach((bz) => {
      const beamL = new THREE.Mesh(new THREE.BoxGeometry(span * 0.52, 0.2, 0.2), mats.woodDark);
      beamL.position.set(-span * 0.24, 0.62, bz);
      beamL.rotation.z = 0.08;
      g.add(beamL);
      const beamR = new THREE.Mesh(new THREE.BoxGeometry(span * 0.52, 0.2, 0.2), mats.woodDark);
      beamR.position.set(span * 0.24, 0.62, bz);
      beamR.rotation.z = -0.08;
      g.add(beamR);
    });
    // Individual wooden deck planks curving smoothly across the arch
    const plankCount = 11;
    const plankGeo = new THREE.BoxGeometry(0.62, 0.11, width);
    for (let i = 0; i < plankCount; i++) {
      const t = i / (plankCount - 1);
      const px = -span / 2 + 0.5 + t * (span - 1.0);
      const archY = 0.56 + Math.sin(t * Math.PI) * 0.34;
      const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? mats.wood : mats.woodDark);
      plank.position.set(px, archY, 0);
      plank.rotation.z = Math.cos(t * Math.PI) * 0.09;
      g.add(plank);
    }
    // Railing posts & handrails on both sides
    const postXs = [-3.6, -1.2, 1.2, 3.6];
    const postGeo = new THREE.BoxGeometry(0.14, 0.92, 0.14);
    [-width / 2 + 0.08, width / 2 - 0.08].forEach((rz) => {
      for (const px of postXs) {
        const t = (px + span / 2) / span;
        const baseY = 0.56 + Math.sin(t * Math.PI) * 0.34;
        const post = new THREE.Mesh(postGeo, mats.woodDark);
        post.position.set(px, baseY + 0.44, rz);
        g.add(post);
      }
      const railL = new THREE.Mesh(new THREE.BoxGeometry(span * 0.5, 0.1, 0.1), mats.wood);
      railL.position.set(-span * 0.23, 1.46, rz);
      railL.rotation.z = 0.08;
      g.add(railL);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(span * 0.5, 0.1, 0.1), mats.wood);
      railR.position.set(span * 0.23, 1.46, rz);
      railR.rotation.z = -0.08;
      g.add(railR);
    });
  } else if (kind === 'gravestone') {
    addContactShadow(g, 0.9, mats.contactShadow);
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.22, 8), mats.soil);
    mound.position.y = 0.11;
    g.add(mound);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.42), mats.stoneDark);
    base.position.y = 0.24;
    g.add(base);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.95, 0.22), mats.stone);
    slab.position.y = 0.78;
    g.add(slab);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.22, 10), mats.stone);
    arch.rotation.x = Math.PI / 2;
    arch.position.y = 1.24;
    g.add(arch);
  }

  enableShadows(g);
  return g;
}

// ============================================================================
// ARTICULATED COMPOSITE WILDLIFE MODELS (DEER, RABBIT, WOLF)
// ============================================================================

export interface WildlifeRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  legs: THREE.Group[];
  head: THREE.Group;
  tail?: THREE.Group;
  disposeCustom: () => void;
}

export function buildWildlifeRig(kind: WildlifeKind, mats: SharedMaterialLibrary): WildlifeRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const customMats: THREE.Material[] = [];
  const legs: THREE.Group[] = [];
  const head = new THREE.Group();
  let tail: THREE.Group | undefined;

  const eyeMat = new THREE.MeshStandardMaterial({
    color: kind === 'wolf' ? '#f5b041' : '#181818',
    emissive: kind === 'wolf' ? '#e59822' : '#000000',
    emissiveIntensity: kind === 'wolf' ? 0.55 : 0,
    roughness: 0.2,
  });
  customMats.push(eyeMat);

  if (kind === 'deer') {
    addContactShadow(root, 0.75, mats.contactShadow);
    const coat = new THREE.MeshStandardMaterial({ color: '#9c6e44', roughness: 0.88 });
    const belly = new THREE.MeshStandardMaterial({ color: '#dfd2bc', roughness: 0.9 });
    customMats.push(coat, belly);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 1.15), coat);
    torso.position.y = 0.86;
    bodyPivot.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.88), belly);
    chest.position.set(0, 0.66, 0);
    bodyPivot.add(chest);

    const legGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.72, 6);
    [
      [-0.18, 0.38],
      [0.18, 0.38],
      [-0.18, -0.4],
      [0.18, -0.4],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.68, lz);
      const limb = new THREE.Mesh(legGeo, coat);
      limb.position.y = -0.34;
      leg.add(limb);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.52, 6), coat);
    neck.position.set(0, 1.18, 0.48);
    neck.rotation.x = 0.34;
    bodyPivot.add(neck);

    head.position.set(0, 1.42, 0.64);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.42), coat);
    skull.position.z = 0.08;
    head.add(skull);
    const eyeGeo = new THREE.SphereGeometry(0.028, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.13, 0.04, 0.14);
    const eR = new THREE.Mesh(eyeGeo, eyeMat);
    eR.position.set(0.13, 0.04, 0.14);
    head.add(eL, eR);

    // Branching antlers
    const antGeo = new THREE.CylinderGeometry(0.02, 0.028, 0.42, 5);
    [-1, 1].forEach((side) => {
      const mainA = new THREE.Mesh(antGeo, mats.woodDark);
      mainA.position.set(side * 0.14, 0.28, -0.02);
      mainA.rotation.z = -side * 0.42;
      head.add(mainA);
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.22, 5), mats.woodDark);
      tine.position.set(side * 0.24, 0.36, 0.05);
      tine.rotation.z = -side * 0.15;
      tine.rotation.x = 0.35;
      head.add(tine);
    });
    bodyPivot.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.96, -0.58);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), belly);
    tail.add(bob);
    bodyPivot.add(tail);
  } else if (kind === 'wolf') {
    addContactShadow(root, 0.68, mats.contactShadow);
    const fur = new THREE.MeshStandardMaterial({ color: '#5c626b', roughness: 0.86 });
    const ruff = new THREE.MeshStandardMaterial({ color: '#3b4047', roughness: 0.9 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: '#9ca3ad', roughness: 0.85 });
    customMats.push(fur, ruff, snoutMat);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 1.02), fur);
    torso.position.y = 0.62;
    bodyPivot.add(torso);

    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.36), ruff);
    mane.position.set(0, 0.66, 0.34);
    bodyPivot.add(mane);

    const legGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.5, 6);
    [
      [-0.16, 0.34],
      [0.16, 0.34],
      [-0.16, -0.34],
      [0.16, -0.34],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.48, lz);
      const limb = new THREE.Mesh(legGeo, fur);
      limb.position.y = -0.24;
      leg.add(limb);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    head.position.set(0, 0.78, 0.58);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), fur);
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), snoutMat);
    snout.position.set(0, -0.04, 0.22);
    head.add(snout);
    const earGeo = new THREE.ConeGeometry(0.07, 0.18, 4);
    [-0.11, 0.11].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, ruff);
      ear.position.set(ex, 0.2, -0.02);
      head.add(ear);
    });
    const eyeGeo = new THREE.SphereGeometry(0.032, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.09, 0.04, 0.16);
    const eR = new THREE.Mesh(eyeGeo, eyeMat);
    eR.position.set(0.09, 0.04, 0.16);
    head.add(eL, eR);
    bodyPivot.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.66, -0.52);
    const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.52, 6), ruff);
    brush.rotation.x = -0.7;
    brush.position.set(0, -0.08, -0.2);
    tail.add(brush);
    bodyPivot.add(tail);
  } else if (kind === 'bear') {
    // Stylized low-poly Grizzly Bear
    addContactShadow(root, 1.1, mats.contactShadow);
    const fur = new THREE.MeshStandardMaterial({
      color: '#5c3c24',
      flatShading: true,
      roughness: 0.92,
    });
    const darkFur = new THREE.MeshStandardMaterial({
      color: '#3f2817',
      flatShading: true,
      roughness: 0.94,
    });
    const muzzleMat = new THREE.MeshStandardMaterial({
      color: '#8c694a',
      flatShading: true,
      roughness: 0.88,
    });
    customMats.push(fur, darkFur, muzzleMat);

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), fur);
    torso.scale.set(1.05, 0.92, 1.48);
    torso.position.y = 0.88;
    bodyPivot.add(torso);

    const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), darkFur);
    hump.position.set(0, 1.15, 0.34);
    bodyPivot.add(hump);

    const legGeo = new THREE.CylinderGeometry(0.15, 0.13, 0.66, 6);
    [
      [-0.34, 0.44],
      [0.34, 0.44],
      [-0.34, -0.44],
      [0.34, -0.44],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.62, lz);
      const limb = new THREE.Mesh(legGeo, darkFur);
      limb.position.y = -0.3;
      leg.add(limb);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    head.position.set(0, 1.05, 0.92);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), fur);
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.26), muzzleMat);
    snout.position.set(0, -0.06, 0.3);
    head.add(snout);
    const earGeo = new THREE.DodecahedronGeometry(0.1, 0);
    [-0.24, 0.24].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, darkFur);
      ear.position.set(ex, 0.26, -0.02);
      head.add(ear);
    });
    const eyeGeo = new THREE.SphereGeometry(0.036, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.14, 0.06, 0.26);
    const eR = new THREE.Mesh(eyeGeo, eyeMat);
    eR.position.set(0.14, 0.06, 0.26);
    head.add(eL, eR);
    bodyPivot.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.86, -0.92);
    const stub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), darkFur);
    tail.add(stub);
    bodyPivot.add(tail);
  } else if (kind === 'wanderer') {
    // Traveling Merchant / Wanderer visitor with hooded cloak, pack & glowing lantern staff
    addContactShadow(root, 0.72, mats.contactShadow);
    const cloakMat = new THREE.MeshStandardMaterial({
      color: '#6b3e72',
      flatShading: true,
      roughness: 0.86,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#dfa852',
      flatShading: true,
      roughness: 0.45,
      metalness: 0.3,
    });
    customMats.push(cloakMat, trimMat);

    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.25, 7), cloakMat);
    robe.position.y = 0.76;
    bodyPivot.add(robe);

    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.32, 7), trimMat);
    mantle.position.y = 1.12;
    bodyPivot.add(mantle);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.34), mats.leather);
    pack.position.set(0, 1.0, -0.32);
    bodyPivot.add(pack);
    const packRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 6), mats.clothCream);
    packRoll.rotation.z = Math.PI / 2;
    packRoll.position.set(0, 1.32, -0.32);
    bodyPivot.add(packRoll);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.15, 0.32, 0.22);
    [-0.14, 0.14].forEach((lx) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.26, 0);
      const boot = new THREE.Mesh(legGeo, mats.woodDark);
      boot.position.y = -0.12;
      leg.add(boot);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    // Hooded head + wide traveler hat
    head.position.set(0, 1.48, 0);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), mats.skin);
    head.add(face);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 7), cloakMat);
    hood.position.set(0, 0.16, -0.02);
    head.add(hood);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 8), mats.leather);
    brim.position.set(0, 0.1, 0);
    head.add(brim);
    bodyPivot.add(head);

    // Lantern walking staff
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 1.75, 5), mats.woodDark);
    staff.position.set(0.44, 0.92, 0.18);
    bodyPivot.add(staff);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mats.flameInner);
    lamp.position.set(0.44, 1.82, 0.24);
    bodyPivot.add(lamp);
  } else if (kind === 'dog') {
    // Loyal Low-Poly Camp Dog (chestnut coat, cream chest, red collar bandana, wagging tail)
    addContactShadow(root, 0.48, mats.contactShadow);
    const coat = new THREE.MeshStandardMaterial({
      color: '#b87743',
      flatShading: true,
      roughness: 0.88,
    });
    const cream = new THREE.MeshStandardMaterial({
      color: '#ebd9be',
      flatShading: true,
      roughness: 0.9,
    });
    const bandana = new THREE.MeshStandardMaterial({
      color: '#c94b42',
      flatShading: true,
      roughness: 0.72,
    });
    customMats.push(coat, cream, bandana);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.68), coat);
    torso.position.set(0, 0.42, 0);
    bodyPivot.add(torso);
    const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), cream);
    chest.position.set(0, 0.4, 0.28);
    bodyPivot.add(chest);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 7), bandana);
    collar.position.set(0, 0.56, 0.28);
    collar.rotation.x = 0.35;
    bodyPivot.add(collar);

    const legGeo = new THREE.BoxGeometry(0.1, 0.32, 0.1);
    const legCoords: [number, number][] = [
      [-0.12, 0.22],
      [0.12, 0.22],
      [-0.12, -0.22],
      [0.12, -0.22],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.3, lz);
      const limb = new THREE.Mesh(legGeo, coat);
      limb.position.y = -0.14;
      leg.add(limb);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    head.position.set(0, 0.64, 0.36);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.28), coat);
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.18), cream);
    snout.position.set(0, -0.04, 0.18);
    head.add(snout);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), mats.stoneDark);
    nose.position.set(0, -0.01, 0.27);
    head.add(nose);
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.1), mats.woodDark);
      ear.position.set(ex, 0.04, -0.02);
      ear.rotation.z = ex < 0 ? 0.25 : -0.25;
      head.add(ear);
    });
    bodyPivot.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.52, -0.34);
    const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.3, 5), coat);
    tailMesh.position.set(0, 0.1, -0.06);
    tailMesh.rotation.x = -0.65;
    tail.add(tailMesh);
    bodyPivot.add(tail);
  } else if (kind === 'sheep') {
    // Fluffy Low-Poly Homestead Sheep
    addContactShadow(root, 0.52, mats.contactShadow);
    const wool = new THREE.MeshStandardMaterial({
      color: '#efeae0',
      flatShading: true,
      roughness: 0.96,
    });
    const darkFace = new THREE.MeshStandardMaterial({
      color: '#3c3734',
      flatShading: true,
      roughness: 0.85,
    });
    customMats.push(wool, darkFace);

    const fleeceMain = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), wool);
    fleeceMain.scale.set(0.95, 0.88, 1.28);
    fleeceMain.position.set(0, 0.52, 0);
    bodyPivot.add(fleeceMain);
    const fleeceRear = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), wool);
    fleeceRear.position.set(0, 0.54, -0.32);
    bodyPivot.add(fleeceRear);

    const legGeo = new THREE.BoxGeometry(0.09, 0.34, 0.09);
    const legCoords: [number, number][] = [
      [-0.16, 0.22],
      [0.16, 0.22],
      [-0.16, -0.22],
      [0.16, -0.22],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.34, lz);
      const limb = new THREE.Mesh(legGeo, darkFace);
      limb.position.y = -0.16;
      leg.add(limb);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    head.position.set(0, 0.62, 0.44);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.28), darkFace);
    head.add(face);
    const woolCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), wool);
    woolCap.position.set(0, 0.12, -0.02);
    head.add(woolCap);
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.08), darkFace);
      ear.position.set(ex, 0.02, -0.04);
      head.add(ear);
    });
    bodyPivot.add(head);
  } else if (kind === 'chicken') {
    // Plump Low-Poly Homestead Chicken
    addContactShadow(root, 0.26, mats.contactShadow);
    const feather = new THREE.MeshStandardMaterial({
      color: '#f2ece1',
      flatShading: true,
      roughness: 0.9,
    });
    const combMat = new THREE.MeshStandardMaterial({
      color: '#c93832',
      flatShading: true,
      roughness: 0.65,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: '#e5a83b',
      flatShading: true,
      roughness: 0.6,
    });
    customMats.push(feather, combMat, beakMat);

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), feather);
    torso.scale.set(0.9, 0.95, 1.25);
    torso.position.set(0, 0.26, 0);
    bodyPivot.add(torso);
    const tailFan = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 5), feather);
    tailFan.position.set(0, 0.36, -0.2);
    tailFan.rotation.x = -0.65;
    bodyPivot.add(tailFan);

    [-0.07, 0.07].forEach((lx) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.16, 0);
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), beakMat);
      stick.position.y = -0.08;
      leg.add(stick);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    head.position.set(0, 0.42, 0.17);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), feather);
    head.add(skull);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.09), combMat);
    comb.position.set(0, 0.1, 0);
    head.add(comb);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 4), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.01, 0.11);
    head.add(beak);
    bodyPivot.add(head);
  } else {
    // Rabbit
    addContactShadow(root, 0.36, mats.contactShadow);
    const fur = new THREE.MeshStandardMaterial({
      color: '#d4cab8',
      flatShading: true,
      roughness: 0.92,
    });
    const earInner = new THREE.MeshStandardMaterial({
      color: '#d9a4a0',
      flatShading: true,
      roughness: 0.85,
    });
    customMats.push(fur, earInner);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 7), fur);
    torso.scale.set(0.95, 0.85, 1.25);
    torso.position.y = 0.24;
    bodyPivot.add(torso);

    const legGeo = new THREE.BoxGeometry(0.09, 0.12, 0.18);
    [-0.12, 0.12].forEach((lx) => {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.1, -0.08);
      const foot = new THREE.Mesh(legGeo, fur);
      foot.position.set(0, -0.04, 0.04);
      leg.add(foot);
      bodyPivot.add(leg);
      legs.push(leg);
    });

    head.position.set(0, 0.36, 0.24);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 7), fur);
    head.add(skull);
    const earGeo = new THREE.BoxGeometry(0.055, 0.24, 0.04);
    [-0.06, 0.06].forEach((ex) => {
      const ear = new THREE.Mesh(earGeo, fur);
      ear.position.set(ex, 0.2, -0.02);
      ear.rotation.z = ex < 0 ? 0.14 : -0.14;
      head.add(ear);
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 5), earInner);
    nose.position.set(0, -0.02, 0.14);
    head.add(nose);
    bodyPivot.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.22, -0.3);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), mats.clothCream);
    tail.add(puff);
    bodyPivot.add(tail);
  }

  enableShadows(root);
  return {
    root,
    bodyPivot,
    legs,
    head,
    tail,
    disposeCustom: () => {
      customMats.forEach((m) => m.dispose());
    },
  };
}

// ============================================================================
// ARTICULATED COMPOSITE SURVIVOR MODEL
// ============================================================================

export interface SurvivorRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  selectionHalo: THREE.Mesh;
  carryWood: THREE.Mesh;
  carryStone: THREE.Mesh;
  carryFood: THREE.Mesh;
  toolAxe: THREE.Group;
  toolPick: THREE.Group;
  toolHammer: THREE.Group;
  toolTorch: THREE.Group;
  toolSpear: THREE.Group;
  toolShovel: THREE.Group;
  toolCane: THREE.Group;
  toolLute: THREE.Group;
  setVisuals: (
    carry: 'none' | 'wood' | 'stone' | 'food',
    tool: 'none' | 'axe' | 'pickaxe' | 'hammer' | 'torch' | 'spear' | 'shovel' | 'cane' | 'lute'
  ) => void;
  setTraitsAndRole: (opts: {
    traits: TraitId[];
    isLeader: boolean;
    hasFurCloak: boolean;
    hasMobilityAid: boolean;
    isStreaking?: boolean;
    lifeStage?: 'child' | 'adult';
    speechText: string | null;
  }) => void;
  setSelected: (selected: boolean) => void;
  disposeCustom: () => void;
}

function drawCensorMosaicTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cols = 6;
    const rows = 8;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;
    const palette = [
      'rgba(232, 198, 166, 0.96)',
      'rgba(214, 175, 140, 0.96)',
      'rgba(242, 214, 186, 0.95)',
      'rgba(196, 154, 118, 0.96)',
      'rgba(225, 189, 156, 0.95)',
    ];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Soft rounded silhouette by skipping outermost corners
        if ((r === 0 || r === rows - 1) && (c === 0 || c === cols - 1)) continue;
        const idx = (r * 7 + c * 3) % palette.length;
        ctx.fillStyle = palette[idx];
        ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function drawSpeechBubbleTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const clean = text.length > 42 ? `${text.slice(0, 40)}…` : text;
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    const textW = Math.min(460, Math.max(130, ctx.measureText(clean).width + 44));
    const x = (canvas.width - textW) * 0.5;
    const y = 18;
    const h = 68;
    const r = 18;

    // Rounded speech bubble card
    ctx.fillStyle = 'rgba(20, 25, 22, 0.92)';
    ctx.strokeStyle = 'rgba(229, 184, 105, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + textW - r, y);
    ctx.quadraticCurveTo(x + textW, y, x + textW, y + r);
    ctx.lineTo(x + textW, y + h - r);
    ctx.quadraticCurveTo(x + textW, y + h, x + textW - r, y + h);
    ctx.lineTo(canvas.width * 0.5 + 12, y + h);
    ctx.lineTo(canvas.width * 0.5, y + h + 18);
    ctx.lineTo(canvas.width * 0.5 - 12, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f6f3ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, canvas.width * 0.5, y + h * 0.5 + 1, textW - 28);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildSurvivorRig(
  mats: SharedMaterialLibrary,
  appearanceOrColor?: string | Partial<SettlerAppearance>
): SurvivorRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.62, mats.contactShadow);

  const customMaterials: THREE.Material[] = [];
  const makeStdMat = (hex: string, roughness: number, metalness = 0.02) => {
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      flatShading: true,
      roughness,
      metalness,
    });
    customMaterials.push(m);
    return m;
  };

  const tunicColorHex =
    typeof appearanceOrColor === 'string'
      ? appearanceOrColor
      : appearanceOrColor?.tunicColor;
  const skinColorHex =
    typeof appearanceOrColor === 'object' ? appearanceOrColor?.skinColor : undefined;
  const hairColorHex =
    typeof appearanceOrColor === 'object' ? appearanceOrColor?.hairColor : undefined;
  const hairStyle =
    typeof appearanceOrColor === 'object' && appearanceOrColor?.hairStyle
      ? appearanceOrColor.hairStyle
      : 'short';
  const hatStyle =
    typeof appearanceOrColor === 'object' && appearanceOrColor?.hatStyle
      ? appearanceOrColor.hatStyle
      : 'explorer';

  const validHex = (val?: string) => Boolean(val && /^#[0-9a-fA-F]{6}$/.test(val));

  const tunicMat = validHex(tunicColorHex)
    ? makeStdMat(tunicColorHex!, 0.85, 0.02)
    : mats.clothBlue;
  const skinMat = validHex(skinColorHex) ? makeStdMat(skinColorHex!, 0.78, 0.0) : mats.skin;
  const hairMat = makeStdMat(validHex(hairColorHex) ? hairColorHex! : '#4a3222', 0.88, 0.02);

  // Subtle selection ground ring when focused/selected
  const haloGeo = new THREE.RingGeometry(0.62, 0.78, 24);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: validHex(tunicColorHex) ? tunicColorHex : '#e5b869',
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selectionHalo = new THREE.Mesh(haloGeo, haloMat);
  selectionHalo.position.y = 0.06;
  selectionHalo.renderOrder = 2;
  selectionHalo.visible = false;
  root.add(selectionHalo);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs (pivoted at hip y = 0.56)
  const makeLeg = (x: number, withPegOption = false) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.56, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.36, 7), mats.leather);
    thigh.position.y = -0.18;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.28), mats.woodDark);
    boot.name = 'normal_boot';
    boot.position.set(0, -0.44, 0.04);
    leg.add(boot);
    if (withPegOption) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.34, 6), mats.wood);
      peg.name = 'peg_leg';
      peg.position.set(0, -0.38, 0);
      peg.visible = false;
      leg.add(peg);
    }
    return { leg, thigh };
  };
  const leftLegBuilt = makeLeg(-0.14, false);
  const rightLegBuilt = makeLeg(0.14, true);
  const leftLeg = leftLegBuilt.leg;
  const rightLeg = rightLegBuilt.leg;
  const leftThigh = leftLegBuilt.thigh;
  const rightThigh = rightLegBuilt.thigh;
  bodyPivot.add(leftLeg, rightLeg);

  // Tunic torso + belt + cloak trim
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.68, 8), tunicMat);
  torso.position.y = 0.88;
  bodyPivot.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.1, 8), mats.leather);
  belt.position.y = 0.72;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.08), mats.brass);
  buckle.position.set(0, 0.72, 0.26);
  bodyPivot.add(buckle);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 6, 12), mats.clothCream);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.22;
  bodyPivot.add(scarf);

  // Warm Crafted Fur Cloak mantle (toggled when crafted)
  const furCloakMat = makeStdMat('#7a5a42', 0.96, 0.0);
  const furCloak = new THREE.Group();
  const cloakShawl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.38, 8), furCloakMat);
  cloakShawl.position.y = 1.08;
  furCloak.add(cloakShawl);
  const cloakTrim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.08, 6, 10), mats.clothCream);
  cloakTrim.rotation.x = Math.PI / 2;
  cloakTrim.position.y = 1.24;
  furCloak.add(cloakTrim);
  furCloak.visible = false;
  bodyPivot.add(furCloak);

  // Backpack + cargo slots
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.22), mats.leather);
  pack.position.set(0, 0.94, -0.28);
  bodyPivot.add(pack);

  const carryWood = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 6), mats.bark);
  carryWood.rotation.z = Math.PI / 2;
  carryWood.position.set(0, 1.24, -0.32);
  carryWood.visible = false;
  bodyPivot.add(carryWood);

  const carryStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mats.stone);
  carryStone.position.set(0, 1.24, -0.32);
  carryStone.visible = false;
  bodyPivot.add(carryStone);

  const carryFood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 6), mats.berry);
  carryFood.position.set(0, 1.22, -0.32);
  carryFood.visible = false;
  bodyPivot.add(carryFood);

  // Head + customizable hair + customizable headgear + eyes + optional blindfold & leader crown
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 9), skinMat);
  head.add(skull);

  const eyeGeo = new THREE.SphereGeometry(0.032, 6, 6);
  const eyeMat = makeStdMat('#1b1d1c', 0.2, 0.0);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.08, 0.03, 0.2);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.08, 0.03, 0.2);
  head.add(eyeL, eyeR);

  // Cloth blindfold for 'blind' trait
  const blindfold = new THREE.Mesh(
    new THREE.CylinderGeometry(0.238, 0.238, 0.085, 12),
    mats.clothCream
  );
  blindfold.position.set(0, 0.035, 0.01);
  blindfold.visible = false;
  head.add(blindfold);

  // Customizable Hair Styles
  if (hairStyle !== 'bald') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    cap.position.y = 0.015;
    head.add(cap);

    if (hairStyle === 'long') {
      const backLocks = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.16), hairMat);
      backLocks.position.set(0, -0.08, -0.16);
      head.add(backLocks);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.14), hairMat);
      sideL.position.set(-0.2, -0.05, -0.02);
      const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.14), hairMat);
      sideR.position.set(0.2, -0.05, -0.02);
      head.add(sideL, sideR);
    } else if (hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 7), hairMat);
      bun.position.set(0, 0.22, -0.14);
      head.add(bun);
    } else if (hairStyle === 'mohawk') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.19, 0.38), hairMat);
      crest.position.set(0, 0.24, -0.01);
      head.add(crest);
    } else if (hairStyle === 'wild') {
      const tuftA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), hairMat);
      tuftA.position.set(-0.14, 0.15, -0.06);
      const tuftB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), hairMat);
      tuftB.position.set(0.14, 0.16, -0.05);
      const tuftC = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), hairMat);
      tuftC.position.set(0, 0.2, -0.1);
      head.add(tuftA, tuftB, tuftC);
    } else {
      // 'short' fringe + neat back
      const backShort = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.14), hairMat);
      backShort.position.set(0, 0.02, -0.15);
      head.add(backShort);
    }
  }

  // Customizable Headgear Styles (grouped so streaking hides headgear cleanly)
  const hatGroup = new THREE.Group();
  head.add(hatGroup);
  if (hatStyle === 'explorer') {
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 10), mats.leather);
    hatBrim.position.y = 0.17;
    hatGroup.add(hatBrim);
    const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 8), tunicMat);
    hatCrown.position.y = 0.33;
    hatGroup.add(hatCrown);
  } else if (hatStyle === 'beanie') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      tunicMat
    );
    beanie.position.y = 0.06;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.045, 6, 12), mats.clothCream);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.11;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), mats.clothCream);
    pom.position.y = 0.32;
    hatGroup.add(beanie, cuff, pom);
  } else if (hatStyle === 'hood') {
    const hoodDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.72),
      tunicMat
    );
    hoodDome.position.set(0, 0.02, -0.04);
    const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 7), tunicMat);
    hoodTip.rotation.x = -Math.PI * 0.45;
    hoodTip.position.set(0, 0.1, -0.26);
    hatGroup.add(hoodDome, hoodTip);
  } else if (hatStyle === 'headband') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.06, 12), tunicMat);
    band.position.y = 0.11;
    hatGroup.add(band);
  }

  // Elected Valley Leader golden circlet crown
  const leaderCrown = new THREE.Group();
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 6, 12), mats.brass);
  crownBand.rotation.x = Math.PI / 2;
  crownBand.position.y = 0.24;
  leaderCrown.add(crownBand);
  const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), mats.flameInner);
  crownGem.position.set(0, 0.29, 0.23);
  leaderCrown.add(crownGem);
  leaderCrown.visible = false;
  head.add(leaderCrown);

  bodyPivot.add(head);

  // Arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.15, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), tunicMat);
    sleeve.position.y = -0.2;
    arm.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), skinMat);
    hand.position.y = -0.44;
    arm.add(hand);
    return { arm, sleeve };
  };
  const leftArmBuilt = makeArm(-0.32);
  const rightArmBuilt = makeArm(0.32);
  const leftArm = leftArmBuilt.arm;
  const rightArm = rightArmBuilt.arm;
  const leftSleeve = leftArmBuilt.sleeve;
  const rightSleeve = rightArmBuilt.sleeve;
  bodyPivot.add(leftArm, rightArm);

  // Classic Sims-style pixelated modesty mosaic sprite when streaking
  const censorTex = drawCensorMosaicTexture();
  const censorMat = new THREE.SpriteMaterial({
    map: censorTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const censorMosaic = new THREE.Sprite(censorMat);
  censorMosaic.position.set(0, 0.8, 0);
  censorMosaic.scale.set(0.84, 0.92, 1);
  censorMosaic.renderOrder = 6;
  censorMosaic.visible = false;
  bodyPivot.add(censorMosaic);

  // Handheld Tools attached to rightArm hand
  const makeToolHolder = () => {
    const t = new THREE.Group();
    t.position.set(0, -0.44, 0.06);
    t.rotation.x = Math.PI / 2;
    t.visible = false;
    rightArm.add(t);
    return t;
  };

  // Axe
  const toolAxe = makeToolHolder();
  const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 5), mats.woodDark);
  axeHandle.position.y = 0.25;
  toolAxe.add(axeHandle);
  const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.22), mats.metal);
  axeHead.position.set(0, 0.52, 0.08);
  toolAxe.add(axeHead);

  // Pickaxe
  const toolPick = makeToolHolder();
  const pickHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 5), mats.woodDark);
  pickHandle.position.y = 0.25;
  toolPick.add(pickHandle);
  const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.46), mats.metal);
  pickHead.position.set(0, 0.54, 0);
  toolPick.add(pickHead);

  // Hammer
  const toolHammer = makeToolHolder();
  const hamHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 5), mats.wood);
  hamHandle.position.y = 0.2;
  toolHammer.add(hamHandle);
  const hamHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.26), mats.metal);
  hamHead.position.set(0, 0.44, 0);
  toolHammer.add(hamHead);

  // Torch
  const toolTorch = makeToolHolder();
  const torchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.55, 5), mats.woodDark);
  torchStick.position.y = 0.22;
  toolTorch.add(torchStick);
  const torchFlame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), mats.flameInner);
  torchFlame.position.y = 0.56;
  toolTorch.add(torchFlame);

  // Hunting Spear
  const toolSpear = makeToolHolder();
  const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.35, 5), mats.woodDark);
  spearShaft.position.y = 0.42;
  toolSpear.add(spearShaft);
  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 5), mats.metal);
  spearTip.position.y = 1.18;
  toolSpear.add(spearTip);

  // Digging Shovel
  const toolShovel = makeToolHolder();
  const shovelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 5), mats.wood);
  shovelShaft.position.y = 0.3;
  toolShovel.add(shovelShaft);
  const shovelBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.04), mats.metal);
  shovelBlade.position.set(0, 0.78, 0);
  toolShovel.add(shovelBlade);

  // Walking Cane / Mobility Crutch
  const toolCane = new THREE.Group();
  toolCane.position.set(0, -0.44, 0.08);
  toolCane.visible = false;
  const caneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.86, 6), mats.wood);
  caneShaft.position.y = -0.32;
  toolCane.add(caneShaft);
  const caneGrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), mats.woodDark);
  caneGrip.position.set(0, 0.08, 0);
  toolCane.add(caneGrip);
  rightArm.add(toolCane);

  // Campfire Lute Instrument (displayed when celebrating & playing music)
  const toolLute = new THREE.Group();
  toolLute.position.set(-0.18, -0.22, 0.24);
  toolLute.rotation.set(0.25, 0.15, -0.45);
  toolLute.visible = false;
  const luteBody = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mats.wood);
  luteBody.scale.set(0.9, 1.15, 0.5);
  toolLute.add(luteBody);
  const luteNeck = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.05), mats.woodDark);
  luteNeck.position.set(0, 0.34, 0);
  toolLute.add(luteNeck);
  const lutePeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.05), mats.brass);
  lutePeg.position.set(0, 0.56, 0);
  toolLute.add(lutePeg);
  rightArm.add(toolLute);

  // Dynamic overhead Speech Bubble Sprite (updated only when speechText changes)
  const speechMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const speechSprite = new THREE.Sprite(speechMat);
  speechSprite.position.set(0, 2.52, 0);
  speechSprite.scale.set(2.9, 0.72, 1);
  speechSprite.renderOrder = 12;
  speechSprite.visible = false;
  root.add(speechSprite);

  let lastSpeechText: string | null = null;
  let speechTex: THREE.CanvasTexture | null = null;

  enableShadows(root);

  const setVisuals = (
    carry: 'none' | 'wood' | 'stone' | 'food',
    tool: 'none' | 'axe' | 'pickaxe' | 'hammer' | 'torch' | 'spear' | 'shovel' | 'cane' | 'lute'
  ) => {
    carryWood.visible = carry === 'wood';
    carryStone.visible = carry === 'stone';
    carryFood.visible = carry === 'food';
    toolAxe.visible = tool === 'axe';
    toolPick.visible = tool === 'pickaxe';
    toolHammer.visible = tool === 'hammer';
    toolTorch.visible = tool === 'torch';
    toolSpear.visible = tool === 'spear';
    toolShovel.visible = tool === 'shovel';
    toolCane.visible = tool === 'cane';
    toolLute.visible = tool === 'lute';
  };

  const normalRightBoot = rightLeg.getObjectByName('normal_boot');
  const pegRightLeg = rightLeg.getObjectByName('peg_leg');
  let lastStreaking = false;
  let lastChild = false;

  const setTraitsAndRole: SurvivorRig['setTraitsAndRole'] = ({
    traits,
    isLeader,
    hasFurCloak,
    isStreaking,
    lifeStage,
    speechText,
  }) => {
    const streaking = Boolean(isStreaking);
    const isChild = lifeStage === 'child';
    const isBlind = traits.includes('blind');
    const isOneLegged = traits.includes('one_legged');
    blindfold.visible = isBlind;
    eyeL.visible = !isBlind;
    eyeR.visible = !isBlind;
    leaderCrown.visible = isLeader && !isChild;
    furCloak.visible = hasFurCloak && !streaking;
    if (normalRightBoot) normalRightBoot.visible = !isOneLegged;
    if (pegRightLeg) pegRightLeg.visible = isOneLegged;

    if (isChild !== lastChild) {
      lastChild = isChild;
      if (isChild) {
        bodyPivot.scale.set(0.66, 0.64, 0.66);
        head.scale.set(1.22, 1.22, 1.22);
        speechSprite.position.y = 1.98;
      } else {
        bodyPivot.scale.set(1, 1, 1);
        head.scale.set(1, 1, 1);
        speechSprite.position.y = 2.52;
      }
    }

    if (streaking !== lastStreaking) {
      lastStreaking = streaking;
      torso.material = streaking ? skinMat : tunicMat;
      leftSleeve.material = streaking ? skinMat : tunicMat;
      rightSleeve.material = streaking ? skinMat : tunicMat;
      leftThigh.material = streaking ? skinMat : mats.leather;
      rightThigh.material = streaking ? skinMat : mats.leather;
      belt.visible = !streaking;
      buckle.visible = !streaking;
      scarf.visible = !streaking;
      pack.visible = !streaking;
      hatGroup.visible = !streaking;
      censorMosaic.visible = streaking;
    }

    if (speechText !== lastSpeechText) {
      lastSpeechText = speechText;
      if (speechTex) {
        speechTex.dispose();
        speechTex = null;
      }
      if (speechText && speechText.trim().length > 0) {
        speechTex = drawSpeechBubbleTexture(speechText.trim());
        speechMat.map = speechTex;
        speechMat.needsUpdate = true;
        speechSprite.visible = true;
      } else {
        speechMat.map = null;
        speechSprite.visible = false;
      }
    }
  };

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    selectionHalo,
    carryWood,
    carryStone,
    carryFood,
    toolAxe,
    toolPick,
    toolHammer,
    toolTorch,
    toolSpear,
    toolShovel,
    toolCane,
    toolLute,
    setVisuals,
    setTraitsAndRole,
    setSelected: (selected: boolean) => {
      selectionHalo.visible = selected;
    },
    disposeCustom: () => {
      for (const m of customMaterials) {
        m.dispose();
      }
      haloGeo.dispose();
      haloMat.dispose();
      speechTex?.dispose();
      speechMat.dispose();
      censorTex.dispose();
      censorMat.dispose();
    },
  };
}
