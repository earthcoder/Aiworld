import type {
  MapBuildingFeature,
  MapParkFeature,
  MapRoadFeature,
  MapWaterFeature,
  RealMapProfile,
} from '../game/types';

const METERS_PER_UNIT = 13.0; // ~754m diameter across PLAYABLE_RADIUS = 29
const QUERY_RADIUS_METERS = 420;
const FALLBACK_RADIUS_METERS = 260;
const ELEV_GRID_SIZE = 9;
const ELEV_EXTENT_UNITS = 38; // spans ±494m around center
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;

const OSM_MAP_API_URL = 'https://api.openstreetmap.org/api/0.6/map.json';
const OPEN_METEO_ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
const USER_AGENT = 'HearthvaleGame/1.0 (https://github.com/earthcoder/Hearthvale)';

interface CachedProfile {
  expiresAt: number;
  profile: RealMapProfile;
}

const mapProfileCache = new Map<string, CachedProfile>();

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function sanitizeLabel(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 56);
  return cleaned.length > 0 ? cleaned : undefined;
}

function projectToWorld(
  lat: number,
  lng: number,
  centerLat: number,
  centerLng: number
): [number, number] {
  const cosLat = Math.max(0.15, Math.cos((centerLat * Math.PI) / 180));
  const metersEast = (lng - centerLng) * 111320 * cosLat;
  const metersNorth = (lat - centerLat) * 110540;
  return [round1(metersEast / METERS_PER_UNIT), round1(-metersNorth / METERS_PER_UNIT)];
}

function simplifyPoints(
  pts: [number, number][],
  minDist: number,
  maxPoints: number,
  closed: boolean
): [number, number][] {
  if (pts.length <= 2) return pts;
  const out: [number, number][] = [pts[0]];
  let last = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDist) {
      out.push(p);
      last = p;
      if (out.length >= maxPoints - 1) break;
    }
  }
  const end = pts[pts.length - 1];
  if (!closed || Math.hypot(end[0] - out[0][0], end[1] - out[0][1]) > 0.25) {
    out.push(end);
  }
  return out;
}

function isWithinValley(pts: [number, number][], maxRadius: number): boolean {
  return pts.some(([x, z]) => Math.hypot(x, z) <= maxRadius);
}

function centroidOf(pts: [number, number][]): [number, number] {
  let x = 0;
  let z = 0;
  for (const [px, pz] of pts) {
    x += px;
    z += pz;
  }
  return [x / pts.length, z / pts.length];
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchElevationGrid(lat: number, lng: number): Promise<number[]> {
  const count = ELEV_GRID_SIZE * ELEV_GRID_SIZE;
  const fallback = new Array<number>(count).fill(0);
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const lats: string[] = [];
  const lngs: string[] = [];

  for (let row = 0; row < ELEV_GRID_SIZE; row++) {
    const tz = (row / (ELEV_GRID_SIZE - 1)) * 2 - 1; // -1 (north) .. +1 (south)
    const worldZ = tz * ELEV_EXTENT_UNITS;
    const metersNorth = -worldZ * METERS_PER_UNIT;
    const ptLat = lat + metersNorth / 110540;
    for (let col = 0; col < ELEV_GRID_SIZE; col++) {
      const tx = (col / (ELEV_GRID_SIZE - 1)) * 2 - 1; // -1 (west) .. +1 (east)
      const worldX = tx * ELEV_EXTENT_UNITS;
      const metersEast = worldX * METERS_PER_UNIT;
      const ptLng = lng + metersEast / (111320 * cosLat);
      lats.push(ptLat.toFixed(5));
      lngs.push(ptLng.toFixed(5));
    }
  }

  try {
    const url = new URL(OPEN_METEO_ELEVATION_URL);
    url.searchParams.set('latitude', lats.join(','));
    url.searchParams.set('longitude', lngs.join(','));
    const res = await fetchWithTimeout(
      url.toString(),
      { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } },
      6500
    );
    if (!res.ok) return fallback;
    const data = (await res.json()) as { elevation?: unknown };
    if (!Array.isArray(data?.elevation) || data.elevation.length !== count) return fallback;

    const rawElev = data.elevation.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
    const centerIdx = Math.floor(ELEV_GRID_SIZE / 2) * ELEV_GRID_SIZE + Math.floor(ELEV_GRID_SIZE / 2);
    const centerElev = rawElev[centerIdx] ?? 0;

    let maxAbsDiff = 1;
    for (const e of rawElev) {
      maxAbsDiff = Math.max(maxAbsDiff, Math.abs(e - centerElev));
    }
    const scale = maxAbsDiff > 90 ? 4.8 / maxAbsDiff : 1 / 18;
    return rawElev.map((e) => {
      const scaled = (e - centerElev) * scale;
      return round1(Math.max(-2.1, Math.min(5.2, scaled)));
    });
  } catch {
    return fallback;
  }
}

interface OsmElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

const MAJOR_HIGHWAYS = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
]);

const LOCAL_HIGHWAYS = new Set([
  'residential',
  'unclassified',
  'living_street',
  'road',
  'service',
  'pedestrian',
]);

const PATH_HIGHWAYS = new Set(['footway', 'path', 'track', 'cycleway']);

const PARK_LEISURE = new Set(['park', 'garden', 'nature_reserve', 'playground', 'pitch', 'common']);
const PARK_LANDUSE = new Set([
  'forest',
  'grass',
  'meadow',
  'recreation_ground',
  'village_green',
  'orchard',
  'allotments',
]);
const PARK_NATURAL = new Set(['wood', 'grassland', 'scrub', 'heath']);
const WATERWAY_KINDS = new Set(['river', 'stream', 'canal', 'brook']);

async function fetchOsmBboxElements(lat: number, lng: number): Promise<OsmElement[]> {
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const radii = [QUERY_RADIUS_METERS, FALLBACK_RADIUS_METERS];

  for (const radiusM of radii) {
    const dLat = radiusM / 110540;
    const dLng = radiusM / (111320 * cosLat);
    const bbox = `${(lng - dLng).toFixed(5)},${(lat - dLat).toFixed(5)},${(lng + dLng).toFixed(5)},${(lat + dLat).toFixed(5)}`;
    const url = `${OSM_MAP_API_URL}?bbox=${bbox}`;

    try {
      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
          },
        },
        8500
      );
      if (res.status === 400) {
        // Dense urban center exceeded 50k node cap; retry with tighter radius
        continue;
      }
      if (!res.ok) continue;
      const json = (await res.json()) as { elements?: unknown };
      if (Array.isArray(json?.elements)) {
        return json.elements as OsmElement[];
      }
    } catch {
      // retry with smaller radius
    }
  }
  return [];
}

async function fetchOsmFeatures(
  lat: number,
  lng: number
): Promise<{
  roads: MapRoadFeature[];
  waters: MapWaterFeature[];
  parks: MapParkFeature[];
  buildings: MapBuildingFeature[];
  landmarks: string[];
}> {
  const elements = await fetchOsmBboxElements(lat, lng);
  if (elements.length === 0) {
    return { roads: [], waters: [], parks: [], buildings: [], landmarks: [] };
  }

  // Build fast node lookup table
  const nodeCoords = new Map<number, [number, number]>();
  for (const el of elements) {
    if (
      el.type === 'node' &&
      typeof el.id === 'number' &&
      Number.isFinite(el.lat) &&
      Number.isFinite(el.lon)
    ) {
      nodeCoords.set(el.id, projectToWorld(el.lat!, el.lon!, lat, lng));
    }
  }

  const majorRoads: MapRoadFeature[] = [];
  const localRoads: MapRoadFeature[] = [];
  const pathRoads: MapRoadFeature[] = [];
  const waters: MapWaterFeature[] = [];
  const parks: MapParkFeature[] = [];
  const buildings: { feature: MapBuildingFeature; dist: number }[] = [];
  const landmarkSet = new Set<string>();

  for (const el of elements) {
    if (el.type !== 'way' || !el.tags || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;
    const tags = el.tags;

    const projected: [number, number][] = [];
    for (const nodeId of el.nodes) {
      const pt = nodeCoords.get(nodeId);
      if (pt) projected.push(pt);
    }
    if (projected.length < 2) continue;

    const name = sanitizeLabel(tags.name);

    // 1. Waterbodies & Waterways
    const isWaterArea = tags.natural === 'water' || tags.landuse === 'reservoir' || tags.waterway === 'riverbank';
    const isWaterway = Boolean(tags.waterway && WATERWAY_KINDS.has(tags.waterway));
    if (isWaterArea || isWaterway) {
      if (waters.length < 20) {
        const isRiver = isWaterway && !isWaterArea;
        const simplified = simplifyPoints(projected, 0.8, 22, !isRiver);
        if ((isRiver && simplified.length >= 2) || (!isRiver && simplified.length >= 3)) {
          if (isWithinValley(simplified, 40)) {
            const width =
              tags.waterway === 'river' ? 2.5 : tags.waterway === 'canal' ? 1.85 : 1.15;
            waters.push({
              name,
              kind: isRiver ? 'river' : 'lake',
              points: simplified,
              width: isRiver ? width : undefined,
            });
            if (name) landmarkSet.add(name);
          }
        }
      }
      continue;
    }

    // 2. Roads & Paths (bucketed by hierarchy so main streets always win over tiny alleys)
    if (tags.highway) {
      const hw = tags.highway;
      const isMajor = MAJOR_HIGHWAYS.has(hw);
      const isLocal = LOCAL_HIGHWAYS.has(hw);
      const isPath = PATH_HIGHWAYS.has(hw);
      if (!isMajor && !isLocal && !isPath) continue;

      const simplified = simplifyPoints(projected, 0.85, 18, false);
      if (simplified.length >= 2 && isWithinValley(simplified, 38)) {
        if (isMajor && majorRoads.length < 24) {
          majorRoads.push({ name, kind: 'major', points: simplified });
          if (name && landmarkSet.size < 8) landmarkSet.add(name);
        } else if (isLocal && localRoads.length < 24) {
          localRoads.push({ name, kind: 'local', points: simplified });
          if (name && landmarkSet.size < 8) landmarkSet.add(name);
        } else if (isPath && pathRoads.length < 14) {
          pathRoads.push({ name, kind: 'path', points: simplified });
        }
      }
      continue;
    }

    // 3. Parks, Forests & Green Meadows
    const isPark =
      (tags.leisure && PARK_LEISURE.has(tags.leisure)) ||
      (tags.landuse && PARK_LANDUSE.has(tags.landuse)) ||
      (tags.natural && PARK_NATURAL.has(tags.natural));
    if (isPark) {
      if (parks.length < 20) {
        const simplified = simplifyPoints(projected, 0.95, 20, true);
        if (simplified.length >= 3 && isWithinValley(simplified, 38)) {
          const isForest = tags.landuse === 'forest' || tags.natural === 'wood';
          parks.push({
            name,
            kind: isForest ? 'forest' : 'park',
            points: simplified,
          });
          if (name && landmarkSet.size < 8) landmarkSet.add(name);
        }
      }
      continue;
    }

    // 4. Neighborhood Building Footprints (kept outside central spawn courtyard r >= 5.8)
    if (tags.building && buildings.length < 140) {
      const simplified = simplifyPoints(projected, 0.5, 10, true);
      if (simplified.length >= 3) {
        const [cx, cz] = centroidOf(simplified);
        const dist = Math.hypot(cx, cz);
        if (dist >= 5.8 && dist <= 31) {
          const levels = Number(tags['building:levels']);
          const rawHeight =
            Number.isFinite(levels) && levels > 0 ? 0.44 + Math.min(levels, 5) * 0.16 : 0.54;
          buildings.push({
            dist,
            feature: {
              name,
              points: simplified,
              height: round1(rawHeight),
            },
          });
        }
      }
    }
  }

  // Prioritize major + local streets first, then footpaths up to 48 total
  const roads: MapRoadFeature[] = [
    ...majorRoads,
    ...localRoads,
    ...pathRoads,
  ].slice(0, 48);

  // Pick closest 56 buildings around the central courtyard for balanced block silhouette
  buildings.sort((a, b) => a.dist - b.dist);
  const selectedBuildings = buildings.slice(0, 56).map((b) => b.feature);

  return {
    roads,
    waters,
    parks,
    buildings: selectedBuildings,
    landmarks: Array.from(landmarkSet).slice(0, 8),
  };
}

export async function fetchRealMapProfile(
  lat: number,
  lng: number,
  locationName: string
): Promise<RealMapProfile> {
  const safeLat = Math.max(-85, Math.min(85, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));
  const cacheKey = `${safeLat.toFixed(3)},${safeLng.toFixed(3)}`;
  const cached = mapProfileCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.profile,
      locationName: sanitizeLabel(locationName) || cached.profile.locationName,
    };
  }

  const [elevationValues, features] = await Promise.all([
    fetchElevationGrid(safeLat, safeLng),
    fetchOsmFeatures(safeLat, safeLng),
  ]);

  const profile: RealMapProfile = {
    lat: Number(safeLat.toFixed(5)),
    lng: Number(safeLng.toFixed(5)),
    locationName: sanitizeLabel(locationName) || `${safeLat.toFixed(2)}°, ${safeLng.toFixed(2)}°`,
    fetchedAt: Date.now(),
    metersPerUnit: METERS_PER_UNIT,
    radiusMeters: QUERY_RADIUS_METERS,
    elevationGridSize: ELEV_GRID_SIZE,
    elevationExtent: ELEV_EXTENT_UNITS,
    elevationValues,
    roads: features.roads,
    waters: features.waters,
    parks: features.parks,
    buildings: features.buildings,
    landmarks: features.landmarks,
    attribution: '© OpenStreetMap contributors',
  };

  if (mapProfileCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = mapProfileCache.keys().next().value;
    if (oldestKey) mapProfileCache.delete(oldestKey);
  }
  mapProfileCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, profile });
  return profile;
}
