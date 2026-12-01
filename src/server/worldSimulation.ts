import fs from 'fs';
import path from 'path';
import {
  createInitialSurvivor,
  normalizeSurvivorState,
  pushSettlerMemory,
  RESIDENT_TUNIC_PALETTE,
  rollStarterSquadDraft,
  runValleyElection,
  sanitizeAppearance,
  separateCrowdedSettlers,
  setSpeech,
  stepSurvivorAI,
  stepWildlifeAI,
  SURVIVOR_NAMES,
} from '../game/ai';
import { SettlerBrainService, type BrainWorldSnapshot } from './settlerBrain';
import {
  findNearestWalkableSpot,
  getSeasonFromDay,
  getSeasonalTempOffset,
  getValleyBiomeAt,
  isWalkable,
  PLAYABLE_RADIUS,
  setActiveMapProfile,
  VALLEY_ZONES,
} from '../game/terrainMath';
import {
  formatDurationCompact,
  STRUCTURE_BLUEPRINTS,
  TRAIT_CATALOG,
  type ActiveWorldEvent,
  type ChronicleEntry,
  type GazetteIssue,
  type GodTool,
  type HomeZone,
  type LiveWeatherPayload,
  type RealMapProfile,
  type ResourceKind,
  type SeasonType,
  type ServerFxEvent,
  type ServerWorldState,
  type SquadMemberDraft,
  type SurvivorState,
  type TraitId,
  type WeatherMode,
  type WeatherType,
  type WildlifeEntity,
  type WildlifeKind,
  type WorldResource,
  type WorldStructure,
} from '../game/types';

const SECONDS_PER_DAY = 86400;
const TICK_INTERVAL_MS = 250; // 4 Hz server simulation & broadcast tick
const SAVE_INTERVAL_MS = 15_000;
const WEATHER_REFRESH_MS = 10 * 60 * 1000;
const DEFAULT_HOME_ZONE_RADIUS = 11.5;
const MAX_ALIVE_SURVIVORS = 60; // Supports founders + up to 10 five-settler tribes (expandable)
const ALLOWED_SPEEDS = new Set([0, 1]); // Strictly real-time 1:1 (or paused)
const ALLOWED_WEATHER_MODES = new Set<WeatherMode>([
  'live',
  'auto',
  'clear',
  'rain',
  'icy',
  'snow',
  'storm',
]);

interface PersistedServerWorld {
  version: number;
  savedAtMs: number;
  startedAtMs: number;
  day: number;
  timeOfDay: number;
  realTimeSynced: boolean;
  speed: number;
  weather: WeatherType;
  weatherMode: WeatherMode;
  weatherTimer: number;
  weatherQueue: { weather: WeatherType; durationSec: number }[];
  snowCover: number;
  iceCover: number;
  wetness: number;
  idCounter: number;
  locationName: string;
  timeZoneId: string;
  locationLocked?: boolean;
  coordsSource: 'manual' | 'gps' | 'auto';
  savedCoords: { lat: number; lng: number } | null;
  mapProfile?: RealMapProfile | null;
  survivor?: SurvivorState | null;
  survivors?: SurvivorState[];
  wildlife?: WildlifeEntity[];
  leaderId?: string | null;
  homeZones?: HomeZone[];
  resources: WorldResource[];
  structures: WorldStructure[];
  chronicle: ChronicleEntry[];
  activeWorldEvent?: ActiveWorldEvent | null;
  gazette?: GazetteIssue[];
  seasonOverride?: SeasonType | null;
}

export type WeatherFetcherFn = (
  lat: number,
  lng: number
) => Promise<LiveWeatherPayload | null>;

export type MapProfileFetcherFn = (
  lat: number,
  lng: number,
  locationName: string
) => Promise<RealMapProfile | null>;

function getLocalTimeOfDayInZone(timeZoneId: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZoneId,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const s = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
    return (h * 3600 + m * 60 + s) / SECONDS_PER_DAY;
  } catch {
    const d = new Date();
    return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / SECONDS_PER_DAY;
  }
}

export class ServerWorldSimulation {
  private readonly saveFilePath: string;
  private readonly fetchWeather: WeatherFetcherFn;
  private readonly fetchMapProfile: MapProfileFetcherFn;
  private readonly onTickBroadcast: (state: ServerWorldState) => void;
  private readonly onFxBroadcast: (fx: ServerFxEvent) => void;
  private readonly onMapBroadcast: (mapProfile: RealMapProfile | null) => void;

  private startedAtMs = Date.now();
  private day = 1;
  private timeZoneId = 'UTC';
  private timeOfDay = 0.5;
  private realTimeSynced = true;
  private speed = 1;

  private weather: WeatherType = 'clear';
  private weatherMode: WeatherMode = 'auto';
  private weatherTimer = 14400;
  private weatherQueue: { weather: WeatherType; durationSec: number }[] = [];
  private snowCover = 0;
  private iceCover = 0;
  private wetness = 0;
  private emptyValleyTimer = 0;

  private locationName = 'Hearthvale Valley';
  private locationStatus: 'detecting' | 'live' | 'fallback' = 'live';
  private locationLocked = true;
  private coordsSource: 'manual' | 'gps' | 'auto' = 'auto';
  private savedCoords: { lat: number; lng: number } | null = null;
  private liveWeather: LiveWeatherPayload | null = null;
  private mapProfile: RealMapProfile | null = null;
  private mapFetchSeq = 0;

  private idCounter = 1;
  private revision = 1;
  private connectedObservers = 0;
  private survivors: SurvivorState[] = [];
  private wildlife: WildlifeEntity[] = [];
  private leaderId: string | null = null;
  private electionTimer = 75; // First valley vote occurs ~75s after start, then daily
  private homeZones: HomeZone[] = [];
  private resources: WorldResource[] = [];
  private structures: WorldStructure[] = [];
  private chronicle: ChronicleEntry[] = [];
  private gazette: GazetteIssue[] = [];
  private seasonOverride: SeasonType | null = null;
  private activeWorldEvent: ActiveWorldEvent | null = null;
  private nextEventCheckSec = 180;

  private tickHandle: NodeJS.Timeout | null = null;
  private weatherHandle: NodeJS.Timeout | null = null;
  private lastTickMs = Date.now();
  private lastSaveMs = Date.now();
  private dirty = false;
  private pendingTimeouts = new Set<NodeJS.Timeout>();

  private readonly brain = new SettlerBrainService();
  private brainInFlight = false;
  private lastBrainDispatchMs = 0;
  private lastConvoBrainMs = 0;
  private urgentThinkQueue: string[] = [];
  private manualThinkCooldownById = new Map<string, number>();

  constructor(opts: {
    dataDir: string;
    fetchWeather: WeatherFetcherFn;
    fetchMapProfile: MapProfileFetcherFn;
    onTickBroadcast: (state: ServerWorldState) => void;
    onFxBroadcast: (fx: ServerFxEvent) => void;
    onMapBroadcast: (mapProfile: RealMapProfile | null) => void;
  }) {
    const resolvedDir = path.resolve(opts.dataDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    this.saveFilePath = path.join(resolvedDir, 'hearthvale-world.json');
    this.fetchWeather = opts.fetchWeather;
    this.fetchMapProfile = opts.fetchMapProfile;
    this.onTickBroadcast = opts.onTickBroadcast;
    this.onFxBroadcast = opts.onFxBroadcast;
    this.onMapBroadcast = opts.onMapBroadcast;

    if (!this.loadFromDisk()) {
      this.seedInitialWorld(false);
      this.saveToDisk();
    }

    // Dedicated shared survival valley — never replaces terrain with external OSM maps
    this.mapProfile = null;
    setActiveMapProfile(null);
  }

  private get primarySurvivor(): SurvivorState | null {
    return this.survivors[0] ?? null;
  }

  public start() {
    if (this.tickHandle) return;
    this.lastTickMs = Date.now();
    this.tickHandle = setInterval(() => this.tick(), TICK_INTERVAL_MS);
    this.weatherHandle = setInterval(() => {
      if (this.weatherMode === 'live' && this.savedCoords) {
        void this.refreshWeatherFromCoords(this.savedCoords.lat, this.savedCoords.lng, true);
      }
    }, WEATHER_REFRESH_MS);
  }

  public stop() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    if (this.weatherHandle) {
      clearInterval(this.weatherHandle);
      this.weatherHandle = null;
    }
    for (const t of this.pendingTimeouts) {
      clearTimeout(t);
    }
    this.pendingTimeouts.clear();
    this.saveToDisk();
  }

  public setConnectedObservers(count: number) {
    this.connectedObservers = Math.max(0, count);
    this.brain.setObserverCount(this.connectedObservers);
  }

  private getCurrentSeason(): SeasonType {
    return this.seasonOverride ?? getSeasonFromDay(this.day);
  }

  public getHealthSummary() {
    const primary = this.primarySurvivor;
    const leader = this.leaderId ? this.survivors.find((s) => s.id === this.leaderId && s.alive) : null;
    const season = this.getCurrentSeason();
    return {
      status: 'ok',
      day: this.day,
      season,
      seasonOverride: this.seasonOverride,
      activeWorldEvent: this.activeWorldEvent,
      locationName: this.locationName,
      weather: this.weather,
      temperatureC: this.computeCurrentTemperatureC(),
      survivorName: primary?.name ?? null,
      survivorAlive: primary?.alive ?? false,
      survivorCount: this.survivors.filter((s) => s.alive).length,
      wildlifeCount: this.wildlife.filter((w) => w.alive).length,
      leaderName: leader?.name ?? null,
      homeZoneCount: this.homeZones.length,
      structuresBuilt: this.structures.filter((st) => st.buildProgress >= 1 && st.kind !== 'gravestone').length,
      connectedObservers: this.connectedObservers,
      brain: this.brain.getStatus(),
      uptimeSec: Math.round((Date.now() - this.startedAtMs) / 1000),
    };
  }

  public getAdminTelemetry() {
    let saveFileBytes = 0;
    try {
      if (fs.existsSync(this.saveFilePath)) {
        saveFileBytes = fs.statSync(this.saveFilePath).size;
      }
    } catch {
      // ignore stat error
    }
    return {
      ...this.getHealthSummary(),
      speed: this.speed,
      weatherMode: this.weatherMode,
      saveFileBytes,
      survivorList: this.survivors.map((s) => ({
        id: s.id,
        name: s.name,
        alive: s.alive,
        lifeStage: s.lifeStage ?? 'adult',
        factionName: s.factionName ?? null,
        actionLabel: s.actionLabel,
        ageDays: Math.round(s.ageDays * 100) / 100,
      })),
    };
  }

  public updateAdminConfig(cfg: {
    brainPaused?: boolean;
    brainIntervalSec?: number;
    idleSleepEnabled?: boolean;
    batchModeEnabled?: boolean;
    speed?: number;
  }) {
    this.brain.setAdminConfig({
      paused: typeof cfg.brainPaused === 'boolean' ? cfg.brainPaused : undefined,
      intervalSec:
        typeof cfg.brainIntervalSec === 'number' && Number.isFinite(cfg.brainIntervalSec)
          ? cfg.brainIntervalSec
          : undefined,
      idleSleepEnabled:
        typeof cfg.idleSleepEnabled === 'boolean' ? cfg.idleSleepEnabled : undefined,
      batchModeEnabled:
        typeof cfg.batchModeEnabled === 'boolean' ? cfg.batchModeEnabled : undefined,
    });
    if (typeof cfg.speed === 'number' && ALLOWED_SPEEDS.has(cfg.speed)) {
      this.setSpeed(cfg.speed);
      return this.getAdminTelemetry();
    }
    this.revision++;
    this.broadcastState();
    return this.getAdminTelemetry();
  }

  public triggerAdminEvent(opts: {
    eventKind?: ActiveWorldEvent['kind'] | 'clear';
    seasonOverride?: SeasonType | 'auto';
  }) {
    if (opts.seasonOverride !== undefined) {
      this.seasonOverride = opts.seasonOverride === 'auto' ? null : opts.seasonOverride;
      const activeSeason = this.getCurrentSeason();
      this.addChronicle(
        opts.seasonOverride === 'auto'
          ? `Seasons returned to the natural valley cycle (${activeSeason}).`
          : `The valley winds shifted — ${activeSeason.charAt(0).toUpperCase() + activeSeason.slice(1)} arrived early!`,
        'milestone'
      );
    }

    if (opts.eventKind === 'clear') {
      if (this.activeWorldEvent) {
        const prevTitle = this.activeWorldEvent.title;
        this.activeWorldEvent = null;
        this.wildlife = this.wildlife.filter((w) => w.kind !== 'wanderer' && w.kind !== 'bear');
        this.addChronicle(`${prevTitle} concluded peacefully.`, 'neutral');
      }
    } else if (opts.eventKind) {
      const season = this.getCurrentSeason();
      let nextEvt: ActiveWorldEvent | null = null;
      if (opts.eventKind === 'wanderer') {
        if (!this.wildlife.some((w) => w.alive && w.kind === 'wanderer')) {
          this.spawnWildlife('wanderer');
        }
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'wanderer',
          title: 'Traveling Merchant Arrived',
          description: 'A hooded valley peddler is roaming the river crossings with stories and wares.',
          remainingSec: 720,
          startedDay: this.day,
        };
      } else if (opts.eventKind === 'bear_sighting') {
        if (!this.wildlife.some((w) => w.alive && w.kind === 'bear')) {
          this.spawnWildlife('bear');
        }
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'bear_sighting',
          title: 'Grizzly Bear Sighted',
          description: 'A massive mountain bear wandered down from the cliffside passes.',
          remainingSec: 600,
          startedDay: this.day,
        };
      } else if (opts.eventKind === 'festival') {
        const title =
          season === 'spring'
            ? 'Spring Blossom Festival'
            : season === 'summer'
              ? 'Midsummer Hearth Night'
              : season === 'autumn'
                ? 'Autumn Lantern Festival'
                : 'Midwinter Solstice Bonfire';
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'festival',
          title,
          description: 'Settlers gather around glowing fires to play music, share stories, and celebrate.',
          remainingSec: 720,
          startedDay: this.day,
        };
        this.onFxBroadcast({ type: 'sound', kind: 'bless' });
      } else if (opts.eventKind === 'harvest') {
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'harvest',
          title: 'Bountiful Harvest Feast',
          description: 'Berries and valley gardens flourish as settlers share feasts by the hearth.',
          remainingSec: 720,
          startedDay: this.day,
        };
        this.onFxBroadcast({ type: 'sound', kind: 'bless' });
      } else if (opts.eventKind === 'heatwave') {
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'heatwave',
          title: 'Sunbaked Heatwave',
          description: 'Warm canyon winds sweep across Hearthvale; shade and river breezes feel welcome.',
          remainingSec: 600,
          startedDay: this.day,
        };
      } else if (opts.eventKind === 'blizzard') {
        nextEvt = {
          id: this.nextId('evt'),
          kind: 'blizzard',
          title: 'Highland Squall',
          description: 'Biting gusts sweep off the valley cliffs—keep the campfires stoked!',
          remainingSec: 600,
          startedDay: this.day,
        };
        this.weather = 'snow';
        this.weatherTimer = Math.max(this.weatherTimer, 900);
      }

      if (nextEvt) {
        this.activeWorldEvent = nextEvt;
        this.addChronicle(
          `${nextEvt.title}: ${nextEvt.description}`,
          nextEvt.kind === 'bear_sighting' || nextEvt.kind === 'blizzard' ? 'danger' : 'blessing'
        );
      }
    }

    this.dirty = true;
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
    return this.getAdminTelemetry();
  }

  public exportBackupSnapshot(): PersistedServerWorld {
    return {
      version: 7,
      savedAtMs: Date.now(),
      startedAtMs: this.startedAtMs,
      day: this.day,
      timeOfDay: this.timeOfDay,
      realTimeSynced: this.realTimeSynced,
      speed: this.speed,
      weather: this.weather,
      weatherMode: this.weatherMode,
      weatherTimer: this.weatherTimer,
      weatherQueue: this.weatherQueue,
      snowCover: this.snowCover,
      iceCover: this.iceCover,
      wetness: this.wetness,
      idCounter: this.idCounter,
      locationName: 'Hearthvale Valley',
      timeZoneId: this.timeZoneId,
      locationLocked: true,
      coordsSource: 'auto',
      savedCoords: null,
      mapProfile: null,
      survivor: this.primarySurvivor,
      survivors: this.survivors,
      wildlife: this.wildlife.filter((w) => w.alive),
      leaderId: this.leaderId,
      homeZones: this.homeZones,
      resources: this.resources,
      structures: this.structures,
      chronicle: this.chronicle.slice(0, 32),
      activeWorldEvent: this.activeWorldEvent,
      gazette: this.gazette.slice(0, 10),
      seasonOverride: this.seasonOverride,
    };
  }

  public restoreBackupSnapshot(raw: unknown): { ok: boolean; error?: string } {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'Backup payload must be a JSON object.' };
    }
    const candidate = raw as Partial<PersistedServerWorld>;
    if (candidate.version !== 7) {
      return { ok: false, error: 'Unsupported backup version (expected version 7).' };
    }
    if (typeof candidate.day !== 'number' || !Number.isFinite(candidate.day) || candidate.day < 1) {
      return { ok: false, error: 'Backup has an invalid day value.' };
    }
    if (!Array.isArray(candidate.survivors) || candidate.survivors.length > MAX_ALIVE_SURVIVORS + 20) {
      return { ok: false, error: 'Backup has an invalid survivors list.' };
    }
    if (!Array.isArray(candidate.resources) || candidate.resources.length > 400) {
      return { ok: false, error: 'Backup has an invalid resources list.' };
    }
    if (!Array.isArray(candidate.structures) || candidate.structures.length > 300) {
      return { ok: false, error: 'Backup has an invalid structures list.' };
    }
    if (!Array.isArray(candidate.chronicle) || candidate.chronicle.length > 100) {
      return { ok: false, error: 'Backup has an invalid chronicle list.' };
    }

    this.day = Math.max(1, Math.floor(candidate.day));
    this.timeOfDay =
      typeof candidate.timeOfDay === 'number' && Number.isFinite(candidate.timeOfDay)
        ? ((candidate.timeOfDay % 1) + 1) % 1
        : getLocalTimeOfDayInZone(this.timeZoneId);
    this.speed = candidate.speed === 0 ? 0 : 1;
    this.realTimeSynced = this.speed === 1;
    this.weather =
      candidate.weather === 'clear' ||
      candidate.weather === 'rain' ||
      candidate.weather === 'icy' ||
      candidate.weather === 'snow' ||
      candidate.weather === 'storm'
        ? candidate.weather
        : 'clear';
    const savedMode =
      candidate.weatherMode && ALLOWED_WEATHER_MODES.has(candidate.weatherMode)
        ? candidate.weatherMode
        : 'auto';
    this.weatherMode = savedMode === 'live' ? 'auto' : savedMode;
    this.weatherTimer =
      typeof candidate.weatherTimer === 'number' && Number.isFinite(candidate.weatherTimer)
        ? Math.max(60, candidate.weatherTimer)
        : 14400;
    this.weatherQueue = Array.isArray(candidate.weatherQueue) ? candidate.weatherQueue.slice(0, 16) : [];
    this.ensureForecastQueue();
    this.snowCover = typeof candidate.snowCover === 'number' ? Math.max(0, Math.min(1, candidate.snowCover)) : 0;
    this.iceCover = typeof candidate.iceCover === 'number' ? Math.max(0, Math.min(1, candidate.iceCover)) : 0;
    this.wetness = typeof candidate.wetness === 'number' ? Math.max(0, Math.min(1, candidate.wetness)) : 0;
    this.idCounter =
      typeof candidate.idCounter === 'number' && Number.isFinite(candidate.idCounter)
        ? Math.max(100, Math.floor(candidate.idCounter))
        : 500;
    this.resources = candidate.resources;
    this.structures = candidate.structures;
    this.chronicle = candidate.chronicle.slice(0, 32);
    this.homeZones = Array.isArray(candidate.homeZones) ? candidate.homeZones.slice(0, 32) : [];
    this.leaderId = typeof candidate.leaderId === 'string' ? candidate.leaderId : null;
    this.activeWorldEvent =
      candidate.activeWorldEvent && typeof candidate.activeWorldEvent === 'object'
        ? candidate.activeWorldEvent
        : null;
    this.gazette = Array.isArray(candidate.gazette) ? candidate.gazette.slice(0, 10) : [];
    this.seasonOverride =
      candidate.seasonOverride === 'spring' ||
      candidate.seasonOverride === 'summer' ||
      candidate.seasonOverride === 'autumn' ||
      candidate.seasonOverride === 'winter'
        ? candidate.seasonOverride
        : null;
    this.wildlife =
      Array.isArray(candidate.wildlife) && candidate.wildlife.length > 0
        ? candidate.wildlife.filter((w) => w && w.alive).slice(0, 40)
        : [];
    if (this.wildlife.length === 0) {
      this.seedInitialWildlife();
    }
    this.survivors = candidate.survivors.map((s, idx) => normalizeSurvivorState(s, idx));
    this.relocateEntitiesOutOfWater();
    this.addChronicle('World snapshot restored by the valley administrator.', 'milestone');
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
    return { ok: true };
  }

  public hasLockedLocation(): boolean {
    return (
      this.locationLocked ||
      (this.savedCoords !== null && (this.coordsSource === 'manual' || this.coordsSource === 'gps'))
    );
  }

  public isLocationLocked(): boolean {
    return this.locationLocked;
  }

  public setLocationLocked(locked: boolean) {
    if (locked && !this.savedCoords) return;
    this.locationLocked = locked;
    if (locked && this.coordsSource === 'auto') {
      this.coordsSource = 'manual';
    }
    this.addChronicle(
      locked
        ? `Home location locked to ${this.locationName} (stays pinned from any device).`
        : `Home location unlocked—you can now relocate Hearthvale.`,
      'neutral'
    );
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  public getSnapshot(includeMap = true): ServerWorldState {
    if (this.gazette.length === 0) {
      this.compileDailyGazette(this.day);
    }
    const base: ServerWorldState = {
      serverTimeMs: Date.now(),
      startedAtMs: this.startedAtMs,
      day: this.day,
      season: this.getCurrentSeason(),
      seasonOverride: this.seasonOverride,
      activeWorldEvent: this.activeWorldEvent,
      timeOfDay: this.timeOfDay,
      realTimeSynced: this.realTimeSynced,
      speed: this.speed,
      weather: this.weather,
      weatherMode: this.weatherMode,
      weatherTimer: this.weatherTimer,
      weatherQueue: this.weatherQueue,
      snowCover: this.snowCover,
      iceCover: this.iceCover,
      wetness: this.wetness,
      locationName: this.locationName,
      timeZoneId: this.timeZoneId,
      locationStatus: this.locationStatus,
      locationLocked: this.locationLocked,
      coordsSource: this.coordsSource,
      savedCoords: this.savedCoords,
      liveWeather: this.liveWeather,
      survivor: this.primarySurvivor,
      survivors: this.survivors,
      wildlife: this.wildlife.filter((w) => w.alive),
      leaderId: this.leaderId,
      homeZones: this.homeZones,
      resources: this.resources,
      structures: this.structures,
      chronicle: this.chronicle,
      gazette: this.gazette.slice(0, 10),
      brainStatus: this.brain.getStatus(),
      connectedObservers: this.connectedObservers,
      revision: this.revision,
    };
    if (includeMap) {
      base.mapProfile = this.mapProfile;
    }
    return base;
  }

  // =========================================================================
  // HOME ZONE TERRITORY PROTECTION & PLAYER AGENT SPAWNING
  // =========================================================================

  /**
   * Returns a blocking HomeZone if `(x, z)` (with optional blast margin) falls
   * inside another player's protected territory.
   */
  public getBlockingHomeZone(
    x: number,
    z: number,
    actorUid: string | null,
    margin = 0
  ): HomeZone | null {
    for (const zone of this.homeZones) {
      if (actorUid && zone.ownerUid === actorUid) continue;
      if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius + margin) {
        return zone;
      }
    }
    return null;
  }

  private findOpenDistrictSpot(
    preferredX?: number,
    preferredZ?: number,
    actorUid: string | null = null,
    zoneRadius = DEFAULT_HOME_ZONE_RADIUS
  ): { x: number; z: number } | null {
    if (
      typeof preferredX === 'number' &&
      typeof preferredZ === 'number' &&
      Number.isFinite(preferredX) &&
      Number.isFinite(preferredZ)
    ) {
      const clampedDist = Math.hypot(preferredX, preferredZ);
      if (
        clampedDist <= PLAYABLE_RADIUS - 3 &&
        isWalkable(preferredX, preferredZ) &&
        !this.getBlockingHomeZone(preferredX, preferredZ, actorUid, zoneRadius - 2.5)
      ) {
        return {
          x: Math.round(preferredX * 100) / 100,
          z: Math.round(preferredZ * 100) / 100,
        };
      }
      return null;
    }

    // Prefer open natural Valley Zones first (skip Meadow Heart founders camp unless others taken)
    const candidateZones = [...VALLEY_ZONES.slice(1), VALLEY_ZONES[0]];
    for (const preset of candidateZones) {
      if (
        isWalkable(preset.x, preset.z) &&
        !this.getBlockingHomeZone(preset.x, preset.z, actorUid, zoneRadius - 2.0)
      ) {
        return { x: preset.x, z: preset.z };
      }
    }

    // Fallback: pick a scenic walkable clearing anywhere inside the expandable valley
    for (let attempt = 0; attempt < 110; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * (PLAYABLE_RADIUS - 18);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isWalkable(x, z)) continue;
      if (this.getBlockingHomeZone(x, z, actorUid, zoneRadius - 2)) continue;
      const minGap = attempt < 55 ? 16 : 10;
      if (this.survivors.some((s) => s.alive && Math.hypot(s.homeX - x, s.homeZ - z) < minGap)) {
        continue;
      }
      return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
    }
    const safe = findNearestWalkableSpot(24, -18, 22);
    return { x: Math.round(safe.x * 100) / 100, z: Math.round(safe.z * 100) / 100 };
  }

  public spawnPlayerSurvivor(params: {
    uid: string;
    displayName: string;
    survivorName: string;
    tunicColor: string;
    zoneLabel?: string;
    x?: number;
    z?: number;
  }): { ok: boolean; error?: string; survivor?: SurvivorState; zone?: HomeZone } {
    const cleanName = params.survivorName.replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 24);
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, error: 'Enter a resident name (2–24 characters).' };
    }
    const color = /^#[0-9a-fA-F]{6}$/.test(params.tunicColor) ? params.tunicColor : '#4c7a52';
    const existingOwned = this.survivors.find((s) => s.ownerUid === params.uid && s.alive);
    if (existingOwned) {
      return {
        ok: false,
        error: `You already have ${existingOwned.name} living in Hearthvale.`,
      };
    }
    if (this.survivors.filter((s) => s.alive).length >= MAX_ALIVE_SURVIVORS) {
      return { ok: false, error: 'The valley is currently at full population capacity.' };
    }

    const spot = this.findOpenDistrictSpot(params.x, params.z, params.uid, DEFAULT_HOME_ZONE_RADIUS);
    if (!spot) {
      return {
        ok: false,
        error: 'That spot is unwalkable or overlaps another player’s Home Zone.',
      };
    }

    const prevGen = this.survivors
      .filter((s) => s.ownerUid === params.uid)
      .reduce((m, s) => Math.max(m, s.generation), 0);
    const id = this.nextId('resident');
    const newSurvivor = createInitialSurvivor(prevGen + 1, {
      id,
      name: cleanName,
      x: spot.x,
      z: spot.z,
      tunicColor: color,
      householdId: `hh_${params.uid}`,
      ownerUid: params.uid,
      ownerName: params.displayName.slice(0, 40),
    });

    this.survivors.push(newSurvivor);

    // Automatically claim or move the player's protected Home Zone onto their new homestead
    const cleanZoneLabel = (params.zoneLabel || `${cleanName}'s Homestead`)
      .replace(/[^\p{L}\p{N} ''-]/gu, '')
      .trim()
      .slice(0, 32) || `${cleanName}'s Homestead`;

    const zone = this.upsertHomeZoneInternal({
      uid: params.uid,
      ownerName: params.displayName.slice(0, 40),
      label: cleanZoneLabel,
      color,
      x: spot.x,
      z: spot.z,
    });

    this.addChronicle(
      `${cleanName} (guided by ${params.displayName}) settled in Hearthvale and claimed ${zone.label}!`,
      'milestone'
    );
    this.queueUrgentThink(newSurvivor.id);
    this.onFxBroadcast({ type: 'social', kind: 'partner', x: spot.x, z: spot.z });
    this.commitAction();
    return { ok: true, survivor: newSurvivor, zone };
  }

  /**
   * Spawn a full 5-settler squad with rolled random traits and player-chosen names inside a protected Home Zone.
   */
  public spawnPlayerSquad(params: {
    uid: string;
    displayName: string;
    members: SquadMemberDraft[];
    zoneLabel?: string;
    zoneColor?: string;
    x?: number;
    z?: number;
  }): { ok: boolean; error?: string; survivors?: SurvivorState[]; zone?: HomeZone } {
    const existingOwned = this.survivors.filter((s) => s.ownerUid === params.uid && s.alive);
    if (existingOwned.length >= 5) {
      return {
        ok: false,
        error: `Your 5-settler squad is already living in Hearthvale (${existingOwned.map((s) => s.name).join(', ')}).`,
      };
    }

    const rawMembers = Array.isArray(params.members) ? params.members.slice(0, 5) : [];
    const needed = Math.max(1, Math.min(5 - existingOwned.length, rawMembers.length || 5));
    if (this.survivors.filter((s) => s.alive).length + needed > MAX_ALIVE_SURVIVORS) {
      return { ok: false, error: 'The valley is currently at full population capacity.' };
    }

    const spot = this.findOpenDistrictSpot(params.x, params.z, params.uid, DEFAULT_HOME_ZONE_RADIUS);
    if (!spot) {
      return {
        ok: false,
        error: 'That spot is unwalkable or overlaps another player’s Home Zone.',
      };
    }

    const fallbackDraft = rollStarterSquadDraft();
    const validTraitSet = new Set<TraitId>(Object.keys(TRAIT_CATALOG) as TraitId[]);
    const baseColor =
      params.zoneColor && /^#[0-9a-fA-F]{6}$/.test(params.zoneColor)
        ? params.zoneColor
        : RESIDENT_TUNIC_PALETTE[3];
    const cleanZoneLabel =
      (params.zoneLabel || `${params.displayName.split(/\s+/)[0]}'s Camp`)
        .replace(/[^\p{L}\p{N} ''-]/gu, '')
        .trim()
        .slice(0, 32) || `${params.displayName.split(/\s+/)[0]}'s Camp`;

    const zone = this.upsertHomeZoneInternal({
      uid: params.uid,
      ownerName: params.displayName.slice(0, 40),
      label: cleanZoneLabel,
      color: baseColor,
      x: spot.x,
      z: spot.z,
    });

    const prevGen = this.survivors
      .filter((s) => s.ownerUid === params.uid)
      .reduce((m, s) => Math.max(m, s.generation), 0);

    const spawned: SurvivorState[] = [];
    for (let i = 0; i < needed; i++) {
      const m = rawMembers[i] || fallbackDraft[i];
      const cleanName =
        String(m?.name || fallbackDraft[i].name)
          .replace(/[^\p{L}\p{N} '-]/gu, '')
          .trim()
          .slice(0, 22) || fallbackDraft[i].name;
      const cleanNickname =
        typeof m?.nickname === 'string'
          ? m.nickname
              .replace(/[^\p{L}\p{N} '-]/gu, '')
              .trim()
              .slice(0, 18)
          : fallbackDraft[i].nickname;
      const cleanChildhood =
        typeof m?.childhood === 'string'
          ? m.childhood.trim().slice(0, 36)
          : fallbackDraft[i].childhood;
      const cleanAdulthood =
        typeof m?.adulthood === 'string'
          ? m.adulthood.trim().slice(0, 36)
          : fallbackDraft[i].adulthood;
      const traits = Array.isArray(m?.traits)
        ? (m.traits.filter((t) => validTraitSet.has(t as TraitId)).slice(0, 2) as TraitId[])
        : fallbackDraft[i].traits;
      const color =
        m?.appearance?.tunicColor && /^#[0-9a-fA-F]{6}$/.test(m.appearance.tunicColor)
          ? m.appearance.tunicColor
          : m?.tunicColor && /^#[0-9a-fA-F]{6}$/.test(m.tunicColor)
            ? m.tunicColor
            : RESIDENT_TUNIC_PALETTE[i % RESIDENT_TUNIC_PALETTE.length];
      const appearance = sanitizeAppearance(m?.appearance ?? fallbackDraft[i].appearance, color);
      const startAge =
        typeof m?.age === 'number' && Number.isFinite(m.age)
          ? Math.max(18, Math.min(75, Math.round(m.age)))
          : fallbackDraft[i].age ?? 28;
      const startingSkills = m?.startingSkills ?? fallbackDraft[i].startingSkills;

      const angle = (i / Math.max(1, needed)) * Math.PI * 2;
      const ox = spot.x + Math.cos(angle) * 2.4;
      const oz = spot.z + Math.sin(angle) * 2.4;
      const safe = isWalkable(ox, oz) ? { x: ox, z: oz } : findNearestWalkableSpot(spot.x, spot.z, 6);

      const resident = createInitialSurvivor(prevGen + 1, {
        id: this.nextId('resident'),
        name: cleanName,
        nickname: cleanNickname || undefined,
        startAge,
        childhood: cleanChildhood,
        adulthood: cleanAdulthood,
        x: Math.round(safe.x * 100) / 100,
        z: Math.round(safe.z * 100) / 100,
        tunicColor: appearance.tunicColor,
        appearance,
        startingSkills,
        householdId: `hh_${params.uid}`,
        ownerUid: params.uid,
        ownerName: params.displayName.slice(0, 40),
        traits: traits.length > 0 ? traits : fallbackDraft[i].traits,
      });
      resident.homeX = spot.x;
      resident.homeZ = spot.z;
      resident.thought = `Just dropped into ${cleanZoneLabel} with my tribe—time to build a fire and survive!`;
      resident.speechText = i === 0 ? `Alright everyone, let's get a fire going!` : null;
      resident.speechTimer = i === 0 ? 14 : 0;
      this.survivors.push(resident);
      spawned.push(resident);
    }

    for (const s of spawned) {
      this.queueUrgentThink(s.id);
    }
    this.addChronicle(
      `${params.displayName} founded "${zone.label}" with ${spawned.length} settlers (${spawned.map((s) => s.name).join(', ')})!`,
      'milestone'
    );
    this.onFxBroadcast({ type: 'social', kind: 'vote', x: spot.x, z: spot.z });
    this.commitAction();
    return { ok: true, survivors: spawned, zone };
  }

  public disbandPlayerTribe(uid: string): { ok: boolean; error?: string } {
    const owned = this.survivors.filter((s) => s.ownerUid === uid);
    const zone = this.homeZones.find((z) => z.ownerUid === uid);
    if (owned.length === 0 && !zone) {
      return { ok: false, error: 'You do not have a tribe in Hearthvale Valley yet.' };
    }
    const hhId = `hh_${uid}`;
    const ownedIds = new Set(owned.map((s) => s.id));
    this.survivors = this.survivors.filter((s) => s.ownerUid !== uid);
    this.homeZones = this.homeZones.filter((z) => z.ownerUid !== uid);
    this.structures = this.structures.filter((st) => st.householdId !== hhId);
    if (this.leaderId && ownedIds.has(this.leaderId)) {
      this.leaderId = null;
      this.electionTimer = 45;
    }
    this.addChronicle(
      `Tribe "${zone?.label || 'Wanderers'}" packed up and left Hearthvale Valley, reopening their clearing.`,
      'neutral'
    );
    this.commitAction();
    return { ok: true };
  }

  public renamePlayerSurvivor(params: {
    uid: string;
    survivorId: string;
    newName: string;
  }): { ok: boolean; error?: string; survivor?: SurvivorState } {
    const target = this.survivors.find((s) => s.id === params.survivorId && s.ownerUid === params.uid);
    if (!target) {
      return { ok: false, error: 'You can only rename settlers from your own squad.' };
    }
    const clean = params.newName.replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 22);
    if (clean.length < 2) {
      return { ok: false, error: 'Enter a name with 2–22 characters.' };
    }
    const oldName = target.name;
    target.name = clean;
    for (const s of this.survivors) {
      if (s.partnerId === target.id) {
        s.partnerName = clean;
      }
    }
    this.addChronicle(`${oldName} is now known as ${clean}.`, 'neutral');
    this.commitAction();
    return { ok: true, survivor: target };
  }

  public renameHomeZone(params: {
    uid: string;
    label: string;
    color?: string;
  }): { ok: boolean; error?: string; zone?: HomeZone } {
    const zone = this.homeZones.find((z) => z.ownerUid === params.uid);
    if (!zone) {
      return { ok: false, error: 'Claim or found a tribe zone first before renaming it.' };
    }
    const clean = params.label
      .replace(/[^\p{L}\p{N} ''-]/gu, '')
      .trim()
      .slice(0, 32);
    if (clean.length < 2) {
      return { ok: false, error: 'Enter a tribe name with 2–32 characters.' };
    }
    const oldLabel = zone.label;
    zone.label = clean;
    if (params.color && /^#[0-9a-fA-F]{6}$/.test(params.color)) {
      zone.color = params.color;
    }
    this.addChronicle(`Tribe "${oldLabel}" is now known as "${clean}".`, 'milestone');
    this.commitAction();
    return { ok: true, zone };
  }

  public claimOrMoveHomeZone(params: {
    uid: string;
    displayName: string;
    label: string;
    color: string;
    x: number;
    z: number;
  }): { ok: boolean; error?: string; zone?: HomeZone } {
    if (!Number.isFinite(params.x) || !Number.isFinite(params.z)) {
      return { ok: false, error: 'Invalid coordinates.' };
    }
    if (Math.hypot(params.x, params.z) > PLAYABLE_RADIUS - 3 || !isWalkable(params.x, params.z)) {
      return { ok: false, error: 'Pick a dry, walkable spot inside the valley.' };
    }
    const blocking = this.getBlockingHomeZone(
      params.x,
      params.z,
      params.uid,
      DEFAULT_HOME_ZONE_RADIUS - 2.0
    );
    if (blocking) {
      return {
        ok: false,
        error: `Too close to ${blocking.ownerName}’s protected Home Zone.`,
      };
    }

    const cleanLabel =
      params.label
        .replace(/[^\p{L}\p{N} ''-]/gu, '')
        .trim()
        .slice(0, 32) || `${params.displayName}'s Zone`;
    const color = /^#[0-9a-fA-F]{6}$/.test(params.color) ? params.color : '#e5a94c';

    const zone = this.upsertHomeZoneInternal({
      uid: params.uid,
      ownerName: params.displayName.slice(0, 40),
      label: cleanLabel,
      color,
      x: Math.round(params.x * 100) / 100,
      z: Math.round(params.z * 100) / 100,
    });

    // Update player's own AI home anchor if they have one
    for (const s of this.survivors) {
      if (s.ownerUid === params.uid && s.alive) {
        s.homeX = zone.x;
        s.homeZ = zone.z;
      }
    }

    this.addChronicle(
      `${params.displayName} claimed protected Home Zone "${zone.label}".`,
      'blessing'
    );
    this.onFxBroadcast({ type: 'spawn', kind: 'crate', x: zone.x, z: zone.z, blessed: true });
    this.commitAction();
    return { ok: true, zone };
  }

  private upsertHomeZoneInternal(cfg: {
    uid: string;
    ownerName: string;
    label: string;
    color: string;
    x: number;
    z: number;
  }): HomeZone {
    const existing = this.homeZones.find((z) => z.ownerUid === cfg.uid);
    if (existing) {
      existing.ownerName = cfg.ownerName;
      existing.label = cfg.label;
      existing.color = cfg.color;
      existing.x = cfg.x;
      existing.z = cfg.z;
      return existing;
    }
    const created: HomeZone = {
      id: cfg.uid,
      ownerUid: cfg.uid,
      ownerName: cfg.ownerName,
      label: cfg.label,
      color: cfg.color,
      x: cfg.x,
      z: cfg.z,
      radius: DEFAULT_HOME_ZONE_RADIUS,
      createdAt: Date.now(),
    };
    this.homeZones.push(created);
    return created;
  }

  // =========================================================================
  // WEATHER & LOCATION SYNC (RUNS 24/7 EVEN WITH ZERO BROWSERS OPEN)
  // =========================================================================

  public async setLocationCoords(
    lat: number,
    lng: number,
    source: 'manual' | 'gps' | 'auto',
    switchToLive = true,
    lockAfterSet = false
  ): Promise<boolean> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;

    if (this.locationLocked && !lockAfterSet) {
      return false;
    }
    if (source === 'auto' && this.hasLockedLocation()) {
      return false;
    }

    this.savedCoords = { lat, lng };
    this.coordsSource = source;
    if (lockAfterSet) {
      this.locationLocked = true;
    }
    if (switchToLive) {
      this.weatherMode = 'live';
      this.realTimeSynced = true;
      this.speed = 1;
    }
    const ok = await this.refreshWeatherFromCoords(lat, lng, false);
    this.saveToDisk();
    this.broadcastState();
    return ok;
  }

  public async refreshMapProfileFromCoords(
    _lat: number,
    _lng: number,
    _locationName: string,
    _silent: boolean
  ): Promise<boolean> {
    // Dedicated Hearthvale Valley terrain stays consistent for all players worldwide
    this.mapProfile = null;
    setActiveMapProfile(null);
    return false;
  }

  private relocateEntitiesOutOfWater() {
    for (const s of this.survivors) {
      if (!isWalkable(s.x, s.z)) {
        const safe = findNearestWalkableSpot(s.x, s.z, 16);
        s.x = safe.x;
        s.z = safe.z;
        s.targetX = safe.x;
        s.targetZ = safe.z;
      }
      if (!isWalkable(s.homeX, s.homeZ)) {
        const safeHome = findNearestWalkableSpot(s.homeX, s.homeZ, 16);
        s.homeX = safeHome.x;
        s.homeZ = safeHome.z;
      }
    }
    for (const st of this.structures) {
      if (!isWalkable(st.x, st.z)) {
        const safe = findNearestWalkableSpot(st.x, st.z, 14);
        st.x = safe.x;
        st.z = safe.z;
      }
    }
    for (const r of this.resources) {
      if (!isWalkable(r.x, r.z)) {
        const safe = findNearestWalkableSpot(r.x, r.z, 12);
        r.x = safe.x;
        r.z = safe.z;
      }
    }
  }

  public async refreshWeatherFromCoords(lat: number, lng: number, silent: boolean): Promise<boolean> {
    try {
      const data = await this.fetchWeather(lat, lng);
      if (!data) {
        this.locationStatus = this.liveWeather ? 'live' : 'fallback';
        return false;
      }

      this.liveWeather = data;
      this.savedCoords = { lat: data.lat, lng: data.lng };
      this.locationName = data.locationName || 'Local Area';
      this.timeZoneId = data.timeZoneId || this.timeZoneId || 'UTC';
      this.locationStatus = 'live';

      if (this.weatherMode === 'live') {
        const prevWeather = this.weather;
        this.weather = data.current.weather;
        if (this.realTimeSynced) {
          this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
        }
        if (!silent) {
          if (this.weather === 'snow') this.snowCover = Math.max(this.snowCover, 0.72);
          if (this.weather === 'icy') this.iceCover = Math.max(this.iceCover, 0.8);
          if (this.weather === 'rain' || this.weather === 'storm') {
            this.wetness = Math.max(this.wetness, 0.75);
          }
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
      this.revision++;
      this.dirty = true;
      return true;
    } catch {
      this.locationStatus = this.liveWeather ? 'live' : 'fallback';
      return false;
    }
  }

  // =========================================================================
  // VALIDATED PLAYER MUTATIONS (SERVER-AUTHORITATIVE)
  // =========================================================================

  public setSpeed(speed: number) {
    if (!ALLOWED_SPEEDS.has(speed)) return;
    this.speed = speed;
    this.realTimeSynced = speed === 1;
    if (this.realTimeSynced) {
      this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
    }
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  public setWeatherMode(mode: WeatherMode) {
    if (!ALLOWED_WEATHER_MODES.has(mode)) return;
    this.weatherMode = mode;
    if (mode === 'live') {
      if (this.liveWeather) {
        this.weather = this.liveWeather.current.weather;
        this.addChronicle(
          `Returned to live weather in ${this.locationName} (${this.liveWeather.current.tempC}°C · ${this.liveWeather.current.conditionText}).`,
          'neutral'
        );
      } else if (this.savedCoords) {
        void this.refreshWeatherFromCoords(this.savedCoords.lat, this.savedCoords.lng, false);
      }
    } else if (mode === 'auto') {
      this.ensureForecastQueue();
      this.addChronicle('Simulated weather cycles resumed over Hearthvale.', 'neutral');
    } else {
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
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  public reincarnateSurvivor() {
    const anyAlive = this.survivors.some((s) => s.alive);
    if (!anyAlive) {
      this.welcomeNewGeneration(
        'A fresh generation of winter-hardy travelers arrived to rekindle Hearthvale’s hearths.'
      );
      this.speed = 1;
      this.realTimeSynced = true;
      this.onFxBroadcast({ type: 'sound', kind: 'bless' });
      this.revision++;
      this.saveToDisk();
      this.broadcastState();
      return;
    }

    const primary = this.primarySurvivor;
    if (!primary || primary.alive) return;
    const nextGen = primary.generation + 1;
    const reborn = createInitialSurvivor(nextGen, {
      id: `survivor_${nextGen}`,
      x: 1.2,
      z: 1.6,
      householdId: primary.householdId,
    });
    this.survivors[0] = reborn;
    this.speed = 1;
    this.realTimeSynced = true;
    this.addChronicle(
      `${reborn.name} (Generation ${nextGen}) wandered into the valley to carry on the legacy.`,
      'milestone'
    );
    this.onFxBroadcast({ type: 'sound', kind: 'bless' });
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  private welcomeNewGeneration(reasonText: string) {
    const maxGen = this.survivors.reduce((acc, s) => Math.max(acc, s.generation || 1), 1);
    const nextGen = maxGen + 1;
    const prevHouseholds = Array.from(
      new Set(this.survivors.map((s) => s.householdId).filter(Boolean))
    );
    const campHh = prevHouseholds[0] || 'hh_founders';
    const hhAnchor = this.structures.find(
      (st) => st.buildProgress >= 1 && st.kind !== 'gravestone'
    );
    const centerX = hhAnchor ? hhAnchor.x : 0.6;
    const centerZ = hhAnchor ? hhAnchor.z : 1.0;

    const baseNames: string[] = [];
    for (let i = 0; i < 5; i++) {
      baseNames.push(SURVIVOR_NAMES[((nextGen - 1) * 5 + i) % SURVIVOR_NAMES.length]);
    }
    const drafts = rollStarterSquadDraft(baseNames);
    const newcomers: SurvivorState[] = [];
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      const angle = (i / drafts.length) * Math.PI * 2;
      const rawX = centerX + Math.cos(angle) * 3.4;
      const rawZ = centerZ + Math.sin(angle) * 3.4;
      const spot = isWalkable(rawX, rawZ)
        ? { x: rawX, z: rawZ }
        : findNearestWalkableSpot(rawX, rawZ, 16);
      const resident = createInitialSurvivor(nextGen, {
        id: this.nextId(`gen${nextGen}`),
        name: d.name,
        x: Math.round(spot.x * 100) / 100,
        z: Math.round(spot.z * 100) / 100,
        tunicColor: d.tunicColor,
        householdId: campHh,
        traits: d.traits,
      });
      resident.homeX = centerX;
      resident.homeZ = centerZ;
      resident.inventory.wood = 4;
      resident.inventory.food = 4;
      resident.thought = 'Arriving in Hearthvale together—we need fire, tools, and shelter!';
      newcomers.push(resident);
    }

    for (const st of this.structures) {
      if (st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel < 70) {
        st.fuel = 80;
      }
    }

    this.survivors = newcomers;
    this.leaderId = null;
    this.electionTimer = 60;
    this.emptyValleyTimer = 0;
    this.addChronicle(reasonText, 'milestone');
  }

  public resetWorld() {
    this.seedInitialWorld(true);
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  public applyGodPower(
    tool: GodTool,
    rawX: number,
    rawZ: number,
    actorUid: string | null = null
  ): { allowed: boolean; ownerName?: string } {
    if (!Number.isFinite(rawX) || !Number.isFinite(rawZ)) return { allowed: false };
    const dist = Math.hypot(rawX, rawZ);
    if (dist > PLAYABLE_RADIUS + 3) return { allowed: false };
    const x = Math.round(rawX * 100) / 100;
    const z = Math.round(rawZ * 100) / 100;

    // Enforce protected Home Zones (with extra margin for area-of-effect meteors)
    const margin = tool === 'meteor' ? 4.8 : tool === 'smite' ? 1.5 : 0;
    const blockingZone = this.getBlockingHomeZone(x, z, actorUid, margin);
    if (blockingZone) {
      return { allowed: false, ownerName: blockingZone.ownerName };
    }

    const reactNearbyResidents = (msg: string, moodBoost: number, triggerCrate = false) => {
      for (const s of this.survivors) {
        if (!s.alive) continue;
        if (Math.hypot(s.x - x, s.z - z) < 16) {
          s.blessingsReceived++;
          s.thought = msg;
          s.needs.mood = Math.min(100, s.needs.mood + moodBoost);
          if (triggerCrate) s.decisionCooldown = 0;
        }
      }
    };

    if (tool === 'tree') {
      if (!isWalkable(x, z) || this.resources.length >= 160) return { allowed: false };
      const kind: ResourceKind = Math.random() > 0.45 ? 'pine' : 'oak';
      this.spawnResource(kind, x, z, true, false);
      reactNearbyResidents('A towering tree sprouted right before my eyes!', 6);
      this.addChronicle(
        `A lush ${kind === 'pine' ? 'pine' : 'oak'} tree sprouted in the meadow.`,
        'blessing'
      );
      this.onFxBroadcast({ type: 'spawn', kind, x, z, blessed: true });
      this.commitAction();
      return { allowed: true };
    }

    if (tool === 'berries') {
      if (!isWalkable(x, z) || this.resources.length >= 160) return { allowed: false };
      this.spawnResource('berries', x, z, true, false);
      reactNearbyResidents('Fresh berry bushes bloomed nearby! We will not starve.', 9);
      this.addChronicle('A wild berry bush blossomed in the valley.', 'blessing');
      this.onFxBroadcast({ type: 'spawn', kind: 'berries', x, z, blessed: true });
      this.commitAction();
      return { allowed: true };
    }

    if (tool === 'rock') {
      if (!isWalkable(x, z) || this.resources.length >= 160) return { allowed: false };
      this.spawnResource('rock', x, z, true, false);
      this.addChronicle('A mossy stone outcrop emerged from the earth.', 'blessing');
      this.onFxBroadcast({ type: 'spawn', kind: 'rock', x, z, blessed: true });
      this.commitAction();
      return { allowed: true };
    }

    if (tool === 'crate') {
      if (!isWalkable(x, z) || this.resources.length >= 160) return { allowed: false };
      this.spawnResource('crate', x, z, true, false);
      reactNearbyResidents('A supply crate fell from the heavens! Let me open it.', 10, true);
      this.addChronicle('A blessed supply crate descended into the clearing.', 'blessing');
      this.onFxBroadcast({ type: 'spawn', kind: 'crate', x, z, blessed: true });
      this.commitAction();
      return { allowed: true };
    }

    if (tool === 'smite') {
      this.executeSmite(x, z);
      return { allowed: true };
    }

    if (tool === 'meteor') {
      this.launchMeteor(x, z);
      return { allowed: true };
    }

    return { allowed: false };
  }

  private commitAction() {
    this.revision++;
    this.saveToDisk();
    this.broadcastState();
  }

  private executeSmite(x: number, z: number) {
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
      const hitCoords = { x: hitStructure.x, z: hitStructure.z };
      this.destroyStructure(hitStructure, 'struck down by divine lightning');
      this.onFxBroadcast({ type: 'smite', x, z, hitStructure: hitCoords, hitResource: null });
      this.commitAction();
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

    let hitResourceFx: { x: number; z: number; kind: ResourceKind } | null = null;
    if (hitRes) {
      hitResourceFx = { x: hitRes.x, z: hitRes.z, kind: hitRes.kind };
      this.removeResource(hitRes);
      this.addChronicle(`Divine lightning shattered a ${hitRes.kind} in the meadow.`, 'disaster');
    }

    this.applyDisasterShockToSurvivors(x, z, 5.2, 26);
    this.onFxBroadcast({ type: 'smite', x, z, hitStructure: null, hitResource: hitResourceFx });
    this.commitAction();
  }

  private launchMeteor(tx: number, tz: number) {
    this.addChronicle('A blazing meteor streaked out of the heavens!', 'disaster');
    this.onFxBroadcast({ type: 'meteor_launch', x: tx, z: tz });
    this.revision++;
    this.broadcastState();

    const timer = setTimeout(() => {
      this.pendingTimeouts.delete(timer);
      this.detonateMeteor(tx, tz);
    }, 720);
    this.pendingTimeouts.add(timer);
  }

  private detonateMeteor(x: number, z: number) {
    const blastRadius = 5.2;
    const doomedStructures = this.structures.filter(
      (s) =>
        s.kind !== 'gravestone' &&
        Math.hypot(s.x - x, s.z - z) < blastRadius + STRUCTURE_BLUEPRINTS[s.kind].radius * 0.6
    );
    const destroyedStructures = doomedStructures.map((st) => ({ x: st.x, z: st.z }));
    for (const st of doomedStructures) {
      this.destroyStructure(st, 'obliterated by a falling meteor');
    }

    const doomedResources = this.resources.filter(
      (r) => Math.hypot(r.x - x, r.z - z) < blastRadius
    );
    for (const r of doomedResources) {
      this.removeResource(r);
    }

    if (isWalkable(x, z)) {
      this.spawnResource('rock', x, z, false, false);
    }

    this.applyDisasterShockToSurvivors(x, z, 7.8, 38);
    this.onFxBroadcast({ type: 'meteor_impact', x, z, destroyedStructures });
    this.commitAction();
  }

  private destroyStructure(st: WorldStructure, reason: string) {
    const idx = this.structures.findIndex((s) => s.id === st.id);
    if (idx >= 0) this.structures.splice(idx, 1);

    const bpName = STRUCTURE_BLUEPRINTS[st.kind].name;
    this.addChronicle(`The ${bpName} was ${reason}!`, 'disaster');

    for (const s of this.survivors) {
      if (!s.alive) continue;
      if (st.householdId && s.householdId !== st.householdId && Math.hypot(s.x - st.x, s.z - st.z) > 12) {
        continue;
      }
      s.disastersEndured++;
      s.needs.mood = Math.max(5, s.needs.mood - 24);
      s.action = 'grieving';
      s.actionLabel = `Surveying ruined ${bpName}`;
      s.thought = `Our ${bpName} is gone! Hours of work shattered... We will have to rebuild.`;
      s.targetX = st.x + 1.8;
      s.targetZ = st.z + 1.8;
      s.targetEntityId = null;
      s.actionTimer = 45;
      s.decisionCooldown = 0.5;
    }
  }

  private applyDisasterShockToSurvivors(x: number, z: number, radius: number, maxDamage: number) {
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

  // =========================================================================
  // 24/7 SIMULATION TICK LOOP
  // =========================================================================

  private tick() {
    const now = Date.now();
    const realDt = Math.min(2.0, Math.max(0.05, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;

    if (this.speed > 0) {
      const simDt = realDt * this.speed;
      this.stepSimulationCore(simDt, realDt, false);
      this.pumpSettlerBrains(now, false);
      this.revision++;
      this.dirty = true;
    }

    if (this.connectedObservers > 0) {
      this.broadcastState();
    }

    if (this.dirty && now - this.lastSaveMs >= SAVE_INTERVAL_MS) {
      this.saveToDisk();
    }
  }

  // =========================================================================
  // GEMINI AUTONOMOUS SETTLER BRAINS (STAGGERED NON-BLOCKING SCHEDULER)
  // =========================================================================

  private queueUrgentThink(survivorId: string, front = false) {
    if (!survivorId) return;
    this.urgentThinkQueue = this.urgentThinkQueue.filter((id) => id !== survivorId);
    if (front) {
      this.urgentThinkQueue.unshift(survivorId);
    } else {
      this.urgentThinkQueue.push(survivorId);
    }
  }

  public requestSettlerThought(survivorId: string): boolean {
    const target = this.survivors.find((s) => s.id === survivorId && s.alive);
    if (!target || !this.brain.isEnabled()) return false;
    const now = Date.now();
    const lastManual = this.manualThinkCooldownById.get(survivorId) ?? 0;
    if (now - lastManual < 8_000) return false;
    this.manualThinkCooldownById.set(survivorId, now);
    this.queueUrgentThink(survivorId, true);
    this.pumpSettlerBrains(now, true);
    return true;
  }

  public whisperToSettler(
    survivorId: string,
    rawMessage: string
  ): { ok: boolean; error?: string; survivorName?: string } {
    const target = this.survivors.find((s) => s.id === survivorId && s.alive);
    if (!target) {
      return { ok: false, error: 'Settler not found.' };
    }
    const clean = String(rawMessage || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    if (clean.length < 2) {
      return { ok: false, error: 'Whisper a short thought (2–140 characters).' };
    }
    target.pendingWhisper = clean;
    target.thought = `A quiet gut feeling just crossed my mind: "${clean}"`;
    this.queueUrgentThink(target.id, true);
    this.pumpSettlerBrains(Date.now(), true);
    this.dirty = true;
    this.revision++;
    if (this.connectedObservers > 0) {
      this.broadcastState();
    }
    return { ok: true, survivorName: target.name };
  }

  private getDayPhaseLabel(): string {
    const t = this.timeOfDay;
    if (t >= 0.21 && t < 0.31) return 'Dawn';
    if (t >= 0.31 && t < 0.69) return 'Daylight';
    if (t >= 0.69 && t < 0.81) return 'Dusk';
    return 'Night';
  }

  private buildBrainWorldSnapshot(householdId: string): BrainWorldSnapshot {
    const matchingZone = this.homeZones.find((z) => `hh_${z.ownerUid}` === householdId);
    const factionMember = this.survivors.find((s) => s.householdId === householdId && s.factionName);
    return {
      day: this.day,
      season: this.getCurrentSeason(),
      activeEventTitle: this.activeWorldEvent?.title ?? null,
      timeStr: this.formatClock(),
      dayPhaseLabel: this.getDayPhaseLabel(),
      weather: this.weather,
      temperatureC: this.computeCurrentTemperatureC(),
      structures: this.structures,
      tribeLabel: factionMember?.factionName || matchingZone?.label,
    };
  }

  private pumpSettlerBrains(nowMs: number, forceImmediate: boolean) {
    if (this.brainInFlight || !this.brain.isReadyNow(nowMs)) return;

    const alive = this.survivors.filter((s) => s.alive);
    if (alive.length === 0) return;

    // 1. Drain urgent queue (newly spawned tribes, whispers, or player-requested thoughts)
    while (this.urgentThinkQueue.length > 0) {
      const nextId = this.urgentThinkQueue[0];
      const found = alive.find((s) => s.id === nextId);
      if (!found) {
        this.urgentThinkQueue.shift();
        continue;
      }
      if (!forceImmediate && nowMs - this.lastBrainDispatchMs < 3_500) {
        return;
      }
      this.urgentThinkQueue.shift();
      void this.runSettlerThought(found.id);
      return;
    }

    // Smart AI Idle Sleep: skip background Gemini calls when 0 viewers are connected
    if (this.brain.isIdleSleeping()) return;

    // 2. Round-robin or batched reflection so settlers stay lively while slashing API calls
    const intervalMs = this.brain.getIntervalMs();
    if (nowMs - this.lastBrainDispatchMs < Math.min(intervalMs, 24_000)) return;

    const due: SurvivorState[] = [];
    for (const s of alive) {
      if (s.action === 'fleeing' || s.action === 'dead') continue;
      const lastTs = s.brainLastThoughtAtMs ?? 0;
      if (nowMs - lastTs < intervalMs) continue;
      due.push(s);
    }
    due.sort((a, b) => (a.brainLastThoughtAtMs ?? 0) - (b.brainLastThoughtAtMs ?? 0));

    if (due.length === 0) return;

    if (this.brain.isBatchModeEnabled() && due.length >= 2) {
      void this.runSettlerBatchThoughts(due.slice(0, 4).map((s) => s.id));
    } else {
      void this.runSettlerThought(due[0].id);
    }
  }

  private async runSettlerBatchThoughts(survivorIds: string[]) {
    const initialList = survivorIds
      .map((id) => this.survivors.find((s) => s.id === id && s.alive))
      .filter((s): s is SurvivorState => Boolean(s));
    if (initialList.length === 0) return;

    this.brainInFlight = true;
    this.lastBrainDispatchMs = Date.now();
    try {
      const whisperMap = new Map<string, string | null>();
      for (const s of initialList) {
        whisperMap.set(s.id, s.pendingWhisper ?? null);
      }
      const batchResults = await this.brain.thinkForSettlerBatch(
        initialList,
        this.survivors,
        this.buildBrainWorldSnapshot(initialList[0].householdId)
      );
      const now = Date.now();
      let anyUpdated = false;
      for (const [sid, result] of Object.entries(batchResults)) {
        const s = this.survivors.find((x) => x.id === sid && x.alive);
        if (!s) continue;
        const consumedWhisper = whisperMap.get(sid) ?? null;
        if (consumedWhisper && s.pendingWhisper === consumedWhisper) {
          s.pendingWhisper = null;
        }
        s.brainLastThoughtAtMs = now;
        s.personalitySummary = result.personalityNote;
        s.personalGoal = result.personalGoal;
        s.thought = result.thought;

        const targetPeer = result.targetPersonName
          ? this.survivors.find(
              (o) =>
                o.id !== s.id &&
                o.alive &&
                o.name.toLowerCase() === result.targetPersonName.toLowerCase()
            )
          : null;

        const safeFocus =
          s.lifeStage === 'child' && (result.focus === 'streak' || result.focus === 'breakaway')
            ? 'explore'
            : result.focus;

        s.aiDirective = {
          focus: safeFocus,
          targetSurvivorId: targetPeer?.id ?? null,
          reason: result.thought,
          expiresAtMs: now + 180_000 + Math.floor(Math.random() * 60_000),
        };

        if (safeFocus === 'streak' && !s.isStreaking) {
          s.isStreaking = true;
          this.addChronicle(
            `${s.name} tossed their clothes aside and started streaking across camp!`,
            'neutral'
          );
        } else if (safeFocus === 'dress' && s.isStreaking) {
          s.isStreaking = false;
          this.addChronicle(`${s.name} finally put their clothes back on.`, 'neutral');
        }

        if (result.speech) {
          setSpeech(s, result.speech, 14);
        }

        if (result.memorySummary) {
          pushSettlerMemory(s, {
            day: this.day,
            timeStr: this.formatClock(),
            withId: targetPeer?.id,
            withName: targetPeer?.name,
            summary: result.memorySummary,
            sentiment: result.sentiment,
          });
        }

        const inEmergency =
          s.needs.hunger < 30 ||
          s.needs.warmth < 30 ||
          s.needs.energy < 20 ||
          s.action === 'sleeping' ||
          s.action === 'fleeing';
        if (!inEmergency) {
          s.decisionCooldown = 0;
          s.actionTimer = Math.min(s.actionTimer, 0.25);
        }
        anyUpdated = true;
      }

      if (anyUpdated) {
        this.dirty = true;
        this.revision++;
        if (this.connectedObservers > 0) {
          this.broadcastState();
        }
      }
    } finally {
      this.brainInFlight = false;
    }
  }

  private async runSettlerThought(survivorId: string) {
    const initial = this.survivors.find((s) => s.id === survivorId && s.alive);
    if (!initial) return;

    this.brainInFlight = true;
    this.lastBrainDispatchMs = Date.now();
    try {
      const consumedWhisper = initial.pendingWhisper ?? null;
      const result = await this.brain.thinkForSettler(
        initial,
        this.survivors,
        this.buildBrainWorldSnapshot(initial.householdId)
      );
      if (!result) return;

      const s = this.survivors.find((x) => x.id === survivorId && x.alive);
      if (!s) return;

      // Clear whisper once Gemini has reflected on it
      if (consumedWhisper && s.pendingWhisper === consumedWhisper) {
        s.pendingWhisper = null;
      }

      const now = Date.now();
      s.brainLastThoughtAtMs = now;
      s.personalitySummary = result.personalityNote;
      s.personalGoal = result.personalGoal;
      s.thought = result.thought;

      const targetPeer = result.targetPersonName
        ? this.survivors.find(
            (o) =>
              o.id !== s.id &&
              o.alive &&
              o.name.toLowerCase() === result.targetPersonName.toLowerCase()
          )
        : null;

      const safeFocus =
        s.lifeStage === 'child' && (result.focus === 'streak' || result.focus === 'breakaway')
          ? 'explore'
          : result.focus;

      s.aiDirective = {
        focus: safeFocus,
        targetSurvivorId: targetPeer?.id ?? null,
        reason: result.thought,
        expiresAtMs: now + 180_000 + Math.floor(Math.random() * 60_000),
      };

      if (safeFocus === 'streak' && !s.isStreaking) {
        s.isStreaking = true;
        this.addChronicle(
          `${s.name} tossed their clothes aside and started streaking across camp!`,
          'neutral'
        );
      } else if (safeFocus === 'dress' && s.isStreaking) {
        s.isStreaking = false;
        this.addChronicle(`${s.name} finally put their clothes back on.`, 'neutral');
      }

      if (result.speech) {
        setSpeech(s, result.speech, 14);
      }

      if (result.memorySummary) {
        pushSettlerMemory(s, {
          day: this.day,
          timeStr: this.formatClock(),
          withId: targetPeer?.id,
          withName: targetPeer?.name,
          summary: result.memorySummary,
          sentiment: result.sentiment,
        });
      }

      // Immediately pivot onto the new Gemini focus unless in an active survival emergency
      const inEmergency =
        s.needs.hunger < 30 ||
        s.needs.warmth < 30 ||
        s.needs.energy < 20 ||
        s.action === 'fleeing' ||
        s.action === 'grieving' ||
        s.action === 'arguing' ||
        s.action === 'trading';
      if (!inEmergency) {
        s.action = 'idle';
        s.decisionCooldown = 0.2;
      }

      this.dirty = true;
      this.revision++;
      if (this.connectedObservers > 0) {
        this.broadcastState();
      }
    } finally {
      this.brainInFlight = false;
    }
  }

  private async runAiConversation(
    idA: string,
    idB: string,
    kind: 'chat' | 'trade' | 'partner' | 'child' | 'argue' | 'vote'
  ) {
    const initA = this.survivors.find((s) => s.id === idA && s.alive);
    const initB = this.survivors.find((s) => s.id === idB && s.alive);
    if (!initA || !initB) return;

    this.brainInFlight = true;
    this.lastConvoBrainMs = Date.now();
    this.lastBrainDispatchMs = Date.now();
    try {
      const result = await this.brain.converseBetweenSettlers(
        initA,
        initB,
        kind,
        this.buildBrainWorldSnapshot(initA.householdId)
      );
      if (!result) return;

      const a = this.survivors.find((s) => s.id === idA && s.alive);
      const b = this.survivors.find((s) => s.id === idB && s.alive);
      if (!a || !b) return;

      // Deliver natural 2-way dialogue: A speaks immediately, B replies 3.2s later
      setSpeech(a, result.lineA, 14);
      const replyTimer = setTimeout(() => {
        this.pendingTimeouts.delete(replyTimer);
        const liveB = this.survivors.find((s) => s.id === idB && s.alive);
        if (liveB) {
          setSpeech(liveB, result.lineB, 14);
          this.revision++;
          if (this.connectedObservers > 0) {
            this.broadcastState();
          }
        }
      }, 3200);
      this.pendingTimeouts.add(replyTimer);

      const curAB = a.relationships[b.id] ?? 0;
      const curBA = b.relationships[a.id] ?? 0;
      a.relationships[b.id] = Math.max(-100, Math.min(100, curAB + result.relationshipDelta));
      b.relationships[a.id] = Math.max(-100, Math.min(100, curBA + result.relationshipDelta));
      a.needs.mood = Math.max(5, Math.min(100, a.needs.mood + result.moodDeltaA));
      b.needs.mood = Math.max(5, Math.min(100, b.needs.mood + result.moodDeltaB));

      if (!a.opinions) a.opinions = {};
      if (!b.opinions) b.opinions = {};
      if (result.opinionAofB) a.opinions[b.id] = result.opinionAofB;
      if (result.opinionBofA) b.opinions[a.id] = result.opinionBofA;

      const timeStr = this.formatClock();
      pushSettlerMemory(a, {
        day: this.day,
        timeStr,
        withId: b.id,
        withName: b.name,
        summary: result.memoryA,
        sentiment: result.sentiment,
      });
      pushSettlerMemory(b, {
        day: this.day,
        timeStr,
        withId: a.id,
        withName: a.name,
        summary: result.memoryB,
        sentiment: result.sentiment,
      });

      a.thought = result.memoryA;
      b.thought = result.memoryB;

      if (result.chronicleNote) {
        const tone =
          result.sentiment === 'negative'
            ? 'danger'
            : result.sentiment === 'positive'
              ? 'blessing'
              : 'neutral';
        this.addChronicle(result.chronicleNote, tone);
      }

      this.dirty = true;
      this.revision++;
      if (this.connectedObservers > 0) {
        this.broadcastState();
      }
    } finally {
      this.brainInFlight = false;
    }
  }

  private broadcastState() {
    this.onTickBroadcast(this.getSnapshot(false));
  }

  private stepSimulationCore(simDt: number, visualDt: number, isOfflineCatchup: boolean) {
    // 1. Advance age & real-time local clock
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
        const prevSeason = this.getCurrentSeason();
        this.compileDailyGazette(this.day);
        this.day += 1;
        const nextSeason = this.getCurrentSeason();
        this.addChronicle(`A new day (Day ${this.day}) dawned over Hearthvale.`, 'neutral');
        if (nextSeason !== prevSeason) {
          this.addChronicle(
            `The valley shifted into ${nextSeason.charAt(0).toUpperCase() + nextSeason.slice(1)}!`,
            'milestone'
          );
        }
      }
    } else {
      this.timeOfDay += dayDelta;
      while (this.timeOfDay >= 1) {
        this.timeOfDay -= 1;
        const prevSeason = this.getCurrentSeason();
        this.compileDailyGazette(this.day);
        this.day += 1;
        const nextSeason = this.getCurrentSeason();
        this.addChronicle(`Dawn of Day ${this.day} broke over Hearthvale.`, 'neutral');
        if (nextSeason !== prevSeason) {
          this.addChronicle(
            `The valley shifted into ${nextSeason.charAt(0).toUpperCase() + nextSeason.slice(1)}!`,
            'milestone'
          );
        }
      }
    }

    // 1.5 Living Seasonal World Events
    this.stepWorldEvents(simDt, isOfflineCatchup);

    // 2. Weather Progression (Live vs Auto)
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

    // Natural storm lightning
    if (!isOfflineCatchup && this.weather === 'storm' && Math.random() < visualDt * 0.14) {
      const a = Math.random() * Math.PI * 2;
      const r = 8 + Math.random() * 20;
      this.onFxBroadcast({ type: 'natural_lightning', x: Math.cos(a) * r, z: Math.sin(a) * r });
    }

    const temperatureC = this.computeCurrentTemperatureC();
    const targetSnow = this.weather === 'snow' ? 1 : 0;
    const targetIce = this.weather === 'icy' || temperatureC <= 0 ? 1 : 0;
    const targetWet = this.weather === 'rain' || this.weather === 'storm' ? 1 : 0;
    const envStep = Math.min(1, isOfflineCatchup ? simDt * 0.002 : visualDt * 0.16);
    this.snowCover += (targetSnow - this.snowCover) * envStep;
    this.iceCover += (targetIce - this.iceCover) * envStep;
    this.wetness += (targetWet - this.wetness) * envStep;

    // 3. Resources regrowth & natural saplings (sustainable for 3-10+ residents even in winter)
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
        const weatherRate =
          this.weather === 'rain'
            ? 1.6
            : this.weather === 'snow' || this.weather === 'icy'
              ? 0.65
              : 1.0;
        const scarcityBoost = productiveBerryCount < 4 ? 1.8 : 1.0;
        r.regrowTimer += simDt * weatherRate * scarcityBoost;
        if (r.regrowTimer > 2700) {
          r.regrowTimer = 0;
          r.amount = Math.min(r.maxAmount, r.amount + 2);
        }
      }
    }

    if (
      treeCount < 22 &&
      Math.random() < (simDt / 4800) * (this.weather === 'rain' ? 1.6 : 0.85)
    ) {
      const a = Math.random() * Math.PI * 2;
      const rad = 10 + Math.random() * 16;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (
        isWalkable(sx, sz) &&
        !this.structures.some((st) => Math.hypot(st.x - sx, st.z - sz) < 4.2)
      ) {
        this.spawnResource(Math.random() > 0.5 ? 'pine' : 'oak', sx, sz, false, isOfflineCatchup);
      }
    }
    if ((berryCount < 12 || productiveBerryCount < 4) && berryCount < 16 && Math.random() < simDt / 3600) {
      const a = Math.random() * Math.PI * 2;
      const rad = 7 + Math.random() * 17;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (isWalkable(sx, sz)) {
        this.spawnResource('berries', sx, sz, false, isOfflineCatchup);
      }
    }
    if (rockCount < 9 && Math.random() < simDt / 7200) {
      const a = Math.random() * Math.PI * 2;
      const rad = 9 + Math.random() * 16;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      if (
        isWalkable(sx, sz) &&
        !this.structures.some((st) => Math.hypot(st.x - sx, st.z - sz) < 4.2)
      ) {
        this.spawnResource('rock', sx, sz, false, isOfflineCatchup);
      }
    }

    // 4. Structures (campfire burn ~12h per full load, garden crops ~8h normal / ~12h winter)
    for (const st of this.structures) {
      if (st.buildProgress < 1) continue;
      if (st.kind === 'campfire' && st.fuel > 0) {
        const rainDrain = this.weather === 'rain' ? 1.3 : this.weather === 'storm' ? 1.6 : 1.0;
        st.fuel = Math.max(0, st.fuel - (100 / 43200) * rainDrain * simDt);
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

    // 4.5 Step Wildlife Ecosystem & Natural Wildlife Respawns
    stepWildlifeAI(
      simDt,
      visualDt,
      this.wildlife,
      this.survivors,
      this.structures,
      this.timeOfDay,
      isOfflineCatchup
    );
    const livingDeer = this.wildlife.filter((w) => w.alive && w.kind === 'deer').length;
    const livingRabbits = this.wildlife.filter((w) => w.alive && w.kind === 'rabbit').length;
    const livingWolves = this.wildlife.filter((w) => w.alive && w.kind === 'wolf').length;
    const livingDogs = this.wildlife.filter((w) => w.alive && w.kind === 'dog').length;
    const livingSheep = this.wildlife.filter((w) => w.alive && w.kind === 'sheep').length;
    const livingChickens = this.wildlife.filter((w) => w.alive && w.kind === 'chicken').length;
    if (livingDeer < 4 && Math.random() < simDt / 5400) this.spawnWildlife('deer');
    if (livingRabbits < 5 && Math.random() < simDt / 4200) this.spawnWildlife('rabbit');
    if (livingWolves < 2 && Math.random() < simDt / 9600) this.spawnWildlife('wolf');
    if (livingDogs < 2 && Math.random() < simDt / 600) this.spawnWildlife('dog');
    if (livingSheep < 3 && Math.random() < simDt / 600) this.spawnWildlife('sheep');
    if (livingChickens < 4 && Math.random() < simDt / 600) this.spawnWildlife('chicken');
    if (this.wildlife.length > 36) {
      this.wildlife = this.wildlife.filter((w) => w.alive);
    }

    // 4.8 Autonomous Democratic Leader Election
    const currentLeaderAlive =
      this.leaderId && this.survivors.some((s) => s.id === this.leaderId && s.alive);
    if (!currentLeaderAlive) {
      this.leaderId = null;
    }
    this.electionTimer -= simDt;
    if (this.electionTimer <= 0 && this.survivors.filter((s) => s.alive).length >= 3) {
      const elected = runValleyElection(
        this.survivors,
        (text, tone) => this.addChronicle(text, tone),
        (vx, vz) => {
          if (!isOfflineCatchup) {
            this.onFxBroadcast({ type: 'social', kind: 'vote', x: vx, z: vz });
            this.onFxBroadcast({ type: 'sound', kind: 'bless' });
          }
        }
      );
      if (elected) {
        this.leaderId = elected.id;
        if (!isOfflineCatchup) this.saveToDisk();
      }
      this.electionTimer = SECONDS_PER_DAY; // Re-vote once per real-time day
    }

    // 5. Step All Autonomous Survivors (with traits, crafting, digging, hunting, love/hate, factions & celebrations!)
    const currentSeason = this.getCurrentSeason();
    const newlyBorn: SurvivorState[] = [];
    for (const resident of this.survivors) {
      if (!resident.alive) continue;
      stepSurvivorAI(simDt, visualDt, {
        day: this.day,
        season: currentSeason,
        activeWorldEvent: this.activeWorldEvent,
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
          if (!isOfflineCatchup) this.saveToDisk();
        },
        onStructureCompleted: (st) => {
          if (!isOfflineCatchup) {
            this.onFxBroadcast({
              type: 'structure_completed',
              x: st.x,
              z: st.z,
              kind: st.kind,
            });
            this.saveToDisk();
          }
        },
        onResourceHarvested: (res, depleted) => {
          if (!isOfflineCatchup) {
            this.onFxBroadcast({
              type: 'harvest',
              x: res.x,
              z: res.z,
              kind: res.kind,
              depleted,
            });
          }
          if (depleted) {
            this.removeResource(res);
          }
        },
        onActionSound: (kind) => {
          if (!isOfflineCatchup && this.connectedObservers > 0) {
            this.onFxBroadcast({ type: 'sound', kind });
          }
        },
        onSocialEncounter: (a, b, kind) => {
          if (!isOfflineCatchup) {
            this.onFxBroadcast({
              type: 'social',
              kind,
              x: (a.x + b.x) * 0.5,
              z: (a.z + b.z) * 0.5,
            });
            if (kind === 'partner' || kind === 'vote' || kind === 'celebrate' || kind === 'gift') {
              this.onFxBroadcast({ type: 'sound', kind: 'bless' });
              if (kind === 'partner' || kind === 'vote') {
                this.saveToDisk();
              }
            }
            const nowMs = Date.now();
            if (
              a.id !== b.id &&
              !this.brainInFlight &&
              this.brain.isReadyNow(nowMs) &&
              nowMs - this.lastConvoBrainMs >= 10_000
            ) {
              const convoKind =
                kind === 'gift'
                  ? 'trade'
                  : kind === 'steal'
                    ? 'argue'
                    : kind === 'celebrate' || kind === 'breakaway'
                      ? 'chat'
                      : kind;
              void this.runAiConversation(a.id, b.id, convoKind);
            }
          }
        },
        onBreakawayCamp: (settler, reason) => {
          this.handleBreakawayCamp(settler, reason, isOfflineCatchup);
        },
        onWelcomeFamilyMember: (parentA, parentB, fx, fz) => {
          if (this.survivors.filter((s) => s.alive).length + newlyBorn.length >= MAX_ALIVE_SURVIVORS) return;
          const usedNames = new Set([
            ...this.survivors.map((s) => s.name),
            ...newlyBorn.map((s) => s.name),
          ]);
          const childName =
            SURVIVOR_NAMES.find((n) => !usedNames.has(n)) || `Heir ${this.survivors.length + 1}`;
          const safeSpot = findNearestWalkableSpot(fx, fz, 6);

          // Multi-generational inheritance: blend skin/hair from parents and inherit 1 signature non-challenge trait
          const inheritedSkin =
            Math.random() < 0.5
              ? parentA.appearance?.skinColor || '#f1c29b'
              : parentB.appearance?.skinColor || '#f1c29b';
          const inheritedHair =
            Math.random() < 0.5
              ? parentA.appearance?.hairColor || '#4a3525'
              : parentB.appearance?.hairColor || '#4a3525';
          const tunicColor =
            RESIDENT_TUNIC_PALETTE[
              (this.survivors.length + newlyBorn.length) % RESIDENT_TUNIC_PALETTE.length
            ];
          const parentTraitPool = [...(parentA.traits ?? []), ...(parentB.traits ?? [])].filter(
            (t) => t !== 'blind' && t !== 'one_legged' && t !== 'frail'
          );
          const inheritedTrait: TraitId =
            parentTraitPool.length > 0
              ? parentTraitPool[Math.floor(Math.random() * parentTraitPool.length)]
              : 'kind_hearted';
          const childTraits: TraitId[] = [inheritedTrait];

          const child = createInitialSurvivor(
            Math.max(parentA.generation, parentB.generation) + 1,
            {
              id: this.nextId('child'),
              name: childName,
              startAge: 6,
              lifeStage: 'child',
              parentIds: [parentA.id, parentB.id],
              parentNames: [parentA.name, parentB.name],
              x: safeSpot.x,
              z: safeSpot.z,
              tunicColor,
              appearance: sanitizeAppearance(
                {
                  skinColor: inheritedSkin,
                  hairColor: inheritedHair,
                  hairStyle: Math.random() < 0.5 ? 'short' : 'wild',
                  hatStyle: 'none',
                  tunicColor,
                },
                tunicColor
              ),
              traits: childTraits,
              householdId: parentA.householdId,
              factionName: parentA.factionName || undefined,
              ownerUid: parentA.ownerUid || parentB.ownerUid,
              ownerName: parentA.ownerName || parentB.ownerName,
            }
          );
          child.homeX = parentA.homeX;
          child.homeZ = parentA.homeZ;
          child.relationships[parentA.id] = 90;
          child.relationships[parentB.id] = 90;
          parentA.relationships[child.id] = 92;
          parentB.relationships[child.id] = 92;
          child.thought = `Exploring the valley alongside my parents ${parentA.name} & ${parentB.name}!`;
          child.speechText = `Whoa, look at the cliffs!`;
          child.speechTimer = 10;
          newlyBorn.push(child);
          this.addChronicle(
            `${parentA.name} and ${parentB.name} welcomed their child ${childName} (Gen ${child.generation}) into Hearthvale!`,
            'milestone'
          );
          this.onFxBroadcast({ type: 'social', kind: 'child', x: safeSpot.x, z: safeSpot.z });
          this.onFxBroadcast({ type: 'sound', kind: 'bless' });
        },
        onSurvivorDied: (deadResident) => {
          if (this.leaderId === deadResident.id) {
            this.leaderId = null;
            this.electionTimer = Math.min(this.electionTimer, 60);
          }
          const grave: WorldStructure = {
            id: this.nextId('grave'),
            kind: 'gravestone',
            x: deadResident.x,
            z: deadResident.z,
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
            label: `Here lies ${deadResident.name} (Gen ${deadResident.generation})`,
          };
          this.structures.push(grave);
          this.saveToDisk();
        },
        nextId: (prefix) => this.nextId(prefix),
      });
    }
    if (newlyBorn.length > 0) {
      this.survivors.push(...newlyBorn);
      this.saveToDisk();
    }
    separateCrowdedSettlers(this.survivors, isOfflineCatchup);

    // Pristine player-driven valley: never auto-spawn uninvited NPCs when 0 settlers exist
    this.emptyValleyTimer = 0;
  }

  // =========================================================================
  // HELPERS, SEEDING & ATOMIC DISK PERSISTENCE
  // =========================================================================

  private nextId(prefix: string): string {
    return `${prefix}_${this.idCounter++}`;
  }

  private formatClock(): string {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60) % (24 * 60);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  private addChronicle(text: string, tone: ChronicleEntry['tone'] = 'neutral') {
    const entry: ChronicleEntry = {
      id: this.nextId('log'),
      day: this.day,
      timeStr: this.formatClock(),
      text,
      tone,
    };
    this.chronicle = [entry, ...this.chronicle].slice(0, 32);
  }

  private compileDailyGazette(issueDay: number) {
    const season = this.getCurrentSeason();
    const alive = this.survivors.filter((s) => s.alive);
    const children = alive.filter((s) => s.lifeStage === 'child');
    const factions = Array.from(
      new Set(alive.map((s) => s.factionName).filter((f): f is string => Boolean(f)))
    );
    const tamedDogs = this.wildlife.filter((w) => w.alive && w.kind === 'dog' && w.ownerId);
    const builtCount = this.structures.filter(
      (st) => st.buildProgress >= 1 && st.kind !== 'gravestone'
    ).length;

    const dayEntries = this.chronicle.filter((c) => c.day === issueDay);
    const sourceEntries = dayEntries.length > 0 ? dayEntries : this.chronicle.slice(0, 6);
    const highlights = sourceEntries
      .filter((e) => !e.text.startsWith('A new day') && !e.text.startsWith('Dawn of Day'))
      .slice(0, 5)
      .map((e) => `${e.timeStr} — ${e.text}`);

    let headline = `Day ${issueDay} in Hearthvale Valley`;
    if (highlights.some((h) => /welcomed their child|grown up/i.test(h))) {
      headline = 'New Generation Rising in Hearthvale';
    } else if (highlights.some((h) => /splinter|founded/i.test(h))) {
      headline = 'Rival Faction Breaks Ground Across the Valley';
    } else if (highlights.some((h) => /caught|stole|pilfer/i.test(h))) {
      headline = 'Camp Drama: Midnight Pilfering Sparks Gossip';
    } else if (highlights.some((h) => /Festival|Feast|Bonfire|lute/i.test(h))) {
      headline = 'Lanterns & Lutes Light Up the Valley Hearths';
    } else if (this.activeWorldEvent) {
      headline = this.activeWorldEvent.title;
    } else if (alive.length === 0) {
      headline = 'Quiet Cliffs Await the First Founders';
    }

    const summaryParts = [
      `${alive.length} living resident${alive.length === 1 ? '' : 's'}${children.length > 0 ? ` (${children.length} child${children.length === 1 ? '' : 'ren'})` : ''}`,
      `${builtCount} structure${builtCount === 1 ? '' : 's'} standing`,
      factions.length > 0 ? `${factions.length} breakaway camp${factions.length === 1 ? '' : 's'}` : null,
      tamedDogs.length > 0 ? `${tamedDogs.length} camp dog${tamedDogs.length === 1 ? '' : 's'}` : null,
    ].filter(Boolean);

    const issue: GazetteIssue = {
      day: issueDay,
      season,
      headline,
      summary: `${season.charAt(0).toUpperCase() + season.slice(1)} Edition · ${summaryParts.join(' · ')}.`,
      highlights:
        highlights.length > 0
          ? highlights
          : ['Wind whispered across the low-poly cliffs while wildlife roamed the river meadows.'],
      createdAtMs: Date.now(),
    };

    const existingIdx = this.gazette.findIndex((g) => g.day === issueDay);
    if (existingIdx >= 0) {
      this.gazette[existingIdx] = issue;
    } else {
      this.gazette = [issue, ...this.gazette].slice(0, 10);
    }
  }

  private stepWorldEvents(simDt: number, isOfflineCatchup: boolean) {
    if (this.activeWorldEvent) {
      this.activeWorldEvent.remainingSec -= simDt;
      if (this.activeWorldEvent.remainingSec <= 0) {
        const ended = this.activeWorldEvent;
        this.activeWorldEvent = null;
        if (ended.kind === 'wanderer') {
          this.wildlife = this.wildlife.filter((w) => w.kind !== 'wanderer');
        }
        if (ended.kind === 'bear_sighting') {
          this.wildlife = this.wildlife.filter((w) => w.kind !== 'bear');
        }
        if (!isOfflineCatchup) {
          this.addChronicle(`${ended.title} came to a quiet close.`, 'neutral');
        }
      }
      return;
    }

    if (isOfflineCatchup) return;
    if (this.survivors.filter((s) => s.alive).length === 0) return;

    this.nextEventCheckSec -= simDt;
    if (this.nextEventCheckSec > 0) return;
    this.nextEventCheckSec = 420 + Math.random() * 480; // Check every ~7–15 minutes

    const season = this.getCurrentSeason();
    const roll = Math.random();
    let event: ActiveWorldEvent | null = null;

    if (roll < 0.24) {
      // Traveling Wanderer visits the valley
      if (!this.wildlife.some((w) => w.alive && w.kind === 'wanderer')) {
        this.spawnWildlife('wanderer');
      }
      event = {
        id: this.nextId('evt'),
        kind: 'wanderer',
        title: 'Traveling Merchant Arrived',
        description: 'A hooded valley peddler is roaming the river crossings with stories and wares.',
        remainingSec: 600,
        startedDay: this.day,
      };
    } else if (roll < 0.44) {
      // Grizzly Bear enters the rim woods
      if (!this.wildlife.some((w) => w.alive && w.kind === 'bear')) {
        this.spawnWildlife('bear');
      }
      event = {
        id: this.nextId('evt'),
        kind: 'bear_sighting',
        title: 'Grizzly Bear Sighted',
        description: 'A massive mountain bear wandered down from the cliffside passes.',
        remainingSec: 540,
        startedDay: this.day,
      };
    } else if (roll < 0.68) {
      const seasonTitle =
        season === 'spring'
          ? 'Spring Blossom Festival'
          : season === 'summer'
            ? 'Midsummer Hearth Night'
            : season === 'autumn'
              ? 'Autumn Harvest Feast'
              : 'Midwinter Solstice Bonfire';
      event = {
        id: this.nextId('evt'),
        kind: season === 'autumn' ? 'harvest' : 'festival',
        title: seasonTitle,
        description: 'Settlers gather around glowing fires to play music, share stories, and celebrate.',
        remainingSec: 660,
        startedDay: this.day,
      };
    } else if (season === 'summer' && roll < 0.86) {
      event = {
        id: this.nextId('evt'),
        kind: 'heatwave',
        title: 'Sunbaked Heatwave',
        description: 'Warm canyon winds sweep across Hearthvale; shade and river breezes feel welcome.',
        remainingSec: 540,
        startedDay: this.day,
      };
    } else if (season === 'winter' && roll < 0.88) {
      event = {
        id: this.nextId('evt'),
        kind: 'blizzard',
        title: 'Highland Squall',
        description: 'Biting gusts sweep off the valley cliffs—keep the campfires stoked!',
        remainingSec: 540,
        startedDay: this.day,
      };
      if (this.weatherMode === 'auto') {
        this.weather = 'snow';
        this.weatherTimer = Math.max(this.weatherTimer, 900);
      }
    }

    if (event) {
      this.activeWorldEvent = event;
      this.addChronicle(
        `${event.title}: ${event.description}`,
        event.kind === 'bear_sighting' || event.kind === 'blizzard' ? 'danger' : 'blessing'
      );
      if (event.kind === 'festival' || event.kind === 'harvest') {
        this.onFxBroadcast({ type: 'sound', kind: 'bless' });
      }
      this.dirty = true;
    }
  }

  private handleBreakawayCamp(
    settler: SurvivorState,
    reason: string,
    isOfflineCatchup: boolean
  ) {
    if (settler.lifeStage === 'child') return;
    // Pick an open valley clearing far from current camp
    const farZones = VALLEY_ZONES.filter(
      (z) => Math.hypot(z.x - settler.homeX, z.z - settler.homeZ) > 18 && isWalkable(z.x, z.z)
    );
    const chosenZone =
      farZones.length > 0
        ? farZones[Math.floor(Math.random() * farZones.length)]
        : null;
    const spot = chosenZone
      ? { x: chosenZone.x, z: chosenZone.z, label: `${settler.name}'s ${chosenZone.name.split(' ')[0]} Camp` }
      : (() => {
          const open = this.findOpenDistrictSpot(undefined, undefined, settler.ownerUid ?? null, 9);
          return open
            ? { x: open.x, z: open.z, label: `${settler.name}'s Freeholds` }
            : null;
        })();

    if (!spot) return;

    const newHouseholdId = `hh_splinter_${settler.id}_${this.day}`;
    settler.householdId = newHouseholdId;
    settler.factionName = spot.label.slice(0, 30);
    settler.homeX = spot.x;
    settler.homeZ = spot.z;
    settler.targetX = spot.x;
    settler.targetZ = spot.z;
    settler.action = 'wandering';
    settler.actionLabel = `Marching to found ${settler.factionName}`;
    settler.thought = `Leaving the old camp behind (${reason})—starting ${settler.factionName}!`;
    setSpeech(settler, `I'm starting my own camp—${settler.factionName}!`, 14);

    // If settler has a close partner who loves them, partner may join the breakaway faction too
    if (settler.partnerId) {
      const partner = this.survivors.find((p) => p.id === settler.partnerId && p.alive);
      if (partner && (partner.relationships[settler.id] ?? 0) >= 45) {
        partner.householdId = newHouseholdId;
        partner.factionName = settler.factionName;
        partner.homeX = spot.x;
        partner.homeZ = spot.z;
        partner.thought = `Standing by ${settler.name}—we're founding ${settler.factionName} together!`;
      }
    }

    this.addChronicle(
      `${settler.name} broke away from camp (${reason}) to found "${settler.factionName}"!`,
      'milestone'
    );
    if (!isOfflineCatchup) {
      this.onFxBroadcast({ type: 'social', kind: 'breakaway', x: settler.x, z: settler.z });
      this.onFxBroadcast({ type: 'sound', kind: 'bless' });
      this.saveToDisk();
    }
  }

  private computeCurrentTemperatureC(): number {
    if (this.weatherMode === 'live' && this.liveWeather && this.realTimeSynced) {
      return this.liveWeather.current.tempC;
    }
    const season = this.getCurrentSeason();
    const sunCurve = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    let temp = 12.5 + sunCurve * 8.5 + getSeasonalTempOffset(season);
    if (this.activeWorldEvent?.kind === 'heatwave') temp += 7;
    if (this.activeWorldEvent?.kind === 'blizzard') temp -= 8;
    if (this.weather === 'rain') temp -= 4.5;
    if (this.weather === 'storm') temp -= 6.5;
    if (this.weather === 'icy') temp -= 13.5;
    if (this.weather === 'snow') temp -= 15.5;
    return Math.round(temp);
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
    const r = Math.random();
    let weather: WeatherType;
    if (prev === 'clear') {
      weather =
        r < 0.32 ? 'clear' : r < 0.56 ? 'rain' : r < 0.74 ? 'icy' : r < 0.9 ? 'snow' : 'storm';
    } else if (prev === 'storm') {
      weather = r < 0.45 ? 'rain' : r < 0.8 ? 'clear' : 'icy';
    } else if (prev === 'icy') {
      weather = r < 0.42 ? 'snow' : r < 0.78 ? 'clear' : 'icy';
    } else if (prev === 'snow') {
      weather = r < 0.4 ? 'clear' : r < 0.75 ? 'icy' : 'snow';
    } else {
      weather = r < 0.46 ? 'clear' : r < 0.72 ? 'rain' : r < 0.88 ? 'storm' : 'icy';
    }
    const durationSec = (2 + Math.random() * 4) * 3600;
    return { weather, durationSec };
  }

  private ensureForecastQueue() {
    while (this.weatherQueue.length < 12) {
      const prev =
        this.weatherQueue.length > 0
          ? this.weatherQueue[this.weatherQueue.length - 1].weather
          : this.weather;
      this.weatherQueue.push(this.pickNextWeatherSegment(prev));
    }
  }

  private spawnResource(
    kind: ResourceKind,
    x: number,
    z: number,
    blessedByGod: boolean,
    instant = false
  ): WorldResource {
    const maxAmount =
      kind === 'pine' || kind === 'oak'
        ? 4
        : kind === 'rock'
          ? 4
          : kind === 'berries'
            ? 6
            : 1;
    const res: WorldResource = {
      id: this.nextId(kind),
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
    return res;
  }

  private removeResource(res: WorldResource) {
    const idx = this.resources.findIndex((r) => r.id === res.id);
    if (idx >= 0) this.resources.splice(idx, 1);
  }

  private spawnWildlife(kind: WildlifeKind): WildlifeEntity | null {
    for (let attempt = 0; attempt < 28; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r =
        kind === 'wolf' || kind === 'bear'
          ? 24 + Math.random() * (PLAYABLE_RADIUS - 28)
          : kind === 'wanderer'
            ? 14 + Math.random() * 14
            : 12 + Math.random() * (PLAYABLE_RADIUS - 16);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isWalkable(x, z) || Math.hypot(x, z) > PLAYABLE_RADIUS - 2) continue;
      const maxHp =
        kind === 'bear'
          ? 140
          : kind === 'wanderer'
            ? 120
            : kind === 'deer'
              ? 60
              : kind === 'wolf'
                ? 75
                : 28;
      const animal: WildlifeEntity = {
        id: this.nextId(kind),
        kind,
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        targetX: Math.round(x * 100) / 100,
        targetZ: Math.round(z * 100) / 100,
        facing: Math.random() * Math.PI * 2,
        walkCycle: 0,
        hp: maxHp,
        maxHp,
        state: 'wandering',
        stateTimer: 4 + Math.random() * 10,
        alive: true,
      };
      this.wildlife.push(animal);
      return animal;
    }
    return null;
  }

  private seedInitialWildlife() {
    this.wildlife = [];
    for (let i = 0; i < 8; i++) this.spawnWildlife('deer');
    for (let i = 0; i < 9; i++) this.spawnWildlife('rabbit');
    for (let i = 0; i < 3; i++) this.spawnWildlife('wolf');
    for (let i = 0; i < 2; i++) this.spawnWildlife('dog');
    for (let i = 0; i < 3; i++) this.spawnWildlife('sheep');
    for (let i = 0; i < 4; i++) this.spawnWildlife('chicken');
  }

  private seedInitialFiveFounders() {
    const center = VALLEY_ZONES[0]; // Meadow Heart (4, 0)
    const drafts = rollStarterSquadDraft(['Alden', 'Mira', 'Rowan', 'Maren', 'Orin']);
    const founders: SurvivorState[] = [];
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      const angle = (i / drafts.length) * Math.PI * 2;
      const rawX = center.x + Math.cos(angle) * 3.8;
      const rawZ = center.z + Math.sin(angle) * 3.8;
      const spot = isWalkable(rawX, rawZ)
        ? { x: rawX, z: rawZ }
        : findNearestWalkableSpot(rawX, rawZ, 12);
      const resident = createInitialSurvivor(1, {
        id: i === 0 ? 'survivor_1' : this.nextId('founder'),
        name: d.name,
        x: Math.round(spot.x * 100) / 100,
        z: Math.round(spot.z * 100) / 100,
        tunicColor: d.tunicColor,
        householdId: 'hh_founders',
        traits: d.traits,
      });
      resident.homeX = center.x;
      resident.homeZ = center.z;
      resident.thought = 'Dropped into Hearthvale Valley with four strangers—let us organize and survive!';
      if (i === 0) {
        resident.speechText = 'Five of us in this wide valley... we need fire, tools, and shelter!';
        resident.speechTimer = 16;
      }
      founders.push(resident);
    }
    this.survivors = founders;
    this.leaderId = null;
    this.electionTimer = 75;
  }

  private populateValleyResources(targetTotals: {
    pine: number;
    oak: number;
    berries: number;
    rock: number;
  }) {
    const spawnBatch = (kind: ResourceKind, targetCount: number, minR: number, maxR: number) => {
      const existingCount = this.resources.filter((r) => r.kind === kind).length;
      const toAdd = Math.max(0, targetCount - existingCount);
      if (toAdd === 0) return;

      let tries = 0;
      let made = 0;
      while (made < toAdd && tries < toAdd * 22) {
        tries++;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * (maxR - minR) + minR;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (!isWalkable(x, z)) continue;

        // Keep the very center of each Tribe Clearing uncluttered so camps build cleanly
        const insideClearingCore = VALLEY_ZONES.some(
          (zone) => Math.hypot(zone.x - x, zone.z - z) < 6.4
        );
        if (insideClearingCore) continue;

        const biome = getValleyBiomeAt(x, z);
        if (tries < toAdd * 12) {
          if (kind === 'rock' && biome !== 'iron_hills' && biome !== 'highland' && Math.random() < 0.65) {
            continue;
          }
          if ((kind === 'pine' || kind === 'oak') && biome === 'iron_hills' && Math.random() < 0.55) {
            continue;
          }
        }

        if (this.resources.some((res) => Math.hypot(res.x - x, res.z - z) < 3.0)) continue;
        this.spawnResource(kind, x, z, false, true);
        made++;
      }
    };

    spawnBatch('pine', targetTotals.pine, 9, PLAYABLE_RADIUS - 3);
    spawnBatch('oak', targetTotals.oak, 8, PLAYABLE_RADIUS - 5);
    spawnBatch('berries', targetTotals.berries, 7, PLAYABLE_RADIUS - 6);
    spawnBatch('rock', targetTotals.rock, 10, PLAYABLE_RADIUS - 3);
  }

  private seedInitialWorld(_keepLocation: boolean) {
    this.startedAtMs = Date.now();
    this.day = 1;
    this.realTimeSynced = true;
    this.speed = 1;
    this.timeZoneId = 'UTC';
    this.timeOfDay = getLocalTimeOfDayInZone(this.timeZoneId);
    this.locationName = 'Hearthvale Valley';
    this.locationStatus = 'live';
    this.locationLocked = true;
    this.mapProfile = null;
    setActiveMapProfile(null);
    this.weatherMode = 'auto';
    this.weather = 'clear';
    this.weatherTimer = 14400;
    this.weatherQueue = [];
    this.ensureForecastQueue();
    this.snowCover = 0;
    this.iceCover = 0;
    this.wetness = 0;
    this.resources = [];
    this.structures = [];
    this.chronicle = [];
    this.homeZones = [];
    this.survivors = [];
    this.leaderId = null;
    this.electionTimer = 75;

    this.seedInitialWildlife();
    this.populateValleyResources({ pine: 58, oak: 32, berries: 34, rock: 34 });
    this.relocateEntitiesOutOfWater();

    this.addChronicle(
      'Hearthvale Valley stands pristine—pick one of the 10 open clearings and customize your 5 settlers to found the first tribe!',
      'milestone'
    );
  }

  public saveToDisk() {
    try {
      const payload: PersistedServerWorld = {
        version: 7,
        savedAtMs: Date.now(),
        startedAtMs: this.startedAtMs,
        day: this.day,
        timeOfDay: this.timeOfDay,
        realTimeSynced: this.realTimeSynced,
        speed: this.speed,
        weather: this.weather,
        weatherMode: this.weatherMode,
        weatherTimer: this.weatherTimer,
        weatherQueue: this.weatherQueue,
        snowCover: this.snowCover,
        iceCover: this.iceCover,
        wetness: this.wetness,
        idCounter: this.idCounter,
        locationName: 'Hearthvale Valley',
        timeZoneId: this.timeZoneId,
        locationLocked: true,
        coordsSource: 'auto',
        savedCoords: null,
        mapProfile: null,
        survivor: this.primarySurvivor,
        survivors: this.survivors,
        wildlife: this.wildlife.filter((w) => w.alive),
        leaderId: this.leaderId,
        homeZones: this.homeZones,
        resources: this.resources,
        structures: this.structures,
        chronicle: this.chronicle.slice(0, 32),
        activeWorldEvent: this.activeWorldEvent,
        gazette: this.gazette.slice(0, 10),
        seasonOverride: this.seasonOverride,
      };
      const tmpPath = `${this.saveFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpPath, this.saveFilePath);
      this.lastSaveMs = Date.now();
      this.dirty = false;
    } catch (err) {
      console.error('Failed to save Hearthvale world to disk:', err);
    }
  }

  private loadFromDisk(): boolean {
    try {
      if (!fs.existsSync(this.saveFilePath)) return false;
      const raw = fs.readFileSync(this.saveFilePath, 'utf8');
      const saved = JSON.parse(raw) as PersistedServerWorld;
      if (!saved || typeof saved.version !== 'number') {
        return false;
      }

      // v7 Pristine Player-Driven Valley wipe: back up legacy saves (< 7) and boot a clean 0-NPC valley
      if (saved.version < 7) {
        try {
          const backupPath = this.saveFilePath.replace(/\.json$/i, `.v${saved.version}-backup.json`);
          if (!fs.existsSync(backupPath)) {
            fs.copyFileSync(this.saveFilePath, backupPath);
          }
        } catch {
          // ignore backup error
        }
        return false;
      }
      if (saved.version !== 7) {
        return false;
      }

      this.startedAtMs = saved.startedAtMs || Date.now();
      this.day = saved.day || 1;
      this.timeZoneId = saved.timeZoneId || 'UTC';
      this.timeOfDay =
        typeof saved.timeOfDay === 'number'
          ? saved.timeOfDay
          : getLocalTimeOfDayInZone(this.timeZoneId);
      this.realTimeSynced = true;
      this.speed = saved.speed === 0 ? 0 : 1; // Always real-time 1:1
      this.weather = saved.weather || 'clear';
      const savedMode = ALLOWED_WEATHER_MODES.has(saved.weatherMode) ? saved.weatherMode : 'auto';
      this.weatherMode = savedMode === 'live' ? 'auto' : savedMode;
      this.weatherTimer = saved.weatherTimer || 14400;
      this.weatherQueue = Array.isArray(saved.weatherQueue) ? saved.weatherQueue : [];
      this.ensureForecastQueue();
      this.snowCover = saved.snowCover || 0;
      this.iceCover = saved.iceCover || 0;
      this.wetness = saved.wetness || 0;
      this.idCounter = saved.idCounter || 100;

      // Dedicated shared survival valley world identity
      this.locationName = 'Hearthvale Valley';
      this.locationStatus = 'live';
      this.locationLocked = true;
      this.savedCoords = null;
      this.coordsSource = 'auto';
      this.mapProfile = null;
      setActiveMapProfile(null);

      this.resources = Array.isArray(saved.resources) ? saved.resources : [];
      this.structures = Array.isArray(saved.structures) ? saved.structures : [];
      this.chronicle = Array.isArray(saved.chronicle) ? saved.chronicle : [];
      this.homeZones = Array.isArray(saved.homeZones) ? saved.homeZones : [];
      this.leaderId = saved.leaderId ?? null;
      this.activeWorldEvent =
        saved.activeWorldEvent && typeof saved.activeWorldEvent === 'object'
          ? saved.activeWorldEvent
          : null;
      this.gazette = Array.isArray(saved.gazette) ? saved.gazette.slice(0, 10) : [];
      this.seasonOverride =
        saved.seasonOverride === 'spring' ||
        saved.seasonOverride === 'summer' ||
        saved.seasonOverride === 'autumn' ||
        saved.seasonOverride === 'winter'
          ? saved.seasonOverride
          : null;
      this.electionTimer = this.leaderId ? 3600 : 75;

      if (Array.isArray(saved.wildlife) && saved.wildlife.length > 0) {
        this.wildlife = saved.wildlife.filter((w) => w && w.alive);
        // Welcome gentle camp dogs & livestock onto existing v7 saves without resetting!
        if (!this.wildlife.some((w) => w.kind === 'dog')) {
          this.spawnWildlife('dog');
          this.spawnWildlife('dog');
        }
        if (!this.wildlife.some((w) => w.kind === 'sheep')) {
          this.spawnWildlife('sheep');
          this.spawnWildlife('sheep');
        }
        if (!this.wildlife.some((w) => w.kind === 'chicken')) {
          this.spawnWildlife('chicken');
          this.spawnWildlife('chicken');
          this.spawnWildlife('chicken');
        }
      } else {
        this.seedInitialWildlife();
      }

      this.survivors = Array.isArray(saved.survivors)
        ? saved.survivors.map((s, idx) => normalizeSurvivorState(s, idx))
        : [];

      // Catch up elapsed real-world downtime across all alive residents
      const downtimeSec = Math.min(
        7 * SECONDS_PER_DAY,
        Math.max(0, (Date.now() - (saved.savedAtMs || Date.now())) / 1000)
      );
      const anyAlive = this.survivors.some((s) => s.alive);
      if (downtimeSec >= 20 && anyAlive && this.speed > 0) {
        const prevBuilt = this.structures.filter(
          (st) => st.buildProgress >= 1 && st.kind !== 'gravestone'
        ).length;
        let remaining = downtimeSec;
        while (remaining > 0 && this.survivors.some((s) => s.alive)) {
          const chunk = Math.min(30, remaining);
          remaining -= chunk;
          this.stepSimulationCore(chunk, 0.05, true);
        }
        const builtDelta =
          this.structures.filter((st) => st.buildProgress >= 1 && st.kind !== 'gravestone').length -
          prevBuilt;
        const durLabel = formatDurationCompact(downtimeSec);
        if (this.survivors.some((s) => s.alive)) {
          this.addChronicle(
            builtDelta > 0
              ? `After server downtime (${durLabel}), the valley endured and finished ${builtDelta} structure${builtDelta > 1 ? 's' : ''}.`
              : `After server downtime (${durLabel}), Hearthvale's tribes kept living in the valley.`,
            'milestone'
          );
        }
        this.saveToDisk();
      }

      return true;
    } catch (err) {
      console.error('Failed to load Hearthvale world from disk, starting fresh:', err);
      return false;
    }
  }
}
