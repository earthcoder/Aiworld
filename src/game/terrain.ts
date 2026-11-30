import * as THREE from 'three';
import {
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
import type { RealMapProfile } from './types';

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
  updateSnowCover: (snowAmount: number, wetness: number, iceAmount?: number) => void;
  rebuildForMapProfile: (profile: RealMapProfile | null) => void;
  dispose: () => void;
}

export function createTerrain(
  albedoMap: THREE.CanvasTexture,
  bumpMap: THREE.CanvasTexture
): TerrainBundle {
  const size = WORLD_RADIUS * 2;
  const segments = 192;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const baseColors = new Float32Array(count * 3);
  const currentColors = new Float32Array(count * 3);
  const heights = new Float32Array(count);

  geo.setAttribute('color', new THREE.BufferAttribute(currentColors, 3));

  albedoMap.repeat.set(34, 34);
  bumpMap.repeat.set(34, 34);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: albedoMap,
    bumpMap,
    bumpScale: 0.14,
    roughness: 0.92,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';

  // Continuous glistening water plane beneath WATER_LEVEL for Crystal River & Southwater Lake
  const valleyWaterGeo = new THREE.PlaneGeometry(PLAYABLE_RADIUS * 2.6, PLAYABLE_RADIUS * 2.6, 1, 1);
  valleyWaterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2a6c7b'),
    roughness: 0.13,
    metalness: 0.08,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.87,
  });
  const waterMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(
    valleyWaterGeo,
    waterMat
  );
  waterMesh.position.set(0, WATER_LEVEL, 0);
  waterMesh.receiveShadow = true;
  waterMesh.name = 'water';

  // Kept empty — zero pre-existing buildings or paved roads in the pure survival valley
  const mapOverlayGroup = new THREE.Group();
  mapOverlayGroup.name = 'valley_overlay';

  const cMeadow = new THREE.Color('#5f8049');
  const cLush = new THREE.Color('#4a6d3c');
  const cClearingSun = new THREE.Color('#708d52');
  const cForestFloor = new THREE.Color('#3a5c35');
  const cDryGrass = new THREE.Color('#7d8b54');
  const cIronGround = new THREE.Color('#666c63');
  const cFordStone = new THREE.Color('#97907e');
  const cShore = new THREE.Color('#9c8e6e');
  const cMud = new THREE.Color('#554a3a');
  const cRock = new THREE.Color('#6a6f74');
  const cPeak = new THREE.Color('#aeb6bc');
  const tmpColor = new THREE.Color();

  let lastSnow = -1;
  let lastIce = -1;
  let lastWet = 0;
  const snowColor = new THREE.Color('#e8eff5');
  const iceColor = new THREE.Color('#bed9e8');
  const liquidWaterColor = new THREE.Color('#2a6c7b');
  const frozenWaterColor = new THREE.Color('#b6dce9');

  const applySnowAndIceTint = (
    snowAmount: number,
    wetness: number,
    iceAmount: number,
    force = false
  ) => {
    lastWet = wetness;
    const freezeT = THREE.MathUtils.clamp(Math.max(iceAmount, snowAmount * 0.72), 0, 1);
    waterMat.color.copy(liquidWaterColor).lerp(frozenWaterColor, freezeT);
    waterMat.roughness = THREE.MathUtils.lerp(0.13, 0.24, freezeT);
    waterMat.opacity = THREE.MathUtils.lerp(0.87, 0.96, freezeT);
    waterMat.clearcoat = THREE.MathUtils.lerp(0.88, 1.0, freezeT);

    const slickness = Math.max(wetness * 0.75, iceAmount);
    mat.roughness = THREE.MathUtils.lerp(0.92, 0.36, slickness);

    if (
      !force &&
      Math.abs(snowAmount - lastSnow) < 0.015 &&
      Math.abs(iceAmount - lastIce) < 0.015
    ) {
      return;
    }
    lastSnow = snowAmount;
    lastIce = iceAmount;

    const attr = geo.attributes.color as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const h = heights[i];
      const br = baseColors[i * 3];
      const bg = baseColors[i * 3 + 1];
      const bb = baseColors[i * 3 + 2];
      const waterMask = h > WATER_LEVEL + 0.12 ? 1 : 0;

      const iceBlend = THREE.MathUtils.clamp(iceAmount * 0.56 * waterMask, 0, 0.65);
      let r = br + (iceColor.r - br) * iceBlend;
      let g = bg + (iceColor.g - bg) * iceBlend;
      let b = bb + (iceColor.b - bb) * iceBlend;

      // Alpine mountain peaks always retain a touch of high-altitude snow dust
      const peakDust = THREE.MathUtils.clamp((h - 14.5) / 14, 0, 0.62);
      const heightBoost = THREE.MathUtils.clamp((h - 5) * 0.035, 0, 0.35);
      const snowBlend = THREE.MathUtils.clamp(
        Math.max(peakDust, (snowAmount + heightBoost * snowAmount) * waterMask),
        0,
        0.92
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

      const patch = valueNoise(x * 0.068 + 7.2, z * 0.068 - 3.1);
      const dist = Math.hypot(x, z);
      const biome = getValleyBiomeAt(x, z);

      if (y < WATER_LEVEL - 0.12) {
        tmpColor.copy(cMud);
      } else if (y < WATER_LEVEL + 0.36) {
        const t = THREE.MathUtils.clamp((y - (WATER_LEVEL - 0.12)) / 0.48, 0, 1);
        tmpColor.copy(cMud).lerp(isNearFord(x, z) ? cFordStone : cShore, t);
      } else if (y < 6.8 && dist < PLAYABLE_RADIUS + 8) {
        if (biome === 'forest') {
          tmpColor.copy(cForestFloor).lerp(cLush, patch * 0.65);
        } else if (biome === 'iron_hills') {
          tmpColor.copy(cLush).lerp(cIronGround, 0.36 + patch * 0.25);
        } else if (biome === 'highland') {
          tmpColor.copy(cLush).lerp(cDryGrass, 0.35 + patch * 0.25);
        } else {
          tmpColor.copy(cLush).lerp(cMeadow, patch);
          if (patch > 0.62) {
            tmpColor.lerp(cDryGrass, (patch - 0.62) * 1.1);
          }
        }

        // Subtle sunlit warmth inside natural valley zone clearings so they read organically
        for (const zone of VALLEY_ZONES) {
          const zd = Math.hypot(x - zone.x, z - zone.z);
          if (zd < zone.radius * 0.92) {
            const blend = (1 - zd / (zone.radius * 0.92)) * 0.26;
            tmpColor.lerp(zone.biome === 'iron_hills' ? cIronGround : cClearingSun, blend);
            break;
          }
        }

        // Sandy/pebbly river shoreline transition
        const nearShore = THREE.MathUtils.clamp((y - (WATER_LEVEL + 0.36)) / 0.48, 0, 1);
        if (nearShore < 1) {
          tmpColor.lerp(isNearFord(x, z) ? cFordStone : cShore, (1 - nearShore) * 0.55);
        }
      } else if (y < 12.5) {
        const t = THREE.MathUtils.clamp((y - 6.8) / 5.7, 0, 1);
        tmpColor.copy(cForestFloor).lerp(cRock, t * 0.92);
      } else {
        const t = THREE.MathUtils.clamp((y - 12.5) / 11.5, 0, 1);
        tmpColor.copy(cRock).lerp(cPeak, t);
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

    applySnowAndIceTint(Math.max(0, lastSnow), lastWet, Math.max(0, lastIce), true);
  };

  buildValleyTerrain();

  const dispose = () => {
    geo.dispose();
    mat.dispose();
    valleyWaterGeo.dispose();
    waterMat.dispose();
  };

  return {
    mesh,
    waterMesh,
    mapOverlayGroup,
    baseColors,
    heights,
    updateSnowCover: (snowAmount, wetness, iceAmount = 0) =>
      applySnowAndIceTint(snowAmount, wetness, iceAmount, false),
    rebuildForMapProfile: () => {
      // Dedicated survival valley never swaps to external OSM street geometry
    },
    dispose,
  };
}
