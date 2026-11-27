import type {
  MapParkFeature,
  MapRoadFeature,
  MapWaterFeature,
  RealMapProfile,
} from './types';

export const PLAYABLE_RADIUS = 29;
export const WORLD_RADIUS = 92;
export const WATER_LEVEL = -0.38;

// Default procedural pond center in the southwestern meadow (when no real map is active)
const POND_X = -12.5;
const POND_Z = 10.5;
const POND_RX = 7.2;
const POND_RZ = 5.4;

interface BBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface IndexedRoad {
  feature: MapRoadFeature;
  bbox: BBox;
  halfWidth: number;
}

interface IndexedWater {
  feature: MapWaterFeature;
  bbox: BBox;
  halfWidth: number;
}

interface IndexedPark {
  feature: MapParkFeature;
  bbox: BBox;
}

interface CompiledMapIndex {
  profile: RealMapProfile;
  roads: IndexedRoad[];
  waters: IndexedWater[];
  parks: IndexedPark[];
}

let activeIndex: CompiledMapIndex | null = null;

function computeBBox(pts: [number, number][], pad: number): BBox {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

function inBBox(b: BBox, x: number, z: number): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    const ox = px - ax;
    const oz = pz - az;
    return ox * ox + oz * oz;
  }
  let t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * dx;
  const cz = az + t * dz;
  const ox = px - cx;
  const oz = pz - cz;
  return ox * ox + oz * oz;
}

function distToPolyline(px: number, pz: number, pts: [number, number][], closed = false): number {
  let bestSq = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const dSq = distToSegmentSq(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (dSq < bestSq) bestSq = dSq;
  }
  if (closed && pts.length >= 3) {
    const last = pts[pts.length - 1];
    const first = pts[0];
    const dSq = distToSegmentSq(px, pz, last[0], last[1], first[0], first[1]);
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}

function pointInPolygon(px: number, pz: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function setActiveMapProfile(profile: RealMapProfile | null): void {
  if (!profile) {
    activeIndex = null;
    return;
  }
  const roads: IndexedRoad[] = profile.roads.map((feature) => {
    const halfWidth = feature.kind === 'major' ? 0.72 : feature.kind === 'local' ? 0.5 : 0.34;
    return { feature, halfWidth, bbox: computeBBox(feature.points, halfWidth + 1.4) };
  });
  const waters: IndexedWater[] = profile.waters.map((feature) => {
    const halfWidth = feature.kind === 'river' ? Math.max(0.75, (feature.width ?? 1.6) * 0.5) : 0;
    return { feature, halfWidth, bbox: computeBBox(feature.points, halfWidth + 2.4) };
  });
  const parks: IndexedPark[] = profile.parks.map((feature) => ({
    feature,
    bbox: computeBBox(feature.points, 0.8),
  }));
  activeIndex = { profile, roads, waters, parks };
}

export function getActiveMapProfile(): RealMapProfile | null {
  return activeIndex?.profile ?? null;
}

function smoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    val += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.48;
  }
  return val;
}

function sampleRealElevation(profile: RealMapProfile, x: number, z: number): number {
  const n = profile.elevationGridSize;
  const extent = profile.elevationExtent;
  if (n < 2 || profile.elevationValues.length !== n * n || extent <= 0) return 0;

  const u = Math.max(0, Math.min(1, (x + extent) / (2 * extent)));
  const v = Math.max(0, Math.min(1, (z + extent) / (2 * extent)));
  const gx = u * (n - 1);
  const gz = v * (n - 1);
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(n - 1, x0 + 1);
  const z1 = Math.min(n - 1, z0 + 1);
  const fx = gx - x0;
  const fz = gz - z0;

  const h00 = profile.elevationValues[z0 * n + x0] ?? 0;
  const h10 = profile.elevationValues[z0 * n + x1] ?? 0;
  const h01 = profile.elevationValues[z1 * n + x0] ?? 0;
  const h11 = profile.elevationValues[z1 * n + x1] ?? 0;

  const hx0 = h00 + (h10 - h00) * fx;
  const hx1 = h01 + (h11 - h01) * fx;
  return hx0 + (hx1 - hx0) * fz;
}

function computeWaterCarveFactor(idx: CompiledMapIndex, x: number, z: number): number {
  if (idx.waters.length === 0) return 0;
  let carve = 0;
  for (const w of idx.waters) {
    if (!inBBox(w.bbox, x, z)) continue;
    if (w.feature.kind === 'river') {
      const d = distToPolyline(x, z, w.feature.points, false);
      const bankOuter = w.halfWidth + 1.5;
      if (d < bankOuter) {
        const f = 1 - smoothstep(d, w.halfWidth * 0.55, bankOuter);
        if (f > carve) carve = f;
      }
    } else {
      if (pointInPolygon(x, z, w.feature.points)) {
        carve = 1;
        break;
      }
      const edgeD = distToPolyline(x, z, w.feature.points, true);
      if (edgeD < 1.8) {
        const f = (1 - smoothstep(edgeD, 0, 1.8)) * 0.72;
        if (f > carve) carve = f;
      }
    }
  }
  return carve;
}

export function getRoadInfluenceAt(
  x: number,
  z: number
): { strength: number; kind: MapRoadFeature['kind'] | null } {
  if (!activeIndex || activeIndex.roads.length === 0) {
    return { strength: 0, kind: null };
  }
  let bestStrength = 0;
  let bestKind: MapRoadFeature['kind'] | null = null;
  for (const r of activeIndex.roads) {
    if (!inBBox(r.bbox, x, z)) continue;
    const d = distToPolyline(x, z, r.feature.points, false);
    const outer = r.halfWidth + 0.85;
    if (d < outer) {
      const s = 1 - smoothstep(d, r.halfWidth * 0.65, outer);
      if (s > bestStrength) {
        bestStrength = s;
        bestKind = r.feature.kind;
      }
    }
  }
  return { strength: bestStrength, kind: bestKind };
}

export function getParkInfluenceAt(x: number, z: number): { inPark: boolean; isForest: boolean } {
  if (!activeIndex || activeIndex.parks.length === 0) {
    return { inPark: false, isForest: false };
  }
  let inPark = false;
  let isForest = false;
  for (const p of activeIndex.parks) {
    if (!inBBox(p.bbox, x, z)) continue;
    if (pointInPolygon(x, z, p.feature.points)) {
      inPark = true;
      if (p.feature.kind === 'forest') {
        isForest = true;
        break;
      }
    }
  }
  return { inPark, isForest };
}

export function isOnRealWater(x: number, z: number): boolean {
  if (!activeIndex || activeIndex.waters.length === 0) return false;
  return computeWaterCarveFactor(activeIndex, x, z) > 0.42;
}

/**
 * Deterministic ground elevation at world (x, z).
 * Shared identically by both the 24/7 Node.js server simulation and the Three.js renderer.
 * When a RealMapProfile is active, sculpts terrain from real Open-Meteo elevation + OSM waterways.
 */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  if (activeIndex) {
    const realElev = sampleRealElevation(activeIndex.profile, x, z);
    const micro = fbm(x * 0.13 - 1.7, z * 0.13 + 3.4) * 0.14;
    const gentle = fbm(x * 0.045 + 2.3, z * 0.045 - 1.4) * 0.22;

    // Keep immediate center gently graded so the initial campfire/shelter sits cleanly
    const centerEase = smoothstep(dist, 2.5, 9.0);
    let h = 0.55 + realElev * (0.45 + 0.55 * centerEase) + gentle * centerEase + micro;

    // Carve real OSM rivers, streams, canals, and lakes below WATER_LEVEL
    const waterCarve = computeWaterCarveFactor(activeIndex, x, z);
    if (waterCarve > 0) {
      const targetBed = WATER_LEVEL - 0.92;
      h = h + (targetBed - h) * waterCarve;
    }

    // Natural scenic amphitheater hills beyond the mapped neighborhood perimeter
    if (dist > 37) {
      const rimT = smoothstep(dist, 37, 88);
      const angle = Math.atan2(z, x);
      const ridgeNoise =
        0.65 +
        0.35 * Math.sin(angle * 5.0 + 0.8) +
        0.42 * Math.abs(fbm(x * 0.035 + 10, z * 0.035 - 7));
      h += rimT * rimT * 24.0 * ridgeNoise;
    }

    return h;
  }

  // Fallback procedural valley (before a real map profile loads)
  const gentle = fbm(x * 0.042 + 4.3, z * 0.042 - 2.1) * 1.15;
  const micro = fbm(x * 0.14 - 1.7, z * 0.14 + 3.4) * 0.18;

  const centerFactor = smoothstep(dist, 4, 24);
  let h = gentle * (0.22 + 0.78 * centerFactor) + micro * 0.65 + 0.28;

  const pdx = (x - POND_X) / POND_RX;
  const pdz = (z - POND_Z) / POND_RZ;
  const pDist = Math.hypot(pdx, pdz);
  if (pDist < 1.55) {
    const t = 1 - smoothstep(pDist, 0.3, 1.55);
    h -= t * 1.65;
  }

  if (dist > 33) {
    const rimT = smoothstep(dist, 33, 86);
    const angle = Math.atan2(z, x);
    const ridgeNoise =
      0.65 +
      0.35 * Math.sin(angle * 5.0 + 0.8) +
      0.45 * Math.abs(fbm(x * 0.035 + 10, z * 0.035 - 7));
    h += rimT * rimT * 26.0 * ridgeNoise;
  }

  return h;
}

export function isInWater(x: number, z: number, margin = 0.2): boolean {
  if (activeIndex && activeIndex.waters.length === 0) {
    return false;
  }
  return groundHeightAt(x, z) < WATER_LEVEL + margin;
}

export function isWalkable(x: number, z: number): boolean {
  const dist = Math.hypot(x, z);
  if (dist > PLAYABLE_RADIUS) return false;
  if (isInWater(x, z, 0.16)) return false;
  const h = groundHeightAt(x, z);
  const hx = groundHeightAt(x + 0.6, z);
  const hz = groundHeightAt(x, z + 0.6);
  const slope = Math.hypot(hx - h, hz - h) / 0.6;
  return slope < 0.62;
}

export function findNearestWalkableSpot(
  startX: number,
  startZ: number,
  maxRadius = 14
): { x: number; z: number } {
  if (isWalkable(startX, startZ)) return { x: startX, z: startZ };
  for (let r = 1.2; r <= maxRadius; r += 1.2) {
    const steps = Math.max(8, Math.round(r * 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const cx = startX + Math.cos(a) * r;
      const cz = startZ + Math.sin(a) * r;
      if (isWalkable(cx, cz)) {
        return { x: Math.round(cx * 100) / 100, z: Math.round(cz * 100) / 100 };
      }
    }
  }
  return { x: 0, z: 0 };
}
