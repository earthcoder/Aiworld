import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  getParkInfluenceAt,
  getRoadInfluenceAt,
  groundHeightAt,
  isInWater,
  isWalkable,
  PLAYABLE_RADIUS,
  setActiveMapProfile,
  valueNoise,
  WATER_LEVEL,
  WORLD_RADIUS,
} from './terrainMath';
import type { MapBuildingFeature, MapRoadFeature, RealMapProfile } from './types';

export { groundHeightAt, isInWater, isWalkable, PLAYABLE_RADIUS, WATER_LEVEL, WORLD_RADIUS };

// Default procedural pond placement when no real map is active
const POND_X = -12.5;
const POND_Z = 10.5;
const POND_RX = 7.2;
const POND_RZ = 5.4;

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

function buildRoadRibbonGeometry(roads: MapRoadFeature[]): THREE.BufferGeometry | null {
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (const road of roads) {
    const halfW = road.kind === 'major' ? 0.56 : road.kind === 'local' ? 0.36 : 0.22;
    const yLift = road.kind === 'major' ? 0.065 : road.kind === 'local' ? 0.055 : 0.045;
    const pts = road.points;
    if (pts.length < 2) continue;

    // Subdivide long segments so road ribbons hug real hills smoothly without clipping
    const dense: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, z0] = pts[i - 1];
      const [x1, z1] = pts[i];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.min(12, Math.ceil(segLen / 1.35)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        dense.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
      }
    }

    const startOffset = vertOffset;
    let kept = 0;
    for (let i = 0; i < dense.length; i++) {
      const [x, z] = dense[i];
      if (Math.hypot(x, z) > 40) {
        if (kept >= 2) {
          for (let k = 0; k < kept - 1; k++) {
            const a = startOffset + k * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            indices.push(a, c, b, b, c, d);
          }
        }
        kept = 0;
        continue;
      }

      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      // Perpendicular in XZ plane
      const nx = -dz / len;
      const nz = dx / len;

      const lx = x + nx * halfW;
      const lz = z + nz * halfW;
      const rx = x - nx * halfW;
      const rz = z - nz * halfW;

      const ly = groundHeightAt(lx, lz) + yLift;
      const ry = groundHeightAt(rx, rz) + yLift;

      positions.push(lx, ly, lz, rx, ry, rz);
      vertOffset += 2;
      kept++;
    }

    if (kept >= 2) {
      const base = vertOffset - kept * 2;
      for (let k = 0; k < kept - 1; k++) {
        const a = base + k * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  if (positions.length === 0 || indices.length === 0) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildNeighborhoodRuinsGeometry(buildings: MapBuildingFeature[]): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];

  for (const b of buildings) {
    if (b.points.length < 3) continue;

    // Sample terrain beneath footprint so foundations never float on hillsides
    let minY = Infinity;
    let maxY = -Infinity;
    let cx = 0;
    let cz = 0;
    for (const [px, pz] of b.points) {
      const gy = groundHeightAt(px, pz);
      if (gy < minY) minY = gy;
      if (gy > maxY) maxY = gy;
      cx += px;
      cz += pz;
    }
    cx /= b.points.length;
    cz /= b.points.length;

    // Skip footprints submerged in water
    if (maxY < WATER_LEVEL + 0.1) continue;

    const shape = new THREE.Shape();
    shape.moveTo(b.points[0][0] - cx, -(b.points[0][1] - cz));
    for (let i = 1; i < b.points.length; i++) {
      shape.lineTo(b.points[i][0] - cx, -(b.points[i][1] - cz));
    }
    shape.closePath();

    const slopeDelta = Math.min(1.2, Math.max(0, maxY - minY));
    const extrudeDepth = Math.max(0.35, b.height + slopeDelta + 0.35);

    try {
      const raw = new THREE.ExtrudeGeometry(shape, {
        depth: extrudeDepth,
        bevelEnabled: false,
        steps: 1,
      });
      // Rotate Shape (+X, +Y, +Z=depth) into World (+X, +Y=up, -Z)
      raw.rotateX(-Math.PI / 2);
      raw.translate(cx, minY - 0.32, cz);

      const nonIndexed = raw.index ? raw.toNonIndexed() : raw;
      if (nonIndexed !== raw) raw.dispose();
      // Keep only position and normal so mergeGeometries succeeds cleanly
      nonIndexed.deleteAttribute('uv');
      parts.push(nonIndexed);
    } catch {
      // Skip degenerate OSM polygons gracefully
    }
  }

  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (merged) {
    merged.computeVertexNormals();
  }
  return merged ?? null;
}

export function createTerrain(
  albedoMap: THREE.CanvasTexture,
  bumpMap: THREE.CanvasTexture
): TerrainBundle {
  const size = WORLD_RADIUS * 2;
  const segments = 156;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const baseColors = new Float32Array(count * 3);
  const currentColors = new Float32Array(count * 3);
  const heights = new Float32Array(count);

  geo.setAttribute('color', new THREE.BufferAttribute(currentColors, 3));

  albedoMap.repeat.set(22, 22);
  bumpMap.repeat.set(22, 22);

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

  // Water surface (circle pond for procedural mode, valley-wide plane when real rivers/lakes exist)
  const pondGeo = new THREE.CircleGeometry(9.2, 40);
  pondGeo.rotateX(-Math.PI / 2);
  const valleyWaterGeo = new THREE.PlaneGeometry(92, 92, 1, 1);
  valleyWaterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2d6b78'),
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const waterMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(pondGeo, waterMat);
  waterMesh.position.set(POND_X, WATER_LEVEL, POND_Z);
  waterMesh.scale.set(1.0, 1, POND_RZ / POND_RX);
  waterMesh.receiveShadow = true;
  waterMesh.name = 'water';

  // Group holding real-world road ribbons & weathered stone neighborhood foundations
  const mapOverlayGroup = new THREE.Group();
  mapOverlayGroup.name = 'real_map_overlay';

  const roadMajorBaseColor = new THREE.Color('#7d776c');
  const roadLocalBaseColor = new THREE.Color('#918775');
  const roadPathBaseColor = new THREE.Color('#8c7b62');
  const ruinBaseColor = new THREE.Color('#777c73');

  const roadMajorMat = new THREE.MeshStandardMaterial({
    color: roadMajorBaseColor.clone(),
    roughness: 0.9,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadLocalMat = new THREE.MeshStandardMaterial({
    color: roadLocalBaseColor.clone(),
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadPathMat = new THREE.MeshStandardMaterial({
    color: roadPathBaseColor.clone(),
    roughness: 0.95,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ruinMat = new THREE.MeshStandardMaterial({
    color: ruinBaseColor.clone(),
    roughness: 0.93,
    metalness: 0.05,
  });

  const cMeadow = new THREE.Color('#5c7c48');
  const cLush = new THREE.Color('#476a3b');
  const cForestFloor = new THREE.Color('#395c34');
  const cParkLawn = new THREE.Color('#4d7d42');
  const cDryGrass = new THREE.Color('#788751');
  const cRoadEarth = new THREE.Color('#8e8474');
  const cRoadPath = new THREE.Color('#97856a');
  const cShore = new THREE.Color('#9a8c6c');
  const cMud = new THREE.Color('#5b503e');
  const cRock = new THREE.Color('#6b6f72');
  const cPeak = new THREE.Color('#9fa7ad');
  const tmpColor = new THREE.Color();

  let lastSnow = -1;
  let lastIce = -1;
  let lastWet = 0;
  const snowColor = new THREE.Color('#e8eff5');
  const iceColor = new THREE.Color('#bed9e8');
  const liquidWaterColor = new THREE.Color('#2d6b78');
  const frozenPondColor = new THREE.Color('#b6dce9');

  const clearOverlayMeshes = () => {
    while (mapOverlayGroup.children.length > 0) {
      const child = mapOverlayGroup.children[0];
      mapOverlayGroup.remove(child);
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).geometry?.dispose();
      }
    }
  };

  const applySnowAndIceTint = (snowAmount: number, wetness: number, iceAmount: number, force = false) => {
    lastWet = wetness;
    const freezeT = THREE.MathUtils.clamp(Math.max(iceAmount, snowAmount * 0.72), 0, 1);
    waterMat.color.copy(liquidWaterColor).lerp(frozenPondColor, freezeT);
    waterMat.roughness = THREE.MathUtils.lerp(0.14, 0.24, freezeT);
    waterMat.opacity = THREE.MathUtils.lerp(0.86, 0.96, freezeT);
    waterMat.clearcoat = THREE.MathUtils.lerp(0.85, 1.0, freezeT);

    const slickness = Math.max(wetness * 0.75, iceAmount);
    mat.roughness = THREE.MathUtils.lerp(0.92, 0.36, slickness);

    // Dust real-map road ribbons & stone ruins with frost/snow in cold weather
    const overlaySnow = THREE.MathUtils.clamp(snowAmount * 0.78 + iceAmount * 0.32, 0, 0.85);
    roadMajorMat.color.copy(roadMajorBaseColor).lerp(snowColor, overlaySnow);
    roadLocalMat.color.copy(roadLocalBaseColor).lerp(snowColor, overlaySnow);
    roadPathMat.color.copy(roadPathBaseColor).lerp(snowColor, overlaySnow);
    ruinMat.color.copy(ruinBaseColor).lerp(snowColor, overlaySnow * 0.72);
    roadMajorMat.roughness = THREE.MathUtils.lerp(0.9, 0.38, slickness);
    roadLocalMat.roughness = THREE.MathUtils.lerp(0.92, 0.42, slickness);

    if (!force && Math.abs(snowAmount - lastSnow) < 0.015 && Math.abs(iceAmount - lastIce) < 0.015) return;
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

      const heightBoost = THREE.MathUtils.clamp((h - 4) * 0.04, 0, 0.35);
      const snowBlend = THREE.MathUtils.clamp((snowAmount + heightBoost * snowAmount) * waterMask, 0, 0.92);
      r = r + (snowColor.r - r) * snowBlend;
      g = g + (snowColor.g - g) * snowBlend;
      b = b + (snowColor.b - b) * snowBlend;

      arr[i * 3] = r;
      arr[i * 3 + 1] = g;
      arr[i * 3 + 2] = b;
    }
    attr.needsUpdate = true;
  };

  const rebuildForMapProfile = (profile: RealMapProfile | null) => {
    setActiveMapProfile(profile);
    const hasRealWater = Boolean(profile && profile.waters.length > 0);
    const showWater = !profile || hasRealWater;

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y);
      heights[i] = y;

      const patch = valueNoise(x * 0.085 + 7.2, z * 0.085 - 3.1);
      const dist = Math.hypot(x, z);

      if (showWater && y < WATER_LEVEL - 0.1) {
        tmpColor.copy(cMud);
      } else if (showWater && y < WATER_LEVEL + 0.34) {
        const t = THREE.MathUtils.clamp((y - (WATER_LEVEL - 0.1)) / 0.44, 0, 1);
        tmpColor.copy(cMud).lerp(cShore, t);
      } else if (y < 6.2 && dist < 40) {
        tmpColor.copy(cLush).lerp(cMeadow, patch);
        if (patch > 0.65) {
          tmpColor.lerp(cDryGrass, (patch - 0.65) * 1.25);
        }
        if (showWater) {
          const nearShore = THREE.MathUtils.clamp((y - (WATER_LEVEL + 0.34)) / 0.45, 0, 1);
          tmpColor.lerp(cShore, (1 - nearShore) * 0.5);
        }
        if (profile) {
          const park = getParkInfluenceAt(x, z);
          if (park.inPark) {
            tmpColor.lerp(park.isForest ? cForestFloor : cParkLawn, 0.58);
          }
          const road = getRoadInfluenceAt(x, z);
          if (road.strength > 0.02) {
            tmpColor.lerp(road.kind === 'path' ? cRoadPath : cRoadEarth, road.strength * 0.62);
          }
        }
      } else if (y < 10.5) {
        const t = THREE.MathUtils.clamp((y - 6.2) / 4.3, 0, 1);
        tmpColor.copy(cLush).lerp(cRock, t * 0.9);
      } else {
        const t = THREE.MathUtils.clamp((y - 10.5) / 9.5, 0, 1);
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

    // Update water surface mesh
    if (!profile) {
      waterMesh.visible = true;
      waterMesh.geometry = pondGeo;
      waterMesh.position.set(POND_X, WATER_LEVEL, POND_Z);
      waterMesh.scale.set(1.0, 1, POND_RZ / POND_RX);
    } else if (hasRealWater) {
      waterMesh.visible = true;
      waterMesh.geometry = valleyWaterGeo;
      waterMesh.position.set(0, WATER_LEVEL, 0);
      waterMesh.scale.set(1, 1, 1);
    } else {
      waterMesh.visible = false;
    }

    // Rebuild 3D road ribbons & weathered stone neighborhood ruins
    clearOverlayMeshes();
    if (profile) {
      const majorRoads = profile.roads.filter((r) => r.kind === 'major');
      const localRoads = profile.roads.filter((r) => r.kind === 'local');
      const pathRoads = profile.roads.filter((r) => r.kind === 'path');

      const majorGeo = buildRoadRibbonGeometry(majorRoads);
      if (majorGeo) {
        const m = new THREE.Mesh(majorGeo, roadMajorMat);
        m.receiveShadow = true;
        m.renderOrder = 1;
        mapOverlayGroup.add(m);
      }

      const localGeo = buildRoadRibbonGeometry(localRoads);
      if (localGeo) {
        const m = new THREE.Mesh(localGeo, roadLocalMat);
        m.receiveShadow = true;
        m.renderOrder = 1;
        mapOverlayGroup.add(m);
      }

      const pathGeo = buildRoadRibbonGeometry(pathRoads);
      if (pathGeo) {
        const m = new THREE.Mesh(pathGeo, roadPathMat);
        m.receiveShadow = true;
        m.renderOrder = 1;
        mapOverlayGroup.add(m);
      }

      const ruinsGeo = buildNeighborhoodRuinsGeometry(profile.buildings);
      if (ruinsGeo) {
        const ruinsMesh = new THREE.Mesh(ruinsGeo, ruinMat);
        ruinsMesh.castShadow = true;
        ruinsMesh.receiveShadow = true;
        mapOverlayGroup.add(ruinsMesh);
      }
    }

    // Re-apply current snow/ice glaze over the fresh terrain colors
    applySnowAndIceTint(Math.max(0, lastSnow), lastWet, Math.max(0, lastIce), true);
  };

  // Initial procedural build
  rebuildForMapProfile(null);

  const dispose = () => {
    clearOverlayMeshes();
    geo.dispose();
    mat.dispose();
    pondGeo.dispose();
    valleyWaterGeo.dispose();
    waterMat.dispose();
    roadMajorMat.dispose();
    roadLocalMat.dispose();
    roadPathMat.dispose();
    ruinMat.dispose();
  };

  return {
    mesh,
    waterMesh,
    mapOverlayGroup,
    baseColors,
    heights,
    updateSnowCover: (snowAmount, wetness, iceAmount = 0) =>
      applySnowAndIceTint(snowAmount, wetness, iceAmount, false),
    rebuildForMapProfile,
    dispose,
  };
}
