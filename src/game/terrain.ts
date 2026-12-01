import * as THREE from 'three';
import {
  FORD_Z_LOCATIONS,
  getRiverCenterX,
  getValleyBiomeAt,
  groundHeightAt,
  isInWater,
  isNearFord,
  isWalkable,
  PLAYABLE_RADIUS,
  VALLEY_ZONES,
  valueNoise,
  WATER_LEVEL,
  WORLD_RADIUS,
} from './terrainMath';
import type { RealMapProfile, SeasonType } from './types';

export {
  groundHeightAt,
  isInWater,
  isWalkable,
  PLAYABLE_RADIUS,
  VALLEY_ZONES,
  WATER_LEVEL,
  WORLD_RADIUS,
};

export interface TerrainBundle {
  mesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  mapOverlayGroup: THREE.Group;
  baseColors: Float32Array;
  heights: Float32Array;
  updateSnowCover: (
    snowAmount: number,
    wetness: number,
    iceAmount?: number,
    season?: SeasonType
  ) => void;
  rebuildForMapProfile: (profile: RealMapProfile | null) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createTerrain(
  _albedoMap: THREE.CanvasTexture,
  _bumpMap: THREE.CanvasTexture
): TerrainBundle {
  const size = WORLD_RADIUS * 2;
  // Crisp faceted low-poly terrain resolution (~2.1 units/tri)
  const segments = 128;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const baseColors = new Float32Array(count * 3);
  const currentColors = new Float32Array(count * 3);
  const heights = new Float32Array(count);
  const slopes = new Float32Array(count);

  geo.setAttribute('color', new THREE.BufferAttribute(currentColors, 3));

  // Crisp handcrafted low-poly terrain material (faceted flatShading catches sun & shadows cleanly)
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';

  // Stylized glistening low-poly water plane for Crystal River & Southwater Lake
  const valleyWaterGeo = new THREE.PlaneGeometry(
    PLAYABLE_RADIUS * 2.6,
    PLAYABLE_RADIUS * 2.6,
    40,
    40
  );
  valleyWaterGeo.rotateX(-Math.PI / 2);
  // Subtle faceted water ripple undulations for crisp low-poly glints
  const wPos = valleyWaterGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    const ripple = Math.sin(wx * 0.25) * Math.cos(wz * 0.25) * 0.045;
    wPos.setY(i, ripple);
  }
  valleyWaterGeo.computeVertexNormals();

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c7d8e'),
    flatShading: true,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.86,
  });
  const waterMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(
    valleyWaterGeo,
    waterMat
  );
  waterMesh.position.set(0, WATER_LEVEL, 0);
  waterMesh.receiveShadow = true;
  waterMesh.name = 'water';

  // Low-poly environment details: dramatic cliff escarpments, ford stepping stones, grass tufts & wildflowers
  const mapOverlayGroup = new THREE.Group();
  mapOverlayGroup.name = 'valley_overlay';

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  // 1) Dramatic low-poly rocky cliff buttresses framing the valley rim (strictly outside PLAYABLE_RADIUS)
  const cliffGeo = new THREE.DodecahedronGeometry(1, 0);
  const cliffMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#777c82'),
    flatShading: true,
    roughness: 0.92,
    metalness: 0.04,
  });
  const cliffDarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a5f66'),
    flatShading: true,
    roughness: 0.94,
    metalness: 0.05,
  });
  const cliffCapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5c7c48'),
    flatShading: true,
    roughness: 0.9,
    metalness: 0.0,
  });
  extraGeos.push(cliffGeo);
  extraMats.push(cliffMat, cliffDarkMat, cliffCapMat);

  const rand = seededRand(42071);
  const cliffCount = 46;
  const cliffLightMesh = new THREE.InstancedMesh(cliffGeo, cliffMat, cliffCount);
  const cliffDarkMesh = new THREE.InstancedMesh(cliffGeo, cliffDarkMat, cliffCount);
  const cliffCapMesh = new THREE.InstancedMesh(cliffGeo, cliffCapMat, cliffCount);
  cliffLightMesh.castShadow = true;
  cliffLightMesh.receiveShadow = true;
  cliffDarkMesh.castShadow = true;
  cliffDarkMesh.receiveShadow = true;
  cliffCapMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < cliffCount; i++) {
    const angle = (i / cliffCount) * Math.PI * 2 + (rand() - 0.5) * 0.09;
    const radius = PLAYABLE_RADIUS + 4.5 + rand() * 14;
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const cy = groundHeightAt(cx, cz);

    const sx = 3.2 + rand() * 4.4;
    const sy = 4.2 + rand() * 6.8;
    const sz = 2.8 + rand() * 4.2;

    // Primary cliff monolith
    dummy.position.set(cx, cy + sy * 0.25, cz);
    dummy.rotation.set((rand() - 0.5) * 0.2, angle + rand() * 1.4, (rand() - 0.5) * 0.18);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cliffLightMesh.setMatrixAt(i, dummy.matrix);

    // Secondary jagged dark basalt shoulder beside it
    const offA = angle + 0.06;
    const bx = Math.cos(offA) * (radius + 2.5);
    const bz = Math.sin(offA) * (radius + 2.5);
    const by = groundHeightAt(bx, bz);
    dummy.position.set(bx, by + sy * 0.35, bz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.2);
    dummy.scale.set(sx * 0.78, sy * 1.18, sz * 0.82);
    dummy.updateMatrix();
    cliffDarkMesh.setMatrixAt(i, dummy.matrix);

    // Subtle grassy turf ledge cap on top of lower cliffs
    dummy.position.set(cx, cy + sy * 0.88, cz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(sx * 0.72, 0.75, sz * 0.72);
    dummy.updateMatrix();
    cliffCapMesh.setMatrixAt(i, dummy.matrix);
  }
  cliffLightMesh.instanceMatrix.needsUpdate = true;
  cliffDarkMesh.instanceMatrix.needsUpdate = true;
  cliffCapMesh.instanceMatrix.needsUpdate = true;
  mapOverlayGroup.add(cliffLightMesh, cliffDarkMesh, cliffCapMesh);

  // 2) Low-poly stepping-stone ford markers along both river crossings (z = -17 & z = 12)
  const fordStoneGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.26, 6);
  const fordStoneMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a69e8c'),
    flatShading: true,
    roughness: 0.88,
  });
  extraGeos.push(fordStoneGeo);
  extraMats.push(fordStoneMat);

  const fordStonePositions: [number, number, number][] = [];
  for (const fz of FORD_Z_LOCATIONS) {
    const rx = getRiverCenterX(fz);
    for (let step = -3; step <= 3; step++) {
      for (const zOff of [-1.25, 0, 1.25]) {
        const sx = rx + step * 1.45 + (rand() - 0.5) * 0.35;
        const sz = fz + zOff + (rand() - 0.5) * 0.3;
        const sy = groundHeightAt(sx, sz);
        fordStonePositions.push([sx, sy + 0.04, sz]);
      }
    }
  }
  const fordInst = new THREE.InstancedMesh(fordStoneGeo, fordStoneMat, fordStonePositions.length);
  fordInst.receiveShadow = true;
  fordStonePositions.forEach(([sx, sy, sz], idx) => {
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI, (rand() - 0.5) * 0.1);
    const sc = 0.72 + rand() * 0.45;
    dummy.scale.set(sc, 0.7 + rand() * 0.4, sc * (0.85 + rand() * 0.3));
    dummy.updateMatrix();
    fordInst.setMatrixAt(idx, dummy.matrix);
  });
  fordInst.instanceMatrix.needsUpdate = true;
  mapOverlayGroup.add(fordInst);

  // 3) Instanced low-poly meadow grass tufts & wildflowers (high visual polish, tiny GPU cost)
  const grassGeo = new THREE.ConeGeometry(0.18, 0.46, 4);
  grassGeo.translate(0, 0.22, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#649144'),
    flatShading: true,
    roughness: 0.9,
  });
  const flowerGeo = new THREE.OctahedronGeometry(0.11, 0);
  flowerGeo.translate(0, 0.34, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    flatShading: true,
    roughness: 0.72,
  });
  extraGeos.push(grassGeo, flowerGeo);
  extraMats.push(grassMat, flowerMat);

  const grassCoords: [number, number, number, number][] = [];
  const flowerCoords: [number, number, number, THREE.Color][] = [];
  const flowerPalette = [
    new THREE.Color('#f7d560'),
    new THREE.Color('#f2859b'),
    new THREE.Color('#95c8f2'),
    new THREE.Color('#f7f4e8'),
    new THREE.Color('#d39cf0'),
  ];

  for (let attempt = 0; attempt < 680 && grassCoords.length < 340; attempt++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * (PLAYABLE_RADIUS - 3.5);
    const gx = Math.cos(a) * r;
    const gz = Math.sin(a) * r;
    if (!isWalkable(gx, gz) || isNearFord(gx, gz)) continue;
    const biome = getValleyBiomeAt(gx, gz);
    if (biome === 'river') continue;
    const gy = groundHeightAt(gx, gz);
    grassCoords.push([gx, gy, gz, 0.75 + rand() * 0.65]);
    if (biome === 'meadow' && flowerCoords.length < 130 && rand() < 0.44) {
      const col = flowerPalette[Math.floor(rand() * flowerPalette.length)];
      flowerCoords.push([gx + (rand() - 0.5) * 0.35, gy, gz + (rand() - 0.5) * 0.35, col]);
    }
  }

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCoords.length);
  grassInst.receiveShadow = true;
  grassCoords.forEach(([gx, gy, gz, sc], idx) => {
    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.55), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
  });
  grassInst.instanceMatrix.needsUpdate = true;

  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, flowerCoords.length));
  flowerCoords.forEach(([fx, fy, fz, col], idx) => {
    dummy.position.set(fx, fy - 0.02, fz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    const sc = 0.8 + rand() * 0.55;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(idx, dummy.matrix);
    flowerInst.setColorAt(idx, col);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  mapOverlayGroup.add(grassInst, flowerInst);

  // Stylized vibrant low-poly valley color palette
  const cMeadow = new THREE.Color('#669148');
  const cLush = new THREE.Color('#4f7b3e');
  const cClearingSun = new THREE.Color('#7fa355');
  const cForestFloor = new THREE.Color('#3b6437');
  const cDryGrass = new THREE.Color('#8e9c56');
  const cIronGround = new THREE.Color('#6e756c');
  const cFordStone = new THREE.Color('#a49b86');
  const cShore = new THREE.Color('#b6a57d');
  const cMud = new THREE.Color('#5a4e3c');
  const cCliffRock = new THREE.Color('#6c7178');
  const cCliffDark = new THREE.Color('#545a63');
  const cPeak = new THREE.Color('#c0c8cf');
  const tmpColor = new THREE.Color();

  // Seasonal palette tint targets
  const seasonGrassColors: Record<SeasonType, THREE.Color> = {
    spring: new THREE.Color('#689b49'),
    summer: new THREE.Color('#5e8c3f'),
    autumn: new THREE.Color('#a97d42'),
    winter: new THREE.Color('#8ca09a'),
  };
  const seasonBlendStrength: Record<SeasonType, number> = {
    spring: 0.08,
    summer: 0.12,
    autumn: 0.42,
    winter: 0.34,
  };

  let lastSnow = -1;
  let lastIce = -1;
  let lastWet = 0;
  let lastSeason: SeasonType | null = null;
  const snowColor = new THREE.Color('#ecf3f9');
  const iceColor = new THREE.Color('#c2dfee');
  const liquidWaterColor = new THREE.Color('#2c7d8e');
  const frozenWaterColor = new THREE.Color('#b8dfed');

  const applySnowAndIceTint = (
    snowAmount: number,
    wetness: number,
    iceAmount: number,
    season: SeasonType = 'spring',
    force = false
  ) => {
    lastWet = wetness;
    const freezeT = THREE.MathUtils.clamp(Math.max(iceAmount, snowAmount * 0.72), 0, 1);
    waterMat.color.copy(liquidWaterColor).lerp(frozenWaterColor, freezeT);
    waterMat.roughness = THREE.MathUtils.lerp(0.16, 0.25, freezeT);
    waterMat.opacity = THREE.MathUtils.lerp(0.86, 0.96, freezeT);
    waterMat.clearcoat = THREE.MathUtils.lerp(0.85, 1.0, freezeT);

    const slickness = Math.max(wetness * 0.75, iceAmount);
    mat.roughness = THREE.MathUtils.lerp(0.9, 0.38, slickness);

    // Update grass & cliff caps + wildflowers visibility by season/snow
    const seasonalGrass = seasonGrassColors[season];
    grassMat.color.copy(seasonalGrass).lerp(snowColor, THREE.MathUtils.clamp(snowAmount * 0.75, 0, 0.85));
    cliffCapMat.color.copy(seasonalGrass).lerp(snowColor, THREE.MathUtils.clamp(snowAmount * 0.82, 0, 0.9));
    flowerInst.visible = season !== 'winter' && snowAmount < 0.38;

    if (
      !force &&
      season === lastSeason &&
      Math.abs(snowAmount - lastSnow) < 0.015 &&
      Math.abs(iceAmount - lastIce) < 0.015
    ) {
      return;
    }
    lastSnow = snowAmount;
    lastIce = iceAmount;
    lastSeason = season;

    const seasonTint = seasonGrassColors[season];
    const seasonAmt = seasonBlendStrength[season];

    const attr = geo.attributes.color as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const h = heights[i];
      const sl = slopes[i];
      let r = baseColors[i * 3];
      let g = baseColors[i * 3 + 1];
      let b = baseColors[i * 3 + 2];
      const waterMask = h > WATER_LEVEL + 0.12 ? 1 : 0;

      // Apply seasonal shift to grassy valley elevations (skip rock cliff faces & riverbeds)
      if (waterMask && h < 7.2 && sl < 0.55) {
        r = r + (seasonTint.r - r) * seasonAmt;
        g = g + (seasonTint.g - g) * seasonAmt;
        b = b + (seasonTint.b - b) * seasonAmt;
      }

      const iceBlend = THREE.MathUtils.clamp(iceAmount * 0.56 * waterMask, 0, 0.65);
      r = r + (iceColor.r - r) * iceBlend;
      g = g + (iceColor.g - g) * iceBlend;
      b = b + (iceColor.b - b) * iceBlend;

      // High-altitude alpine peaks keep crisp snow caps; steep cliffs shed snow slightly
      const cliffShed = sl > 0.72 ? 0.55 : 1.0;
      const peakDust = THREE.MathUtils.clamp((h - 14.5) / 13, 0, 0.72);
      const heightBoost = THREE.MathUtils.clamp((h - 5) * 0.035, 0, 0.35);
      const winterFrost = season === 'winter' ? 0.24 : 0;
      const snowBlend = THREE.MathUtils.clamp(
        Math.max(peakDust, (snowAmount + winterFrost + heightBoost * snowAmount) * waterMask) *
          cliffShed,
        0,
        0.93
      );
      r = r + (snowColor.r - r) * snowBlend;
      g = g + (snowColor.g - g) * snowBlend;
      b = b + (snowColor.b - b) * snowBlend;

      arr[i * 3] = r;
      arr[i * 3 + 1] = g;
      arr[i * 3 + 2] = b;
    }
    attr.needsUpdate = true;
  };

  const buildValleyTerrain = () => {
    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y);
      heights[i] = y;

      // Measure local slope so cliff faces get bold low-poly granite strata shading
      const hx = groundHeightAt(x + 1.2, z);
      const hz = groundHeightAt(x, z + 1.2);
      const slope = Math.hypot(hx - y, hz - y) / 1.2;
      slopes[i] = slope;

      const patch = valueNoise(x * 0.068 + 7.2, z * 0.068 - 3.1);
      const dist = Math.hypot(x, z);
      const biome = getValleyBiomeAt(x, z);

      if (y < WATER_LEVEL - 0.12) {
        tmpColor.copy(cMud);
      } else if (y < WATER_LEVEL + 0.36) {
        const t = THREE.MathUtils.clamp((y - (WATER_LEVEL - 0.12)) / 0.48, 0, 1);
        tmpColor.copy(cMud).lerp(isNearFord(x, z) ? cFordStone : cShore, t);
      } else if (slope > 0.62 && dist > PLAYABLE_RADIUS - 3) {
        // Exposed rocky cliff escarpments
        const strata = THREE.MathUtils.clamp(Math.sin(y * 0.9) * 0.5 + 0.5, 0, 1);
        tmpColor.copy(cCliffDark).lerp(cCliffRock, strata * 0.75 + patch * 0.25);
      } else if (y < 6.8 && dist < PLAYABLE_RADIUS + 8) {
        if (biome === 'forest') {
          tmpColor.copy(cForestFloor).lerp(cLush, patch * 0.65);
        } else if (biome === 'iron_hills') {
          tmpColor.copy(cLush).lerp(cIronGround, 0.36 + patch * 0.28);
        } else if (biome === 'highland') {
          tmpColor.copy(cLush).lerp(cDryGrass, 0.35 + patch * 0.25);
        } else {
          tmpColor.copy(cLush).lerp(cMeadow, patch);
          if (patch > 0.6) {
            tmpColor.lerp(cDryGrass, (patch - 0.6) * 1.05);
          }
        }

        // Warm sunlit clearings inside natural valley zones
        for (const zone of VALLEY_ZONES) {
          const zd = Math.hypot(x - zone.x, z - zone.z);
          if (zd < zone.radius * 0.92) {
            const blend = (1 - zd / (zone.radius * 0.92)) * 0.28;
            tmpColor.lerp(zone.biome === 'iron_hills' ? cIronGround : cClearingSun, blend);
            break;
          }
        }

        // Sandy/pebbly shoreline transition
        const nearShore = THREE.MathUtils.clamp((y - (WATER_LEVEL + 0.36)) / 0.48, 0, 1);
        if (nearShore < 1) {
          tmpColor.lerp(isNearFord(x, z) ? cFordStone : cShore, (1 - nearShore) * 0.58);
        }
      } else if (y < 12.8) {
        const t = THREE.MathUtils.clamp((y - 6.8) / 6.0, 0, 1);
        tmpColor.copy(cForestFloor).lerp(cCliffRock, Math.min(1, t * 0.95 + slope * 0.25));
      } else {
        const t = THREE.MathUtils.clamp((y - 12.8) / 11.5, 0, 1);
        tmpColor.copy(cCliffRock).lerp(cPeak, t);
      }

      baseColors[i * 3] = tmpColor.r;
      baseColors[i * 3 + 1] = tmpColor.g;
      baseColors[i * 3 + 2] = tmpColor.b;
      currentColors[i * 3] = tmpColor.r;
      currentColors[i * 3 + 1] = tmpColor.g;
      currentColors[i * 3 + 2] = tmpColor.b;
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    applySnowAndIceTint(Math.max(0, lastSnow), lastWet, Math.max(0, lastIce), lastSeason ?? 'spring', true);
  };

  buildValleyTerrain();

  const dispose = () => {
    geo.dispose();
    mat.dispose();
    valleyWaterGeo.dispose();
    waterMat.dispose();
    extraGeos.forEach((g) => g.dispose());
    extraMats.forEach((m) => m.dispose());
  };

  return {
    mesh,
    waterMesh,
    mapOverlayGroup,
    baseColors,
    heights,
    updateSnowCover: (snowAmount, wetness, iceAmount = 0, season = 'spring') =>
      applySnowAndIceTint(snowAmount, wetness, iceAmount, season, false),
    rebuildForMapProfile: () => {
      // Dedicated survival valley never swaps to external OSM street geometry
    },
    dispose,
  };
}
