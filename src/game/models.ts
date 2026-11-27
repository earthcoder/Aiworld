import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { ResourceKind, StructureKind } from './types';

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
  updateAtmosphere: (nightFactor: number, snowCover: number, iceCover?: number) => void;
  dispose: () => void;
}

export function createMaterialLibrary(textures: ProceduralTextureSet): SharedMaterialLibrary {
  const bark = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: new THREE.Color('#78583f'),
    roughness: 0.94,
    metalness: 0.0,
  });

  const pineBase = new THREE.Color('#2c5539');
  const pineSnow = new THREE.Color('#b9cdd6');
  const pineLeaf = new THREE.MeshStandardMaterial({
    color: pineBase.clone(),
    roughness: 0.86,
    metalness: 0.0,
  });

  const oakBase = new THREE.Color('#4d7c3e');
  const oakSnow = new THREE.Color('#c8d8dc');
  const oakLeaf = new THREE.MeshStandardMaterial({
    color: oakBase.clone(),
    roughness: 0.82,
    metalness: 0.0,
  });

  const bushBase = new THREE.Color('#3c6d36');
  const bushSnow = new THREE.Color('#bccfd4');
  const bushLeaf = new THREE.MeshStandardMaterial({
    color: bushBase.clone(),
    roughness: 0.84,
    metalness: 0.0,
  });

  const berry = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c83246'),
    roughness: 0.28,
    metalness: 0.05,
  });

  const stone = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: new THREE.Color('#9ea4a8'),
    roughness: 0.88,
    metalness: 0.06,
  });

  const stoneDark = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: new THREE.Color('#666d73'),
    roughness: 0.92,
    metalness: 0.08,
  });

  const moss = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a7a42'),
    roughness: 0.95,
    metalness: 0.0,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    color: new THREE.Color('#b98b5c'),
    roughness: 0.72,
    metalness: 0.04,
  });

  const woodDark = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    color: new THREE.Color('#6e4c30'),
    roughness: 0.82,
    metalness: 0.04,
  });

  const shingleBase = new THREE.Color('#91533c');
  const shingleSnow = new THREE.Color('#dbe4ec');
  const shingle = new THREE.MeshStandardMaterial({
    map: textures.shingle,
    color: shingleBase.clone(),
    roughness: 0.86,
    metalness: 0.05,
  });

  const slateBase = new THREE.Color('#4a5a68');
  const slateSnow = new THREE.Color('#d6e1ea');
  const slateRoof = new THREE.MeshStandardMaterial({
    map: textures.shingle,
    color: slateBase.clone(),
    roughness: 0.62,
    metalness: 0.16,
  });

  const plaster = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ddd4c3'),
    roughness: 0.9,
    metalness: 0.0,
  });

  const thatchBase = new THREE.Color('#bca162');
  const thatchSnow = new THREE.Color('#dde5ec');
  const thatch = new THREE.MeshStandardMaterial({
    color: thatchBase.clone(),
    roughness: 0.96,
    metalness: 0.0,
  });

  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8e99a4'),
    roughness: 0.28,
    metalness: 0.86,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2a24c'),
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

  const updateAtmosphere = (nightFactor: number, snowCover: number, iceCover = 0) => {
    windowGlass.emissiveIntensity = THREE.MathUtils.lerp(0.06, 1.9, nightFactor);
    const frostT = Math.max(snowCover, iceCover * 0.52);
    pineLeaf.color.copy(pineBase).lerp(iceCover > snowCover ? iceGlaze : pineSnow, frostT * 0.55);
    oakLeaf.color.copy(oakBase).lerp(iceCover > snowCover ? iceGlaze : oakSnow, frostT * 0.5);
    bushLeaf.color.copy(bushBase).lerp(iceCover > snowCover ? iceGlaze : bushSnow, frostT * 0.52);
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
  setVisuals: (
    carry: 'none' | 'wood' | 'stone' | 'food',
    tool: 'none' | 'axe' | 'pickaxe' | 'hammer' | 'torch'
  ) => void;
  setSelected: (selected: boolean) => void;
  disposeCustom: () => void;
}

export function buildSurvivorRig(
  mats: SharedMaterialLibrary,
  tunicColorHex?: string
): SurvivorRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.62, mats.contactShadow);

  const customTunicMat =
    tunicColorHex && /^#[0-9a-fA-F]{6}$/.test(tunicColorHex)
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(tunicColorHex),
          roughness: 0.85,
          metalness: 0.02,
        })
      : null;
  const tunicMat = customTunicMat ?? mats.clothBlue;

  // Subtle selection ground ring when focused/selected
  const haloGeo = new THREE.RingGeometry(0.62, 0.78, 24);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: tunicColorHex && /^#[0-9a-fA-F]{6}$/.test(tunicColorHex) ? tunicColorHex : '#e5b869',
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
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.56, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.36, 7), mats.leather);
    thigh.position.y = -0.18;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.28), mats.woodDark);
    boot.position.set(0, -0.44, 0.04);
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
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

  // Head + traveler hat + eyes
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 9), mats.skin);
  head.add(skull);

  const eyeGeo = new THREE.SphereGeometry(0.032, 6, 6);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1d1c', roughness: 0.2 });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.08, 0.03, 0.2);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.08, 0.03, 0.2);
  head.add(eyeL, eyeR);

  // Brim hat
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 10), mats.leather);
  hatBrim.position.y = 0.17;
  head.add(hatBrim);
  const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 8), tunicMat);
  hatCrown.position.y = 0.33;
  head.add(hatCrown);
  bodyPivot.add(head);

  // Arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.15, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), tunicMat);
    sleeve.position.y = -0.2;
    arm.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), mats.skin);
    hand.position.y = -0.44;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.32);
  const rightArm = makeArm(0.32);
  bodyPivot.add(leftArm, rightArm);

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

  enableShadows(root);

  const setVisuals = (
    carry: 'none' | 'wood' | 'stone' | 'food',
    tool: 'none' | 'axe' | 'pickaxe' | 'hammer' | 'torch'
  ) => {
    carryWood.visible = carry === 'wood';
    carryStone.visible = carry === 'stone';
    carryFood.visible = carry === 'food';
    toolAxe.visible = tool === 'axe';
    toolPick.visible = tool === 'pickaxe';
    toolHammer.visible = tool === 'hammer';
    toolTorch.visible = tool === 'torch';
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
    setVisuals,
    setSelected: (selected: boolean) => {
      selectionHalo.visible = selected;
    },
    disposeCustom: () => {
      customTunicMat?.dispose();
      eyeMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
    },
  };
}
