import {
  computeWaterBypassWaypoint,
  findNearestWalkableSpot,
  getRiverCenterX,
  getRiverSide,
  isInWater,
  isNearFord,
  isWalkable,
  PLAYABLE_RADIUS,
  SCENIC_OVERLOOKS,
  segmentCrossesWater,
  VALLEY_ZONES,
} from './terrainMath';
import {
  formatDurationCompact,
  JOB_LABELS,
  STRUCTURE_BLUEPRINTS,
  TRAIT_CATALOG,
  type ActiveWorldEvent,
  type AIJobRole,
  type BrainDirective,
  type ChronicleEntry,
  type HairStyle,
  type HatStyle,
  type SeasonType,
  type SettlerAppearance,
  type SettlerMemory,
  type SquadMemberDraft,
  type StructureKind,
  type SurvivorSkills,
  type SurvivorState,
  type TraitId,
  type WeatherType,
  type WildlifeEntity,
  type WorldResource,
  type WorldStructure,
} from './types';

export const SURVIVOR_NAMES = [
  'Alden',
  'Mira',
  'Rowan',
  'Maren',
  'Orin',
  'Clara',
  'Silas',
  'Freya',
  'Bram',
  'Lina',
  'Torin',
  'Sora',
  'Kael',
  'Tessa',
  'Finn',
  'Nora',
];

export const RESIDENT_TUNIC_PALETTE = [
  '#39637a', // Slate Blue
  '#a64d56', // Warm Terracotta Rose
  '#4c7a52', // Pine Moss Green
  '#8c6239', // Ochre Amber
  '#6a548a', // Dusk Plum
  '#2d7d78', // River Teal
  '#b57c3b', // Harvest Gold
  '#5a6b82', // Storm Indigo
];

export const SKIN_PALETTE = [
  { hex: '#f4d3b8', label: 'Fair' },
  { hex: '#e7bc96', label: 'Warm' },
  { hex: '#d39d72', label: 'Olive' },
  { hex: '#b67d54', label: 'Bronze' },
  { hex: '#8b5a3c', label: 'Chestnut' },
  { hex: '#5f3d28', label: 'Deep' },
];

export const HAIR_PALETTE = [
  { hex: '#231f20', label: 'Raven' },
  { hex: '#4a3222', label: 'Espresso' },
  { hex: '#7a4b2a', label: 'Chestnut' },
  { hex: '#b87a3d', label: 'Honey' },
  { hex: '#a4432a', label: 'Copper' },
  { hex: '#c8b487', label: 'Flax' },
  { hex: '#b7bcc2', label: 'Silver' },
];

export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'wild', label: 'Wild' },
  { id: 'mohawk', label: 'Crest' },
  { id: 'bald', label: 'Shaved' },
];

export const HAT_STYLES: { id: HatStyle; label: string }[] = [
  { id: 'none', label: 'Bare' },
  { id: 'explorer', label: 'Brim Hat' },
  { id: 'hood', label: 'Hood' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'headband', label: 'Band' },
];

export const CHILDHOOD_BACKSTORIES = [
  'Mountain shepherd',
  'Orchard apprentice',
  'Quarry runner',
  'Riverboat urchin',
  'Millwright child',
  'Forest scout',
  'Blacksmith helper',
  'Valley storyteller',
  'Timber camp kid',
  'Herbalist pupil',
];

export const ADULTHOOD_BACKSTORIES = [
  'Frontier carpenter',
  'Highland trapper',
  'Stonecutter',
  'Traveling tinker',
  'Homestead cook',
  'Trail cartographer',
  'Village mediator',
  'Deep-shaft miner',
  'Botanical forager',
  'Hearth warden',
];

export const SETTLER_NICKNAMES = [
  'Spark',
  'Flint',
  'Briar',
  'Moss',
  'Ash',
  'Oak',
  'Slick',
  'Wren',
  'Bramble',
  'Crag',
  'Ember',
  'Pike',
];

export const STAGE_NAMES = [
  'Wanderer',
  'Campfire Pioneer',
  'Cabin Settler',
  'Homestead Builder',
  'Hamlet Founder',
  'Hearthvale Architect',
];

const CHALLENGE_TRAITS: TraitId[] = ['blind', 'one_legged', 'frail'];
const SKILL_TRAITS: TraitId[] = [
  'master_builder',
  'sharp_eyed',
  'iron_miner',
  'charismatic',
  'hearth_keeper',
  'green_thumb',
];
const PERSONALITY_TRAITS: TraitId[] = ['hot_headed', 'romantic', 'stubborn', 'kind_hearted'];

export function hasTrait(s: Pick<SurvivorState, 'traits'>, trait: TraitId): boolean {
  return Array.isArray(s.traits) && s.traits.includes(trait);
}

/** Roll 2 distinctive traits for an autonomous resident. */
export function rollRandomTraits(forceChallenge = false): TraitId[] {
  const picked: TraitId[] = [];
  const pickOne = (pool: TraitId[]) => {
    const filtered = pool.filter((t) => !picked.includes(t));
    if (filtered.length === 0) return;
    picked.push(filtered[Math.floor(Math.random() * filtered.length)]);
  };

  if (forceChallenge || Math.random() < 0.34) {
    pickOne(CHALLENGE_TRAITS);
    // Avoid contradictory blind + sharp_eyed combo
    const compatibleSkills = picked.includes('blind')
      ? SKILL_TRAITS.filter((t) => t !== 'sharp_eyed')
      : SKILL_TRAITS;
    if (Math.random() < 0.72) {
      pickOne(compatibleSkills);
    } else {
      pickOne(PERSONALITY_TRAITS);
    }
  } else {
    pickOne(SKILL_TRAITS);
    if (Math.random() < 0.78) {
      pickOne(PERSONALITY_TRAITS);
    } else {
      pickOne(SKILL_TRAITS);
    }
  }
  return picked;
}

export function rollRandomAppearance(tunicColor?: string): SettlerAppearance {
  const skin = SKIN_PALETTE[Math.floor(Math.random() * SKIN_PALETTE.length)].hex;
  const hair = HAIR_PALETTE[Math.floor(Math.random() * HAIR_PALETTE.length)].hex;
  const hairStyle = HAIR_STYLES[Math.floor(Math.random() * HAIR_STYLES.length)].id;
  const hatRoll = Math.random();
  const hatStyle: HatStyle =
    hatRoll < 0.38
      ? 'none'
      : hatRoll < 0.62
        ? 'explorer'
        : hatRoll < 0.78
          ? 'beanie'
          : hatRoll < 0.9
            ? 'hood'
            : 'headband';
  const tunic =
    tunicColor && /^#[0-9a-fA-F]{6}$/.test(tunicColor)
      ? tunicColor
      : RESIDENT_TUNIC_PALETTE[Math.floor(Math.random() * RESIDENT_TUNIC_PALETTE.length)];
  return { skinColor: skin, hairColor: hair, hairStyle, hatStyle, tunicColor: tunic };
}

export function sanitizeAppearance(
  raw: Partial<SettlerAppearance> | undefined,
  fallbackTunic: string
): SettlerAppearance {
  const validHex = (val: unknown, fb: string) =>
    typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fb;
  const validHair = new Set<HairStyle>(HAIR_STYLES.map((h) => h.id));
  const validHat = new Set<HatStyle>(HAT_STYLES.map((h) => h.id));
  return {
    skinColor: validHex(raw?.skinColor, SKIN_PALETTE[1].hex),
    hairColor: validHex(raw?.hairColor, HAIR_PALETTE[1].hex),
    hairStyle: raw?.hairStyle && validHair.has(raw.hairStyle) ? raw.hairStyle : 'short',
    hatStyle: raw?.hatStyle && validHat.has(raw.hatStyle) ? raw.hatStyle : 'explorer',
    tunicColor: validHex(raw?.tunicColor, fallbackTunic),
  };
}

export function rollStartingSkillsForTraits(traits: TraitId[]): SurvivorSkills {
  const rand = (min: number, max: number) => Math.floor(min + Math.random() * (max - min + 1));
  let foraging = rand(1, 5);
  let woodcutting = rand(1, 5);
  let masonry = rand(1, 5);
  let architecture = rand(1, 5);

  if (traits.includes('green_thumb')) foraging = Math.min(10, foraging + rand(3, 5));
  if (traits.includes('sharp_eyed')) foraging = Math.min(10, foraging + rand(2, 4));
  if (traits.includes('iron_miner')) masonry = Math.min(10, masonry + rand(4, 5));
  if (traits.includes('master_builder')) {
    architecture = Math.min(10, architecture + rand(4, 5));
    woodcutting = Math.min(10, woodcutting + rand(2, 3));
  }
  if (traits.includes('hearth_keeper')) woodcutting = Math.min(10, woodcutting + rand(2, 4));
  if (traits.includes('blind') || traits.includes('one_legged')) {
    architecture = Math.min(10, architecture + rand(2, 4));
  }
  return { foraging, woodcutting, masonry, architecture };
}

/** Roll a complete RimWorld-style single settler draft (name, backstory, traits, look, skills). */
export function rollSingleSettlerDraft(opts?: {
  preferredName?: string;
  forceChallenge?: boolean;
  tunicColor?: string;
}): SquadMemberDraft {
  const name =
    opts?.preferredName || SURVIVOR_NAMES[Math.floor(Math.random() * SURVIVOR_NAMES.length)];
  const traits = rollRandomTraits(Boolean(opts?.forceChallenge));
  const tunicColor =
    opts?.tunicColor || RESIDENT_TUNIC_PALETTE[Math.floor(Math.random() * RESIDENT_TUNIC_PALETTE.length)];
  const appearance = rollRandomAppearance(tunicColor);
  const nickname =
    Math.random() < 0.55
      ? SETTLER_NICKNAMES[Math.floor(Math.random() * SETTLER_NICKNAMES.length)]
      : '';
  return {
    name,
    nickname,
    age: Math.floor(20 + Math.random() * 41),
    childhood: CHILDHOOD_BACKSTORIES[Math.floor(Math.random() * CHILDHOOD_BACKSTORIES.length)],
    adulthood: ADULTHOOD_BACKSTORIES[Math.floor(Math.random() * ADULTHOOD_BACKSTORIES.length)],
    traits,
    tunicColor: appearance.tunicColor,
    appearance,
    startingSkills: rollStartingSkillsForTraits(traits),
  };
}

/** Roll a fun, memorable 5-settler starter group (guarantees variety of skills, flaws & drama). */
export function rollStarterSquadDraft(preferredNames?: string[]): SquadMemberDraft[] {
  const shuffledNames = [...SURVIVOR_NAMES].sort(() => Math.random() - 0.5);
  const challengeSlot = Math.floor(Math.random() * 5);
  const secondChallengeSlot = Math.random() < 0.55 ? (challengeSlot + 2) % 5 : -1;

  const squad: SquadMemberDraft[] = [];
  for (let i = 0; i < 5; i++) {
    const name = (preferredNames && preferredNames[i]) || shuffledNames[i % shuffledNames.length];
    const forceChallenge = i === challengeSlot || i === secondChallengeSlot;
    squad.push(
      rollSingleSettlerDraft({
        preferredName: name,
        forceChallenge,
        tunicColor: RESIDENT_TUNIC_PALETTE[i % RESIDENT_TUNIC_PALETTE.length],
      })
    );
  }
  return squad;
}

export function recommendJobForTraits(s: SurvivorState): AIJobRole {
  if (s.isLeader) return 'leader';
  if (hasTrait(s, 'blind')) {
    return 'caretaker';
  }
  if (hasTrait(s, 'one_legged')) {
    return hasTrait(s, 'master_builder') ? 'builder' : 'caretaker';
  }
  if (hasTrait(s, 'sharp_eyed')) return 'hunter';
  if (hasTrait(s, 'iron_miner')) return 'miner';
  if (hasTrait(s, 'master_builder')) return 'builder';
  if (hasTrait(s, 'green_thumb')) return 'forager';
  if (hasTrait(s, 'hearth_keeper') || hasTrait(s, 'frail')) return 'caretaker';
  const fallback: AIJobRole[] = ['builder', 'forager', 'miner', 'hunter', 'caretaker'];
  const hash = s.name.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return fallback[hash % fallback.length];
}

export function setSpeech(s: SurvivorState, text: string, durationSec = 14) {
  s.speechText = text;
  s.speechTimer = durationSec;
}

export function formatClockFromTimeOfDay(timeOfDay: number): string {
  const totalMinutes = Math.floor((((timeOfDay % 1) + 1) % 1) * 24 * 60) % (24 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function pushSettlerMemory(s: SurvivorState, memory: SettlerMemory) {
  if (!Array.isArray(s.memories)) s.memories = [];
  const cleanSummary = memory.summary.replace(/\s+/g, ' ').trim().slice(0, 110);
  if (!cleanSummary) return;
  const top = s.memories[0];
  if (top && top.summary === cleanSummary && top.day === memory.day) return;
  s.memories = [{ ...memory, summary: cleanSummary }, ...s.memories].slice(0, 16);
}

export function buildInitialPersonality(
  traits: TraitId[],
  childhood?: string,
  adulthood?: string
): string {
  const parts: string[] = [];
  if (traits.includes('hot_headed')) parts.push('fierce and blunt');
  else if (traits.includes('kind_hearted')) parts.push('warm-hearted and protective');
  else if (traits.includes('romantic')) parts.push('hopeful and affectionate');
  else if (traits.includes('stubborn')) parts.push('fiercely independent and headstrong');
  else if (traits.includes('charismatic')) parts.push('natural speaker who rallies others');

  if (traits.includes('blind')) parts.push('reads the world by sound and touch');
  else if (traits.includes('one_legged')) parts.push('refuses to let a missing leg slow their grit');
  else if (traits.includes('frail')) parts.push('cautious in harsh weather yet observant');

  if (traits.includes('iron_miner')) parts.push('drawn to deep stone and iron veins');
  else if (traits.includes('master_builder')) parts.push('obsessed with sturdy timber architecture');
  else if (traits.includes('sharp_eyed')) parts.push('keen tracker who watches the treeline');
  else if (traits.includes('green_thumb')) parts.push('patient grower who knows every wild plant');
  else if (traits.includes('hearth_keeper')) parts.push('finds peace tending embers and camp morale');

  const bg = adulthood || childhood;
  const core = parts.length > 0 ? parts.join(', ') : 'resourceful and quietly observant';
  const cap = core.charAt(0).toUpperCase() + core.slice(1);
  return bg ? `${cap}; shaped by years as a ${bg.toLowerCase()}.` : `${cap}.`;
}

export function buildInitialPersonalGoal(traits: TraitId[]): string {
  if (traits.includes('iron_miner')) return 'Dig a deep mine pit and strike iron ore for real tools.';
  if (traits.includes('master_builder')) return 'Raise a proper timber cabin before the next storm hits.';
  if (traits.includes('sharp_eyed')) return 'Scout the ridge, craft a spear, and keep wolves at bay.';
  if (traits.includes('green_thumb')) return 'Plant a thriving berry garden so nobody goes hungry.';
  if (traits.includes('hearth_keeper')) return 'Keep a warm campfire burning as the heart of the tribe.';
  if (traits.includes('romantic')) return 'Find someone trustworthy in the valley to build a home with.';
  if (traits.includes('charismatic')) return 'Earn the tribe’s trust and organize everyone’s strengths.';
  if (traits.includes('blind') || traits.includes('one_legged')) {
    return 'Get a workbench running and prove my craft is indispensable.';
  }
  if (traits.includes('hot_headed')) return 'Prove I can survive tougher conditions than anyone else here.';
  return 'Carve out a safe, self-reliant life in Hearthvale Valley.';
}

export interface CreateSurvivorOptions {
  id?: string;
  name?: string;
  nickname?: string;
  startAge?: number;
  childhood?: string;
  adulthood?: string;
  x?: number;
  z?: number;
  tunicColor?: string;
  appearance?: Partial<SettlerAppearance>;
  startingSkills?: Partial<SurvivorSkills>;
  householdId?: string;
  factionName?: string;
  lifeStage?: 'child' | 'adult';
  parentIds?: [string, string];
  parentNames?: [string, string];
  ownerUid?: string | null;
  ownerName?: string | null;
  traits?: TraitId[];
  job?: AIJobRole;
}

export interface AIWorldContext {
  day: number;
  season?: SeasonType;
  activeWorldEvent?: ActiveWorldEvent | null;
  timeOfDay: number; // 0..1
  temperatureC: number;
  weather: WeatherType;
  conditionText: string;
  snowCover: number;
  iceCover: number;
  isOfflineCatchup?: boolean;
  resources: WorldResource[];
  structures: WorldStructure[];
  wildlife: WildlifeEntity[];
  survivor: SurvivorState;
  allSurvivors: SurvivorState[];
  addChronicle: (text: string, tone?: ChronicleEntry['tone']) => void;
  onStructurePlanned: (structure: WorldStructure) => void;
  onStructureCompleted: (structure: WorldStructure) => void;
  onResourceHarvested: (resource: WorldResource, depleted: boolean) => void;
  onActionSound: (kind: 'chop' | 'mine' | 'build' | 'complete') => void;
  onSurvivorDied: (survivor: SurvivorState, cause: string) => void;
  onSocialEncounter?: (
    a: SurvivorState,
    b: SurvivorState,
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
      | 'breakaway'
  ) => void;
  onWelcomeFamilyMember?: (
    parentA: SurvivorState,
    parentB: SurvivorState,
    x: number,
    z: number
  ) => void;
  onBreakawayCamp?: (settler: SurvivorState, reason: string) => void;
  nextId: (prefix: string) => string;
}

export function createInitialSurvivor(
  generation: number,
  opts: CreateSurvivorOptions = {}
): SurvivorState {
  const name = opts.name || SURVIVOR_NAMES[(generation - 1) % SURVIVOR_NAMES.length];
  const id = opts.id || `survivor_${generation}`;
  const x = opts.x ?? 0.8;
  const z = opts.z ?? 1.4;
  const tunicColor =
    opts.appearance?.tunicColor && /^#[0-9a-fA-F]{6}$/.test(opts.appearance.tunicColor)
      ? opts.appearance.tunicColor
      : opts.tunicColor || RESIDENT_TUNIC_PALETTE[(generation - 1) % RESIDENT_TUNIC_PALETTE.length];
  const appearance = sanitizeAppearance(opts.appearance, tunicColor);
  const householdId = opts.householdId || `hh_${id}`;
  const lifeStage: 'child' | 'adult' = opts.lifeStage === 'child' ? 'child' : 'adult';
  const traits =
    Array.isArray(opts.traits) && opts.traits.length > 0
      ? opts.traits.filter((t) => Boolean(TRAIT_CATALOG[t])).slice(0, 3)
      : rollRandomTraits(false);
  const clampSkill = (val: unknown, fb: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(1, Math.min(10, val)) : fb;

  return {
    id,
    name,
    nickname: opts.nickname ? opts.nickname.slice(0, 18) : undefined,
    startAge:
      lifeStage === 'child'
        ? 6
        : typeof opts.startAge === 'number'
          ? Math.max(18, Math.min(75, Math.round(opts.startAge)))
          : 28,
    childhood: opts.childhood ? opts.childhood.slice(0, 36) : undefined,
    adulthood: opts.adulthood ? opts.adulthood.slice(0, 36) : undefined,
    generation,
    tunicColor: appearance.tunicColor,
    appearance,
    householdId,
    factionName: opts.factionName,
    lifeStage,
    parentIds: opts.parentIds,
    parentNames: opts.parentNames,
    pendingWhisper: null,
    homeX: x,
    homeZ: z,
    ownerUid: opts.ownerUid ?? null,
    ownerName: opts.ownerName ?? null,
    traits,
    job: opts.job ?? 'unassigned',
    isLeader: false,
    toolTier: 0,
    hasSpear: false,
    hasFurCloak: false,
    hasMobilityAid: false,
    isStreaking: false,
    speechText: null,
    speechTimer: 0,
    partnerId: null,
    partnerName: null,
    relationships: {},
    socialCooldown: 28,
    personalitySummary: buildInitialPersonality(traits, opts.childhood, opts.adulthood),
    personalGoal: buildInitialPersonalGoal(traits),
    aiDirective: null,
    memories: [],
    opinions: {},
    brainLastThoughtAtMs: 0,
    x,
    z,
    facing: 0.3,
    targetX: x,
    targetZ: z,
    action: 'idle',
    actionLabel: 'Surveying the valley',
    thought: opts.ownerName
      ? `Dropped into Hearthvale for ${opts.ownerName}. Time to meet everyone and survive!`
      : traits.includes('blind')
        ? 'I cannot see the ridge, but I can hear the wind and work timber by touch.'
        : traits.includes('one_legged')
          ? 'One good leg is enough—get me a crutch and a workbench and I will build a village.'
          : 'Dropped into a living valley. Better light a fire, dig for stone, and see who we can trust.',
    targetEntityId: null,
    actionTimer: 0,
    decisionCooldown: 1.0,
    needs: {
      health: 100,
      hunger: 86,
      warmth: 85,
      energy: 92,
      mood: 76,
      social: 68,
    },
    inventory: {
      wood: 2,
      stone: 1,
      food: 3,
      ore: 0,
      hide: 0,
    },
    skills: {
      foraging: clampSkill(opts.startingSkills?.foraging, 1),
      woodcutting: clampSkill(opts.startingSkills?.woodcutting, 1),
      masonry: clampSkill(opts.startingSkills?.masonry, 1),
      architecture: clampSkill(opts.startingSkills?.architecture, 1),
    },
    ageDays: 0,
    structuresBuilt: 0,
    disastersEndured: 0,
    blessingsReceived: 0,
    stage: 0,
    stageName: STAGE_NAMES[0],
    homeId: null,
    alive: true,
    causeOfDeath: null,
    carryVisual: 'none',
    toolVisual: 'none',
    workSwingPhase: 0,
    walkCycle: 0,
    hitFlash: 0,
  };
}

/** Backfills Stage 1/2/3 fields on migrated saves without losing progress. */
export function normalizeSurvivorState(raw: Partial<SurvivorState>, fallbackIdx = 0): SurvivorState {
  const base = createInitialSurvivor(raw.generation || 1, {
    id: raw.id || `survivor_${fallbackIdx + 1}`,
    name: raw.name || SURVIVOR_NAMES[fallbackIdx % SURVIVOR_NAMES.length],
    x: typeof raw.x === 'number' ? raw.x : 0.8,
    z: typeof raw.z === 'number' ? raw.z : 1.4,
    tunicColor:
      raw.tunicColor || RESIDENT_TUNIC_PALETTE[fallbackIdx % RESIDENT_TUNIC_PALETTE.length],
    householdId: raw.householdId || `hh_${raw.id || `survivor_${fallbackIdx + 1}`}`,
    ownerUid: raw.ownerUid ?? null,
    ownerName: raw.ownerName ?? null,
    traits:
      Array.isArray(raw.traits) && raw.traits.length > 0
        ? raw.traits.filter((t) => Boolean(TRAIT_CATALOG[t]))
        : rollRandomTraits(fallbackIdx === 1),
  });

  const fallbackTunic =
    raw.tunicColor || RESIDENT_TUNIC_PALETTE[fallbackIdx % RESIDENT_TUNIC_PALETTE.length];
  const appearance = sanitizeAppearance(raw.appearance, fallbackTunic);

  return {
    ...base,
    ...raw,
    tunicColor: appearance.tunicColor,
    appearance,
    householdId: raw.householdId || base.householdId,
    factionName: typeof raw.factionName === 'string' ? raw.factionName.slice(0, 36) : undefined,
    lifeStage: raw.lifeStage === 'child' ? 'child' : 'adult',
    parentIds:
      Array.isArray(raw.parentIds) && raw.parentIds.length === 2
        ? [String(raw.parentIds[0]), String(raw.parentIds[1])]
        : undefined,
    parentNames:
      Array.isArray(raw.parentNames) && raw.parentNames.length === 2
        ? [String(raw.parentNames[0]), String(raw.parentNames[1])]
        : undefined,
    pendingWhisper: typeof raw.pendingWhisper === 'string' ? raw.pendingWhisper.slice(0, 140) : null,
    homeX: typeof raw.homeX === 'number' ? raw.homeX : base.x,
    homeZ: typeof raw.homeZ === 'number' ? raw.homeZ : base.z,
    ownerUid: raw.ownerUid ?? null,
    ownerName: raw.ownerName ?? null,
    traits:
      Array.isArray(raw.traits) && raw.traits.length > 0
        ? raw.traits.filter((t) => Boolean(TRAIT_CATALOG[t]))
        : base.traits,
    job: raw.job && JOB_LABELS[raw.job] ? raw.job : 'unassigned',
    isLeader: Boolean(raw.isLeader),
    toolTier: typeof raw.toolTier === 'number' ? raw.toolTier : 0,
    hasSpear: Boolean(raw.hasSpear),
    hasFurCloak: Boolean(raw.hasFurCloak),
    hasMobilityAid: Boolean(raw.hasMobilityAid),
    isStreaking: Boolean(raw.isStreaking),
    speechText: typeof raw.speechText === 'string' ? raw.speechText : null,
    speechTimer: typeof raw.speechTimer === 'number' ? raw.speechTimer : 0,
    partnerId: raw.partnerId ?? null,
    partnerName: raw.partnerName ?? null,
    relationships:
      raw.relationships && typeof raw.relationships === 'object' ? { ...raw.relationships } : {},
    socialCooldown: typeof raw.socialCooldown === 'number' ? raw.socialCooldown : 24,
    personalitySummary:
      typeof raw.personalitySummary === 'string' && raw.personalitySummary.trim()
        ? raw.personalitySummary
        : buildInitialPersonality(
            Array.isArray(raw.traits) && raw.traits.length > 0 ? raw.traits : base.traits,
            raw.childhood,
            raw.adulthood
          ),
    personalGoal:
      typeof raw.personalGoal === 'string' && raw.personalGoal.trim()
        ? raw.personalGoal
        : buildInitialPersonalGoal(
            Array.isArray(raw.traits) && raw.traits.length > 0 ? raw.traits : base.traits
          ),
    aiDirective:
      raw.aiDirective && typeof raw.aiDirective === 'object' && typeof raw.aiDirective.focus === 'string'
        ? raw.aiDirective
        : null,
    memories: Array.isArray(raw.memories) ? raw.memories.slice(0, 16) : [],
    opinions: raw.opinions && typeof raw.opinions === 'object' ? { ...raw.opinions } : {},
    brainLastThoughtAtMs:
      typeof raw.brainLastThoughtAtMs === 'number' ? raw.brainLastThoughtAtMs : 0,
    needs: {
      health: raw.needs?.health ?? 100,
      hunger: raw.needs?.hunger ?? 80,
      warmth: raw.needs?.warmth ?? 80,
      energy: raw.needs?.energy ?? 85,
      mood: raw.needs?.mood ?? 75,
      social: raw.needs?.social ?? 72,
    },
    inventory: {
      wood: raw.inventory?.wood ?? 2,
      stone: raw.inventory?.stone ?? 1,
      food: raw.inventory?.food ?? 3,
      ore: raw.inventory?.ore ?? 0,
      hide: raw.inventory?.hide ?? 0,
    },
    skills: {
      foraging: raw.skills?.foraging ?? 1,
      woodcutting: raw.skills?.woodcutting ?? 1,
      masonry: raw.skills?.masonry ?? 1,
      architecture: raw.skills?.architecture ?? 1,
    },
  };
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function isNightTime(timeOfDay: number): boolean {
  return timeOfDay < 0.24 || timeOfDay > 0.84;
}

function getHouseholdStructures(
  structures: WorldStructure[],
  householdId: string
): WorldStructure[] {
  return structures.filter((st) => !st.householdId || st.householdId === householdId);
}

function computeEvolutionStage(structures: WorldStructure[]): number {
  const done = structures.filter((s) => s.buildProgress >= 1 && s.kind !== 'gravestone');
  const has = (k: StructureKind) => done.some((s) => s.kind === k);
  if (has('grandhall') || has('shrine') || done.length >= 11) return 5;
  if (has('windmill') || has('watchtower') || has('cottage') || done.length >= 7) return 4;
  if (has('cabin') && (has('garden') || has('well') || has('shed'))) return 3;
  if (has('cabin') || has('leanto')) return 2;
  if (has('campfire')) return 1;
  return 0;
}

/**
 * Determine a varied, personality- & skill-driven structure ambition for this settler.
 * Instead of forcing every camp into the exact same linear blueprint order, settlers
 * choose structures that match their skills, traits, relationships, and current climate.
 */
function pickNextStructureToBuild(
  ctx: AIWorldContext,
  hhStructures: WorldStructure[]
): StructureKind | null {
  if (ctx.structures.length >= 36) return null;

  const { survivor: s, temperatureC, weather } = ctx;
  // Blind settlers do not design or frame outdoor buildings (they craft at benches & tend camp)
  if (hasTrait(s, 'blind')) return null;

  const countOf = (k: StructureKind) => hhStructures.filter((st) => st.kind === k).length;
  const hasDone = (k: StructureKind) =>
    hhStructures.some((st) => st.kind === k && st.buildProgress >= 1);

  const freezingOrWet =
    temperatureC <= 5 ||
    weather === 'icy' ||
    weather === 'snow' ||
    weather === 'rain' ||
    weather === 'storm';

  // Only genuine survival emergencies stay urgent (freezing with no fire/shelter)
  if (freezingOrWet && countOf('campfire') === 0) return 'campfire';
  if (freezingOrWet && countOf('leanto') === 0 && countOf('cabin') === 0 && countOf('cottage') === 0) {
    return s.skills.architecture >= 5 || hasTrait(s, 'master_builder') ? 'cabin' : 'leanto';
  }

  // Otherwise build a weighted candidate pool shaped by THIS settler's skills, traits & life!
  const candidates: { kind: StructureKind; weight: number }[] = [];
  const add = (kind: StructureKind, weight: number) => {
    if (weight > 0) candidates.push({ kind, weight });
  };

  if (countOf('campfire') === 0) {
    add('campfire', hasTrait(s, 'hearth_keeper') ? 9 : 4);
  }
  if (countOf('leanto') === 0 && countOf('cabin') === 0 && countOf('cottage') === 0) {
    add('leanto', s.skills.architecture < 5 ? 5 : 2.5);
  }
  if (countOf('workbench') === 0) {
    add('workbench', hasTrait(s, 'master_builder') || hasTrait(s, 'one_legged') ? 7 : 3.5);
  }
  if (countOf('garden') < 2) {
    const base = countOf('garden') === 0 ? 4 : 1.8;
    add(
      'garden',
      hasTrait(s, 'green_thumb') || s.job === 'forager' || s.skills.foraging >= 5 ? base * 2.5 : base
    );
  }
  if (countOf('minepit') === 0 && !hasTrait(s, 'frail')) {
    add(
      'minepit',
      hasTrait(s, 'iron_miner') || s.job === 'miner' || s.skills.masonry >= 5 ? 9 : 2.5
    );
  }
  if (countOf('cabin') < 2) {
    const wantsCozyHome = Boolean(s.partnerId) || hasTrait(s, 'romantic') || hasTrait(s, 'master_builder');
    add('cabin', countOf('cabin') === 0 ? (wantsCozyHome ? 7 : 3.5) : wantsCozyHome ? 2.5 : 1);
  }
  if (countOf('lantern') < 2) {
    add('lantern', hasTrait(s, 'hearth_keeper') ? 5 : 2);
  }
  if (countOf('shed') === 0) {
    add('shed', s.skills.woodcutting >= 4 ? 3.5 : 1.8);
  }
  if (countOf('well') === 0) {
    add('well', s.skills.masonry >= 4 || hasTrait(s, 'green_thumb') ? 4 : 1.8);
  }
  if (countOf('cottage') === 0 && (hasDone('cabin') || hasTrait(s, 'master_builder') || Boolean(s.partnerId))) {
    add('cottage', s.partnerId || hasTrait(s, 'romantic') ? 6 : 2.5);
  }
  if (countOf('watchtower') === 0 && (hasTrait(s, 'sharp_eyed') || s.job === 'hunter' || s.skills.architecture >= 4)) {
    add('watchtower', hasTrait(s, 'sharp_eyed') ? 6 : 2);
  }
  if (countOf('windmill') === 0 && s.ageDays >= 0.4) {
    add('windmill', hasTrait(s, 'master_builder') || hasTrait(s, 'green_thumb') ? 4 : 1.5);
  }
  if (countOf('shrine') === 0 && !ctx.structures.some((st) => st.kind === 'shrine')) {
    add('shrine', hasTrait(s, 'charismatic') || hasTrait(s, 'kind_hearted') ? 4 : 1.4);
  }
  const existingBridges = ctx.structures.filter((st) => st.kind === 'bridge').length;
  if (existingBridges < 2 && (s.skills.woodcutting >= 3 || s.skills.architecture >= 3 || hasTrait(s, 'master_builder'))) {
    add('bridge', hasTrait(s, 'master_builder') ? 5 : 2.6);
  }
  if (
    countOf('grandhall') === 0 &&
    !ctx.structures.some((st) => st.kind === 'grandhall') &&
    hhStructures.length >= 4
  ) {
    add('grandhall', s.isLeader || hasTrait(s, 'charismatic') || hasTrait(s, 'master_builder') ? 5 : 1.4);
  }

  if (candidates.length === 0) return null;
  const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return c.kind;
  }
  return candidates[candidates.length - 1].kind;
}

function settlerAngleHash(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return ((hash % 360) * Math.PI) / 180;
}

/** Deterministic per-settler approach spot around a structure's perimeter so settlers never stack. */
function structureApproachPoint(
  s: SurvivorState,
  st: WorldStructure,
  extraPad = 0.85
): { x: number; z: number } {
  const bp = STRUCTURE_BLUEPRINTS[st.kind];
  const radius = Math.max(1.25, bp.radius + extraPad);
  const baseAngle = settlerAngleHash(s.id);
  for (let attempt = 0; attempt < 8; attempt++) {
    const a = baseAngle + attempt * (Math.PI / 4);
    const px = st.x + Math.cos(a) * radius;
    const pz = st.z + Math.sin(a) * radius;
    if (isWalkable(px, pz)) {
      return { x: px, z: pz };
    }
  }
  return { x: st.x, z: st.z };
}

/** Deterministic per-settler stand spot around a tree/rock/bush so harvesters don't stack. */
function resourceApproachPoint(
  s: SurvivorState,
  r: WorldResource,
  radius = 1.25
): { x: number; z: number } {
  const baseAngle = settlerAngleHash(s.id);
  for (let attempt = 0; attempt < 8; attempt++) {
    const a = baseAngle + attempt * (Math.PI / 4);
    const px = r.x + Math.cos(a) * radius;
    const pz = r.z + Math.sin(a) * radius;
    if (isWalkable(px, pz)) {
      return { x: px, z: pz };
    }
  }
  return { x: r.x, z: r.z };
}

/** Finds a walkable rescue spot offset by each settler's own angle so rescued settlers never land on one pixel. */
function findSpreadWalkableSpot(
  s: SurvivorState,
  startX: number,
  startZ: number,
  maxRadius = 14
): { x: number; z: number } {
  const base = findNearestWalkableSpot(startX, startZ, maxRadius);
  const baseAngle = settlerAngleHash(s.id);
  for (const r of [1.8, 3.0, 1.0]) {
    for (let i = 0; i < 8; i++) {
      const a = baseAngle + i * (Math.PI / 4);
      const cx = base.x + Math.cos(a) * r;
      const cz = base.z + Math.sin(a) * r;
      if (isWalkable(cx, cz)) {
        return { x: Math.round(cx * 100) / 100, z: Math.round(cz * 100) / 100 };
      }
    }
  }
  return base;
}

/** Pick a dry, walkable, uncrowded free-roam destination on the same side of water where possible. */
function pickDryFreeRoamPoint(
  s: SurvivorState,
  anchorX: number,
  anchorZ: number,
  minRadius: number,
  maxRadius: number,
  allSurvivors?: SurvivorState[]
): { x: number; z: number } | null {
  let bestSpot: { x: number; z: number } | null = null;
  let bestCrowdScore = -Infinity;

  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = minRadius + Math.random() * (maxRadius - minRadius);
    const wx = anchorX + Math.cos(a) * r;
    const wz = anchorZ + Math.sin(a) * r;
    if (
      Math.hypot(wx, wz) < PLAYABLE_RADIUS - 3 &&
      isWalkable(wx, wz) &&
      !segmentCrossesWater(s.x, s.z, wx, wz)
    ) {
      let minPeerDist = 18;
      if (allSurvivors) {
        for (const o of allSurvivors) {
          if (o.id === s.id || !o.alive) continue;
          const d = dist2D(wx, wz, o.x, o.z);
          if (d < minPeerDist) minPeerDist = d;
        }
      }
      // Prefer open dry spots at least 5+ units from any crowd
      if (minPeerDist >= 6.0) {
        return { x: wx, z: wz };
      }
      if (minPeerDist > bestCrowdScore) {
        bestCrowdScore = minPeerDist;
        bestSpot = { x: wx, z: wz };
      }
    }
  }
  if (bestSpot) return bestSpot;

  // Fallback: shorter local stroll near current position
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 4 + Math.random() * 10;
    const wx = s.x + Math.cos(a) * r;
    const wz = s.z + Math.sin(a) * r;
    if (
      Math.hypot(wx, wz) < PLAYABLE_RADIUS - 3 &&
      isWalkable(wx, wz) &&
      !segmentCrossesWater(s.x, s.z, wx, wz)
    ) {
      return { x: wx, z: wz };
    }
  }
  return null;
}

function findBuildSite(
  kind: StructureKind,
  ctx: AIWorldContext,
  hhStructures: WorldStructure[]
): { x: number; z: number; rotation: number } | null {
  if (kind === 'bridge') {
    const fordZs = [-17, 12];
    for (const fz of fordZs) {
      const rx = getRiverCenterX(fz);
      const alreadyBridged = ctx.structures.some(
        (st) => st.kind === 'bridge' && Math.hypot(st.x - rx, st.z - fz) < 5
      );
      if (!alreadyBridged) {
        return { x: rx, z: fz, rotation: 0 };
      }
    }
    return null;
  }

  const bp = STRUCTURE_BLUEPRINTS[kind];
  const campfire = hhStructures.find((s) => s.kind === 'campfire');
  const anchorX = campfire ? campfire.x : ctx.survivor.homeX;
  const anchorZ = campfire ? campfire.z : ctx.survivor.homeZ;

  const minRing = kind === 'campfire' ? 0.6 : kind === 'lantern' ? 2.8 : 3.6;
  const maxRing = kind === 'campfire' ? 4.8 : 13.5;

  for (let attempt = 0; attempt < 55; attempt++) {
    const radius =
      minRing + (attempt / 55) * (maxRing - minRing) + (Math.random() - 0.5) * 1.8;
    const angle = Math.random() * Math.PI * 2;
    const x = anchorX + Math.cos(angle) * radius;
    const z = anchorZ + Math.sin(angle) * radius;

    if (!isWalkable(x, z) || Math.hypot(x, z) > PLAYABLE_RADIUS - 3.5) continue;
    if (segmentCrossesWater(anchorX, anchorZ, x, z)) continue;

    let blocked = false;
    for (const s of ctx.structures) {
      const otherBp = STRUCTURE_BLUEPRINTS[s.kind];
      if (dist2D(x, z, s.x, s.z) < bp.radius + otherBp.radius + 1.55) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    for (const r of ctx.resources) {
      if (dist2D(x, z, r.x, r.z) < bp.radius + 1.45) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const rot = Math.atan2(anchorX - x, anchorZ - z);
    return { x, z, rotation: rot };
  }
  return null;
}

function findBestHome(structures: WorldStructure[]): WorldStructure | null {
  let best: WorldStructure | null = null;
  let bestBonus = 0;
  for (const s of structures) {
    if (s.buildProgress < 1) continue;
    const bonus = STRUCTURE_BLUEPRINTS[s.kind].shelterBonus;
    if (bonus > bestBonus) {
      bestBonus = bonus;
      best = s;
    }
  }
  return best;
}

function findNearestResource(
  survivor: SurvivorState,
  resources: WorldResource[],
  predicate: (r: WorldResource) => boolean,
  allSurvivors?: SurvivorState[]
): WorldResource | null {
  let best: WorldResource | null = null;
  let bestScore = Infinity;
  for (const r of resources) {
    if (!predicate(r)) continue;
    const d = dist2D(survivor.x, survivor.z, r.x, r.z);
    // Strongly prefer resources on the same dry side of the river so settlers don't run into water
    const waterPenalty = d < 36 && segmentCrossesWater(survivor.x, survivor.z, r.x, r.z) ? 34 : 0;
    // Spread settlers across different trees/bushes/rocks instead of all crowding onto one resource
    let crowdPenalty = 0;
    if (allSurvivors) {
      for (const o of allSurvivors) {
        if (o.id === survivor.id || !o.alive) continue;
        if (o.targetEntityId === r.id) crowdPenalty += 18;
      }
    }
    const score = d + waterPenalty + crowdPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}

function resolveSocialEncounter(a: SurvivorState, b: SurvivorState, ctx: AIWorldContext): boolean {
  // Face each other
  a.facing = Math.atan2(b.x - a.x, b.z - a.z);
  b.facing = Math.atan2(a.x - b.x, a.z - b.z);

  const curRelAB = a.relationships[b.id] ?? 0;
  const curRelBA = b.relationships[a.id] ?? 0;
  const avgRel = (curRelAB + curRelBA) * 0.5;

  // 0. Check for personality clash -> Heated Argument / Rivalry / Hate!
  const frictionChance =
    (hasTrait(a, 'hot_headed') ? 0.34 : 0) +
    (hasTrait(b, 'hot_headed') ? 0.34 : 0) +
    (hasTrait(a, 'stubborn') && hasTrait(b, 'stubborn') ? 0.28 : 0) +
    (avgRel < -15 ? 0.32 : 0) +
    (a.needs.mood < 42 || b.needs.mood < 42 ? 0.16 : 0) -
    (hasTrait(a, 'kind_hearted') || hasTrait(b, 'kind_hearted') ? 0.22 : 0) -
    (a.partnerId === b.id ? 0.65 : 0);

  if (Math.random() < Math.max(0.04, Math.min(0.75, frictionChance)) && avgRel < 45) {
    const drop = 16 + Math.floor(Math.random() * 14);
    const nextAB = Math.max(-100, curRelAB - drop);
    const nextBA = Math.max(-100, curRelBA - drop);
    a.relationships[b.id] = nextAB;
    b.relationships[a.id] = nextBA;
    a.needs.mood = Math.max(5, a.needs.mood - 9);
    b.needs.mood = Math.max(5, b.needs.mood - 9);
    a.needs.social = Math.min(100, a.needs.social + 14);
    b.needs.social = Math.min(100, b.needs.social + 14);
    a.socialCooldown = 260;
    b.socialCooldown = 260;

    a.action = 'arguing';
    b.action = 'arguing';
    a.actionLabel = `Arguing with ${b.name}`;
    b.actionLabel = `Arguing with ${a.name}`;
    a.targetX = a.x;
    a.targetZ = a.z;
    b.targetX = b.x;
    b.targetZ = b.z;
    a.actionTimer = 18;
    b.actionTimer = 18;

    const linesA = [
      `Pull your weight, ${b.name}!`,
      `Are you allergic to actual work, ${b.name}?`,
      `You talk big for someone doing nothing!`,
      `Nobody asked for your opinion, ${b.name}!`,
      `Stay away from my hearth!`,
    ];
    const linesB = [
      `Cry about it, ${a.name}!`,
      `I worked twice as hard as you, genius!`,
      `Mind your own pathetic camp!`,
      `Oh please, go hug a pine tree!`,
      `We should vote you out of council!`,
    ];
    const pick = Math.floor(Math.random() * linesA.length);
    setSpeech(a, linesA[pick], 15);
    setSpeech(b, linesB[pick], 15);
    a.thought = `Had a bitter clash with ${b.name}. Hard to stand them right now.`;
    b.thought = `${a.name} really gets under my skin.`;

    const timeStr = formatClockFromTimeOfDay(ctx.timeOfDay);
    pushSettlerMemory(a, {
      day: ctx.day,
      timeStr,
      withId: b.id,
      withName: b.name,
      summary: `Clashed with ${b.name} over camp duties.`,
      sentiment: 'negative',
    });
    pushSettlerMemory(b, {
      day: ctx.day,
      timeStr,
      withId: a.id,
      withName: a.name,
      summary: `Had a heated argument with ${a.name}.`,
      sentiment: 'negative',
    });

    if (nextAB <= -65 && curRelAB > -65) {
      ctx.addChronicle(`${a.name} and ${b.name} became bitter rivals after a heated feud!`, 'danger');
    } else if (nextAB <= -25 && curRelAB > -25) {
      ctx.addChronicle(`${a.name} and ${b.name} argued loudly over camp duties.`, 'neutral');
    }
    ctx.onSocialEncounter?.(a, b, 'argue');
    return true;
  }

  // 0.5 Elected Leader assigns a survival job based on traits!
  const assigner = a.isLeader ? a : b.isLeader ? b : null;
  const assignee = assigner === a ? b : assigner === b ? a : null;
  if (
    assigner &&
    assignee &&
    !assignee.isLeader &&
    avgRel > -30 &&
    (assignee.job === 'unassigned' || Math.random() < 0.14)
  ) {
    const idealJob = recommendJobForTraits(assignee);
    if (assignee.job !== idealJob) {
      const refuses = hasTrait(assignee, 'stubborn') && (assignee.relationships[assigner.id] ?? 0) < 10;
      if (refuses) {
        setSpeech(assigner, `Can you work as our ${JOB_LABELS[idealJob]}?`, 14);
        setSpeech(assignee, `No thanks—I'll decide my own work!`, 14);
        assignee.relationships[assigner.id] = Math.max(-100, (assignee.relationships[assigner.id] ?? 0) - 8);
      } else {
        assignee.job = idealJob;
        const jobReason = hasTrait(assignee, 'blind')
          ? `Your craft touch is unmatched—lead our ${JOB_LABELS[idealJob]} work!`
          : hasTrait(assignee, 'one_legged')
            ? `Stay close to camp as our ${JOB_LABELS[idealJob]}—we need your skill!`
            : `We need you as our ${JOB_LABELS[idealJob]}, ${assignee.name}!`;
        setSpeech(assigner, jobReason, 15);
        setSpeech(assignee, `Count on me—I'm our ${JOB_LABELS[idealJob]} now!`, 15);
        ctx.addChronicle(
          `Leader ${assigner.name} assigned ${assignee.name} as ${JOB_LABELS[idealJob]}.`,
          'milestone'
        );
      }
      assigner.socialCooldown = 180;
      assignee.socialCooldown = 180;
      assigner.action = 'socializing';
      assignee.action = 'socializing';
      assigner.actionLabel = `Assigning job to ${assignee.name}`;
      assignee.actionLabel = `Talking with Leader ${assigner.name}`;
      assigner.targetX = assigner.x;
      assigner.targetZ = assigner.z;
      assignee.targetX = assignee.x;
      assignee.targetZ = assignee.z;
      assigner.actionTimer = 18;
      assignee.actionTimer = 18;
      ctx.onSocialEncounter?.(assigner, assignee, 'chat');
      return true;
    }
  }

  // 1. Fall in Love & Form a Family! (adults only)
  const loveThreshold = hasTrait(a, 'romantic') || hasTrait(b, 'romantic') ? 50 : 64;
  if (
    a.lifeStage !== 'child' &&
    b.lifeStage !== 'child' &&
    curRelAB >= loveThreshold &&
    curRelBA >= loveThreshold - 8 &&
    !a.partnerId &&
    !b.partnerId
  ) {
    a.partnerId = b.id;
    a.partnerName = b.name;
    b.partnerId = a.id;
    b.partnerName = a.name;

    // Move into the same household if separate
    if (a.householdId !== b.householdId) {
      const aPriority = (a.ownerUid ? 100 : 0) + a.structuresBuilt * 5;
      const bPriority = (b.ownerUid ? 100 : 0) + b.structuresBuilt * 5;
      const host = aPriority >= bPriority ? a : b;
      const mover = host === a ? b : a;
      const oldHousehold = mover.householdId;
      mover.householdId = host.householdId;
      mover.homeX = host.homeX;
      mover.homeZ = host.homeZ;
      for (const st of ctx.structures) {
        if (st.householdId === oldHousehold) {
          st.householdId = host.householdId;
        }
      }
    }

    a.relationships[b.id] = 100;
    b.relationships[a.id] = 100;
    a.needs.social = 100;
    b.needs.social = 100;
    a.needs.mood = Math.min(100, a.needs.mood + 24);
    b.needs.mood = Math.min(100, b.needs.mood + 24);
    a.socialCooldown = 420;
    b.socialCooldown = 420;

    a.action = 'socializing';
    b.action = 'socializing';
    a.actionLabel = `In love with ${b.name}`;
    b.actionLabel = `In love with ${a.name}`;
    setSpeech(a, `${b.name}, let's build our life together!`, 16);
    setSpeech(b, `I feel the same, ${a.name}—always!`, 16);
    a.thought = `${b.name} and I fell in love and are building a life together!`;
    b.thought = `Sharing my life and hearth with ${a.name}!`;
    a.targetX = a.x;
    a.targetZ = a.z;
    b.targetX = b.x;
    b.targetZ = b.z;
    a.actionTimer = 26;
    b.actionTimer = 26;

    const loveTime = formatClockFromTimeOfDay(ctx.timeOfDay);
    pushSettlerMemory(a, {
      day: ctx.day,
      timeStr: loveTime,
      withId: b.id,
      withName: b.name,
      summary: `Fell in love with ${b.name} and chose to share a life together.`,
      sentiment: 'positive',
    });
    pushSettlerMemory(b, {
      day: ctx.day,
      timeStr: loveTime,
      withId: a.id,
      withName: a.name,
      summary: `Fell in love with ${a.name} and united our homesteads.`,
      sentiment: 'positive',
    });

    ctx.addChronicle(`${a.name} and ${b.name} fell in love and became partners!`, 'milestone');
    ctx.onSocialEncounter?.(a, b, 'partner');
    return true;
  }

  // 2. Barter / Share Resources (refused between bitter rivals!)
  type TradeItem = 'wood' | 'stone' | 'food' | 'ore';
  const tradeOffer = (giver: SurvivorState, receiver: SurvivorState): TradeItem | null => {
    if ((giver.relationships[receiver.id] ?? 0) <= -45) return null;
    const needyDisability =
      hasTrait(receiver, 'blind') || hasTrait(receiver, 'one_legged') || hasTrait(receiver, 'frail');
    if (giver.inventory.food >= (needyDisability || hasTrait(giver, 'kind_hearted') ? 2 : 3) && receiver.inventory.food <= 1) {
      return 'food';
    }
    if (giver.inventory.wood >= 4 && receiver.inventory.wood <= 1) return 'wood';
    if (giver.inventory.stone >= 4 && receiver.inventory.stone <= 1) return 'stone';
    if (giver.inventory.ore >= 2 && receiver.inventory.ore === 0) return 'ore';
    return null;
  };

  const offerAB = tradeOffer(a, b);
  const offerBA = tradeOffer(b, a);
  if (offerAB || offerBA) {
    const qtyAB = offerAB ? Math.min(2, a.inventory[offerAB]) : 0;
    const qtyBA = offerBA ? Math.min(2, b.inventory[offerBA]) : 0;

    if (offerAB && qtyAB > 0) {
      a.inventory[offerAB] -= qtyAB;
      b.inventory[offerAB] += qtyAB;
    }
    if (offerBA && qtyBA > 0) {
      b.inventory[offerBA] -= qtyBA;
      a.inventory[offerBA] += qtyBA;
    }

    const gain = 16 + (hasTrait(a, 'charismatic') || hasTrait(b, 'charismatic') ? 6 : 0);
    a.relationships[b.id] = Math.min(100, curRelAB + gain);
    b.relationships[a.id] = Math.min(100, curRelBA + gain);
    a.needs.social = Math.min(100, a.needs.social + 28);
    b.needs.social = Math.min(100, b.needs.social + 28);
    a.needs.mood = Math.min(100, a.needs.mood + 10);
    b.needs.mood = Math.min(100, b.needs.mood + 10);
    a.socialCooldown = 300;
    b.socialCooldown = 300;

    a.action = 'trading';
    b.action = 'trading';
    a.actionLabel = `Trading with ${b.name}`;
    b.actionLabel = `Trading with ${a.name}`;
    a.targetX = a.x;
    a.targetZ = a.z;
    b.targetX = b.x;
    b.targetZ = b.z;
    a.actionTimer = 20;
    b.actionTimer = 20;

    if (offerAB && offerBA) {
      setSpeech(a, `Trade ${qtyAB} ${offerAB} for ${qtyBA} ${offerBA}?`, 14);
      setSpeech(b, `Deal! Just what I needed.`, 14);
      a.thought = `Swapped ${qtyAB} ${offerAB} with ${b.name} for ${qtyBA} ${offerBA}.`;
      b.thought = `Great barter with ${a.name}—got ${qtyAB} ${offerAB}.`;
      ctx.addChronicle(
        `${a.name} traded ${qtyAB} ${offerAB} with ${b.name} for ${qtyBA} ${offerBA}.`,
        'blessing'
      );
    } else if (offerAB) {
      setSpeech(a, `Here, take ${qtyAB} ${offerAB}—stay strong!`, 14);
      setSpeech(b, `Thank you, ${a.name}! I won't forget this.`, 14);
      a.thought = `Shared ${qtyAB} ${offerAB} with ${b.name}.`;
      b.thought = `${a.name} kindly shared ${qtyAB} ${offerAB} with me!`;
      ctx.addChronicle(`${a.name} shared ${qtyAB} ${offerAB} with ${b.name}.`, 'blessing');
    } else if (offerBA) {
      setSpeech(b, `Take ${qtyBA} ${offerBA}, ${a.name}!`, 14);
      setSpeech(a, `Appreciate it, ${b.name}!`, 14);
      b.thought = `Shared ${qtyBA} ${offerBA} with ${a.name}.`;
      a.thought = `${b.name} kindly shared ${qtyBA} ${offerBA} with me!`;
      ctx.addChronicle(`${b.name} shared ${qtyBA} ${offerBA} with ${a.name}.`, 'blessing');
    }
    const tradeTime = formatClockFromTimeOfDay(ctx.timeOfDay);
    pushSettlerMemory(a, {
      day: ctx.day,
      timeStr: tradeTime,
      withId: b.id,
      withName: b.name,
      summary: a.thought,
      sentiment: 'positive',
    });
    pushSettlerMemory(b, {
      day: ctx.day,
      timeStr: tradeTime,
      withId: a.id,
      withName: a.name,
      summary: b.thought,
      sentiment: 'positive',
    });
    ctx.onSocialEncounter?.(a, b, 'trade');
    return true;
  }

  // 3. Friendly Valley Conversation (with trait-aware dialogue!)
  const charBonus =
    (hasTrait(a, 'charismatic') || hasTrait(b, 'charismatic') ? 8 : 0) +
    (hasTrait(a, 'romantic') || hasTrait(b, 'romantic') ? 6 : 0) +
    (hasTrait(a, 'kind_hearted') || hasTrait(b, 'kind_hearted') ? 5 : 0);
  const relGain = 14 + charBonus + Math.floor(Math.random() * 8);
  const nextRel = Math.min(100, curRelAB + relGain);
  a.relationships[b.id] = nextRel;
  b.relationships[a.id] = Math.min(100, curRelBA + relGain);
  a.needs.social = Math.min(100, a.needs.social + 32);
  b.needs.social = Math.min(100, b.needs.social + 32);
  a.needs.mood = Math.min(100, a.needs.mood + 9);
  b.needs.mood = Math.min(100, b.needs.mood + 9);
  a.socialCooldown = 240;
  b.socialCooldown = 240;

  a.action = 'socializing';
  b.action = 'socializing';
  a.actionLabel = `Chatting with ${b.name}`;
  b.actionLabel = `Chatting with ${a.name}`;
  a.targetX = a.x;
  a.targetZ = a.z;
  b.targetX = b.x;
  b.targetZ = b.z;
  a.actionTimer = 20;
  b.actionTimer = 20;

  const closeBond = nextRel >= 52;
  const chatPairs: [string, string][] =
    a.isStreaking && !b.isStreaking
      ? [
          [`Clothes are overrated, ${b.name}!`, `Put a tunic on, ${a.name}, my eyes!`],
          [`Feel that valley breeze!`, `You are completely unhinged, ${a.name}!`],
        ]
      : b.isStreaking && !a.isStreaking
        ? [
            [`Uh, ${b.name}... where are your clothes?!`, `Living free, baby! Try it sometime!`],
            [`Please tell me you didn't lose a bet.`, `No bet—just pure freedom!`],
          ]
        : a.partnerId === b.id
          ? [[`Stay warm out here, ${b.name}.`, `Always, my love.`]]
          : closeBond
            ? [
                [`I trust you with my life, ${b.name}.`, `We'll make this valley a real home.`],
                [`Maybe we should share a cabin soon?`, `I'd like that a lot, ${a.name}.`],
              ]
            : [
                [`Heard wolves near the ridge last night.`, `Good thing we're crafting spears.`],
                [`If we dig a deeper mine pit we'll find iron!`, `Let's stock the workbench too.`],
                [`How's the weather treating you, ${b.name}?`, `Could use a roaring fire and berries!`],
              ];
  const pair = chatPairs[Math.floor(Math.random() * chatPairs.length)];
  setSpeech(a, pair[0], 14);
  setSpeech(b, pair[1], 14);

  a.thought =
    a.partnerId === b.id
      ? `Catching up with ${b.name}—grateful to share this valley together.`
      : closeBond
        ? `Growing very close with ${b.name}.`
        : `Had a good talk with ${b.name} about surviving out here.`;
  b.thought =
    b.partnerId === a.id
      ? `Checking in with ${a.name} about our home.`
      : closeBond
        ? `Trusting ${a.name} more each day.`
        : `Good talking with ${a.name}—teamwork keeps us alive.`;

  const chatTime = formatClockFromTimeOfDay(ctx.timeOfDay);
  pushSettlerMemory(a, {
    day: ctx.day,
    timeStr: chatTime,
    withId: b.id,
    withName: b.name,
    summary: `Talked with ${b.name} about life in Hearthvale.`,
    sentiment: 'positive',
  });
  pushSettlerMemory(b, {
    day: ctx.day,
    timeStr: chatTime,
    withId: a.id,
    withName: a.name,
    summary: `Chatted with ${a.name} and checked on camp.`,
    sentiment: 'positive',
  });

  if (curRelAB === 0) {
    ctx.addChronicle(`${a.name} and ${b.name} talked and began planning how to survive.`, 'neutral');
  } else if (nextRel >= 52 && curRelAB < 52) {
    ctx.addChronicle(`${a.name} and ${b.name} became close friends.`, 'blessing');
  }
  ctx.onSocialEncounter?.(a, b, 'chat');
  return true;
}

/**
 * Democratic autonomous Valley Leader Election.
 * Residents vote based on friendship/hate relationships, charisma, and contribution.
 */
export function runValleyElection(
  survivors: SurvivorState[],
  addChronicle: (text: string, tone?: ChronicleEntry['tone']) => void,
  onVoteFx?: (x: number, z: number) => void
): SurvivorState | null {
  const alive = survivors.filter((s) => s.alive && s.lifeStage !== 'child');
  if (alive.length < 3) return null;

  const votes = new Map<string, number>();
  for (const candidate of alive) {
    votes.set(candidate.id, 0);
  }

  for (const voter of alive) {
    let bestCandidate: SurvivorState | null = null;
    let bestScore = -999;
    for (const candidate of alive) {
      if (candidate.id === voter.id) continue;
      const rel = voter.relationships[candidate.id] ?? 0;
      if (rel <= -30) continue; // Never vote for someone you hate
      const score =
        rel +
        (hasTrait(candidate, 'charismatic') ? 28 : 0) +
        (hasTrait(candidate, 'blind') ? 14 : 0) + // Council wisdom
        (hasTrait(candidate, 'kind_hearted') ? 10 : 0) +
        (hasTrait(candidate, 'hot_headed') ? -12 : 0) +
        candidate.structuresBuilt * 6 +
        Math.random() * 14;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }
    if (!bestCandidate) bestCandidate = alive[0];
    votes.set(bestCandidate.id, (votes.get(bestCandidate.id) ?? 0) + 1);
  }

  let winner = alive[0];
  let maxVotes = -1;
  for (const candidate of alive) {
    const v = votes.get(candidate.id) ?? 0;
    if (v > maxVotes) {
      maxVotes = v;
      winner = candidate;
    }
  }

  for (const s of survivors) {
    if (s.id === winner.id) {
      s.isLeader = true;
      s.job = 'leader';
      s.needs.mood = Math.min(100, s.needs.mood + 14);
      setSpeech(s, `Thank you all! Let's organize roles and survive together!`, 18);
      s.thought = `Elected Valley Leader (${maxVotes} votes)! I will assign roles so everyone thrives.`;
    } else {
      if (s.isLeader) {
        s.isLeader = false;
        s.job = recommendJobForTraits(s);
      } else if (s.job === 'unassigned') {
        // Assign initial recommended roles after council vote!
        s.job = recommendJobForTraits(s);
      }
      if (s.alive) {
        const relToWinner = s.relationships[winner.id] ?? 0;
        if (relToWinner <= -35) {
          setSpeech(s, `I didn't vote for ${winner.name}...`, 14);
        } else {
          setSpeech(s, `I'm with Leader ${winner.name}!`, 12);
        }
      }
    }
  }

  addChronicle(
    `Valley Vote: ${winner.name} was elected Leader (${maxVotes}/${alive.length} votes) and organized settler roles!`,
    'milestone'
  );
  onVoteFx?.(winner.x, winner.z);
  return winner;
}

/**
 * Autonomous 3D wildlife ecosystem (deer, rabbits, wolves).
 */
export function stepWildlifeAI(
  simDt: number,
  visualDt: number,
  wildlife: WildlifeEntity[],
  survivors: SurvivorState[],
  structures: WorldStructure[],
  timeOfDay: number,
  isOfflineCatchup: boolean
) {
  const isNight = isNightTime(timeOfDay);
  const litFires = structures.filter(
    (st) => st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel > 5
  );

  for (const animal of wildlife) {
    if (!animal.alive) continue;

    // Check nearby humans
    let nearestHuman: SurvivorState | null = null;
    let nearestHumanDist = Infinity;
    for (const s of survivors) {
      if (!s.alive) continue;
      const d = dist2D(animal.x, animal.z, s.x, s.z);
      if (d < nearestHumanDist) {
        nearestHumanDist = d;
        nearestHuman = s;
      }
    }

    // Prey flee from close humans or wolves; wolves avoid lit campfires and prowl at dusk/night
    if (animal.kind === 'deer' || animal.kind === 'rabbit') {
      const fleeRadius = animal.kind === 'deer' ? 6.2 : 4.6;
      if (nearestHuman && nearestHumanDist < fleeRadius && animal.state !== 'fleeing') {
        const dx = animal.x - nearestHuman.x || 1;
        const dz = animal.z - nearestHuman.z || 1;
        const len = Math.hypot(dx, dz) || 1;
        const fx = animal.x + (dx / len) * 10;
        const fz = animal.z + (dz / len) * 10;
        if (Math.hypot(fx, fz) < PLAYABLE_RADIUS - 2 && isWalkable(fx, fz)) {
          animal.state = 'fleeing';
          animal.targetX = fx;
          animal.targetZ = fz;
          animal.stateTimer = 8;
        }
      }
    } else if (animal.kind === 'wolf') {
      // Wolves shy away from bright campfires
      const nearLitFire = litFires.find((f) => dist2D(animal.x, animal.z, f.x, f.z) < 7.5);
      if (nearLitFire) {
        const dx = animal.x - nearLitFire.x || 1;
        const dz = animal.z - nearLitFire.z || 1;
        const len = Math.hypot(dx, dz) || 1;
        animal.state = 'fleeing';
        animal.targetX = animal.x + (dx / len) * 10;
        animal.targetZ = animal.z + (dz / len) * 10;
        animal.stateTimer = 10;
      } else if (
        isNight &&
        nearestHuman &&
        nearestHumanDist < 13 &&
        nearestHumanDist > 3.2 &&
        animal.state !== 'fleeing'
      ) {
        animal.state = 'stalking';
        animal.targetX = nearestHuman.x;
        animal.targetZ = nearestHuman.z;
        animal.stateTimer = 6;
      }
    } else if (animal.kind === 'bear') {
      // Grizzly bears are territorial near ridges & woods, shy from roaring campfires
      const nearLitFire = litFires.find((f) => dist2D(animal.x, animal.z, f.x, f.z) < 9.5);
      if (nearLitFire) {
        const dx = animal.x - nearLitFire.x || 1;
        const dz = animal.z - nearLitFire.z || 1;
        const len = Math.hypot(dx, dz) || 1;
        animal.state = 'fleeing';
        animal.targetX = animal.x + (dx / len) * 12;
        animal.targetZ = animal.z + (dz / len) * 12;
        animal.stateTimer = 11;
      } else if (
        nearestHuman &&
        nearestHumanDist < 9.5 &&
        nearestHumanDist > 2.6 &&
        animal.state !== 'fleeing'
      ) {
        animal.state = 'stalking';
        animal.targetX = nearestHuman.x;
        animal.targetZ = nearestHuman.z;
        animal.stateTimer = 5;
      }
    } else if (animal.kind === 'wanderer') {
      // Friendly Traveling Merchant strolls calmly between valley clearings & shares goods with passersby
      if (nearestHuman && nearestHumanDist < 3.6 && animal.state !== 'grazing') {
        animal.state = 'grazing';
        animal.stateTimer = 10;
        if (nearestHuman.socialCooldown <= 0 && !isOfflineCatchup) {
          nearestHuman.inventory.food += 2;
          nearestHuman.inventory.ore += 1;
          nearestHuman.needs.mood = Math.min(100, nearestHuman.needs.mood + 12);
          nearestHuman.socialCooldown = 180;
          setSpeech(nearestHuman, 'Traded stories & provisions with the Traveler!', 14);
          nearestHuman.thought = 'Met a mysterious Traveling Merchant who gifted provisions and ore!';
        }
      }
    } else if (animal.kind === 'dog') {
      // Tameable valley dogs befriend passersby & faithfully accompany their owner!
      const owner = animal.ownerId
        ? survivors.find((s) => s.id === animal.ownerId && s.alive)
        : null;
      if (owner) {
        const dOwner = dist2D(animal.x, animal.z, owner.x, owner.z);
        if (dOwner > 3.2) {
          animal.state = 'wandering';
          const angle = owner.facing + Math.PI * 0.65;
          const tx = owner.x + Math.cos(angle) * 1.9;
          const tz = owner.z + Math.sin(angle) * 1.9;
          if (isWalkable(tx, tz)) {
            animal.targetX = tx;
            animal.targetZ = tz;
          } else {
            animal.targetX = owner.x;
            animal.targetZ = owner.z;
          }
          animal.stateTimer = 4;
        } else {
          // Being near their loyal camp dog gently warms the settler's mood
          owner.needs.mood = Math.min(100, owner.needs.mood + simDt * 0.12);
          if (animal.state !== 'grazing' && Math.random() < 0.08) {
            animal.state = 'grazing';
            animal.stateTimer = 5;
          }
        }
      } else {
        animal.ownerId = null;
        // Stray valley dog can be befriended by a nearby settler who doesn't already have a dog
        if (nearestHuman && nearestHumanDist < 3.4) {
          const alreadyHasDog = wildlife.some(
            (w) => w.alive && w.kind === 'dog' && w.ownerId === nearestHuman!.id
          );
          if (!alreadyHasDog) {
            const dogNames = ['Bramble', 'Rusty', 'Pip', 'Clover', 'Scout', 'Barnaby', 'Maple', 'Biscuit'];
            const chosenName =
              animal.petName || dogNames[Math.floor(Math.random() * dogNames.length)];
            animal.ownerId = nearestHuman.id;
            animal.petName = chosenName;
            nearestHuman.needs.mood = Math.min(100, nearestHuman.needs.mood + 16);
            if (!isOfflineCatchup) {
              setSpeech(nearestHuman, `Come on ${chosenName}, you're part of the camp now!`, 14);
              nearestHuman.thought = `Befriended a loyal valley dog and named them ${chosenName}!`;
            }
          }
        }
      }
    } else if (animal.kind === 'sheep' || animal.kind === 'chicken') {
      // Gentle homestead livestock stay near meadows/cottages and offer fresh eggs or cozy wool
      if (nearestHuman && nearestHumanDist < 2.8 && nearestHuman.socialCooldown <= 0 && !isOfflineCatchup) {
        if (animal.kind === 'chicken') {
          nearestHuman.inventory.food += 1;
          nearestHuman.needs.mood = Math.min(100, nearestHuman.needs.mood + 4);
          nearestHuman.socialCooldown = 210;
        } else {
          nearestHuman.needs.warmth = Math.min(100, nearestHuman.needs.warmth + 6);
          nearestHuman.needs.mood = Math.min(100, nearestHuman.needs.mood + 5);
          nearestHuman.socialCooldown = 210;
        }
      }
    }

    const dist = dist2D(animal.x, animal.z, animal.targetX, animal.targetZ);
    if (dist > 0.7 && animal.state !== 'grazing') {
      const speed =
        animal.kind === 'rabbit'
          ? animal.state === 'fleeing'
            ? 4.6
            : 2.0
          : animal.kind === 'deer'
            ? animal.state === 'fleeing'
              ? 4.9
              : 1.85
            : animal.kind === 'bear'
              ? animal.state === 'stalking'
                ? 2.45
                : animal.state === 'fleeing'
                  ? 3.8
                  : 1.45
              : animal.kind === 'wanderer'
                ? 1.95
                : animal.kind === 'dog'
                  ? animal.ownerId
                    ? 3.3
                    : 2.2
                  : animal.kind === 'sheep'
                    ? 1.15
                    : animal.kind === 'chicken'
                      ? 1.4
                      : animal.state === 'stalking'
                        ? 2.8
                        : animal.state === 'fleeing'
                          ? 4.4
                          : 2.1;

      const step = Math.min(dist, speed * simDt);
      const dx = (animal.targetX - animal.x) / dist;
      const dz = (animal.targetZ - animal.z) / dist;
      const nx = animal.x + dx * step;
      const nz = animal.z + dz * step;
      if (isOfflineCatchup || (isWalkable(nx, nz) && Math.hypot(nx, nz) < PLAYABLE_RADIUS - 1.5)) {
        animal.x = nx;
        animal.z = nz;
      } else {
        animal.state = 'grazing';
        animal.stateTimer = 4;
      }
      const desiredFacing = Math.atan2(dx, dz);
      let diff = desiredFacing - animal.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      animal.facing += diff * Math.min(1, visualDt * 8);
      animal.walkCycle += visualDt * speed * 3.4;
    } else {
      animal.stateTimer -= simDt;
      if (animal.stateTimer <= 0) {
        if (Math.random() < 0.45 && animal.kind !== 'wolf' && animal.kind !== 'wanderer') {
          animal.state = 'grazing';
          animal.stateTimer = 8 + Math.random() * 14;
        } else if (animal.kind === 'wanderer') {
          // Wanderer visits valley zones & scenic overlooks calmly
          const zone = VALLEY_ZONES[Math.floor(Math.random() * VALLEY_ZONES.length)];
          const spot = findNearestWalkableSpot(
            zone.x + (Math.random() - 0.5) * 6,
            zone.z + (Math.random() - 0.5) * 6,
            8
          );
          animal.state = 'wandering';
          animal.targetX = spot.x;
          animal.targetZ = spot.z;
          animal.stateTimer = 16 + Math.random() * 14;
        } else {
          // Pick a fresh roaming point in the meadows/woods/ridges
          for (let attempt = 0; attempt < 8; attempt++) {
            const a = Math.random() * Math.PI * 2;
            const r =
              animal.kind === 'bear'
                ? 28 + Math.random() * 24
                : animal.kind === 'wolf'
                  ? 14 + Math.random() * 22
                  : 6 + Math.random() * 28;
            const wx = Math.cos(a) * r;
            const wz = Math.sin(a) * r;
            if (isWalkable(wx, wz) && Math.hypot(wx, wz) < PLAYABLE_RADIUS - 2) {
              animal.state = 'wandering';
              animal.targetX = wx;
              animal.targetZ = wz;
              animal.stateTimer = 10 + Math.random() * 16;
              break;
            }
          }
        }
      }
    }
  }
}

/**
 * Step a survivor's autonomous utility AI.
 * @param simDt Simulated real-world seconds elapsed this tick (1x Live = real seconds; 60x = 60x faster)
 * @param visualDt Unscaled visual seconds for smooth limb/tool animations
 */
interface SettlerNavTracker {
  anchorX: number;
  anchorZ: number;
  lastTargetX: number;
  lastTargetZ: number;
  bestDistToTarget: number;
  stuckSec: number;
  detourX: number | null;
  detourZ: number | null;
  detourTimer: number;
}

const settlerNavTrackers = new Map<string, SettlerNavTracker>();

function getNavTracker(s: SurvivorState): SettlerNavTracker {
  let tr = settlerNavTrackers.get(s.id);
  if (!tr) {
    tr = {
      anchorX: s.x,
      anchorZ: s.z,
      lastTargetX: s.targetX,
      lastTargetZ: s.targetZ,
      bestDistToTarget: dist2D(s.x, s.z, s.targetX, s.targetZ),
      stuckSec: 0,
      detourX: null,
      detourZ: null,
      detourTimer: 0,
    };
    settlerNavTrackers.set(s.id, tr);
  }
  return tr;
}

function resetNavTracker(s: SurvivorState) {
  const tr = settlerNavTrackers.get(s.id);
  if (tr) {
    tr.anchorX = s.x;
    tr.anchorZ = s.z;
    tr.lastTargetX = s.targetX;
    tr.lastTargetZ = s.targetZ;
    tr.bestDistToTarget = dist2D(s.x, s.z, s.targetX, s.targetZ);
    tr.stuckSec = 0;
    tr.detourX = null;
    tr.detourZ = null;
    tr.detourTimer = 0;
  }
}

/**
 * Hard post-movement personal-space solver called after all settlers step.
 * Mathematically guarantees living settlers never merge into a single pile or bump inside each other.
 */
export function separateCrowdedSettlers(survivors: SurvivorState[], isOfflineCatchup = false): void {
  if (isOfflineCatchup) return;
  const alive = survivors.filter((s) => s.alive);
  if (alive.length < 2) return;

  const tryNudgeDry = (s: SurvivorState, ux: number, uz: number, dist: number): boolean => {
    const nx = s.x + ux * dist;
    const nz = s.z + uz * dist;
    if (isWalkable(nx, nz)) {
      s.x = nx;
      s.z = nz;
      return true;
    }
    // Only fan forward/laterally (never 180° back into the other settler!)
    const baseA = Math.atan2(uz, ux);
    for (const off of [0.55, -0.55, 1.05, -1.05, 1.5, -1.5]) {
      const a = baseA + off;
      const cx = s.x + Math.cos(a) * dist;
      const cz = s.z + Math.sin(a) * dist;
      if (isWalkable(cx, cz)) {
        s.x = cx;
        s.z = cz;
        return true;
      }
    }
    return false;
  };

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        const bothSleeping = a.action === 'sleeping' && b.action === 'sleeping';
        const onFord = isNearFord(a.x, a.z) || isNearFord(b.x, b.z);
        const minSpace = bothSleeping ? 0.95 : onFord ? 1.24 : 1.68;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= minSpace) continue;

        let ux: number;
        let uz: number;
        if (d < 0.04) {
          const angle = onFord ? 0 : settlerAngleHash(`${a.id}:${b.id}`);
          ux = Math.cos(angle);
          uz = Math.sin(angle);
        } else {
          ux = dx / d;
          uz = dz / d;
        }

        // On narrow east-west river fords, gently bias separation along X so settlers slide off the ford instead of sideways into banks
        if (onFord && Math.abs(uz) > 0.72) {
          const xSign = ux >= 0 ? 1 : -1;
          ux = xSign * 0.85;
          uz = uz * 0.52;
          const m = Math.hypot(ux, uz) || 1;
          ux /= m;
          uz /= m;
        }

        const overlap = minSpace - d;
        const pushEach = Math.min(0.62, overlap * 0.58);
        tryNudgeDry(a, -ux, -uz, pushEach);
        tryNudgeDry(b, ux, uz, pushEach);
      }
    }
  }
}

export function stepSurvivorAI(simDt: number, visualDt: number, ctx: AIWorldContext) {
  const s = ctx.survivor;
  if (!s.alive) return;

  if (s.hitFlash > 0) {
    s.hitFlash = Math.max(0, s.hitFlash - visualDt * 2.5);
  }
  if (s.socialCooldown > 0) {
    s.socialCooldown = Math.max(0, s.socialCooldown - simDt);
  }
  if (s.speechTimer > 0) {
    s.speechTimer = Math.max(0, s.speechTimer - visualDt);
    if (s.speechTimer <= 0) {
      s.speechText = null;
    }
  }

  // Multi-Generational Aging: Children grow smoothly into young adults after 1.5 valley days!
  if (s.lifeStage === 'child' && s.ageDays >= 1.5) {
    s.lifeStage = 'adult';
    s.startAge = 18;
    s.needs.mood = Math.min(100, s.needs.mood + 20);
    s.thought = 'I have grown up in Hearthvale! Ready to carve my own path in the valley.';
    setSpeech(s, 'All grown up — ready for my own adventure!', 15);
    pushSettlerMemory(s, {
      day: ctx.day,
      timeStr: formatClockFromTimeOfDay(ctx.timeOfDay),
      summary: 'Came of age in Hearthvale Valley as a full-grown adult.',
      sentiment: 'positive',
    });
    ctx.addChronicle(
      `${s.name}${s.parentNames ? ` (child of ${s.parentNames[0]} & ${s.parentNames[1]})` : ''} came of age as a young adult!`,
      'milestone'
    );
  }

  const isChild = s.lifeStage === 'child';
  const isBlind = hasTrait(s, 'blind');
  const isOneLegged = hasTrait(s, 'one_legged');
  const isFrail = hasTrait(s, 'frail');
  const canChopTrees = !isBlind && !isChild;
  const canConstructOutdoors = !isBlind && !isChild;
  const canMineHeavy = !isBlind && !isFrail && !isChild;
  const toolSpeedBonus = s.toolTier >= 2 ? 1.5 : s.toolTier === 1 ? 1.25 : 1.0;

  // Universal dry-ground rescue guard:
  // If a settler is EVER on unwalkable ground (river water, wet shoreline dead-zone, or steep rim slope),
  // immediately step them onto a spread-out dry spot so they can never freeze on a bank!
  if (!ctx.isOfflineCatchup && !isWalkable(s.x, s.z)) {
    const dry = findSpreadWalkableSpot(s, s.x, s.z, 14);
    s.x = dry.x;
    s.z = dry.z;
    if (!isWalkable(s.targetX, s.targetZ)) {
      s.targetX = dry.x;
      s.targetZ = dry.z;
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.4;
      resetNavTracker(s);
    }
  }

  const hhStructures = getHouseholdStructures(ctx.structures, s.householdId);

  // Update settlement evolution stage
  const newStage = computeEvolutionStage(hhStructures);
  if (newStage !== s.stage) {
    const promoted = newStage > s.stage;
    s.stage = newStage;
    s.stageName = STAGE_NAMES[newStage];
    if (promoted) {
      s.needs.mood = Math.min(100, s.needs.mood + 16);
      ctx.addChronicle(`${s.name} entered a new era: ${s.stageName}.`, 'milestone');
    }
  }

  const bestHome = findBestHome(hhStructures);
  s.homeId = bestHome ? bestHome.id : null;

  // Can warm by household campfire OR any neighbor's lit campfire within reach
  const householdCampfire = hhStructures.find(
    (st) => st.kind === 'campfire' && st.buildProgress >= 1
  );
  const activeCampfire =
    (householdCampfire && householdCampfire.fuel > 5 ? householdCampfire : undefined) ||
    ctx.structures.find(
      (st) =>
        st.kind === 'campfire' &&
        st.buildProgress >= 1 &&
        st.fuel > 5 &&
        dist2D(s.x, s.z, st.x, st.z) < 26
    );
  const nearFire = activeCampfire
    ? dist2D(s.x, s.z, activeCampfire.x, activeCampfire.z) < 5.2
    : false;
  const insideShelter = bestHome
    ? dist2D(s.x, s.z, bestHome.x, bestHome.z) < STRUCTURE_BLUEPRINTS[bestHome.kind].radius + 1.6
    : false;

  // =========================================================================
  // 1. REAL-TIME HUMAN PHYSIOLOGY (1:1 REAL SECONDS SCALE)
  // =========================================================================
  const hungerPerSec = s.action === 'sleeping' ? 100 / 162000 : 100 / 86400;
  s.needs.hunger = Math.max(0, s.needs.hunger - hungerPerSec * simDt);

  const socialDrainPerSec = s.partnerId ? 100 / 48000 : 100 / 24000;
  if (
    s.action !== 'sleeping' &&
    s.action !== 'socializing' &&
    s.action !== 'trading' &&
    s.action !== 'arguing' &&
    s.action !== 'voting'
  ) {
    s.needs.social = Math.max(0, s.needs.social - socialDrainPerSec * simDt);
  }

  // Warmth responds authentically to local temperature (°C), weather, cloak & traits
  let targetWarmth = 90;
  if (ctx.temperatureC < 16) {
    targetWarmth = Math.max(16, 90 - (16 - ctx.temperatureC) * 2.6);
  }
  if (ctx.weather === 'rain') targetWarmth -= 8;
  if (ctx.weather === 'storm') targetWarmth -= 14;
  if (ctx.weather === 'icy') targetWarmth -= 16;
  if (ctx.weather === 'snow') targetWarmth -= 18;
  if (s.toolVisual === 'torch') targetWarmth += 10;
  if (s.hasFurCloak && !s.isStreaking) targetWarmth += 18;
  if (s.isStreaking) targetWarmth -= 20;
  if (hasTrait(s, 'hearth_keeper')) targetWarmth += 12;
  if (isFrail) targetWarmth -= 8;
  targetWarmth = Math.max(6, targetWarmth);

  if (insideShelter) {
    const shelterBonus = bestHome ? STRUCTURE_BLUEPRINTS[bestHome.kind].shelterBonus : 35;
    const minIndoorWarmth = shelterBonus >= 70 ? 76 : 56;
    targetWarmth = Math.min(100, Math.max(minIndoorWarmth, targetWarmth + shelterBonus * 0.9 + 28));
  }
  if (nearFire) {
    targetWarmth = Math.min(100, Math.max(92, targetWarmth + 65));
  }
  targetWarmth = Math.max(0, Math.min(100, targetWarmth));

  const coolRate = s.isStreaking ? 0.019 : 0.011;
  const warmthRate = targetWarmth > s.needs.warmth ? 0.22 : coolRate;
  const wDiff = targetWarmth - s.needs.warmth;
  s.needs.warmth += Math.sign(wDiff) * Math.min(Math.abs(wDiff), warmthRate * simDt);
  s.needs.warmth = Math.max(0, Math.min(100, s.needs.warmth));

  // Streaking climate effects: carefree breeze in mild weather, naturally get dressed again when chilly or done
  if (s.isStreaking) {
    if (ctx.temperatureC >= 14 && ctx.weather === 'clear') {
      s.needs.mood = Math.min(100, s.needs.mood + 0.03 * simDt);
    }
    const tooChilly = s.needs.warmth < 40 || ctx.temperatureC < 10 || ctx.weather !== 'clear';
    const doneBeingNaked =
      s.action !== 'streaking' &&
      s.aiDirective?.focus !== 'streak' &&
      Math.random() < simDt / 90;
    if (tooChilly || doneBeingNaked) {
      s.isStreaking = false;
      s.thought = tooChilly
        ? 'Okay, too chilly for this—putting my tunic back on!'
        : 'Had my fun—time to throw my clothes back on.';
      if (tooChilly) {
        setSpeech(s, 'Brrr! Okay, clothes back on!', 11);
      }
      if (s.action === 'streaking') {
        s.action = 'idle';
        s.decisionCooldown = 0.5;
      }
    }
  }

  // Energy
  if (s.action === 'sleeping') {
    const sleepRate = insideShelter ? 100 / 25200 : 100 / 34000;
    s.needs.energy = Math.min(100, s.needs.energy + sleepRate * simDt);
  } else if (
    s.action === 'warming' ||
    s.action === 'praying' ||
    s.action === 'idle' ||
    s.action === 'socializing' ||
    s.action === 'trading' ||
    s.action === 'voting'
  ) {
    s.needs.energy = Math.min(100, s.needs.energy + (100 / 90000) * simDt);
  } else {
    const isHeavyWork =
      s.action === 'chopping' ||
      s.action === 'mining' ||
      s.action === 'digging' ||
      s.action === 'building' ||
      s.action === 'hunting';
    const frailPenalty = isFrail ? 1.25 : 1.0;
    const energyDrain = (isHeavyWork ? 100 / 48000 : 100 / 64000) * frailPenalty;
    s.needs.energy = Math.max(0, s.needs.energy - energyDrain * simDt);
  }

  // Mood
  const rivalCount = Object.values(s.relationships || {}).filter((v) => v <= -25).length;
  const moodTarget =
    s.needs.hunger * 0.28 +
    s.needs.warmth * 0.24 +
    s.needs.energy * 0.18 +
    s.needs.social * 0.14 +
    (bestHome ? 16 : 4) +
    (s.partnerId ? 9 : 0) +
    (s.isLeader ? 5 : 0) -
    Math.min(12, rivalCount * 4) +
    (ctx.weather === 'clear'
      ? 8
      : ctx.weather === 'storm'
        ? -14
        : ctx.weather === 'icy' || ctx.weather === 'snow'
          ? -9
          : -5);
  s.needs.mood +=
    (Math.max(5, Math.min(100, moodTarget)) - s.needs.mood) * Math.min(1, simDt * 0.004);

  // Health
  let deathCause: string | null = null;
  if (s.needs.hunger <= 0.1) {
    s.needs.health -= (100 / 43200) * simDt;
    deathCause = 'starvation';
  }
  if (s.needs.warmth <= 1.0) {
    s.needs.health -= (100 / 36000) * simDt;
    deathCause = deathCause || 'hypothermia';
  }
  if (s.needs.hunger > 25 && s.needs.warmth > 20 && s.needs.health < 100) {
    const healRate = s.action === 'sleeping' ? 100 / 10800 : 100 / 21600;
    s.needs.health = Math.min(100, s.needs.health + healRate * simDt);
  }

  if (s.needs.health <= 0) {
    s.needs.health = 0;
    s.alive = false;
    s.action = 'dead';
    s.actionLabel = 'Perished';
    s.causeOfDeath = deathCause || 'the wrath of the heavens';
    s.thought = 'The valley grows quiet...';
    s.speechText = null;
    s.toolVisual = 'none';
    s.carryVisual = 'none';
    ctx.onSurvivorDied(s, s.causeOfDeath);
    return;
  }

  // Snack from carried food when hungry
  if (
    s.needs.hunger < 50 &&
    s.inventory.food > 0 &&
    s.action !== 'eating' &&
    s.action !== 'fleeing'
  ) {
    s.inventory.food -= 1;
    s.needs.hunger = Math.min(100, s.needs.hunger + 45);
    s.needs.mood = Math.min(100, s.needs.mood + 5);
    s.thought = 'Eating some gathered provisions to stay strong.';
  }

  // Carry visual
  if (s.inventory.wood >= 3 && s.action !== 'sleeping') s.carryVisual = 'wood';
  else if ((s.inventory.stone >= 2 || s.inventory.ore >= 2) && s.action !== 'sleeping')
    s.carryVisual = 'stone';
  else if (s.inventory.food >= 2 && s.action !== 'sleeping') s.carryVisual = 'food';
  else s.carryVisual = 'none';

  // =========================================================================
  // 1.4 WILDLIFE THREAT REACTION (WOLVES PROWLING NEAR CAMP)
  // =========================================================================
  if (
    !ctx.isOfflineCatchup &&
    ctx.wildlife &&
    s.action !== 'sleeping' &&
    s.action !== 'fleeing' &&
    s.action !== 'hunting'
  ) {
    const nearThreat = ctx.wildlife.find(
      (w) =>
        w.alive &&
        (w.kind === 'wolf' || w.kind === 'bear') &&
        dist2D(s.x, s.z, w.x, w.z) < (w.kind === 'bear' ? 8.2 : 7.0)
    );
    if (nearThreat) {
      const canFight =
        !isChild &&
        !isBlind &&
        !isFrail &&
        (nearThreat.kind === 'bear'
          ? s.hasSpear && (s.job === 'hunter' || hasTrait(s, 'hot_headed') || hasTrait(s, 'sharp_eyed'))
          : s.hasSpear ||
            s.job === 'hunter' ||
            hasTrait(s, 'hot_headed') ||
            hasTrait(s, 'sharp_eyed'));
      if (canFight) {
        s.action = 'hunting';
        s.actionLabel = nearThreat.kind === 'bear' ? 'Braving grizzly bear' : 'Fending off wolf';
        s.thought =
          nearThreat.kind === 'bear'
            ? 'A massive bear near camp! Standing firm with my spear!'
            : 'A grey wolf is prowling too close—driving it off!';
        setSpeech(
          s,
          nearThreat.kind === 'bear'
            ? 'Back off, bear!'
            : s.hasSpear
              ? 'Back off, wolf!'
              : 'Get out of camp!',
          10
        );
        s.targetEntityId = nearThreat.id;
        s.targetX = nearThreat.x;
        s.targetZ = nearThreat.z;
        s.actionTimer = 5.5;
      } else {
        const safeTarget = activeCampfire || bestHome;
        const fx = safeTarget ? safeTarget.x : s.x + (s.x - nearThreat.x) * 1.6;
        const fz = safeTarget ? safeTarget.z : s.z + (s.z - nearThreat.z) * 1.6;
        s.action = 'fleeing';
        s.actionLabel = nearThreat.kind === 'bear' ? 'Fleeing bear' : 'Fleeing wolf';
        s.thought =
          nearThreat.kind === 'bear'
            ? 'A grizzly bear! Running straight for the campfire!'
            : 'A wolf! Getting back to the campfire and shelter!';
        setSpeech(s, nearThreat.kind === 'bear' ? 'BEAR! Get to the fire!' : 'Wolf! Watch out!', 9);
        s.targetEntityId = null;
        s.targetX = isWalkable(fx, fz) ? fx : s.homeX;
        s.targetZ = isWalkable(fx, fz) ? fz : s.homeZ;
        s.actionTimer = 10;
      }
    }
  }

  // =========================================================================
  // 1.5 ORGANIC NEIGHBORHOOD ENCOUNTERS (CHAT, LOVE, RIVALRY, BARTER)
  // =========================================================================
  if (
    !ctx.isOfflineCatchup &&
    s.socialCooldown <= 0 &&
    s.action !== 'sleeping' &&
    s.action !== 'fleeing' &&
    s.action !== 'grieving' &&
    s.action !== 'socializing' &&
    s.action !== 'trading' &&
    s.action !== 'arguing' &&
    s.action !== 'voting' &&
    s.action !== 'hunting'
  ) {
    for (const other of ctx.allSurvivors) {
      if (other.id === s.id || !other.alive || other.socialCooldown > 0) continue;
      if (
        other.action === 'sleeping' ||
        other.action === 'fleeing' ||
        other.action === 'socializing' ||
        other.action === 'trading' ||
        other.action === 'arguing' ||
        other.action === 'voting' ||
        other.action === 'hunting'
      ) {
        continue;
      }
      if (dist2D(s.x, s.z, other.x, other.z) < 2.1) {
        // Don't magnet-freeze everyone passing in a crowd; trigger naturally and occasionally
        const crowdAround = ctx.allSurvivors.filter(
          (p) => p.alive && p.id !== s.id && p.id !== other.id && dist2D(s.x, s.z, p.x, p.z) < 3.6
        ).length;
        if (crowdAround === 0 && Math.random() < Math.min(0.35, visualDt * 0.45)) {
          resolveSocialEncounter(s, other, ctx);
          return;
        }
      }
    }
  }

  // Organic family expansion for established paired households with shelter
  if (
    !ctx.isOfflineCatchup &&
    s.partnerId &&
    ctx.onWelcomeFamilyMember &&
    ctx.allSurvivors.filter((a) => a.alive).length < 18 &&
    bestHome &&
    (bestHome.kind === 'leanto' ||
      bestHome.kind === 'cabin' ||
      bestHome.kind === 'cottage' ||
      bestHome.kind === 'grandhall') &&
    s.needs.hunger > 50 &&
    s.needs.health > 70 &&
    s.ageDays >= 0.25 &&
    Math.random() < simDt / 26000
  ) {
    const partner = ctx.allSurvivors.find((o) => o.id === s.partnerId && o.alive);
    if (partner && dist2D(s.x, s.z, partner.x, partner.z) < 16) {
      const spot = findNearestWalkableSpot(bestHome.x + 1.8, bestHome.z + 1.6, 6);
      ctx.onWelcomeFamilyMember(s, partner, spot.x, spot.z);
    }
  }

  // Track moving peer while walking over to talk/confront
  if (s.action === 'socializing' && s.targetEntityId) {
    const peer = ctx.allSurvivors.find((o) => o.id === s.targetEntityId && o.alive);
    if (peer) {
      s.targetX = peer.x;
      s.targetZ = peer.z;
      if (dist2D(s.x, s.z, peer.x, peer.z) < 3.2) {
        s.targetEntityId = null;
        if (s.socialCooldown <= 0 && peer.socialCooldown <= 0) {
          resolveSocialEncounter(s, peer, ctx);
        } else {
          s.action = 'idle';
          s.decisionCooldown = 0.6;
        }
        return;
      }
    } else {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.4;
    }
  }

  // Track moving peer while walking over to heckle / roast them
  if (s.action === 'heckling' && s.targetEntityId) {
    const peer = ctx.allSurvivors.find((o) => o.id === s.targetEntityId && o.alive);
    if (peer) {
      s.targetX = peer.x;
      s.targetZ = peer.z;
      if (dist2D(s.x, s.z, peer.x, peer.z) < 2.8) {
        s.targetEntityId = null;
        s.facing = Math.atan2(peer.x - s.x, peer.z - s.z);
        peer.facing = Math.atan2(s.x - peer.x, s.z - peer.z);

        const drop = 14 + Math.floor(Math.random() * 9);
        s.relationships[peer.id] = Math.max(-100, (s.relationships[peer.id] ?? 0) - drop);
        peer.relationships[s.id] = Math.max(-100, (peer.relationships[s.id] ?? 0) - drop);
        s.needs.mood = Math.min(100, s.needs.mood + 4);
        peer.needs.mood = Math.max(5, peer.needs.mood - 8);
        s.needs.social = Math.min(100, s.needs.social + 16);
        peer.needs.social = Math.min(100, peer.needs.social + 10);
        s.socialCooldown = 190;
        peer.socialCooldown = 190;

        const roasts = [
          `Hey ${peer.name}, nice job doing literally nothing!`,
          `Did you build that blindfolded, ${peer.name}?`,
          `Get out of my way, ${peer.name}, you're useless!`,
          `You smell like wet pine bark, ${peer.name}!`,
          `Honestly ${peer.name}, a rabbit works harder than you!`,
        ];
        const clapbacks = [
          `Oh shut it, ${s.name}!`,
          `Says the biggest slacker in the valley!`,
          `Go chew on a rock, ${s.name}!`,
          `Nobody asked you, ${s.name}!`,
          `Keep talking and see what happens!`,
        ];
        const idx = Math.floor(Math.random() * roasts.length);
        setSpeech(s, roasts[idx], 15);
        setSpeech(peer, clapbacks[idx], 15);
        s.thought = `Told ${peer.name} exactly what I think of them. Felt weirdly great.`;
        peer.thought = `${s.name} marched right up and insulted me out of nowhere!`;

        const timeStr = formatClockFromTimeOfDay(ctx.timeOfDay);
        pushSettlerMemory(s, {
          day: ctx.day,
          timeStr,
          withId: peer.id,
          withName: peer.name,
          summary: `Heckled ${peer.name} to their face.`,
          sentiment: 'negative',
        });
        pushSettlerMemory(peer, {
          day: ctx.day,
          timeStr,
          withId: s.id,
          withName: s.name,
          summary: `${s.name} walked up and rudely roasted me.`,
          sentiment: 'negative',
        });
        ctx.addChronicle(`${s.name} marched up and rudely heckled ${peer.name}!`, 'neutral');

        s.action = 'arguing';
        s.actionLabel = `Heckling ${peer.name}`;
        s.targetX = s.x;
        s.targetZ = s.z;
        s.actionTimer = 14;
        if (peer.action !== 'sleeping' && peer.action !== 'fleeing') {
          peer.action = 'arguing';
          peer.actionLabel = `Clapping back at ${s.name}`;
          peer.targetX = peer.x;
          peer.targetZ = peer.z;
          peer.actionTimer = 14;
        }
        ctx.onSocialEncounter?.(s, peer, 'argue');
        return;
      }
    } else {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.4;
    }
  }

  // Track moving peer while walking over to gift resources
  if (s.action === 'gifting' && s.targetEntityId) {
    const peer = ctx.allSurvivors.find((o) => o.id === s.targetEntityId && o.alive);
    if (peer) {
      s.targetX = peer.x;
      s.targetZ = peer.z;
      if (dist2D(s.x, s.z, peer.x, peer.z) < 2.9) {
        s.targetEntityId = null;
        s.facing = Math.atan2(peer.x - s.x, peer.z - s.z);
        peer.facing = Math.atan2(s.x - peer.x, s.z - peer.z);
        const giftItem: 'food' | 'wood' | 'stone' | 'ore' | null =
          s.inventory.food >= 2
            ? 'food'
            : s.inventory.ore >= 1
              ? 'ore'
              : s.inventory.wood >= 2
                ? 'wood'
                : s.inventory.stone >= 2
                  ? 'stone'
                  : null;
        if (giftItem) {
          const qty = Math.min(2, s.inventory[giftItem]);
          s.inventory[giftItem] -= qty;
          peer.inventory[giftItem] += qty;
          s.relationships[peer.id] = Math.min(100, (s.relationships[peer.id] ?? 0) + 16);
          peer.relationships[s.id] = Math.min(100, (peer.relationships[s.id] ?? 0) + 20);
          s.needs.mood = Math.min(100, s.needs.mood + 10);
          peer.needs.mood = Math.min(100, peer.needs.mood + 12);
          s.needs.social = Math.min(100, s.needs.social + 20);
          peer.needs.social = Math.min(100, peer.needs.social + 20);
          s.socialCooldown = 200;
          setSpeech(s, `Brought you ${qty} ${giftItem}, ${peer.name}!`, 14);
          setSpeech(peer, `You're too kind, ${s.name}!`, 14);
          s.thought = `Gifted ${qty} ${giftItem} to ${peer.name} — feels good looking out for each other.`;
          peer.thought = `${s.name} brought me a generous gift of ${qty} ${giftItem}!`;
          const timeStr = formatClockFromTimeOfDay(ctx.timeOfDay);
          pushSettlerMemory(s, {
            day: ctx.day,
            timeStr,
            withId: peer.id,
            withName: peer.name,
            summary: `Gifted ${qty} ${giftItem} to ${peer.name}.`,
            sentiment: 'positive',
          });
          pushSettlerMemory(peer, {
            day: ctx.day,
            timeStr,
            withId: s.id,
            withName: s.name,
            summary: `${s.name} surprised me with a gift of ${qty} ${giftItem}.`,
            sentiment: 'positive',
          });
          ctx.addChronicle(`${s.name} gifted ${qty} ${giftItem} to ${peer.name}.`, 'blessing');
          ctx.onSocialEncounter?.(s, peer, 'gift');
        }
        s.action = 'socializing';
        s.actionLabel = `Gifting ${peer.name}`;
        s.targetX = s.x;
        s.targetZ = s.z;
        s.actionTimer = 10;
        return;
      }
    } else {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.4;
    }
  }

  // Track moving rival while sneaking up to pilfer supplies
  if (s.action === 'stealing' && s.targetEntityId) {
    const victim = ctx.allSurvivors.find((o) => o.id === s.targetEntityId && o.alive);
    if (victim) {
      s.targetX = victim.x;
      s.targetZ = victim.z;
      if (dist2D(s.x, s.z, victim.x, victim.z) < 2.6) {
        s.targetEntityId = null;
        const lootItem: 'food' | 'ore' | 'wood' | 'stone' | null =
          victim.inventory.food >= 1
            ? 'food'
            : victim.inventory.ore >= 1
              ? 'ore'
              : victim.inventory.wood >= 1
                ? 'wood'
                : victim.inventory.stone >= 1
                  ? 'stone'
                  : null;
        const caughtChance = victim.action === 'sleeping' ? 0.22 : hasTrait(victim, 'sharp_eyed') ? 0.72 : 0.48;
        const caught = Math.random() < caughtChance;
        const timeStr = formatClockFromTimeOfDay(ctx.timeOfDay);

        if (lootItem && !caught) {
          const qty = Math.min(2, victim.inventory[lootItem]);
          victim.inventory[lootItem] -= qty;
          s.inventory[lootItem] += qty;
          s.needs.mood = Math.min(100, s.needs.mood + 6);
          s.socialCooldown = 220;
          s.thought = `Snagged ${qty} ${lootItem} right out of ${victim.name}'s pack without getting caught!`;
          setSpeech(s, `Finders keepers...`, 10);
          pushSettlerMemory(s, {
            day: ctx.day,
            timeStr,
            withId: victim.id,
            withName: victim.name,
            summary: `Quietly swiped ${qty} ${lootItem} from ${victim.name}.`,
            sentiment: 'neutral',
          });
          ctx.addChronicle(
            `${s.name} quietly pilfered ${qty} ${lootItem} from ${victim.name}'s stash!`,
            'neutral'
          );
          ctx.onSocialEncounter?.(s, victim, 'steal');
          s.action = 'idle';
          s.decisionCooldown = 0.6;
          return;
        } else {
          // Caught red-handed! Sparks camp drama & rivalry
          s.relationships[victim.id] = Math.max(-100, (s.relationships[victim.id] ?? 0) - 18);
          victim.relationships[s.id] = Math.max(-100, (victim.relationships[s.id] ?? 0) - 26);
          victim.needs.mood = Math.max(5, victim.needs.mood - 12);
          s.socialCooldown = 240;
          victim.socialCooldown = 180;
          setSpeech(victim, `HEY! Keep your hands off my pack, ${s.name}!`, 15);
          setSpeech(s, `Relax, ${victim.name}, I was just borrowing it!`, 14);
          s.thought = `Caught trying to swipe supplies from ${victim.name}!`;
          victim.thought = `Caught ${s.name} red-handed digging through my belongings!`;
          pushSettlerMemory(s, {
            day: ctx.day,
            timeStr,
            withId: victim.id,
            withName: victim.name,
            summary: `Got caught trying to steal from ${victim.name}.`,
            sentiment: 'negative',
          });
          pushSettlerMemory(victim, {
            day: ctx.day,
            timeStr,
            withId: s.id,
            withName: s.name,
            summary: `Caught ${s.name} trying to steal from my pack!`,
            sentiment: 'negative',
          });
          ctx.addChronicle(
            `Camp Drama: ${victim.name} caught ${s.name} red-handed trying to steal supplies!`,
            'danger'
          );
          s.action = 'arguing';
          s.actionLabel = `Caught stealing by ${victim.name}`;
          s.targetX = s.x;
          s.targetZ = s.z;
          s.actionTimer = 14;
          if (victim.action !== 'sleeping' && victim.action !== 'fleeing') {
            victim.action = 'arguing';
            victim.actionLabel = `Confronting thief ${s.name}`;
            victim.targetX = victim.x;
            victim.targetZ = victim.z;
            victim.actionTimer = 14;
          }
          ctx.onSocialEncounter?.(s, victim, 'steal');
          return;
        }
      }
    } else {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.4;
    }
  }

  // Track moving wildlife during hunting
  if (s.action === 'hunting' && s.targetEntityId && ctx.wildlife) {
    const prey = ctx.wildlife.find((w) => w.id === s.targetEntityId && w.alive);
    if (!prey || dist2D(s.x, s.z, prey.x, prey.z) > 28) {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.5;
    } else {
      s.targetX = prey.x;
      s.targetZ = prey.z;
    }
  }

  // =========================================================================
  // 2. NATURAL WALKING MOVEMENT TOWARD TARGET (RIVER-AWARE & COLLISION-SAFE)
  // =========================================================================
  const distToTarget = dist2D(s.x, s.z, s.targetX, s.targetZ);
  const arrivalRadius =
    s.action === 'building' || s.action === 'repairing' || s.action === 'digging'
      ? 2.45
      : s.action === 'crafting'
        ? 2.0
        : s.action === 'hunting'
          ? s.hasSpear
            ? 2.4
            : 1.75
          : s.action === 'chopping' ||
              s.action === 'mining' ||
              s.action === 'foraging' ||
              s.action === 'gathering_crate'
            ? 1.65
            : s.action === 'warming'
              ? 2.2
              : s.action === 'sleeping'
                ? 1.5
                : s.action === 'socializing' ||
                    s.action === 'heckling' ||
                    s.action === 'gifting' ||
                    s.action === 'stealing'
                  ? 2.5
                  : s.action === 'celebrating'
                    ? 2.6
                    : 0.95;

  if (distToTarget > arrivalRadius) {
    // If destination is a raw point sitting in water/unwalkable terrain, snap it to nearest dry bank
    if (!ctx.isOfflineCatchup && !s.targetEntityId && !isWalkable(s.targetX, s.targetZ)) {
      const dryTarget = findNearestWalkableSpot(s.targetX, s.targetZ, 8);
      s.targetX = dryTarget.x;
      s.targetZ = dryTarget.z;
    }

    const nav = getNavTracker(s);
    if (!ctx.isOfflineCatchup) {
      // If destination changed meaningfully, reset progress baseline
      if (dist2D(s.targetX, s.targetZ, nav.lastTargetX, nav.lastTargetZ) > 1.8) {
        nav.lastTargetX = s.targetX;
        nav.lastTargetZ = s.targetZ;
        nav.bestDistToTarget = distToTarget;
        nav.anchorX = s.x;
        nav.anchorZ = s.z;
        nav.stuckSec = 0;
        nav.detourX = null;
        nav.detourZ = null;
        nav.detourTimer = 0;
      }

      // Only clear stuckSec when making genuine net progress (prevents crowd-jiggle oscillation from resetting timer!)
      const madeNetProgress = distToTarget < nav.bestDistToTarget - 0.75;
      const movedFarFromAnchor = dist2D(s.x, s.z, nav.anchorX, nav.anchorZ) >= 2.5;
      if (madeNetProgress || movedFarFromAnchor) {
        if (distToTarget < nav.bestDistToTarget) {
          nav.bestDistToTarget = distToTarget;
        }
        nav.anchorX = s.x;
        nav.anchorZ = s.z;
        nav.stuckSec = 0;
      } else {
        nav.stuckSec += Math.min(0.5, visualDt);
      }

      if (nav.detourTimer > 0) {
        nav.detourTimer = Math.max(0, nav.detourTimer - visualDt);
        if (
          nav.detourTimer <= 0 ||
          (nav.detourX !== null &&
            nav.detourZ !== null &&
            dist2D(s.x, s.z, nav.detourX, nav.detourZ) < 1.35)
        ) {
          nav.detourX = null;
          nav.detourZ = null;
          nav.detourTimer = 0;
        }
      }

      // First unstuck stage (> 2.0s without net progress): pick a wide dry tangent detour away from crowds/banks
      if (nav.stuckSec > 2.0 && nav.detourX === null) {
        const toTargetAngle = Math.atan2(s.targetZ - s.z, s.targetX - s.x);
        const sideBias = settlerAngleHash(s.id) > Math.PI ? 1 : -1;
        const turnChoices = [1.2 * sideBias, -1.2 * sideBias, 1.9 * sideBias, -1.9 * sideBias, 2.6 * sideBias, -2.6 * sideBias];
        for (const off of turnChoices) {
          const a = toTargetAngle + off;
          const cx = s.x + Math.cos(a) * 5.6;
          const cz = s.z + Math.sin(a) * 5.6;
          if (isWalkable(cx, cz) && !segmentCrossesWater(s.x, s.z, cx, cz)) {
            nav.detourX = cx;
            nav.detourZ = cz;
            nav.detourTimer = 2.4;
            break;
          }
        }
      }

      // Final unstuck stage (> 4.5s stalled): abandon congested/unreachable target AND walk away to an open dry spot!
      if (nav.stuckSec > 4.5) {
        resetNavTracker(s);
        if (s.aiDirective) {
          s.aiDirective = null;
        }
        s.targetEntityId = null;
        const freeSpot = pickDryFreeRoamPoint(s, s.x, s.z, 7, 18, ctx.allSurvivors);
        if (freeSpot) {
          s.action = 'wandering';
          s.actionLabel = 'Finding clearer path';
          s.targetX = freeSpot.x;
          s.targetZ = freeSpot.z;
          s.decisionCooldown = 2.0;
        } else {
          s.action = 'idle';
          s.targetX = s.x;
          s.targetZ = s.z;
          s.decisionCooldown = 0.5;
        }
        return;
      }
    }

    let baseSpeed =
      s.action === 'fleeing'
        ? 5.2
        : s.action === 'streaking'
          ? 4.45
          : s.action === 'hunting'
            ? 3.85
            : s.action === 'heckling'
              ? 3.6
              : s.needs.energy < 15
                ? 1.9
                : ctx.iceCover > 0.45
                  ? 2.2
                  : ctx.snowCover > 0.5
                    ? 2.6
                    : 3.3;

    // Trait & mobility-aid speed modifiers
    if (isOneLegged) baseSpeed *= s.hasMobilityAid ? 0.78 : 0.58;
    if (isBlind) baseSpeed *= s.hasMobilityAid ? 0.84 : 0.7;
    if (isFrail) baseSpeed *= 0.88;
    if (hasTrait(s, 'sharp_eyed')) baseSpeed *= 1.08;

    // Choose intermediate navigation waypoint: active unstuck detour -> clean dry ford/shoreline bypass -> direct target
    let navX = s.targetX;
    let navZ = s.targetZ;
    if (!ctx.isOfflineCatchup && nav.detourX !== null && nav.detourZ !== null) {
      navX = nav.detourX;
      navZ = nav.detourZ;
    } else if (
      !ctx.isOfflineCatchup &&
      distToTarget > 3.0 &&
      segmentCrossesWater(s.x, s.z, s.targetX, s.targetZ)
    ) {
      const bypass = computeWaterBypassWaypoint(s.x, s.z, s.targetX, s.targetZ);
      if (bypass && dist2D(s.x, s.z, bypass.x, bypass.z) > 1.2) {
        navX = bypass.x;
        navZ = bypass.z;
      }
    }

    const navDist = Math.max(0.001, dist2D(s.x, s.z, navX, navZ));
    const step = Math.min(distToTarget, baseSpeed * simDt);
    let dx = (navX - s.x) / navDist;
    let dz = (navZ - s.z) / navDist;

    // Smooth peer-avoidance with right-hand-rule lateral sidestep so walking settlers pass cleanly instead of deadlocking
    if (!ctx.isOfflineCatchup) {
      let steerX = 0;
      let steerZ = 0;
      const avoidRadius = isNearFord(s.x, s.z) ? 1.15 : 1.55;
      for (const other of ctx.allSurvivors) {
        if (other.id === s.id || !other.alive || other.id === s.targetEntityId) continue;
        const odx = s.x - other.x;
        const odz = s.z - other.z;
        const od = Math.hypot(odx, odz);
        if (od > 0.05 && od < avoidRadius) {
          const w = (avoidRadius - od) / avoidRadius;
          // Dot product: > 0 means the other settler is ahead of us
          const ahead = -(odx * dx + odz * dz) / od;
          if (ahead > -0.1) {
            // Sidestep laterally (right-hand rule) so two settlers approaching head-on pass on opposite sides
            steerX += -dz * w * 0.72 + (odx / od) * w * 0.35;
            steerZ += dx * w * 0.72 + (odz / od) * w * 0.35;
          } else {
            steerX += (odx / od) * w * 0.35;
            steerZ += (odz / od) * w * 0.35;
          }
        }
      }
      if (steerX !== 0 || steerZ !== 0) {
        const bx = dx + steerX;
        const bz = dz + steerZ;
        const bm = Math.hypot(bx, bz);
        if (bm > 0.01) {
          dx = bx / bm;
          dz = bz / bm;
        }
      }
    }

    const isClearStep = (cx: number, cz: number): boolean => {
      if (!isWalkable(cx, cz)) return false;
      for (const st of ctx.structures) {
        if (
          st.id === s.targetEntityId ||
          st.kind === 'gravestone' ||
          st.kind === 'garden' ||
          st.kind === 'bridge'
        ) {
          continue;
        }
        const bp = STRUCTURE_BLUEPRINTS[st.kind];
        const blockR = Math.max(0.75, bp.radius * 0.72);
        if (dist2D(cx, cz, st.x, st.z) < blockR && dist2D(s.x, s.z, st.x, st.z) >= blockR * 0.85) {
          return false;
        }
      }
      return true;
    };

    const nx = s.x + dx * step;
    const nz = s.z + dz * step;
    let movedDx = dx;
    let movedDz = dz;

    if (ctx.isOfflineCatchup) {
      s.x = nx;
      s.z = nz;
    } else if (isClearStep(nx, nz)) {
      s.x = nx;
      s.z = nz;
    } else {
      // Multi-angle smooth steering around riverbanks, rocks & buildings
      const baseAngle = Math.atan2(dz, dx);
      const offsets = [0.6, -0.6, 1.2, -1.2, 1.85, -1.85, 2.45, -2.45];
      let stepped = false;
      for (const off of offsets) {
        const a = baseAngle + off;
        const ax = Math.cos(a);
        const az = Math.sin(a);
        const tx = s.x + ax * step;
        const tz = s.z + az * step;
        if (isClearStep(tx, tz)) {
          s.x = tx;
          s.z = tz;
          movedDx = ax;
          movedDz = az;
          stepped = true;
          break;
        }
      }
      if (!stepped) {
        // If somehow on unwalkable ground, step back to dry land; otherwise let stuckSec detour instead of freezing idle
        if (!isWalkable(s.x, s.z)) {
          const dry = findSpreadWalkableSpot(s, s.x, s.z, 12);
          s.x = dry.x;
          s.z = dry.z;
        } else {
          nav.stuckSec += 1.2;
        }
      }
    }

    const desiredFacing = Math.atan2(movedDx, movedDz);
    let angleDiff = desiredFacing - s.facing;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    s.facing += angleDiff * Math.min(1, visualDt * 10);
    s.walkCycle += visualDt * baseSpeed * 3.1;

    if (s.action === 'hunting' && s.hasSpear) {
      s.toolVisual = 'spear';
    } else if ((isBlind || isOneLegged) && s.hasMobilityAid) {
      s.toolVisual = 'cane';
    } else {
      s.toolVisual = isNightTime(ctx.timeOfDay) ? 'torch' : 'none';
    }

    if (s.action === 'fleeing' || s.action === 'streaking') {
      s.actionTimer -= simDt;
      if (s.action === 'streaking' && ctx.temperatureC >= 10) {
        s.needs.mood = Math.min(100, s.needs.mood + 0.06 * simDt);
      }
      if (s.actionTimer <= 0) {
        if (s.action === 'streaking' && Math.random() < 0.8) {
          s.isStreaking = false;
          s.thought = 'Okay, that was a rush—throwing my tunic back on.';
        }
        s.action = 'idle';
        s.decisionCooldown = 0.6;
        resetNavTracker(s);
      }
    }
    return;
  }

  // Arrived at target — clear any walking stuck timer
  resetNavTracker(s);

  // Never loiter or park idle in the middle of a narrow river ford — step cleanly onto an open meadow bank
  if (!ctx.isOfflineCatchup && s.action === 'idle' && isNearFord(s.x, s.z)) {
    const sideSign = getRiverSide(s.x, s.z) === 'east' ? 1 : -1;
    const bankSpot = findSpreadWalkableSpot(s, getRiverCenterX(s.z) + sideSign * 9.5, s.z, 10);
    s.action = 'wandering';
    s.actionLabel = 'Clearing the river crossing';
    s.targetX = bankSpot.x;
    s.targetZ = bankSpot.z;
    s.decisionCooldown = 1.5;
    return;
  }

  // =========================================================================
  // 3. EXECUTING CURRENT ARRIVED ACTION
  // =========================================================================
  if (s.action === 'dancing') {
    s.toolVisual = 'none';
    s.needs.mood = Math.min(100, s.needs.mood + 0.08 * simDt);
    s.needs.social = Math.min(100, s.needs.social + 0.04 * simDt);
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'celebrating') {
    // Campfire stories, music & warm fellowship
    s.toolVisual = settlerAngleHash(s.id) % 2 < 1 ? 'lute' : 'none';
    s.needs.mood = Math.min(100, s.needs.mood + 0.12 * simDt);
    s.needs.social = Math.min(100, s.needs.social + 0.1 * simDt);
    s.needs.warmth = Math.min(100, s.needs.warmth + 0.18 * simDt);
    s.workSwingPhase += visualDt * 5.2;
    s.actionTimer -= simDt;
    // Boost bonds gently with anyone else celebrating near the same hearth
    if (!ctx.isOfflineCatchup && Math.random() < visualDt * 0.18) {
      const nearby = ctx.allSurvivors.find(
        (o) => o.id !== s.id && o.alive && dist2D(s.x, s.z, o.x, o.z) < 6.5
      );
      if (nearby) {
        s.relationships[nearby.id] = Math.min(100, (s.relationships[nearby.id] ?? 0) + 2);
        nearby.relationships[s.id] = Math.min(100, (nearby.relationships[s.id] ?? 0) + 2);
      }
    }
    if (s.actionTimer <= 0) {
      s.toolVisual = 'none';
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'streaking') {
    s.toolVisual = 'none';
    s.isStreaking = true;
    if (ctx.temperatureC >= 10) {
      s.needs.mood = Math.min(100, s.needs.mood + 0.06 * simDt);
    }
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      if (Math.random() < 0.8) {
        s.isStreaking = false;
        s.thought = 'Phew! Putting my clothes back on now.';
      }
      s.action = 'idle';
      s.decisionCooldown = 0.6;
      return;
    }
    // Keep zooming around dry camp meadows in playful loops while streaking
    const loopSpot = pickDryFreeRoamPoint(s, s.homeX, s.homeZ, 4, 13);
    if (loopSpot) {
      s.targetX = loopSpot.x;
      s.targetZ = loopSpot.z;
    }
    return;
  }

  if (s.action === 'slacking') {
    s.toolVisual = 'none';
    s.needs.energy = Math.min(100, s.needs.energy + 0.05 * simDt);
    s.needs.mood = Math.min(100, s.needs.mood + 0.04 * simDt);
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (
    s.action === 'socializing' ||
    s.action === 'trading' ||
    s.action === 'arguing' ||
    s.action === 'voting'
  ) {
    s.toolVisual = (isBlind || isOneLegged) && s.hasMobilityAid ? 'cane' : 'none';
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'heckling') {
    s.action = 'idle';
    s.targetEntityId = null;
    s.decisionCooldown = 0.5;
    return;
  }

  if (s.action === 'grieving') {
    s.toolVisual = 'none';
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
      s.thought =
        'Standing in the ruins will not keep me warm. Time to gather materials and rebuild.';
    }
    return;
  }

  if (s.action === 'fleeing') {
    s.action = 'idle';
    s.decisionCooldown = 0.5;
    return;
  }

  if (s.action === 'hunting') {
    const prey = ctx.wildlife?.find((w) => w.id === s.targetEntityId && w.alive);
    if (!prey) {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.5;
      return;
    }
    s.toolVisual = s.hasSpear ? 'spear' : 'axe';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 8.2;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      ctx.onActionSound('chop');
    }
    const huntPower =
      (s.hasSpear ? 24 : 13) *
      (hasTrait(s, 'sharp_eyed') ? 1.35 : 1.0) *
      (s.job === 'hunter' ? 1.2 : 1.0);
    prey.hp -= huntPower * simDt;

    // A cornered wolf or grizzly bear can strike back
    if (
      (prey.kind === 'wolf' && !s.hasSpear && Math.random() < simDt * 0.45) ||
      (prey.kind === 'bear' && Math.random() < simDt * 0.35)
    ) {
      s.needs.health = Math.max(12, s.needs.health - (prey.kind === 'bear' ? 9 : 5));
      s.hitFlash = 0.7;
    }

    if (prey.hp <= 0) {
      prey.alive = false;
      prey.hp = 0;
      const meatYield =
        prey.kind === 'bear' ? 7 : prey.kind === 'deer' ? 5 : prey.kind === 'rabbit' ? 3 : 2;
      const hideYield = prey.kind === 'bear' ? 4 : prey.kind === 'rabbit' ? 1 : 2;
      s.inventory.food += meatYield;
      s.inventory.hide += hideYield;
      s.skills.foraging += 0.22;
      s.needs.mood = Math.min(100, s.needs.mood + (prey.kind === 'bear' ? 18 : 10));
      const label =
        prey.kind === 'bear'
          ? 'grizzly bear'
          : prey.kind === 'deer'
            ? 'deer'
            : prey.kind === 'wolf'
              ? 'wolf'
              : 'wild rabbit';
      s.thought = `Brought down a ${label} (+${meatYield} food, +${hideYield} hide).`;
      setSpeech(
        s,
        prey.kind === 'bear'
          ? 'Brought down the valley bear! Feast tonight!'
          : prey.kind === 'wolf'
            ? 'Drove off the wolf! Camp is safe.'
            : `Fresh ${label} meat for the camp!`,
        14
      );
      ctx.addChronicle(
        `${s.name} hunted a ${label} (+${meatYield} food, +${hideYield} hide).`,
        prey.kind === 'wolf' || prey.kind === 'bear' ? 'milestone' : 'neutral'
      );
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.8;
    }
    return;
  }

  if (s.action === 'digging') {
    const pit = ctx.structures.find(
      (st) => st.id === s.targetEntityId && st.kind === 'minepit' && st.buildProgress >= 1
    );
    if (!pit) {
      s.action = 'idle';
      s.decisionCooldown = 0.4;
      return;
    }
    s.toolVisual = 'shovel';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 6.8;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      ctx.onActionSound('mine');
    }
    const mineMod =
      (1 + (s.skills.masonry - 1) * 0.14) *
      toolSpeedBonus *
      (hasTrait(s, 'iron_miner') ? 1.45 : 1.0) *
      (isFrail ? 0.82 : 1.0);
    s.actionTimer -= simDt * mineMod;
    if (s.actionTimer <= 0) {
      const oreGain = hasTrait(s, 'iron_miner') || s.toolTier >= 1 ? 2 : 1;
      s.inventory.stone += 2;
      s.inventory.ore += oreGain;
      s.skills.masonry += 0.2;
      s.thought = `Dug deeper in the Mine Pit (+2 stone, +${oreGain} iron ore).`;
      if (Math.random() < 0.4) {
        setSpeech(s, `Struck an iron vein! (+${oreGain} ore)`, 12);
      }
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'crafting') {
    const bench = ctx.structures.find(
      (st) => st.id === s.targetEntityId && st.kind === 'workbench' && st.buildProgress >= 1
    );
    if (!bench) {
      s.action = 'idle';
      s.decisionCooldown = 0.4;
      return;
    }
    s.toolVisual = 'hammer';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 7.4;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      ctx.onActionSound('build');
    }
    const craftMod =
      (1 + (s.skills.architecture - 1) * 0.12) *
      (hasTrait(s, 'master_builder') ? 1.35 : 1.0);
    s.actionTimer -= simDt * craftMod;
    if (s.actionTimer <= 0) {
      // Check what to craft at the Workbench
      const needyAlly = ctx.allSurvivors.find(
        (o) =>
          o.id !== s.id &&
          o.alive &&
          !o.hasMobilityAid &&
          (hasTrait(o, 'blind') || hasTrait(o, 'one_legged')) &&
          (s.relationships[o.id] ?? 0) > -20
      );

      if ((isBlind || isOneLegged) && !s.hasMobilityAid && s.inventory.wood >= 2) {
        s.inventory.wood -= 2;
        s.hasMobilityAid = true;
        s.needs.mood = Math.min(100, s.needs.mood + 16);
        const item = isOneLegged ? 'wooden crutch' : 'walking cane';
        s.thought = `Carved myself a sturdy ${item}. Getting around will be much easier!`;
        setSpeech(s, `Carved a ${item}!`, 14);
        ctx.addChronicle(`${s.name} crafted a ${item} at the Workbench.`, 'milestone');
      } else if (needyAlly && s.inventory.wood >= 2) {
        s.inventory.wood -= 2;
        needyAlly.hasMobilityAid = true;
        needyAlly.needs.mood = Math.min(100, needyAlly.needs.mood + 20);
        s.relationships[needyAlly.id] = Math.min(100, (s.relationships[needyAlly.id] ?? 0) + 22);
        needyAlly.relationships[s.id] = Math.min(100, (needyAlly.relationships[s.id] ?? 0) + 26);
        const item = hasTrait(needyAlly, 'one_legged') ? 'crutch' : 'walking cane';
        s.thought = `Crafted a ${item} for ${needyAlly.name}. We survive together.`;
        setSpeech(s, `Made a ${item} for ${needyAlly.name}!`, 15);
        setSpeech(needyAlly, `Thank you, ${s.name}!`, 14);
        ctx.addChronicle(
          `${s.name} crafted a ${item} for ${needyAlly.name} at the Workbench!`,
          'blessing'
        );
      } else if (s.toolTier < 1 && s.inventory.wood >= 2 && s.inventory.stone >= 2) {
        s.inventory.wood -= 2;
        s.inventory.stone -= 2;
        s.toolTier = 1;
        s.needs.mood = Math.min(100, s.needs.mood + 10);
        s.thought = 'Crafted sharp Stone Tools—chopping and digging will fly now.';
        setSpeech(s, 'Crafted Stone Tools!', 12);
        ctx.addChronicle(`${s.name} crafted Stone Tools at the Workbench.`, 'milestone');
      } else if (!s.hasSpear && !isBlind && s.inventory.wood >= 2 && s.inventory.stone >= 1) {
        s.inventory.wood -= 2;
        s.inventory.stone -= 1;
        s.hasSpear = true;
        s.thought = 'Bound a flint-tipped Hunting Spear for hunting and keeping wolves away.';
        setSpeech(s, 'Crafted a Hunting Spear!', 12);
        ctx.addChronicle(`${s.name} crafted a Hunting Spear at the Workbench.`, 'neutral');
      } else if (!s.hasFurCloak && s.inventory.hide >= 2) {
        s.inventory.hide -= 2;
        s.hasFurCloak = true;
        s.needs.mood = Math.min(100, s.needs.mood + 14);
        s.thought = 'Stitched a warm Fur Cloak from valley hides. Freezing nights will not stop me.';
        setSpeech(s, 'Stitched a warm Fur Cloak!', 13);
        ctx.addChronicle(`${s.name} stitched a Warm Fur Cloak at the Workbench.`, 'milestone');
      } else if (s.toolTier < 2 && s.inventory.wood >= 2 && s.inventory.ore >= 2) {
        s.inventory.wood -= 2;
        s.inventory.ore -= 2;
        s.toolTier = 2;
        s.needs.mood = Math.min(100, s.needs.mood + 15);
        s.thought = 'Forged heavy Iron Tools from mined ore!';
        setSpeech(s, 'Forged Iron Tools!', 14);
        ctx.addChronicle(`${s.name} forged Iron Tools at the Workbench!`, 'milestone');
      }
      if (!ctx.isOfflineCatchup) {
        ctx.onActionSound('complete');
      }
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.7;
    }
    return;
  }

  if (s.action === 'foraging') {
    const res = ctx.resources.find((r) => r.id === s.targetEntityId && r.amount > 0);
    if (!res) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    s.toolVisual = 'none';
    s.workSwingPhase += visualDt * 6.5;
    const forageMod =
      (1 + (s.skills.foraging - 1) * 0.12) *
      (hasTrait(s, 'green_thumb') ? 1.45 : 1.0) *
      (isBlind && !s.hasMobilityAid ? 0.82 : 1.0);
    s.actionTimer -= simDt * forageMod;
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, hasTrait(s, 'green_thumb') ? 4 : 3);
      res.amount -= gained;
      res.shakeTimer = 0.35;
      s.inventory.food += gained;
      s.skills.foraging += 0.14;
      ctx.onResourceHarvested(res, false);
      if (s.needs.hunger < 78 && s.inventory.food > 0) {
        s.inventory.food -= 1;
        s.needs.hunger = Math.min(100, s.needs.hunger + 45);
      }
      s.action = 'idle';
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'gathering_crate') {
    const res = ctx.resources.find((r) => r.id === s.targetEntityId && r.amount > 0);
    if (!res) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    s.workSwingPhase += visualDt * 5.8;
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.inventory.wood += 6;
      s.inventory.stone += 4;
      s.inventory.food += 4;
      s.inventory.ore += 1;
      s.needs.mood = Math.min(100, s.needs.mood + 18);
      s.blessingsReceived += 1;
      res.amount = 0;
      ctx.onResourceHarvested(res, true);
      ctx.addChronicle(
        `${s.name} unpacked a divine supply crate (+6 wood, +4 stone, +4 food, +1 ore).`,
        'blessing'
      );
      s.thought = 'Provisions from above! This will save hours of hauling.';
      setSpeech(s, 'Supply crate from the sky!', 13);
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'chopping') {
    const res = ctx.resources.find((r) => r.id === s.targetEntityId && r.amount > 0);
    if (!res) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    s.toolVisual = 'axe';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 7.2;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      res.shakeTimer = 0.24;
      ctx.onActionSound('chop');
    }
    const chopMod =
      (1 + (s.skills.woodcutting - 1) * 0.14) *
      toolSpeedBonus *
      (isFrail ? 0.84 : 1.0);
    s.actionTimer -= simDt * chopMod;
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, s.toolTier >= 2 ? 4 : 3);
      res.amount -= gained;
      s.inventory.wood += gained;
      s.skills.woodcutting += 0.16;
      const depleted = res.amount <= 0;
      ctx.onResourceHarvested(res, depleted);
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'mining') {
    const res = ctx.resources.find((r) => r.id === s.targetEntityId && r.amount > 0);
    if (!res) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    s.toolVisual = 'pickaxe';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 6.8;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      res.shakeTimer = 0.22;
      ctx.onActionSound('mine');
    }
    const mineMod =
      (1 + (s.skills.masonry - 1) * 0.14) *
      toolSpeedBonus *
      (hasTrait(s, 'iron_miner') ? 1.4 : 1.0) *
      (isFrail ? 0.84 : 1.0);
    s.actionTimer -= simDt * mineMod;
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, 2);
      res.amount -= gained;
      s.inventory.stone += gained;
      if (hasTrait(s, 'iron_miner') || Math.random() < 0.35) {
        s.inventory.ore += 1;
      }
      s.skills.masonry += 0.16;
      const depleted = res.amount <= 0;
      ctx.onResourceHarvested(res, depleted);
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'farming') {
    const garden = ctx.structures.find(
      (st) => st.id === s.targetEntityId && st.buildProgress >= 1
    );
    if (!garden) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
      return;
    }
    s.toolVisual = 'none';
    s.workSwingPhase += visualDt * 5.5;
    s.actionTimer -= simDt * (hasTrait(s, 'green_thumb') ? 1.4 : 1.0);
    if (s.actionTimer <= 0) {
      if (garden.cropGrowth >= 0.95) {
        garden.cropGrowth = 0.12;
        s.inventory.food += hasTrait(s, 'green_thumb') ? 7 : 5;
        s.skills.foraging += 0.2;
        s.thought = 'Harvested fresh produce from the garden plot.';
        ctx.addChronicle(`${s.name} harvested crops from the Berry Garden.`, 'neutral');
      } else {
        garden.cropGrowth = Math.min(1, garden.cropGrowth + 0.18);
      }
      s.action = 'idle';
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'building') {
    const st = ctx.structures.find((item) => item.id === s.targetEntityId);
    if (!st || st.buildProgress >= 1) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    if (st.woodDelivered < st.woodRequired && s.inventory.wood > 0) {
      const give = Math.min(st.woodRequired - st.woodDelivered, s.inventory.wood);
      st.woodDelivered += give;
      s.inventory.wood -= give;
    }
    if (st.stoneDelivered < st.stoneRequired && s.inventory.stone > 0) {
      const give = Math.min(st.stoneRequired - st.stoneDelivered, s.inventory.stone);
      st.stoneDelivered += give;
      s.inventory.stone -= give;
    }
    if (st.woodDelivered < st.woodRequired || st.stoneDelivered < st.stoneRequired) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }

    if (
      s.needs.hunger < 30 ||
      (s.needs.warmth < 32 && st.kind !== 'campfire') ||
      s.needs.energy < 18 ||
      (isNightTime(ctx.timeOfDay) && s.needs.energy < 42 && st.kind !== 'campfire')
    ) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }

    s.toolVisual = 'hammer';
    const prevPhase = Math.floor(s.workSwingPhase / Math.PI);
    s.workSwingPhase += visualDt * 7.8;
    if (!ctx.isOfflineCatchup && Math.floor(s.workSwingPhase / Math.PI) > prevPhase) {
      ctx.onActionSound('build');
    }

    const bp = STRUCTURE_BLUEPRINTS[st.kind];
    const durationSec = Math.max(90, bp.buildDurationSec);
    const weatherMod =
      ctx.weather === 'storm'
        ? 0.65
        : ctx.weather === 'snow' || ctx.weather === 'icy'
          ? 0.78
          : ctx.weather === 'rain'
            ? 0.88
            : 1.0;
    const skillMod =
      (1 + (s.skills.architecture - 1) * 0.08) *
      toolSpeedBonus *
      (hasTrait(s, 'master_builder') ? 1.4 : 1.0);
    const progressPerSec = (1 / durationSec) * skillMod * weatherMod;

    st.buildProgress = Math.min(1, st.buildProgress + progressPerSec * simDt);
    st.hp = Math.round(st.maxHp * (0.25 + 0.75 * st.buildProgress));

    const remainingSec = (1 - st.buildProgress) / progressPerSec;
    s.actionLabel = `Building ${bp.name} (${Math.round(st.buildProgress * 100)}%)`;
    if (remainingSec > 60) {
      s.thought = `Steady work on the ${bp.name}—about ${formatDurationCompact(remainingSec)} of building left.`;
    }

    if (st.buildProgress >= 1) {
      st.hp = st.maxHp;
      st.builtAtDay = ctx.day;
      s.structuresBuilt += 1;
      s.skills.architecture += 0.4;
      s.needs.mood = Math.min(100, s.needs.mood + 16);
      s.thought = `At last—the ${bp.name} is finished!`;
      setSpeech(s, `Finished the ${bp.name}!`, 14);
      ctx.onStructureCompleted(st);
      if (!ctx.isOfflineCatchup) {
        ctx.onActionSound('complete');
      }
      s.action = 'idle';
      s.decisionCooldown = 0.8;
    }
    return;
  }

  if (s.action === 'repairing') {
    const st = ctx.structures.find((item) => item.id === s.targetEntityId);
    if (!st || st.hp >= st.maxHp) {
      s.action = 'idle';
      s.decisionCooldown = 0.4;
      return;
    }
    s.toolVisual = 'hammer';
    s.workSwingPhase += visualDt * 7.6;
    st.hp = Math.min(st.maxHp, st.hp + 0.18 * toolSpeedBonus * simDt);
    if (st.hp >= st.maxHp) {
      s.thought = `Finished patching the ${STRUCTURE_BLUEPRINTS[st.kind].name}. Solid once more.`;
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'warming') {
    const fire = ctx.structures.find((st) => st.id === s.targetEntityId);
    s.toolVisual = 'none';
    if (fire && fire.fuel < 85 && s.inventory.wood > 0) {
      s.inventory.wood -= 1;
      fire.fuel = Math.min(100, fire.fuel + 65);
    }
    s.actionTimer -= simDt;
    const fireUsable = Boolean(fire && fire.fuel > 5);
    if (
      s.needs.warmth > 80 ||
      s.actionTimer <= 0 ||
      !fire ||
      (!fireUsable && s.inventory.wood <= 0)
    ) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'sleeping') {
    s.toolVisual = 'none';
    const awakeTime = !isNightTime(ctx.timeOfDay) && s.needs.energy > 68;
    const freezingOutdoors = !insideShelter && s.needs.warmth < 25;
    if (s.needs.energy >= 96 || awakeTime || s.needs.hunger < 22 || freezingOutdoors) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
      s.thought = freezingOutdoors
        ? `Too cold sleeping out in the open (${ctx.temperatureC}°C)—I need fire or shelter!`
        : ctx.temperatureC <= 1
          ? `Waking up to ${ctx.temperatureC}°C frost. Better check the hearth first.`
          : 'Rested and ready for the hours ahead.';
    }
    return;
  }

  if (s.action === 'praying') {
    s.toolVisual = 'none';
    s.needs.mood = Math.min(100, s.needs.mood + 0.04 * simDt);
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'wandering') {
    s.toolVisual =
      (isBlind || isOneLegged) && s.hasMobilityAid
        ? 'cane'
        : isNightTime(ctx.timeOfDay)
          ? 'torch'
          : 'none';
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.4;
    }
    return;
  }

  // =========================================================================
  // 4. AUTONOMOUS UTILITY AI DECISION BRAIN
  // =========================================================================
  s.decisionCooldown -= simDt;
  if (s.decisionCooldown > 0) return;
  s.decisionCooldown = 0.65;

  // Priority 1: Critical Hunger
  if (s.needs.hunger < 55 || (s.inventory.food < 2 && s.needs.hunger < 78)) {
    const ripeGarden =
      hhStructures.find(
        (st) => st.kind === 'garden' && st.buildProgress >= 1 && st.cropGrowth >= 0.92
      ) ||
      (s.needs.hunger < 30
        ? ctx.structures.find(
            (st) => st.kind === 'garden' && st.buildProgress >= 1 && st.cropGrowth >= 0.92
          )
        : undefined);
    if (ripeGarden) {
      const pt = structureApproachPoint(s, ripeGarden, 0.7);
      s.action = 'farming';
      s.actionLabel = 'Harvesting garden';
      s.thought = 'The garden crops are ripe and ready for harvest.';
      s.targetEntityId = ripeGarden.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 42;
      return;
    }
    const crate = findNearestResource(
      s,
      ctx.resources,
      (r) => r.kind === 'crate' && r.amount > 0,
      ctx.allSurvivors
    );
    if (crate && (dist2D(s.x, s.z, crate.x, crate.z) < 22 || s.needs.hunger < 30)) {
      const pt = resourceApproachPoint(s, crate, 1.15);
      s.action = 'gathering_crate';
      s.actionLabel = 'Opening supply crate';
      s.thought = 'A gift crate! Maybe there is food inside.';
      s.targetEntityId = crate.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 20;
      return;
    }
    const bush = findNearestResource(
      s,
      ctx.resources,
      (r) => r.kind === 'berries' && r.amount > 0,
      ctx.allSurvivors
    );
    if (bush) {
      const pt = resourceApproachPoint(s, bush, 1.25);
      s.action = 'foraging';
      s.actionLabel = 'Foraging wild berries';
      s.thought =
        s.needs.hunger < 30
          ? 'My stomach aches... I need berries fast!'
          : 'Foraging wild berries for the hours ahead.';
      s.targetEntityId = bush.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 34;
      return;
    }
  }

  // Priority 2: Freezing / Warmth
  if (s.needs.warmth < 46) {
    if (activeCampfire) {
      const pt = structureApproachPoint(s, activeCampfire, 1.15);
      s.action = 'warming';
      s.actionLabel = 'Warming by campfire';
      s.thought =
        ctx.weather === 'icy'
          ? `It is ${ctx.temperatureC}°C and icy out—huddling by the fire to thaw out.`
          : ctx.weather === 'snow'
            ? `Snow chills to the bone (${ctx.temperatureC}°C). Staying near the embers.`
            : `Warming up by the campfire (${ctx.temperatureC}°C outside).`;
      s.targetEntityId = activeCampfire.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 90;
      return;
    }
    if (householdCampfire) {
      if (s.inventory.wood > 0) {
        const pt = structureApproachPoint(s, householdCampfire, 1.15);
        s.action = 'warming';
        s.actionLabel = 'Relighting campfire';
        s.thought = 'Our campfire died down—heading back with timber to relight the hearth.';
        s.targetEntityId = householdCampfire.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 80;
        return;
      }
      if (canChopTrees) {
        const tree = findNearestResource(
          s,
          ctx.resources,
          (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0,
          ctx.allSurvivors
        );
        if (tree) {
          const pt = resourceApproachPoint(s, tree, 1.3);
          s.action = 'chopping';
          s.actionLabel = 'Gathering firewood';
          s.thought = 'The campfire went out—chopping firewood to get the hearth roaring again!';
          s.targetEntityId = tree.id;
          s.targetX = pt.x;
          s.targetZ = pt.z;
          s.actionTimer = 46;
          return;
        }
      }
    }
    if (bestHome) {
      const pt = structureApproachPoint(s, bestHome, 0.45);
      s.action = 'sleeping';
      s.actionLabel = `Sheltering in ${STRUCTURE_BLUEPRINTS[bestHome.kind].name}`;
      s.thought = `Taking shelter from the ${ctx.conditionText.toLowerCase()} (${ctx.temperatureC}°C).`;
      s.targetEntityId = bestHome.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      return;
    }
  }

  // Priority 3: Exhaustion or Night Sleep
  if (s.needs.energy < 22 || (isNightTime(ctx.timeOfDay) && s.needs.energy < 58)) {
    if (bestHome) {
      const pt = structureApproachPoint(s, bestHome, 0.35);
      s.action = 'sleeping';
      s.actionLabel = `Resting in ${STRUCTURE_BLUEPRINTS[bestHome.kind].name}`;
      s.thought = s.partnerName
        ? `Resting safely indoors with ${s.partnerName}.`
        : 'Resting safely indoors through the night.';
      s.targetEntityId = bestHome.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      return;
    }
    const tree = findNearestResource(
      s,
      ctx.resources,
      (r) => (r.kind === 'oak' || r.kind === 'pine') && r.amount > 0,
      ctx.allSurvivors
    );
    const sleepPt = tree ? resourceApproachPoint(s, tree, 1.45) : { x: s.x, z: s.z };
    s.action = 'sleeping';
    s.actionLabel = tree ? 'Sleeping beneath a tree' : 'Resting on the grass';
    s.thought = tree
      ? 'No roof yet—hunkering down beneath these pine boughs for the night.'
      : 'Resting under the open night sky.';
    s.targetEntityId = tree ? tree.id : null;
    s.targetX = sleepPt.x;
    s.targetZ = sleepPt.z;
    return;
  }

  // =========================================================================
  // Priority 3.5: GEMINI AI BRAIN DIRECTIVE (Genuine Individual Divergence!)
  // Executes right after survival emergencies so each settler pursues their
  // own mind's focus instead of all crowding onto the exact same task.
  // =========================================================================
  if (s.aiDirective && s.aiDirective.expiresAtMs > Date.now()) {
    const dir: BrainDirective = s.aiDirective;
    const preserveThought = () => {
      if (dir.reason && (!s.thought || s.thought.length < 6)) {
        s.thought = dir.reason;
      }
    };

    if (dir.focus === 'dance') {
      s.action = 'dancing';
      s.actionLabel = 'Dancing around';
      preserveThought();
      if (!s.speechText && Math.random() < 0.7) {
        const danceLines = [
          'Whoo! Watch these moves!',
          'Life is too short not to dance!',
          'Come on camp, shake a leg!',
        ];
        setSpeech(s, danceLines[Math.floor(Math.random() * danceLines.length)], 12);
      }
      s.targetEntityId = null;
      s.targetX = s.x;
      s.targetZ = s.z;
      s.actionTimer = 28;
      return;
    }

    if (dir.focus === 'celebrate' && activeCampfire) {
      const pt = structureApproachPoint(s, activeCampfire, 1.45);
      s.action = 'celebrating';
      s.actionLabel = 'Campfire music & stories';
      preserveThought();
      if (!s.speechText) {
        const memStory = s.memories?.[0]?.summary;
        const songs = [
          'Gather round the embers — let me play a tune!',
          'Here is to another day alive in Hearthvale!',
          memStory ? `Remember when: ${memStory.slice(0, 48)}` : 'Songs by firelight beat chores any night!',
        ];
        setSpeech(s, songs[Math.floor(Math.random() * songs.length)], 15);
      }
      s.targetEntityId = activeCampfire.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 34;
      ctx.onSocialEncounter?.(s, s, 'celebrate');
      return;
    }

    if (dir.focus === 'gift') {
      const giftCandidates = ctx.allSurvivors.filter(
        (o) =>
          o.id !== s.id &&
          o.alive &&
          o.action !== 'sleeping' &&
          o.action !== 'fleeing' &&
          (s.relationships[o.id] ?? 0) > -15
      );
      const targetPeer =
        (dir.targetSurvivorId
          ? giftCandidates.find((o) => o.id === dir.targetSurvivorId)
          : null) ||
        giftCandidates.sort((a, b) => (s.relationships[b.id] ?? 0) - (s.relationships[a.id] ?? 0))[0] ||
        null;
      const hasSomethingToGive =
        s.inventory.food >= 2 || s.inventory.wood >= 2 || s.inventory.stone >= 2 || s.inventory.ore >= 1;
      if (targetPeer && hasSomethingToGive) {
        s.action = 'gifting';
        s.actionLabel = `Bringing gift to ${targetPeer.name}`;
        preserveThought();
        s.targetEntityId = targetPeer.id;
        s.targetX = targetPeer.x;
        s.targetZ = targetPeer.z;
        s.actionTimer = 55;
        return;
      }
    }

    if (dir.focus === 'steal' && !isChild) {
      const victims = ctx.allSurvivors.filter(
        (o) =>
          o.id !== s.id &&
          o.alive &&
          o.partnerId !== s.id &&
          (o.inventory.food >= 1 || o.inventory.wood >= 1 || o.inventory.ore >= 1 || o.inventory.stone >= 1)
      );
      const targetVictim =
        (dir.targetSurvivorId ? victims.find((o) => o.id === dir.targetSurvivorId) : null) ||
        victims.sort((a, b) => (s.relationships[a.id] ?? 0) - (s.relationships[b.id] ?? 0))[0] ||
        null;
      if (targetVictim) {
        s.action = 'stealing';
        s.actionLabel = `Sneaking toward ${targetVictim.name}`;
        preserveThought();
        s.targetEntityId = targetVictim.id;
        s.targetX = targetVictim.x;
        s.targetZ = targetVictim.z;
        s.actionTimer = 55;
        return;
      }
    }

    if (dir.focus === 'breakaway' && !isChild && ctx.onBreakawayCamp) {
      const sameCampCount = ctx.allSurvivors.filter(
        (o) => o.alive && o.householdId === s.householdId
      ).length;
      if (sameCampCount >= 2) {
        ctx.onBreakawayCamp(s, dir.reason || 'wanted to strike out and found a new camp');
        s.aiDirective = null;
        s.action = 'wandering';
        s.actionLabel = 'Marching to new camp';
        s.targetEntityId = null;
        s.targetX = s.homeX;
        s.targetZ = s.homeZ;
        s.actionTimer = 8;
        return;
      }
    }

    if (dir.focus === 'streak' && !isChild) {
      const anyoneElseStreaking = ctx.allSurvivors.some(
        (o) => o.id !== s.id && o.alive && o.isStreaking
      );
      if (!anyoneElseStreaking && ctx.temperatureC >= 12) {
        if (!s.isStreaking) {
          s.isStreaking = true;
          ctx.addChronicle(
            `${s.name} tossed their clothes aside and started streaking across camp!`,
            'neutral'
          );
        }
        s.action = 'streaking';
        s.actionLabel = 'Streaking carefree';
        preserveThought();
        if (!s.speechText) {
          const streakLines = [
            'WOOHOO! Clothes are a prison!',
            'Try catching me now!',
            'I am one with the valley breeze!',
          ];
          setSpeech(s, streakLines[Math.floor(Math.random() * streakLines.length)], 13);
        }
        s.targetEntityId = null;
        const spot = pickDryFreeRoamPoint(s, s.homeX, s.homeZ, 5, 13, ctx.allSurvivors);
        if (spot) {
          s.targetX = spot.x;
          s.targetZ = spot.z;
        }
        s.actionTimer = 28;
        return;
      }
    }

    if (dir.focus === 'dress') {
      if (s.isStreaking) {
        s.isStreaking = false;
        s.thought = dir.reason || 'Putting my clothes back on before I freeze.';
        if (!s.speechText) setSpeech(s, 'Alright, getting dressed again.', 10);
      }
      s.aiDirective = null;
    }

    if (dir.focus === 'heckle') {
      const candidates = ctx.allSurvivors.filter(
        (o) =>
          o.id !== s.id &&
          o.alive &&
          o.action !== 'sleeping' &&
          o.action !== 'fleeing'
      );
      const targetPeer =
        (dir.targetSurvivorId
          ? candidates.find((o) => o.id === dir.targetSurvivorId)
          : null) ||
        candidates.sort((a, b) => (s.relationships[a.id] ?? 0) - (s.relationships[b.id] ?? 0))[0] ||
        null;
      if (targetPeer) {
        s.action = 'heckling';
        s.actionLabel = `Going to heckle ${targetPeer.name}`;
        preserveThought();
        s.targetEntityId = targetPeer.id;
        s.targetX = targetPeer.x;
        s.targetZ = targetPeer.z;
        s.actionTimer = 55;
        return;
      }
    }

    if (dir.focus === 'slack_off') {
      s.action = 'slacking';
      s.actionLabel = 'Slacking off';
      preserveThought();
      if (!s.speechText && Math.random() < 0.65) {
        setSpeech(s, 'Nope. Not lifting a finger right now.', 12);
      }
      s.targetEntityId = null;
      s.targetX = s.x;
      s.targetZ = s.z;
      s.actionTimer = 15;
      return;
    }

    if (dir.focus === 'socialize' && s.socialCooldown <= 0) {
      const targetPeer =
        (dir.targetSurvivorId
          ? ctx.allSurvivors.find(
              (o) =>
                o.id === dir.targetSurvivorId &&
                o.id !== s.id &&
                o.alive &&
                o.action !== 'sleeping' &&
                o.action !== 'fleeing'
            )
          : null) ||
        ctx.allSurvivors.find(
          (o) =>
            o.id !== s.id &&
            o.alive &&
            o.action !== 'sleeping' &&
            o.action !== 'fleeing'
        );
      if (targetPeer) {
        const peerRel = s.relationships[targetPeer.id] ?? 0;
        s.action = 'socializing';
        s.actionLabel = peerRel <= -25 ? `Confronting ${targetPeer.name}` : `Seeking out ${targetPeer.name}`;
        preserveThought();
        s.targetEntityId = targetPeer.id;
        s.targetX = targetPeer.x;
        s.targetZ = targetPeer.z;
        s.actionTimer = 65;
        return;
      }
    }

    if (dir.focus === 'forage') {
      const ripeG = hhStructures.find(
        (st) => st.kind === 'garden' && st.buildProgress >= 1 && st.cropGrowth >= 0.9
      );
      if (ripeG) {
        const pt = structureApproachPoint(s, ripeG, 0.7);
        s.action = 'farming';
        s.actionLabel = 'Harvesting garden';
        preserveThought();
        s.targetEntityId = ripeG.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 42;
        return;
      }
      const bush = findNearestResource(
        s,
        ctx.resources,
        (r) => r.kind === 'berries' && r.amount > 0,
        ctx.allSurvivors
      );
      if (bush) {
        const pt = resourceApproachPoint(s, bush, 1.25);
        s.action = 'foraging';
        s.actionLabel = 'Foraging wild berries';
        preserveThought();
        s.targetEntityId = bush.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 34;
        return;
      }
    }

    if (dir.focus === 'chop' && canChopTrees) {
      const tree = findNearestResource(
        s,
        ctx.resources,
        (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0,
        ctx.allSurvivors
      );
      if (tree) {
        const pt = resourceApproachPoint(s, tree, 1.3);
        s.action = 'chopping';
        s.actionLabel = 'Chopping timber';
        preserveThought();
        s.targetEntityId = tree.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 48;
        return;
      }
    }

    if (dir.focus === 'mine' && canMineHeavy) {
      const pit =
        hhStructures.find((st) => st.kind === 'minepit' && st.buildProgress >= 1) ||
        ctx.structures.find(
          (st) => st.kind === 'minepit' && st.buildProgress >= 1 && dist2D(s.x, s.z, st.x, st.z) < 28
        );
      if (pit) {
        const pt = structureApproachPoint(s, pit, 1.0);
        s.action = 'digging';
        s.actionLabel = 'Digging in Mine Pit';
        preserveThought();
        s.targetEntityId = pit.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 46;
        return;
      }
      const rock = findNearestResource(
        s,
        ctx.resources,
        (r) => r.kind === 'rock' && r.amount > 0,
        ctx.allSurvivors
      );
      if (rock) {
        const pt = resourceApproachPoint(s, rock, 1.3);
        s.action = 'mining';
        s.actionLabel = 'Quarrying stone';
        preserveThought();
        s.targetEntityId = rock.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 54;
        return;
      }
    }

    if (dir.focus === 'hunt' && !isChild && !isBlind && !isFrail && (!isOneLegged || s.hasSpear)) {
      let bestPrey: WildlifeEntity | null = null;
      let bestDist = 34;
      for (const w of ctx.wildlife || []) {
        if (!w.alive || w.kind === 'wanderer') continue;
        if ((w.kind === 'wolf' || w.kind === 'bear') && !s.hasSpear) continue;
        const d = dist2D(s.x, s.z, w.x, w.z);
        if (d < bestDist && !segmentCrossesWater(s.x, s.z, w.x, w.z)) {
          bestDist = d;
          bestPrey = w;
        }
      }
      if (bestPrey) {
        s.action = 'hunting';
        s.actionLabel =
          bestPrey.kind === 'deer'
            ? 'Hunting deer'
            : bestPrey.kind === 'wolf'
              ? 'Tracking wolf'
              : 'Hunting rabbit';
        preserveThought();
        s.targetEntityId = bestPrey.id;
        s.targetX = bestPrey.x;
        s.targetZ = bestPrey.z;
        s.actionTimer = 16;
        return;
      }
    }

    if (dir.focus === 'stoke_fire') {
      const fire = householdCampfire || activeCampfire;
      if (fire && s.inventory.wood > 0) {
        const pt = structureApproachPoint(s, fire, 0.9);
        s.action = 'warming';
        s.actionLabel = fire.fuel <= 5 ? 'Relighting campfire' : 'Tending the hearth';
        preserveThought();
        s.targetEntityId = fire.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 60;
        return;
      }
      if (canChopTrees) {
        const tree = findNearestResource(
          s,
          ctx.resources,
          (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0,
          ctx.allSurvivors
        );
        if (tree) {
          const pt = resourceApproachPoint(s, tree, 1.3);
          s.action = 'chopping';
          s.actionLabel = 'Gathering firewood';
          preserveThought();
          s.targetEntityId = tree.id;
          s.targetX = pt.x;
          s.targetZ = pt.z;
          s.actionTimer = 46;
          return;
        }
      }
    }

    if (dir.focus === 'rest') {
      if (bestHome) {
        const pt = structureApproachPoint(s, bestHome, 0.45);
        s.action = 'sleeping';
        s.actionLabel = `Resting in ${STRUCTURE_BLUEPRINTS[bestHome.kind].name}`;
        preserveThought();
        s.targetEntityId = bestHome.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        return;
      }
      if (activeCampfire) {
        const pt = structureApproachPoint(s, activeCampfire, 1.15);
        s.action = 'warming';
        s.actionLabel = 'Relaxing by campfire';
        preserveThought();
        s.targetEntityId = activeCampfire.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 45;
        return;
      }
    }

    if (dir.focus === 'explore') {
      const roamSpot = pickDryFreeRoamPoint(s, s.x, s.z, 12, 32, ctx.allSurvivors);
      if (roamSpot) {
        s.action = 'wandering';
        s.actionLabel = 'Roaming the valley';
        preserveThought();
        s.targetEntityId = null;
        s.targetX = roamSpot.x;
        s.targetZ = roamSpot.z;
        s.actionTimer = 6 + Math.random() * 5;
        return;
      }
    }
    // 'build' and 'craft' fall naturally into Priorities 4.5 and 8 right below!
  }

  // Priority 4: Grab nearby God-dropped supply crates
  const nearbyCrate = findNearestResource(
    s,
    ctx.resources,
    (r) => r.kind === 'crate' && r.amount > 0 && dist2D(s.x, s.z, r.x, r.z) < 20,
    ctx.allSurvivors
  );
  if (nearbyCrate) {
    const pt = resourceApproachPoint(s, nearbyCrate, 1.15);
    s.action = 'gathering_crate';
    s.actionLabel = 'Collecting divine crate';
    s.thought = 'A blessed crate appeared in the clearing! Let me unpack it.';
    s.targetEntityId = nearbyCrate.id;
    s.targetX = pt.x;
    s.targetZ = pt.z;
    s.actionTimer = 20;
    return;
  }

  // Priority 4.5: Craft tools, spears, fur cloaks, or mobility aids at a completed Workbench
  const workbench =
    hhStructures.find((st) => st.kind === 'workbench' && st.buildProgress >= 1) ||
    ctx.structures.find(
      (st) =>
        st.kind === 'workbench' &&
        st.buildProgress >= 1 &&
        dist2D(s.x, s.z, st.x, st.z) < 24
    );
  if (workbench) {
    const needyAlly = ctx.allSurvivors.find(
      (o) =>
        o.id !== s.id &&
        o.alive &&
        !o.hasMobilityAid &&
        (hasTrait(o, 'blind') || hasTrait(o, 'one_legged')) &&
        (s.relationships[o.id] ?? 0) > -20
    );
    const canCraftAid = ((isBlind || isOneLegged) && !s.hasMobilityAid || Boolean(needyAlly)) && s.inventory.wood >= 2;
    const canCraftStoneTools = s.toolTier < 1 && s.inventory.wood >= 2 && s.inventory.stone >= 2;
    const canCraftSpear = !s.hasSpear && !isBlind && s.inventory.wood >= 2 && s.inventory.stone >= 1;
    const canCraftCloak = !s.hasFurCloak && s.inventory.hide >= 2;
    const canCraftIronTools = s.toolTier < 2 && s.inventory.wood >= 2 && s.inventory.ore >= 2;

    if (canCraftAid || canCraftStoneTools || canCraftSpear || canCraftCloak || canCraftIronTools) {
      const pt = structureApproachPoint(s, workbench, 0.75);
      s.action = 'crafting';
      s.actionLabel = canCraftAid
        ? 'Carving mobility aid'
        : canCraftIronTools
          ? 'Forging iron tools'
          : canCraftCloak
            ? 'Stitching fur cloak'
            : canCraftSpear
              ? 'Crafting hunting spear'
              : 'Crafting stone tools';
      s.thought = `Using the Workbench: ${s.actionLabel.toLowerCase()}.`;
      s.targetEntityId = workbench.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 32;
      return;
    }
  }

  // Priority 5: Refuel or gather firewood for dying/extinguished household campfire
  const dyingFire = hhStructures.find(
    (st) => st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel < 35
  );
  if (dyingFire) {
    if (s.inventory.wood > 0) {
      const pt = structureApproachPoint(s, dyingFire, 0.9);
      s.action = 'warming';
      s.actionLabel = dyingFire.fuel <= 5 ? 'Relighting campfire' : 'Stoking the campfire';
      s.thought = 'Feeding fresh timber to the hearth to keep it burning strong.';
      s.targetEntityId = dyingFire.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 60;
      return;
    }
    if (canChopTrees) {
      const tree = findNearestResource(
        s,
        ctx.resources,
        (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0,
        ctx.allSurvivors
      );
      if (tree) {
        const pt = resourceApproachPoint(s, tree, 1.3);
        s.action = 'chopping';
        s.actionLabel = 'Gathering firewood';
        s.thought = 'Our hearth is running low—chopping firewood to keep it lit.';
        s.targetEntityId = tree.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        s.actionTimer = 46;
        return;
      }
    }
  }

  // Priority 6: Repair damaged household structure (capable builders/caretakers)
  const damaged = canConstructOutdoors
    ? hhStructures.find(
        (st) => st.buildProgress >= 1 && st.hp < st.maxHp * 0.78 && st.kind !== 'gravestone'
      )
    : undefined;
  if (damaged) {
    const pt = structureApproachPoint(s, damaged, 0.9);
    s.action = 'repairing';
    s.actionLabel = `Repairing ${STRUCTURE_BLUEPRINTS[damaged.kind].name}`;
    s.thought = `Our ${STRUCTURE_BLUEPRINTS[damaged.kind].name} took damage. Patching it back up.`;
    s.targetEntityId = damaged.id;
    s.targetX = pt.x;
    s.targetZ = pt.z;
    return;
  }

  // Priority 7: Harvest ripe garden
  const ripeGarden = hhStructures.find(
    (st) => st.kind === 'garden' && st.buildProgress >= 1 && st.cropGrowth >= 0.96
  );
  if (ripeGarden && s.inventory.food < 12) {
    s.action = 'farming';
    s.actionLabel = 'Harvesting garden';
    s.thought = 'Gathering a fresh harvest from the garden.';
    s.targetEntityId = ripeGarden.id;
    s.targetX = ripeGarden.x;
    s.targetZ = ripeGarden.z;
    s.actionTimer = 45;
    return;
  }

  // Priority 7.2: Wildlife Hunting (Hunters, Sharp-Eyed, or residents needing meat/hides)
  const canHunt = !isChild && !isBlind && !isFrail && (!isOneLegged || s.hasSpear);
  if (
    canHunt &&
    ctx.wildlife &&
    (s.job === 'hunter' ||
      hasTrait(s, 'sharp_eyed') ||
      (!s.hasFurCloak && s.inventory.hide < 2) ||
      s.inventory.food < 3) &&
    s.inventory.food < 10
  ) {
    let bestPrey: WildlifeEntity | null = null;
    let bestDist = 24;
    for (const w of ctx.wildlife) {
      if (!w.alive || w.kind === 'wanderer') continue;
      if ((w.kind === 'wolf' || w.kind === 'bear') && !s.hasSpear) continue;
      const d = dist2D(s.x, s.z, w.x, w.z);
      if (d < bestDist) {
        bestDist = d;
        bestPrey = w;
      }
    }
    if (bestPrey) {
      s.action = 'hunting';
      s.actionLabel =
        bestPrey.kind === 'deer'
          ? 'Hunting deer'
          : bestPrey.kind === 'wolf'
            ? 'Tracking wolf'
            : 'Hunting rabbit';
      s.thought = `Tracking a ${bestPrey.kind} across the valley for meat and warm hides.`;
      s.targetEntityId = bestPrey.id;
      s.targetX = bestPrey.x;
      s.targetZ = bestPrey.z;
      s.actionTimer = 14;
      return;
    }
  }

  // Priority 7.3: Underground Digging at Mine Pit (Miners or capable residents wanting Iron Ore/Stone)
  const minepit =
    hhStructures.find((st) => st.kind === 'minepit' && st.buildProgress >= 1) ||
    ctx.structures.find(
      (st) => st.kind === 'minepit' && st.buildProgress >= 1 && dist2D(s.x, s.z, st.x, st.z) < 26
    );
  if (
    minepit &&
    canMineHeavy &&
    (s.job === 'miner' || hasTrait(s, 'iron_miner') || s.skills.masonry >= 5 || s.inventory.ore < 2) &&
    s.inventory.ore < 6
  ) {
    const pt = structureApproachPoint(s, minepit, 0.9);
    s.action = 'digging';
    s.actionLabel = 'Digging in Mine Pit';
    s.thought = 'Tunneling into the Mine Pit for deep stone and iron ore.';
    s.targetEntityId = minepit.id;
    s.targetX = pt.x;
    s.targetZ = pt.z;
    s.actionTimer = 46;
    return;
  }

  // Priority 7.5: Socializing / Romance / Family / Confronting Rivals
  if (
    (s.needs.social < 66 || (Boolean(s.partnerId) && Math.random() < 0.25)) &&
    s.socialCooldown <= 0 &&
    s.needs.hunger > 45 &&
    s.needs.warmth > 45 &&
    s.needs.energy > 35
  ) {
    const others = ctx.allSurvivors.filter(
      (o) =>
        o.id !== s.id &&
        o.alive &&
        o.action !== 'sleeping' &&
        o.action !== 'fleeing' &&
        o.action !== 'hunting'
    );
    if (others.length > 0) {
      others.sort((a, b) => {
        const relA = s.relationships[a.id] ?? 0;
        const relB = s.relationships[b.id] ?? 0;
        const scoreA =
          (s.partnerId === a.id ? 34 : 0) +
          (hasTrait(s, 'romantic') && !s.partnerId && !a.partnerId ? 14 : 0) +
          (hasTrait(s, 'hot_headed') && relA < -20 ? 18 : relA * 0.35) -
          dist2D(s.x, s.z, a.x, a.z) * 0.45;
        const scoreB =
          (s.partnerId === b.id ? 34 : 0) +
          (hasTrait(s, 'romantic') && !s.partnerId && !b.partnerId ? 14 : 0) +
          (hasTrait(s, 'hot_headed') && relB < -20 ? 18 : relB * 0.35) -
          dist2D(s.x, s.z, b.x, b.z) * 0.45;
        return scoreB - scoreA;
      });
      const peer = others[0];
      const peerRel = s.relationships[peer.id] ?? 0;
      s.action = 'socializing';
      s.actionLabel =
        s.partnerId === peer.id
          ? `Spending time with ${peer.name}`
          : peerRel <= -25
            ? `Confronting ${peer.name}`
            : `Visiting ${peer.name}`;
      s.thought =
        s.partnerId === peer.id
          ? `Going to spend some time with ${peer.name}.`
          : peerRel <= -25
            ? `Still annoyed with ${peer.name}—going over to have words.`
            : `Going to talk with ${peer.name} and see how life is treating them.`;
      s.targetEntityId = peer.id;
      s.targetX = peer.x;
      s.targetZ = peer.z;
      s.actionTimer = 60;
      return;
    }
  }

  // Priority 7.55: Organic Evening Campfire Celebrations, Gifting, Rivalry Theft & Splinter Factions
  if (!ctx.isOfflineCatchup && s.needs.hunger > 45 && s.needs.energy > 35) {
    const isDuskOrFestival =
      (ctx.timeOfDay >= 0.72 && ctx.timeOfDay <= 0.88) ||
      ctx.activeWorldEvent?.kind === 'festival' ||
      ctx.activeWorldEvent?.kind === 'harvest';
    if (activeCampfire && isDuskOrFestival && Math.random() < 0.09) {
      const pt = structureApproachPoint(s, activeCampfire, 1.55);
      s.action = 'celebrating';
      s.actionLabel = 'Campfire music & stories';
      s.thought = 'Warm flames, good company, and a song under the valley stars.';
      setSpeech(s, 'Who wants a song by the campfire tonight?', 13);
      s.targetEntityId = activeCampfire.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 30;
      ctx.onSocialEncounter?.(s, s, 'celebrate');
      return;
    }

    // Organic Breakaway Camp if deeply resentful of leader or campmates (adults only)
    if (!isChild && ctx.onBreakawayCamp && Math.random() < 0.008) {
      const campmates = ctx.allSurvivors.filter(
        (o) => o.id !== s.id && o.alive && o.householdId === s.householdId
      );
      const leader = campmates.find((o) => o.isLeader);
      const leaderRel = leader ? s.relationships[leader.id] ?? 0 : 0;
      const hatedCampmates = campmates.filter((o) => (s.relationships[o.id] ?? 0) <= -45).length;
      if (campmates.length >= 2 && (leaderRel <= -55 || hatedCampmates >= 2)) {
        ctx.onBreakawayCamp(s, 'grew tired of camp politics and struck out independently');
        s.action = 'wandering';
        s.actionLabel = 'Founding splinter camp';
        s.targetEntityId = null;
        s.targetX = s.homeX;
        s.targetZ = s.homeZ;
        s.actionTimer = 8;
        return;
      }
    }

    // Organic Gifting (kind/romantic settlers) or Theft (bitter/hungry rivals)
    if (s.socialCooldown <= 0 && Math.random() < 0.014) {
      const hasGift = s.inventory.food >= 3 || s.inventory.wood >= 4 || s.inventory.ore >= 2;
      if ((hasTrait(s, 'kind_hearted') || hasTrait(s, 'romantic')) && hasGift) {
        const friend = ctx.allSurvivors.find(
          (o) =>
            o.id !== s.id &&
            o.alive &&
            o.action !== 'sleeping' &&
            (s.relationships[o.id] ?? 0) >= 20
        );
        if (friend) {
          s.action = 'gifting';
          s.actionLabel = `Bringing gift to ${friend.name}`;
          s.thought = `Want to bring ${friend.name} some extra supplies.`;
          s.targetEntityId = friend.id;
          s.targetX = friend.x;
          s.targetZ = friend.z;
          s.actionTimer = 50;
          return;
        }
      } else if (!isChild && (hasTrait(s, 'hot_headed') || hasTrait(s, 'stubborn') || s.needs.mood < 42)) {
        const rival = ctx.allSurvivors.find(
          (o) =>
            o.id !== s.id &&
            o.alive &&
            o.partnerId !== s.id &&
            (s.relationships[o.id] ?? 0) <= -25 &&
            (o.inventory.food >= 1 || o.inventory.wood >= 1 || o.inventory.ore >= 1)
        );
        if (rival) {
          s.action = 'stealing';
          s.actionLabel = `Sneaking near ${rival.name}`;
          s.thought = `${rival.name} owes me — let's see what is in their pack.`;
          s.targetEntityId = rival.id;
          s.targetX = rival.x;
          s.targetZ = rival.z;
          s.actionTimer = 50;
          return;
        }
      }
    }
  }

  // Priority 7.6: Occasional Free-Will Whims (Dance, Heckle, Slack Off, or VERY Rare Solo Streak)
  if (
    !ctx.isOfflineCatchup &&
    s.needs.hunger > 55 &&
    s.needs.warmth > 55 &&
    s.needs.energy > 45 &&
    Math.random() < 0.015
  ) {
    const whim = Math.random();
    const peers = ctx.allSurvivors.filter(
      (o) => o.id !== s.id && o.alive && o.action !== 'sleeping' && o.action !== 'fleeing'
    );
    const anyoneElseStreaking = ctx.allSurvivors.some((o) => o.alive && o.isStreaking);

    if (whim < 0.36) {
      s.action = 'dancing';
      s.actionLabel = 'Dancing around';
      s.thought = 'Just felt like cutting loose and dancing in the grass!';
      setSpeech(s, 'Watch this footwork!', 12);
      s.targetEntityId = null;
      s.targetX = s.x;
      s.targetZ = s.z;
      s.actionTimer = 24;
      return;
    } else if (whim < 0.62 && peers.length > 0 && s.socialCooldown <= 0) {
      const targetPeer =
        peers.sort((a, b) => (s.relationships[a.id] ?? 0) - (s.relationships[b.id] ?? 0))[0];
      s.action = 'heckling';
      s.actionLabel = `Going to heckle ${targetPeer.name}`;
      s.thought = `Feeling petty—going over to give ${targetPeer.name} a hard time.`;
      s.targetEntityId = targetPeer.id;
      s.targetX = targetPeer.x;
      s.targetZ = targetPeer.z;
      s.actionTimer = 50;
      return;
    } else if (
      whim < 0.66 &&
      !isChild &&
      !anyoneElseStreaking &&
      !isFrail &&
      ctx.temperatureC >= 14 &&
      ctx.weather === 'clear'
    ) {
      // Ultra-rare eccentric solo streak — never a camp-wide uniform!
      if (!s.isStreaking) {
        s.isStreaking = true;
        ctx.addChronicle(
          `${s.name} impulsively stripped off their clothes and dashed across the meadow!`,
          'neutral'
        );
      }
      s.action = 'streaking';
      s.actionLabel = 'Streaking carefree';
      s.thought = 'Forget chores and forget tunics—running wild and free for a minute!';
      setSpeech(s, 'WOOHOO! Free as the wind!', 13);
      s.targetEntityId = null;
      const spot = pickDryFreeRoamPoint(s, s.homeX, s.homeZ, 6, 16, ctx.allSurvivors);
      if (spot) {
        s.targetX = spot.x;
        s.targetZ = spot.z;
      }
      s.actionTimer = 24;
      return;
    } else {
      s.action = 'slacking';
      s.actionLabel = 'Slacking off';
      s.thought = 'Everyone else can worry about chores. I am watching the clouds.';
      setSpeech(s, 'Taking an unofficial break.', 11);
      s.targetEntityId = null;
      s.targetX = s.x;
      s.targetZ = s.z;
      s.actionTimer = 14;
      return;
    }
  }

  // Priority 8: Organic Skill-Driven Building (Only capable settlers who actually want to build!)
  const urgentSurvivalShelter =
    (ctx.temperatureC <= 5 || ctx.weather === 'snow' || ctx.weather === 'storm') &&
    (!activeCampfire || !bestHome);
  const inclinedToBuild =
    canConstructOutdoors &&
    (s.aiDirective?.focus === 'build' ||
      urgentSurvivalShelter ||
      hasTrait(s, 'master_builder') ||
      s.job === 'builder' ||
      s.skills.architecture >= 5 ||
      Math.random() < 0.28);

  if (inclinedToBuild) {
    let blueprintSite = hhStructures.find((st) => st.buildProgress < 1);
    if (!blueprintSite) {
      const nextKind = pickNextStructureToBuild(ctx, hhStructures);
      if (nextKind) {
        const site = findBuildSite(nextKind, ctx, hhStructures);
        if (site) {
          const bp = STRUCTURE_BLUEPRINTS[nextKind];
          blueprintSite = {
            id: ctx.nextId('struct'),
            kind: nextKind,
            x: site.x,
            z: site.z,
            rotation: site.rotation,
            hp: Math.round(bp.maxHp * 0.25),
            maxHp: bp.maxHp,
            buildProgress: 0.01,
            woodRequired: bp.wood,
            stoneRequired: bp.stone,
            woodDelivered: 0,
            stoneDelivered: 0,
            cropGrowth: 0.25,
            fuel: 100,
            builtAtDay: ctx.day,
            householdId: s.householdId,
          };
          ctx.onStructurePlanned(blueprintSite);
          ctx.addChronicle(
            `${s.name} decided to build a ${bp.name} (~${formatDurationCompact(bp.buildDurationSec)} build).`,
            'neutral'
          );
          s.thought =
            ctx.temperatureC <= 2 && (nextKind === 'campfire' || nextKind === 'leanto')
              ? `It is ${ctx.temperatureC}°C out—I need a ${bp.name} right away.`
              : `Feels like the right time to build a ${bp.name} here.`;
          setSpeech(s, `Starting a ${bp.name}!`, 12);
        }
      }
    }

    if (blueprintSite) {
      const needWood = blueprintSite.woodRequired - blueprintSite.woodDelivered;
      const needStone = blueprintSite.stoneRequired - blueprintSite.stoneDelivered;

      if (needWood > 0 && s.inventory.wood < Math.min(needWood, 4) && canChopTrees) {
        const tree = findNearestResource(
          s,
          ctx.resources,
          (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0,
          ctx.allSurvivors
        );
        if (tree) {
          const pt = resourceApproachPoint(s, tree, 1.3);
          s.action = 'chopping';
          s.actionLabel = 'Chopping timber';
          s.thought = `Felling timber for the ${STRUCTURE_BLUEPRINTS[blueprintSite.kind].name}.`;
          s.targetEntityId = tree.id;
          s.targetX = pt.x;
          s.targetZ = pt.z;
          s.actionTimer = 48;
          return;
        }
      }

      if (needStone > 0 && s.inventory.stone < Math.min(needStone, 3) && canMineHeavy) {
        const rock = findNearestResource(
          s,
          ctx.resources,
          (r) => r.kind === 'rock' && r.amount > 0,
          ctx.allSurvivors
        );
        if (rock) {
          const pt = resourceApproachPoint(s, rock, 1.3);
          s.action = 'mining';
          s.actionLabel = 'Quarrying stone';
          s.thought = `Quarrying stone for the ${STRUCTURE_BLUEPRINTS[blueprintSite.kind].name}.`;
          s.targetEntityId = rock.id;
          s.targetX = pt.x;
          s.targetZ = pt.z;
          s.actionTimer = 54;
          return;
        }
        if (minepit) {
          const pt = structureApproachPoint(s, minepit, 1.0);
          s.action = 'digging';
          s.actionLabel = 'Digging stone underground';
          s.thought = `Digging stone from the Mine Pit for the ${STRUCTURE_BLUEPRINTS[blueprintSite.kind].name}.`;
          s.targetEntityId = minepit.id;
          s.targetX = pt.x;
          s.targetZ = pt.z;
          s.actionTimer = 46;
          return;
        }
      }

      if (
        (needWood <= 0 && needStone <= 0) ||
        (needWood > 0 && s.inventory.wood > 0) ||
        (needStone > 0 && s.inventory.stone > 0)
      ) {
        const bp = STRUCTURE_BLUEPRINTS[blueprintSite.kind];
        const pt = structureApproachPoint(s, blueprintSite, 1.0);
        s.action = 'building';
        s.actionLabel = `Building ${bp.name} (${Math.round(blueprintSite.buildProgress * 100)}%)`;
        s.thought = `Working on the ${bp.name}.`;
        s.targetEntityId = blueprintSite.id;
        s.targetX = pt.x;
        s.targetZ = pt.z;
        return;
      }
    }
  }

  // Priority 9: Visit Sky Shrine occasionally
  const shrine = ctx.structures.find((st) => st.kind === 'shrine' && st.buildProgress >= 1);
  if (shrine && Math.random() < 0.14) {
    const pt = structureApproachPoint(s, shrine, 1.15);
    s.action = 'praying';
    s.actionLabel = 'Contemplating the sky';
    s.thought = 'Looking skyward at the Shrine. Whatever weather arrives, Hearthvale endures.';
    s.targetEntityId = shrine.id;
    s.targetX = pt.x;
    s.targetZ = pt.z;
    s.actionTimer = 25;
    return;
  }

  // Priority 10: Stockpile food if low
  if (s.inventory.food < 4) {
    const bush = findNearestResource(
      s,
      ctx.resources,
      (r) => r.kind === 'berries' && r.amount > 0,
      ctx.allSurvivors
    );
    if (bush) {
      const pt = resourceApproachPoint(s, bush, 1.25);
      s.action = 'foraging';
      s.actionLabel = 'Foraging berries';
      s.thought = 'Picking a handful of berries to keep on hand.';
      s.targetEntityId = bush.id;
      s.targetX = pt.x;
      s.targetZ = pt.z;
      s.actionTimer = 34;
      return;
    }
  }

  // Priority 11: True Free Roam & Living ("Only 1 rule: live")
  // Give each settler genuine independence to explore the valley instead of huddling in one spot!
  const uncrowdedPeers = ctx.allSurvivors.filter((o) => {
    if (o.id === s.id || !o.alive || o.action === 'sleeping') return false;
    const neighborsNearPeer = ctx.allSurvivors.filter(
      (p) => p.alive && p.id !== o.id && p.id !== s.id && dist2D(o.x, o.z, p.x, p.z) < 4.0
    ).length;
    return neighborsNearPeer < 2;
  });
  const socialImpulse =
    s.partnerId || hasTrait(s, 'romantic') || hasTrait(s, 'charismatic') ? 0.28 : 0.16;
  if (uncrowdedPeers.length > 0 && Math.random() < socialImpulse && s.socialCooldown <= 0) {
    const partner = s.partnerId ? uncrowdedPeers.find((o) => o.id === s.partnerId) : null;
    const targetPeer =
      partner && Math.random() < 0.65
        ? partner
        : uncrowdedPeers[Math.floor(Math.random() * uncrowdedPeers.length)];
    s.action = 'socializing';
    s.actionLabel =
      partner && targetPeer.id === partner.id
        ? `Hanging out with ${targetPeer.name}`
        : `Strolling toward ${targetPeer.name}`;
    s.thought = `Wandering over to see what ${targetPeer.name} is up to.`;
    s.targetEntityId = targetPeer.id;
    s.targetX = targetPeer.x;
    s.targetZ = targetPeer.z;
    s.actionTimer = 45;
    return;
  }

  // Wide, carefree valley free roam: cliffside overlooks, cross-ford adventures, or open meadows!
  if (!isOneLegged && !isBlind && !isChild && Math.random() < 0.34) {
    // Visit a scenic cliffside overlook OR a distant valley clearing (uses stone fords automatically!)
    const useOverlook = Math.random() < 0.55;
    if (useOverlook) {
      const ov = SCENIC_OVERLOOKS[Math.floor(Math.random() * SCENIC_OVERLOOKS.length)];
      const spot = findNearestWalkableSpot(
        ov.x + (Math.random() - 0.5) * 4,
        ov.z + (Math.random() - 0.5) * 4,
        8
      );
      s.action = 'wandering';
      s.actionLabel = `Exploring ${ov.name}`;
      s.thought = `Hiking out to ${ov.name} to take in the valley cliffs and fresh air.`;
      s.targetEntityId = null;
      s.targetX = spot.x;
      s.targetZ = spot.z;
      s.actionTimer = 6 + Math.random() * 5;
      return;
    } else {
      const zone = VALLEY_ZONES[Math.floor(Math.random() * VALLEY_ZONES.length)];
      const spot = findNearestWalkableSpot(
        zone.x + (Math.random() - 0.5) * 8,
        zone.z + (Math.random() - 0.5) * 8,
        8
      );
      s.action = 'wandering';
      s.actionLabel = `Roaming ${zone.name}`;
      s.thought = `Crossing the valley to explore ${zone.name} on my own terms.`;
      s.targetEntityId = null;
      s.targetX = spot.x;
      s.targetZ = spot.z;
      s.actionTimer = 6 + Math.random() * 5;
      return;
    }
  }

  // Visit a Traveling Wanderer if one is passing nearby!
  const wanderer = ctx.wildlife?.find(
    (w) => w.alive && w.kind === 'wanderer' && dist2D(s.x, s.z, w.x, w.z) < 28
  );
  if (wanderer && Math.random() < 0.28) {
    s.action = 'wandering';
    s.actionLabel = 'Greeting Traveling Merchant';
    s.thought = 'Spotted the Traveling Merchant! Going over to swap news and wares.';
    s.targetEntityId = null;
    s.targetX = wanderer.x;
    s.targetZ = wanderer.z;
    s.actionTimer = 6;
    return;
  }

  const roamRangeMin = isOneLegged || isBlind || isChild ? 5 : 10;
  const roamRangeMax = isOneLegged || isBlind || isChild ? 16 : 36;
  const roamAnchorX = Math.random() < 0.72 ? s.x : s.homeX;
  const roamAnchorZ = Math.random() < 0.72 ? s.z : s.homeZ;
  const roamSpot = pickDryFreeRoamPoint(
    s,
    roamAnchorX,
    roamAnchorZ,
    roamRangeMin,
    roamRangeMax,
    ctx.allSurvivors
  );
  if (roamSpot) {
    s.action = 'wandering';
    s.actionLabel = isChild
      ? 'Playing across the meadow'
      : isBlind
        ? 'Listening to the valley'
        : 'Free-roaming the valley';
    s.thought = isChild
      ? 'Chasing butterflies and exploring the wildflowers!'
      : isBlind
        ? 'Following the breeze and birdsong across the clearing.'
        : ctx.weather === 'icy'
          ? `Crisp ${ctx.temperatureC}°C air—taking a slow walk across the frost.`
          : ctx.weather === 'rain'
            ? 'Enjoying the sound of rain across the meadow.'
            : 'Just roaming wherever my feet take me today.';
    s.targetEntityId = null;
    s.targetX = roamSpot.x;
    s.targetZ = roamSpot.z;
    // Brief scenic pause on arrival (5-9s) before choosing the next independent adventure!
    s.actionTimer = 5 + Math.random() * 4;
    return;
  }
}
