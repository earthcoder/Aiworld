import type { RealMapProfile, SeasonType } from './types';

// ============================================================================
// HEARTHVALE VALLEY — DEDICATED SHARED SURVIVAL WORLD
// Sized generously for 5–10 tribes right now and easily expandable via radius.
// ============================================================================

export const PLAYABLE_RADIUS = 62;
export const WORLD_RADIUS = 136;
export const WATER_LEVEL = -0.38;

export type ValleyBiome = 'river' | 'meadow' | 'forest' | 'iron_hills' | 'highland';

/**
 * Seasons rotate smoothly every 4 days (Spring -> Summer -> Autumn -> Winter).
 * Day 1 starts in Spring so the valley opens lush and inviting.
 */
export function getSeasonFromDay(day: number): SeasonType {
  const idx = Math.floor(Math.max(0, day - 1) / 4) % 4;
  return (['spring', 'summer', 'autumn', 'winter'] as SeasonType[])[idx] ?? 'spring';
}

export function getSeasonalTempOffset(season: SeasonType): number {
  switch (season) {
    case 'spring':
      return 0;
    case 'summer':
      return 6;
    case 'autumn':
      return -2;
    case 'winter':
      return -11;
  }
}

export interface ScenicOverlook {
  id: string;
  name: string;
  x: number;
  z: number;
}

/**
 * Dry scenic ledges, riverside bluffs & valley overlooks settlers can roam to freely.
 */
export const SCENIC_OVERLOOKS: ScenicOverlook[] = [
  { id: 'north_cliffs', name: 'North Cliff Overlook', x: 18, z: -48 },
  { id: 'east_bluff', name: 'Sunrise Bluff', x: 52, z: -12 },
  { id: 'river_bend_east', name: 'Crystal River Bend', x: -3, z: 22 },
  { id: 'lake_promenade', name: 'Southwater Shore', x: 14, z: 38 },
  { id: 'west_escarpment', name: 'Ironcrag Escarpment', x: -50, z: 8 },
  { id: 'cedar_ridge', name: 'Cedar Ridge Trail', x: -32, z: -44 },
  { id: 'mossbrook_terrace', name: 'Mossbrook Terrace', x: 42, z: 32 },
  { id: 'amber_bluff', name: 'Amberfield Bluff', x: -46, z: 36 },
];

export interface ValleyZonePreset {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  biome: Exclude<ValleyBiome, 'river'>;
  summary: string;
}

/**
 * 10 spacious, gently leveled natural valley clearings (no pre-built structures).
 * Spaced 23–38 units apart so 10 full tribes (radius 11.5) fit cleanly with wilderness between them.
 */
export const VALLEY_ZONES: ValleyZonePreset[] = [
  {
    id: 'meadow_heart',
    name: 'Meadow Heart',
    x: 4,
    z: 0,
    radius: 11.5,
    biome: 'meadow',
    summary: 'Central sunlit clearing where the founders gather.',
  },
  {
    id: 'sunstone_ridge',
    name: 'Sunstone Ridge',
    x: 6,
    z: -28,
    radius: 11.5,
    biome: 'iron_hills',
    summary: 'Northern foothills rich in stone and iron veins.',
  },
  {
    id: 'frostpine_overlook',
    name: 'Frostpine Overlook',
    x: -6,
    z: -48,
    radius: 11.5,
    biome: 'highland',
    summary: 'High alpine terrace overlooking the northern pass.',
  },
  {
    id: 'pinecrest_hollow',
    name: 'Pinecrest Hollow',
    x: 34,
    z: -24,
    radius: 11.5,
    biome: 'forest',
    summary: 'Sheltered northeast clearing wrapped in tall pines.',
  },
  {
    id: 'whispering_bend',
    name: 'Whispering Bend',
    x: 42,
    z: 4,
    radius: 11.5,
    biome: 'meadow',
    summary: 'Broad eastern grassland ideal for large homesteads.',
  },
  {
    id: 'mossbrook_glade',
    name: 'Mossbrook Glade',
    x: 28,
    z: 30,
    radius: 11.5,
    biome: 'forest',
    summary: 'Fertile southeastern glade brimming with berries & timber.',
  },
  {
    id: 'southwater_cove',
    name: 'Southwater Cove',
    x: 8,
    z: 46,
    radius: 11.5,
    biome: 'meadow',
    summary: 'Southern meadow terrace near the lake and river mouth.',
  },
  {
    id: 'amberfield_flats',
    name: 'Amberfield Flats',
    x: -44,
    z: 24,
    radius: 11.5,
    biome: 'meadow',
    summary: 'Warm southwestern plateau across the crystal river.',
  },
  {
    id: 'ironcrag_basin',
    name: 'Ironcrag Basin',
    x: -42,
    z: -4,
    radius: 11.5,
    biome: 'iron_hills',
    summary: 'Western rocky basin packed with ore-bearing outcrops.',
  },
  {
    id: 'cedar_reach',
    name: 'Cedar Reach',
    x: -40,
    z: -30,
    radius: 11.5,
    biome: 'forest',
    summary: 'Quiet northwestern timberland teeming with deer & game.',
  },
];

// Southwater Lake center & radii (tucked cleanly between the river and SW hills)
export const LAKE_X = -21;
export const LAKE_Z = 34;
export const LAKE_RX = 10.5;
export const LAKE_RZ = 7.6;

// Shallow natural stone fords so tribes & wildlife cross east <-> west easily
export const FORD_Z_LOCATIONS = [-17, 12];

export function getRiverCenterX(z: number): number {
  return -15.5 + Math.sin(z * 0.052) * 6.8 + Math.cos(z * 0.025) * 1.8;
}

export function getRiverHalfWidth(z: number): number {
  return 2.6 + Math.sin(z * 0.09 + 1.1) * 0.45;
}

export function getRiverSide(x: number, z: number): 'west' | 'east' {
  return x < getRiverCenterX(z) ? 'west' : 'east';
}

export function getNearestFordPoint(x: number, z: number): { x: number; z: number } {
  let bestZ = FORD_Z_LOCATIONS[0];
  let bestDist = Infinity;
  for (const fz of FORD_Z_LOCATIONS) {
    const fx = getRiverCenterX(fz);
    const d = Math.hypot(x - fx, z - fz);
    if (d < bestDist) {
      bestDist = d;
      bestZ = fz;
    }
  }
  return { x: getRiverCenterX(bestZ), z: bestZ };
}

export function getBestFordCrossing(
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; entryX: number; exitX: number } {
  let bestZ = FORD_Z_LOCATIONS[0];
  let bestCost = Infinity;
  for (const fz of FORD_Z_LOCATIONS) {
    const fx = getRiverCenterX(fz);
    const cost = Math.hypot(ax - fx, az - fz) + Math.hypot(bx - fx, bz - fz);
    if (cost < bestCost) {
      bestCost = cost;
      bestZ = fz;
    }
  }
  const fx = getRiverCenterX(bestZ);
  const targetEast = getRiverSide(bx, bz) === 'east';
  const dir = targetEast ? 1 : -1;
  return {
    x: fx,
    z: bestZ,
    entryX: fx - dir * 6.2,
    exitX: fx + dir * 6.6,
  };
}

export function getRiverPolyline(): [number, number][] {
  const pts: [number, number][] = [];
  for (let z = -66; z <= 64; z += 4) {
    pts.push([getRiverCenterX(z), z]);
  }
  return pts;
}

export function getLakePolygon(segments = 24): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([LAKE_X + Math.cos(a) * LAKE_RX, LAKE_Z + Math.sin(a) * LAKE_RZ]);
  }
  return pts;
}

// Kept as clean no-ops for backwards compatibility with older persisted snapshots
export function setActiveMapProfile(_profile: RealMapProfile | null): void {
  // Dedicated shared valley terrain is always active.
}

export function getActiveMapProfile(): RealMapProfile | null {
  return null;
}

export function getRoadInfluenceAt(_x: number, _z: number): { strength: number; kind: null } {
  return { strength: 0, kind: null };
}

export function getParkInfluenceAt(x: number, z: number): { inPark: boolean; isForest: boolean } {
  const b = getValleyBiomeAt(x, z);
  return { inPark: b === 'forest' || b === 'meadow', isForest: b === 'forest' };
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

export function isNearFord(x: number, z: number): boolean {
  const rx = getRiverCenterX(z);
  if (Math.abs(x - rx) > 6.5) return false;
  for (const fz of FORD_Z_LOCATIONS) {
    if (Math.abs(z - fz) < 4.5) return true;
  }
  return false;
}

function computeRiverAndLakeCarve(x: number, z: number): { carve: number; fordFactor: number } {
  // 1. Winding river channel
  let riverCarve = 0;
  let fordFactor = 0;
  if (z > -78 && z < 74) {
    const rx = getRiverCenterX(z);
    const halfW = getRiverHalfWidth(z);
    const d = Math.abs(x - rx);
    const bankOuter = halfW + 3.4;
    if (d < bankOuter + 2.5) {
      if (d < bankOuter) {
        riverCarve = 1 - smoothstep(d, halfW * 0.52, bankOuter);
      }
      // Wide, gently graded stone fords raise the riverbed cleanly above WATER_LEVEL on both banks
      for (const fz of FORD_Z_LOCATIONS) {
        const fd = Math.abs(z - fz);
        if (fd < 5.8) {
          const ff = (1 - smoothstep(fd, 2.2, 5.8)) * (1 - smoothstep(d, bankOuter * 0.7, bankOuter + 2.5));
          if (ff > fordFactor) fordFactor = ff;
        }
      }
    }
  }

  // 2. Southwater Lake basin
  let lakeCarve = 0;
  const ldx = (x - LAKE_X) / LAKE_RX;
  const ldz = (z - LAKE_Z) / LAKE_RZ;
  const lDist = Math.hypot(ldx, ldz);
  if (lDist < 1.48) {
    lakeCarve = 1 - smoothstep(lDist, 0.42, 1.48);
  }

  const carve = Math.max(riverCarve * (1 - fordFactor * 0.92), lakeCarve);
  return { carve, fordFactor };
}

export function getValleyBiomeAt(x: number, z: number): ValleyBiome {
  const { carve } = computeRiverAndLakeCarve(x, z);
  if (carve > 0.35) return 'river';

  const dist = Math.hypot(x, z);
  if (dist > PLAYABLE_RADIUS - 4) return 'highland';

  // Nearest valley zone influences biome feel naturally
  for (const zone of VALLEY_ZONES) {
    const zd = Math.hypot(x - zone.x, z - zone.z);
    if (zd < zone.radius * 1.15) {
      return zone.biome;
    }
  }

  // Regional noise for wilderness belts between zones
  const n = valueNoise(x * 0.045 + 3.1, z * 0.045 - 2.4);
  if (z < -22 && x < 18 && n > 0.48) return 'iron_hills';
  if (x < -26 && Math.abs(z) < 20 && n > 0.44) return 'iron_hills';
  if (n > 0.52) return 'forest';
  return 'meadow';
}

/**
 * Deterministic ground elevation at world (x, z).
 * Shared identically by the 24/7 server simulation and the Three.js terrain renderer.
 */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  // Rolling valley floor topography
  const broad = fbm(x * 0.024 + 4.3, z * 0.024 - 2.1) * 1.65;
  const medium = fbm(x * 0.065 - 1.4, z * 0.065 + 2.8) * 0.45;
  const micro = fbm(x * 0.16 - 1.7, z * 0.16 + 3.4) * 0.14;

  // Gently elevated northern/western rocky foothills
  const northSlope = smoothstep(-z, 18, 62) * 1.55;
  const westRidge = smoothstep(-x, 28, 62) * 0.95;

  let h = 0.48 + broad + medium + micro + northSlope + westRidge;

  // Gently flatten each of the 10 natural Valley Zones so tribe camps sit cleanly without steep slopes
  for (const zone of VALLEY_ZONES) {
    const zd = Math.hypot(x - zone.x, z - zone.z);
    if (zd < zone.radius + 5.5) {
      const flatBlend = 1 - smoothstep(zd, zone.radius * 0.62, zone.radius + 5.5);
      const targetElevation =
        zone.biome === 'highland' ? 1.55 : zone.biome === 'iron_hills' ? 1.05 : 0.52;
      h = h + (targetElevation - h) * flatBlend * 0.78;
    }
  }

  // Guarantee dry valley floor never dips below WATER_LEVEL outside the intentional river & lake!
  // Prevents accidental FBM sinkhole ponds (such as beside the z=12 ford) from trapping settlers.
  const dryFloorMin = WATER_LEVEL + 0.52;
  if (h < dryFloorMin) {
    h = dryFloorMin + (h - dryFloorMin) * 0.12;
  }

  // Carve Crystal River & Southwater Lake (with wide, dry walkable gravel fords)
  const { carve, fordFactor } = computeRiverAndLakeCarve(x, z);
  if (carve > 0) {
    const bedY = WATER_LEVEL - 1.05;
    h = h + (bedY - h) * carve;
  }
  if (fordFactor > 0.05) {
    // Lift the stone ford bed cleanly above WATER_LEVEL across the full crossing width
    const minFordY = WATER_LEVEL + 0.42;
    if (h < minFordY) {
      h = h + (minFordY - h) * Math.min(1, fordFactor * 1.45);
    }
  }

  // Dramatic stepped low-poly cliff escarpments & Alpine Valley Rim mountains framing the basin (r > 63.5)
  if (dist > PLAYABLE_RADIUS + 1.5) {
    const cliffT = smoothstep(dist, PLAYABLE_RADIUS + 1.5, PLAYABLE_RADIUS + 16);
    const rimT = smoothstep(dist, PLAYABLE_RADIUS + 3, WORLD_RADIUS - 4);
    const angle = Math.atan2(z, x);
    // Crisp faceted stepped cliff shelves + jagged peaks around the outer perimeter
    const ridgeNoise =
      0.72 +
      0.34 * Math.sin(angle * 6.0 + 0.9) +
      0.22 * Math.cos(angle * 11.0 - 0.6) +
      0.44 * Math.abs(fbm(x * 0.026 + 10, z * 0.026 - 7));
    const rawRise = cliffT * 5.8 + rimT * rimT * 36.0 * ridgeNoise;
    // Quantized cliff terrace shelving makes steep low-poly escarpments read boldly
    const terraced = rawRise + Math.sin(rawRise * 0.72) * 0.55;
    h += terraced;
  }

  return h;
}

export function isInWater(x: number, z: number, margin = 0.2): boolean {
  return groundHeightAt(x, z) < WATER_LEVEL + margin;
}

export function isWalkable(x: number, z: number): boolean {
  const dist = Math.hypot(x, z);
  if (dist > PLAYABLE_RADIUS) return false;
  // Stay well back from wet riverbanks & lake shores unless crossing directly on a raised stone ford
  const waterMargin = isNearFord(x, z) ? 0.14 : 0.26;
  if (isInWater(x, z, waterMargin)) return false;
  const h = groundHeightAt(x, z);
  const hx = groundHeightAt(x + 0.7, z);
  const hz = groundHeightAt(x, z + 0.7);
  const slope = Math.hypot(hx - h, hz - h) / 0.7;
  return slope < 0.62;
}

/** Returns true if a straight-line walk from A to B would step into river or lake water. */
export function segmentCrossesWater(ax: number, az: number, bx: number, bz: number): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 1.2) return false;
  const steps = Math.min(28, Math.max(3, Math.ceil(dist / 1.45)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    const margin = isNearFord(px, pz) ? 0.12 : 0.24;
    if (isInWater(px, pz, margin)) return true;
  }
  return false;
}

/**
 * Computes a dry intermediate waypoint when walking from A to B would cross Crystal River or Southwater Lake.
 * - Opposite river sides: two-stage dry ford crossing (line up at entry bank -> walk straight across to far bank).
 * - Same river side: push a dry shoreline detour around the river bend or Southwater Lake without detouring to a ford.
 */
export function computeWaterBypassWaypoint(
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number } | null {
  const startSide = getRiverSide(ax, az);
  const endSide = getRiverSide(bx, bz);

  // Case 0: Currently standing on a narrow river ford — ALWAYS finish exiting straight onto the target bank first!
  if (isNearFord(ax, az)) {
    const nearestFord = getNearestFordPoint(ax, az);
    const exitDir = endSide === 'east' ? 1 : -1;
    const exitX = nearestFord.x + exitDir * 6.8;
    if (Math.hypot(exitX - ax, nearestFord.z - az) > 1.4) {
      return findNearestWalkableSpot(exitX, nearestFord.z, 6);
    }
  }

  // Case 1: Actually crossing Crystal River East <-> West
  if (startSide !== endSide) {
    const ford = getBestFordCrossing(ax, az, bx, bz);
    // If not yet lined up with the ford's Z corridor, walk along our dry bank to the ford entry first
    if (Math.abs(az - ford.z) > 2.4) {
      const entryPt = findNearestWalkableSpot(ford.entryX, ford.z, 6);
      // If a river bend or Southwater Lake lies between us and the ford entry, detour onto open dry ground first
      if (segmentCrossesWater(ax, az, entryPt.x, entryPt.z)) {
        const sideSign = startSide === 'east' ? 1 : -1;
        const midZ = (az + ford.z) * 0.5;
        const bankSafeX = getRiverCenterX(midZ) + sideSign * (getRiverHalfWidth(midZ) + 8.5);
        const bankDetour = findNearestWalkableSpot(bankSafeX, midZ, 8);
        if (Math.hypot(bankDetour.x - ax, bankDetour.z - az) > 1.5) {
          return bankDetour;
        }
      }
      return entryPt;
    }
    // Once lined up with the ford, walk straight across to the far bank
    return findNearestWalkableSpot(ford.exitX, ford.z, 6);
  }

  // Case 2: Same side of the river (river bend or Southwater Lake lies between A and B)
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;

  // Check if Southwater Lake is the obstacle
  const lakeDx = (midX - LAKE_X) / (LAKE_RX + 4.5);
  const lakeDz = (midZ - LAKE_Z) / (LAKE_RZ + 4.5);
  if (Math.hypot(lakeDx, lakeDz) < 1.45) {
    const candidates: [number, number][] = [
      [LAKE_X + LAKE_RX + 6.0, LAKE_Z], // east shore
      [LAKE_X, LAKE_Z - LAKE_RZ - 5.8], // north shore
      [LAKE_X - LAKE_RX - 6.0, LAKE_Z], // west shore
      [LAKE_X, LAKE_Z + LAKE_RZ + 5.8], // south shore
    ];
    let best: { x: number; z: number } | null = null;
    let bestCost = Infinity;
    for (const [cx, cz] of candidates) {
      if (!isWalkable(cx, cz)) continue;
      if (segmentCrossesWater(ax, az, cx, cz)) continue;
      const cost = Math.hypot(ax - cx, az - cz) + Math.hypot(bx - cx, bz - cz);
      if (cost < bestCost) {
        bestCost = cost;
        best = { x: cx, z: cz };
      }
    }
    if (best) return best;
  }

  // Otherwise detour safely away from the river bend on our current dry side
  const sideSign = startSide === 'east' ? 1 : -1;
  const safeX = getRiverCenterX(midZ) + sideSign * (getRiverHalfWidth(midZ) + 7.5);
  const detour = findNearestWalkableSpot(safeX, midZ, 8);
  if (Math.hypot(detour.x - ax, detour.z - az) > 1.5) {
    return detour;
  }
  return null;
}

export function findNearestWalkableSpot(
  startX: number,
  startZ: number,
  maxRadius = 18
): { x: number; z: number } {
  if (isWalkable(startX, startZ)) return { x: startX, z: startZ };
  for (let r = 1.4; r <= maxRadius; r += 1.4) {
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
  return { x: 4, z: 0 };
}
