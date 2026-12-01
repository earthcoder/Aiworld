export type GamePhase = 'title' | 'playing' | 'paused' | 'fallen';

export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';

export interface ActiveWorldEvent {
  id: string;
  kind: 'festival' | 'wanderer' | 'heatwave' | 'blizzard' | 'harvest' | 'bear_sighting';
  title: string;
  description: string;
  remainingSec: number;
  startedDay: number;
}

export type WeatherType = 'clear' | 'rain' | 'icy' | 'snow' | 'storm';
export type WeatherMode = 'live' | 'auto' | WeatherType;

export type GodTool =
  | 'observe'
  | 'tree'
  | 'berries'
  | 'rock'
  | 'crate'
  | 'smite'
  | 'meteor';

export type ResourceKind = 'pine' | 'oak' | 'berries' | 'rock' | 'crate';

export type StructureKind =
  | 'campfire'
  | 'leanto'
  | 'workbench'
  | 'minepit'
  | 'cabin'
  | 'garden'
  | 'shed'
  | 'well'
  | 'cottage'
  | 'lantern'
  | 'windmill'
  | 'watchtower'
  | 'grandhall'
  | 'shrine'
  | 'bridge'
  | 'gravestone';

export type AIActionType =
  | 'idle'
  | 'wandering'
  | 'foraging'
  | 'eating'
  | 'chopping'
  | 'mining'
  | 'digging'
  | 'crafting'
  | 'hunting'
  | 'gathering_crate'
  | 'building'
  | 'repairing'
  | 'warming'
  | 'sleeping'
  | 'farming'
  | 'praying'
  | 'socializing'
  | 'trading'
  | 'arguing'
  | 'voting'
  | 'dancing'
  | 'streaking'
  | 'heckling'
  | 'slacking'
  | 'fleeing'
  | 'grieving'
  | 'celebrating'
  | 'stealing'
  | 'gifting'
  | 'dead';

export type TraitId =
  | 'blind'
  | 'one_legged'
  | 'frail'
  | 'master_builder'
  | 'sharp_eyed'
  | 'iron_miner'
  | 'charismatic'
  | 'hearth_keeper'
  | 'green_thumb'
  | 'hot_headed'
  | 'romantic'
  | 'stubborn'
  | 'kind_hearted';

export interface TraitDefinition {
  id: TraitId;
  name: string;
  category: 'challenge' | 'skill' | 'personality';
  summary: string;
}

export const TRAIT_CATALOG: Record<TraitId, TraitDefinition> = {
  blind: {
    id: 'blind',
    name: 'Blind',
    category: 'challenge',
    summary: 'Slow outdoors & cannot hunt, but gifted at crafting, building & council wisdom.',
  },
  one_legged: {
    id: 'one_legged',
    name: 'One-Legged',
    category: 'challenge',
    summary: 'Walks with a limp & avoids chasing game, but excels at bench crafting & planning.',
  },
  frail: {
    id: 'frail',
    name: 'Frail',
    category: 'challenge',
    summary: 'Tires quickly in cold weather; prefers foraging, hearth-tending & socializing.',
  },
  master_builder: {
    id: 'master_builder',
    name: 'Master Builder',
    category: 'skill',
    summary: '+40% faster construction & tool crafting.',
  },
  sharp_eyed: {
    id: 'sharp_eyed',
    name: 'Sharp-Eyed',
    category: 'skill',
    summary: '+45% hunting wildlife & foraging accuracy; spots wolves early.',
  },
  iron_miner: {
    id: 'iron_miner',
    name: 'Deep Miner',
    category: 'skill',
    summary: '+45% faster digging & quarrying with bonus iron ore.',
  },
  charismatic: {
    id: 'charismatic',
    name: 'Born Leader',
    category: 'skill',
    summary: 'Wins votes easily, assigns jobs well & lifts camp morale.',
  },
  hearth_keeper: {
    id: 'hearth_keeper',
    name: 'Hearth Keeper',
    category: 'skill',
    summary: 'Cold-hardy and devoted to keeping campfires stoked & neighbors fed.',
  },
  green_thumb: {
    id: 'green_thumb',
    name: 'Green Thumb',
    category: 'skill',
    summary: '+45% faster farming & larger berry harvests.',
  },
  hot_headed: {
    id: 'hot_headed',
    name: 'Hot-Headed',
    category: 'personality',
    summary: 'Sparks rivalries & heated arguments, but bravely fights off wolves.',
  },
  romantic: {
    id: 'romantic',
    name: 'Romantic',
    category: 'personality',
    summary: 'Falls in love quickly, shares gifts & loves building family homes.',
  },
  stubborn: {
    id: 'stubborn',
    name: 'Stubborn',
    category: 'personality',
    summary: 'Resists orders from rivals, but works tirelessly once committed.',
  },
  kind_hearted: {
    id: 'kind_hearted',
    name: 'Kind-Hearted',
    category: 'personality',
    summary: 'Shares food & crafts walking aids for blind or injured settlers.',
  },
};

export type AIJobRole =
  | 'unassigned'
  | 'leader'
  | 'hunter'
  | 'miner'
  | 'builder'
  | 'forager'
  | 'caretaker';

export const JOB_LABELS: Record<AIJobRole, string> = {
  unassigned: 'Survivor',
  leader: 'Elected Leader',
  hunter: 'Hunter',
  miner: 'Miner & Digger',
  builder: 'Builder & Crafter',
  forager: 'Forager & Farmer',
  caretaker: 'Hearth Caretaker',
};

export type WildlifeKind = 'deer' | 'rabbit' | 'wolf' | 'bear' | 'wanderer' | 'dog' | 'sheep' | 'chicken';

export interface WildlifeEntity {
  id: string;
  kind: WildlifeKind;
  x: number;
  z: number;
  facing: number;
  targetX: number;
  targetZ: number;
  hp: number;
  maxHp: number;
  state: 'wandering' | 'grazing' | 'fleeing' | 'stalking';
  stateTimer: number;
  walkCycle: number;
  alive: boolean;
  ownerId?: string | null;
  petName?: string | null;
}

export type HairStyle = 'short' | 'long' | 'bun' | 'mohawk' | 'wild' | 'bald';
export type HatStyle = 'none' | 'explorer' | 'hood' | 'beanie' | 'headband';

export interface SettlerAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  hatStyle: HatStyle;
  tunicColor: string;
}

export interface SquadMemberDraft {
  name: string;
  nickname?: string;
  age?: number;
  childhood?: string;
  adulthood?: string;
  traits: TraitId[];
  tunicColor: string;
  appearance?: SettlerAppearance;
  startingSkills?: Partial<SurvivorSkills>;
}

export type PlacementMode = 'none' | 'spawn_agent' | 'claim_zone';

export interface HomeZone {
  id: string;
  ownerUid: string;
  ownerName: string;
  label: string;
  color: string;
  x: number;
  z: number;
  radius: number;
  createdAt: number;
}

export interface AuthUserInfo {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
}

export interface WorldResource {
  id: string;
  kind: ResourceKind;
  x: number;
  z: number;
  rotation: number;
  scale: number;
  amount: number;
  maxAmount: number;
  regrowTimer: number;
  growth: number; // 0..1 pop-in growth animation
  shakeTimer: number;
  blessedByGod?: boolean;
}

export interface WorldStructure {
  id: string;
  kind: StructureKind;
  x: number;
  z: number;
  rotation: number;
  hp: number;
  maxHp: number;
  buildProgress: number; // 0..1 (1 = complete)
  woodRequired: number;
  stoneRequired: number;
  woodDelivered: number;
  stoneDelivered: number;
  cropGrowth: number; // for garden plots 0..1
  fuel: number; // for campfire 0..100
  builtAtDay: number;
  householdId?: string;
  label?: string;
}

export interface SurvivorNeeds {
  health: number; // 0..100
  hunger: number; // 0..100 (100 = full, 0 = starving)
  warmth: number; // 0..100 (100 = cozy, 0 = freezing)
  energy: number; // 0..100 (100 = rested, 0 = exhausted)
  mood: number; // 0..100 (100 = inspired, 0 = despair)
  social: number; // 0..100 (100 = connected, 0 = bored/lonely -> seeks neighbors!)
}

export interface SurvivorInventory {
  wood: number;
  stone: number;
  food: number;
  ore: number;
  hide: number;
}

export interface SurvivorSkills {
  foraging: number;
  woodcutting: number;
  masonry: number;
  architecture: number;
}

export type BrainFocus =
  | 'forage'
  | 'chop'
  | 'mine'
  | 'build'
  | 'craft'
  | 'hunt'
  | 'socialize'
  | 'explore'
  | 'rest'
  | 'stoke_fire'
  | 'dance'
  | 'streak'
  | 'dress'
  | 'heckle'
  | 'slack_off'
  | 'celebrate'
  | 'gift'
  | 'steal'
  | 'breakaway';

export interface BrainDirective {
  focus: BrainFocus;
  targetSurvivorId?: string | null;
  reason: string;
  expiresAtMs: number;
}

export interface SettlerMemory {
  day: number;
  timeStr: string;
  withId?: string;
  withName?: string;
  summary: string;
  sentiment: 'positive' | 'negative' | 'neutral';
}

export interface BrainStatus {
  enabled: boolean;
  active: boolean;
  model: string;
  lastError: string | null;
  totalThoughts: number;
  callsToday?: number;
  totalInputTokens?: number;
  totalOutputTokens?: number;
  estimatedCostUsd?: number;
  intervalSec?: number;
  paused?: boolean;
  idleSleepEnabled?: boolean;
  batchModeEnabled?: boolean;
  idleSleeping?: boolean;
}

export interface GazetteIssue {
  day: number;
  season: SeasonType;
  headline: string;
  summary: string;
  highlights: string[];
  createdAtMs: number;
}

export interface HudSettlerOpinion {
  id: string;
  name: string;
  score: number;
  note: string;
}

export interface SurvivorState {
  id: string;
  name: string;
  nickname?: string;
  startAge?: number;
  childhood?: string;
  adulthood?: string;
  generation: number;
  tunicColor: string;
  appearance?: SettlerAppearance;
  householdId: string;
  factionName?: string;
  lifeStage?: 'child' | 'adult';
  parentIds?: [string, string];
  parentNames?: [string, string];
  pendingWhisper?: string | null;
  homeX: number;
  homeZ: number;
  ownerUid: string | null;
  ownerName: string | null;
  traits: TraitId[];
  job: AIJobRole;
  isLeader: boolean;
  toolTier: number; // 0 = hands, 1 = stone, 2 = iron
  hasSpear: boolean;
  hasFurCloak: boolean;
  hasMobilityAid: boolean;
  isStreaking?: boolean;
  speechText: string | null;
  speechTimer: number;
  partnerId: string | null;
  partnerName: string | null;
  relationships: Record<string, number>; // -100 (hate/rivals) to +100 (love/partners)
  socialCooldown: number;
  personalitySummary: string;
  personalGoal: string;
  aiDirective: BrainDirective | null;
  memories: SettlerMemory[];
  opinions: Record<string, string>; // keyed by other survivor id
  brainLastThoughtAtMs?: number;
  x: number;
  z: number;
  facing: number;
  targetX: number;
  targetZ: number;
  action: AIActionType;
  actionLabel: string;
  thought: string;
  targetEntityId: string | null;
  actionTimer: number;
  decisionCooldown: number;
  needs: SurvivorNeeds;
  inventory: SurvivorInventory;
  skills: SurvivorSkills;
  ageDays: number;
  structuresBuilt: number;
  disastersEndured: number;
  blessingsReceived: number;
  stage: number; // 0..5 evolution stage
  stageName: string;
  homeId: string | null;
  alive: boolean;
  causeOfDeath: string | null;
  carryVisual: 'none' | 'wood' | 'stone' | 'food';
  toolVisual: 'none' | 'axe' | 'pickaxe' | 'hammer' | 'torch' | 'spear' | 'shovel' | 'cane' | 'lute';
  workSwingPhase: number;
  walkCycle: number;
  hitFlash: number;
}

export interface ChronicleEntry {
  id: string;
  day: number;
  timeStr: string;
  text: string;
  tone: 'neutral' | 'blessing' | 'disaster' | 'milestone' | 'danger';
}

export interface InspectTarget {
  kind: 'survivor' | 'structure' | 'resource' | 'wildlife';
  id: string;
  title: string;
  subtitle: string;
  details: string[];
}

export interface ClimateForecastPoint {
  step: number;
  label: string;
  day: number;
  hourLabel: string;
  tempC: number;
  weather: WeatherType;
  conditionText?: string;
  severity: number; // 0..100 weather harshness index
  isCurrent: boolean;
}

export interface LiveWeatherHourlyEntry {
  startTime: string;
  displayHour: number;
  displayDay: number;
  tempC: number;
  weather: WeatherType;
  conditionText: string;
  severity: number;
  isDaytime: boolean;
  iceThicknessMm: number;
}

export interface LiveWeatherPayload {
  lat: number;
  lng: number;
  locationName: string;
  timeZoneId: string;
  fetchedAt: number;
  isDaytime: boolean;
  current: {
    tempC: number;
    feelsLikeC: number;
    weather: WeatherType;
    conditionText: string;
    humidity: number;
    windKph: number;
    precipProb: number;
    severity: number;
  };
  hourly: LiveWeatherHourlyEntry[];
}

export interface MapRoadFeature {
  name?: string;
  kind: 'major' | 'local' | 'path';
  points: [number, number][];
}

export interface MapWaterFeature {
  name?: string;
  kind: 'lake' | 'river';
  points: [number, number][];
  width?: number;
}

export interface MapParkFeature {
  name?: string;
  kind: 'forest' | 'park';
  points: [number, number][];
}

export interface MapBuildingFeature {
  name?: string;
  points: [number, number][];
  height: number;
}

export interface RealMapProfile {
  lat: number;
  lng: number;
  locationName: string;
  fetchedAt: number;
  metersPerUnit: number;
  radiusMeters: number;
  elevationGridSize: number;
  elevationExtent: number; // half-width in world units covered by the elevation grid
  elevationValues: number[]; // flattened gridSize * gridSize relative world-unit offsets
  roads: MapRoadFeature[];
  waters: MapWaterFeature[];
  parks: MapParkFeature[];
  buildings: MapBuildingFeature[];
  landmarks: string[];
  attribution: string;
}

export interface HudMapSurvivorDot {
  id: string;
  name: string;
  x: number;
  z: number;
  tunicColor: string;
  alive: boolean;
  selected: boolean;
  ownerName: string | null;
}

export interface HudMapData {
  profile?: RealMapProfile | null;
  worldName: string;
  playableRadius: number;
  survivorX: number;
  survivorZ: number;
  survivorFacing: number;
  survivors: HudMapSurvivorDot[];
  homeZones: HomeZone[];
  structures: { id: string; x: number; z: number; kind: StructureKind; complete: boolean }[];
}

export interface HudSurvivorSummary {
  id: string;
  name: string;
  nickname?: string;
  alive: boolean;
  generation?: number;
  tunicColor: string;
  appearance?: SettlerAppearance;
  ownerUid: string | null;
  ownerName: string | null;
  partnerId?: string | null;
  partnerName: string | null;
  parentIds?: [string, string];
  parentNames?: [string, string];
  relationships?: Record<string, number>;
  traits: TraitId[];
  job: AIJobRole;
  isLeader: boolean;
  actionLabel: string;
  householdId: string;
  factionName?: string;
  lifeStage?: 'child' | 'adult';
}

export interface HudSnapshot {
  phase: GamePhase;
  day: number;
  season: SeasonType;
  seasonOverride?: SeasonType | null;
  activeWorldEvent: ActiveWorldEvent | null;
  timeOfDay: number; // 0..1 (0.25 = 06:00, 0.5 = 12:00, 0.75 = 18:00)
  timeString: string;
  dayPhaseLabel: string;
  temperatureC: number;
  feelsLikeC: number;
  conditionText: string;
  weather: WeatherType;
  weatherMode: WeatherMode;
  snowCover: number;
  iceCover: number;
  speed: number; // 0 = Pause, 1 = Live 1:1 Real-Time
  realTimeSynced: boolean;
  locationName: string;
  timeZoneId: string;
  locationStatus: 'detecting' | 'live' | 'fallback';
  locationLocked: boolean;
  activeBuildStatus: string | null;
  activeTool: GodTool;
  placementMode: PlacementMode;
  zoneNotice: string | null;
  followSurvivor: boolean;
  followCamMode: 'orbit' | 'shoulder';
  cinematicMode: boolean;
  muted: boolean;
  volume: number;
  selectedSurvivorId: string;
  leaderId: string | null;
  leaderName: string | null;
  survivorsSummary: HudSurvivorSummary[];
  homeZones: HomeZone[];
  survivor: {
    id: string;
    name: string;
    nickname?: string;
    startAge?: number;
    childhood?: string;
    adulthood?: string;
    generation: number;
    tunicColor: string;
    appearance?: SettlerAppearance;
    householdId: string;
    factionName?: string;
    lifeStage?: 'child' | 'adult';
    parentNames?: [string, string];
    pendingWhisper?: string | null;
    traits: TraitId[];
    job: AIJobRole;
    isLeader: boolean;
    toolTier: number;
    hasSpear: boolean;
    hasFurCloak: boolean;
    hasMobilityAid: boolean;
    isStreaking?: boolean;
    speechText: string | null;
    partnerName: string | null;
    ownerUid: string | null;
    ownerName: string | null;
    friendsCount: number;
    rivalsCount: number;
    personalitySummary: string;
    personalGoal: string;
    aiFocus: BrainFocus | null;
    aiDirectiveReason: string | null;
    memories: SettlerMemory[];
    opinions: HudSettlerOpinion[];
    alive: boolean;
    causeOfDeath: string | null;
    action: AIActionType;
    actionLabel: string;
    thought: string;
    stage: number;
    stageName: string;
    ageDays: number;
    structuresBuilt: number;
    disastersEndured: number;
    blessingsReceived: number;
    needs: SurvivorNeeds;
    inventory: SurvivorInventory;
    skills: SurvivorSkills;
  } | null;
  brainStatus?: BrainStatus | null;
  settlement: {
    completedStructures: number;
    treeCount: number;
    berryCount: number;
    rockCount: number;
    wildlifeCount: number;
  };
  chronicle: ChronicleEntry[];
  gazette: GazetteIssue[];
  inspected: InspectTarget | null;
  climateForecast: ClimateForecastPoint[];
  climateAdvisory: string;
  mapData: HudMapData | null;
}

export interface StructureBlueprint {
  kind: StructureKind;
  name: string;
  wood: number;
  stone: number;
  maxHp: number;
  radius: number;
  minStage: number;
  maxCount: number;
  shelterBonus: number;
  /** Authentic real-time construction duration in seconds (at 1x Live real-time). */
  buildDurationSec: number;
}

export const STRUCTURE_BLUEPRINTS: Record<StructureKind, StructureBlueprint> = {
  campfire: {
    kind: 'campfire',
    name: 'Campfire',
    wood: 4,
    stone: 3,
    maxHp: 60,
    radius: 1.4,
    minStage: 0,
    maxCount: 2,
    shelterBonus: 0,
    buildDurationSec: 1080, // ~18 minutes
  },
  leanto: {
    kind: 'leanto',
    name: 'Timber Lean-To',
    wood: 8,
    stone: 2,
    maxHp: 90,
    radius: 2.1,
    minStage: 0,
    maxCount: 1,
    shelterBonus: 35,
    buildDurationSec: 7200, // ~2.0 hours
  },
  workbench: {
    kind: 'workbench',
    name: 'Crafting Workbench',
    wood: 5,
    stone: 2,
    maxHp: 85,
    radius: 1.5,
    minStage: 0,
    maxCount: 2,
    shelterBonus: 0,
    buildDurationSec: 1200, // ~20 minutes
  },
  minepit: {
    kind: 'minepit',
    name: 'Dugout Mine Pit',
    wood: 4,
    stone: 0,
    maxHp: 140,
    radius: 2.0,
    minStage: 0,
    maxCount: 2,
    shelterBonus: 0,
    buildDurationSec: 2100, // ~35 minutes
  },
  garden: {
    kind: 'garden',
    name: 'Berry Garden',
    wood: 5,
    stone: 2,
    maxHp: 70,
    radius: 2.2,
    minStage: 1,
    maxCount: 3,
    shelterBonus: 0,
    buildDurationSec: 4500, // ~1.25 hours
  },
  cabin: {
    kind: 'cabin',
    name: 'Timber Cabin',
    wood: 14,
    stone: 6,
    maxHp: 180,
    radius: 2.8,
    minStage: 1,
    maxCount: 2,
    shelterBonus: 72,
    buildDurationSec: 19800, // ~5.5 hours
  },
  shed: {
    kind: 'shed',
    name: 'Supply Shed',
    wood: 10,
    stone: 4,
    maxHp: 130,
    radius: 2.2,
    minStage: 2,
    maxCount: 2,
    shelterBonus: 0,
    buildDurationSec: 10800, // ~3.0 hours
  },
  well: {
    kind: 'well',
    name: 'Stone Well',
    wood: 6,
    stone: 10,
    maxHp: 160,
    radius: 1.8,
    minStage: 2,
    maxCount: 1,
    shelterBonus: 0,
    buildDurationSec: 14400, // ~4.0 hours
  },
  lantern: {
    kind: 'lantern',
    name: 'Lantern Post',
    wood: 3,
    stone: 2,
    maxHp: 55,
    radius: 0.9,
    minStage: 2,
    maxCount: 5,
    shelterBonus: 0,
    buildDurationSec: 1500, // ~25 minutes
  },
  cottage: {
    kind: 'cottage',
    name: 'Stone Cottage',
    wood: 14,
    stone: 14,
    maxHp: 260,
    radius: 3.0,
    minStage: 3,
    maxCount: 2,
    shelterBonus: 90,
    buildDurationSec: 32400, // ~9.0 hours
  },
  windmill: {
    kind: 'windmill',
    name: 'Timber Windmill',
    wood: 18,
    stone: 12,
    maxHp: 240,
    radius: 2.8,
    minStage: 3,
    maxCount: 1,
    shelterBonus: 0,
    buildDurationSec: 43200, // ~12.0 hours
  },
  watchtower: {
    kind: 'watchtower',
    name: 'Watchtower',
    wood: 16,
    stone: 12,
    maxHp: 250,
    radius: 2.4,
    minStage: 4,
    maxCount: 2,
    shelterBonus: 25,
    buildDurationSec: 36000, // ~10.0 hours
  },
  grandhall: {
    kind: 'grandhall',
    name: 'Hearth Hall',
    wood: 24,
    stone: 22,
    maxHp: 380,
    radius: 3.6,
    minStage: 4,
    maxCount: 1,
    shelterBonus: 100,
    buildDurationSec: 64800, // ~18.0 hours
  },
  shrine: {
    kind: 'shrine',
    name: 'Shrine of the Sky',
    wood: 10,
    stone: 18,
    maxHp: 300,
    radius: 2.3,
    minStage: 4,
    maxCount: 1,
    shelterBonus: 0,
    buildDurationSec: 50400, // ~14.0 hours
  },
  bridge: {
    kind: 'bridge',
    name: 'Timber Footbridge',
    wood: 10,
    stone: 2,
    maxHp: 220,
    radius: 3.4,
    minStage: 0,
    maxCount: 2,
    shelterBonus: 0,
    buildDurationSec: 2400, // ~40 minutes
  },
  gravestone: {
    kind: 'gravestone',
    name: 'Memorial Stone',
    wood: 0,
    stone: 0,
    maxHp: 500,
    radius: 1.0,
    minStage: 0,
    maxCount: 10,
    shelterBonus: 0,
    buildDurationSec: 0,
  },
};

export function formatDurationCompact(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
}

export type ServerFxEvent =
  | { type: 'spawn'; kind: ResourceKind; x: number; z: number; blessed: boolean }
  | { type: 'smite'; x: number; z: number; hitStructure?: { x: number; z: number } | null; hitResource?: { x: number; z: number; kind: ResourceKind } | null }
  | { type: 'meteor_launch'; x: number; z: number }
  | { type: 'meteor_impact'; x: number; z: number; destroyedStructures: { x: number; z: number }[] }
  | { type: 'harvest'; x: number; z: number; kind: ResourceKind; depleted: boolean }
  | { type: 'structure_completed'; x: number; z: number; kind: StructureKind }
  | {
      type: 'social';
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
        | 'breakaway';
      x: number;
      z: number;
    }
  | { type: 'zone_denied'; x: number; z: number; ownerName: string }
  | { type: 'sound'; kind: 'chop' | 'mine' | 'build' | 'complete' | 'bless' }
  | { type: 'natural_lightning'; x: number; z: number };

export interface ServerWorldState {
  serverTimeMs: number;
  startedAtMs: number;
  day: number;
  season?: SeasonType;
  seasonOverride?: SeasonType | null;
  activeWorldEvent?: ActiveWorldEvent | null;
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
  locationName: string;
  timeZoneId: string;
  locationStatus: 'detecting' | 'live' | 'fallback';
  locationLocked: boolean;
  coordsSource: 'manual' | 'gps' | 'auto';
  savedCoords: { lat: number; lng: number } | null;
  mapProfile?: RealMapProfile | null;
  liveWeather: LiveWeatherPayload | null;
  survivor: SurvivorState | null;
  survivors: SurvivorState[];
  wildlife: WildlifeEntity[];
  leaderId: string | null;
  homeZones: HomeZone[];
  resources: WorldResource[];
  structures: WorldStructure[];
  chronicle: ChronicleEntry[];
  gazette?: GazetteIssue[];
  brainStatus?: BrainStatus;
  connectedObservers: number;
  revision: number;
}

