import { isWalkable, PLAYABLE_RADIUS } from './terrainMath';
import {
  formatDurationCompact,
  STRUCTURE_BLUEPRINTS,
  type ChronicleEntry,
  type StructureKind,
  type SurvivorState,
  type WeatherType,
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
];

export const RESIDENT_TUNIC_PALETTE = [
  '#39637a', // Slate Blue (Alden)
  '#a64d56', // Warm Terracotta Rose
  '#4c7a52', // Pine Moss Green
  '#8c6239', // Ochre Amber
  '#6a548a', // Dusk Plum
  '#2d7d78', // River Teal
  '#b57c3b', // Harvest Gold
  '#5a6b82', // Storm Indigo
];

export const STAGE_NAMES = [
  'Wanderer',
  'Campfire Pioneer',
  'Cabin Settler',
  'Homestead Builder',
  'Hamlet Founder',
  'Hearthvale Architect',
];

export interface CreateSurvivorOptions {
  id?: string;
  name?: string;
  x?: number;
  z?: number;
  tunicColor?: string;
  householdId?: string;
  ownerUid?: string | null;
  ownerName?: string | null;
}

export interface AIWorldContext {
  day: number;
  timeOfDay: number; // 0..1
  temperatureC: number;
  weather: WeatherType;
  conditionText: string;
  snowCover: number;
  iceCover: number;
  isOfflineCatchup?: boolean;
  resources: WorldResource[];
  structures: WorldStructure[];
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
    kind: 'chat' | 'trade' | 'partner' | 'child'
  ) => void;
  onWelcomeFamilyMember?: (
    parentA: SurvivorState,
    parentB: SurvivorState,
    x: number,
    z: number
  ) => void;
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
    opts.tunicColor || RESIDENT_TUNIC_PALETTE[(generation - 1) % RESIDENT_TUNIC_PALETTE.length];
  const householdId = opts.householdId || `hh_${id}`;

  return {
    id,
    name,
    generation,
    tunicColor,
    householdId,
    homeX: x,
    homeZ: z,
    ownerUid: opts.ownerUid ?? null,
    ownerName: opts.ownerName ?? null,
    partnerId: null,
    partnerName: null,
    relationships: {},
    socialCooldown: 45,
    x,
    z,
    facing: 0.3,
    targetX: x,
    targetZ: z,
    action: 'idle',
    actionLabel: 'Surveying the valley',
    thought: opts.ownerName
      ? `Arrived in Hearthvale for ${opts.ownerName}. Ready to build and meet the neighbors.`
      : generation === 1
        ? 'A quiet valley. I will adapt to the weather here and build a home over time.'
        : 'New ground in the valley. Let me set up camp and see who else lives nearby.',
    targetEntityId: null,
    actionTimer: 0,
    decisionCooldown: 1.0,
    needs: {
      health: 100,
      hunger: 84,
      warmth: 85,
      energy: 92,
      mood: 76,
      social: 72,
    },
    inventory: {
      wood: 2,
      stone: 1,
      food: 3,
    },
    skills: {
      foraging: 1,
      woodcutting: 1,
      masonry: 1,
      architecture: 1,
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

/** Backfills Stage 1/2 fields on migrated v3 saves without losing progress. */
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
  });

  return {
    ...base,
    ...raw,
    tunicColor:
      raw.tunicColor || RESIDENT_TUNIC_PALETTE[fallbackIdx % RESIDENT_TUNIC_PALETTE.length],
    householdId: raw.householdId || base.householdId,
    homeX: typeof raw.homeX === 'number' ? raw.homeX : base.x,
    homeZ: typeof raw.homeZ === 'number' ? raw.homeZ : base.z,
    ownerUid: raw.ownerUid ?? null,
    ownerName: raw.ownerName ?? null,
    partnerId: raw.partnerId ?? null,
    partnerName: raw.partnerName ?? null,
    relationships:
      raw.relationships && typeof raw.relationships === 'object' ? { ...raw.relationships } : {},
    socialCooldown: typeof raw.socialCooldown === 'number' ? raw.socialCooldown : 30,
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
 * Determine the next autonomous architectural ambition for this household,
 * adapting priority order to the real-world temperature & weather.
 */
function pickNextStructureToBuild(
  ctx: AIWorldContext,
  hhStructures: WorldStructure[]
): StructureKind | null {
  if (ctx.structures.length >= 36) return null;

  const { survivor, temperatureC, weather } = ctx;
  const countOf = (k: StructureKind) => hhStructures.filter((s) => s.kind === k).length;
  const hasDone = (k: StructureKind) =>
    hhStructures.some((s) => s.kind === k && s.buildProgress >= 1);

  const freezingOrWet =
    temperatureC <= 5 ||
    weather === 'icy' ||
    weather === 'snow' ||
    weather === 'rain' ||
    weather === 'storm';

  // Essential survival camp for every neighborhood
  if (countOf('campfire') === 0) return 'campfire';
  if (countOf('leanto') === 0 && countOf('cabin') === 0 && countOf('cottage') === 0) {
    return 'leanto';
  }
  if (freezingOrWet && countOf('cabin') === 0) return 'cabin';
  if (countOf('garden') === 0) return 'garden';
  if (countOf('cabin') === 0) return 'cabin';
  if (countOf('lantern') < 1) return 'lantern';
  if (countOf('shed') === 0) return 'shed';
  if (countOf('well') === 0) return 'well';
  if (countOf('garden') < 2) return 'garden';
  if (countOf('lantern') < 2) return 'lantern';
  if (hasDone('cabin') && countOf('cottage') === 0) return 'cottage';
  if (countOf('windmill') === 0 && survivor.ageDays >= 0.8) return 'windmill';
  if (countOf('watchtower') === 0) return 'watchtower';
  if (countOf('shrine') === 0 && !ctx.structures.some((s) => s.kind === 'shrine')) return 'shrine';
  if (countOf('grandhall') === 0 && !ctx.structures.some((s) => s.kind === 'grandhall')) {
    return 'grandhall';
  }
  return null;
}

function findBuildSite(
  kind: StructureKind,
  ctx: AIWorldContext,
  hhStructures: WorldStructure[]
): { x: number; z: number; rotation: number } | null {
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

    let blocked = false;
    for (const s of ctx.structures) {
      const otherBp = STRUCTURE_BLUEPRINTS[s.kind];
      if (dist2D(x, z, s.x, s.z) < bp.radius + otherBp.radius + 1.35) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    for (const r of ctx.resources) {
      if (dist2D(x, z, r.x, r.z) < bp.radius + 1.35) {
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
  predicate: (r: WorldResource) => boolean
): WorldResource | null {
  let best: WorldResource | null = null;
  let bestDist = Infinity;
  for (const r of resources) {
    if (!predicate(r)) continue;
    const d = dist2D(survivor.x, survivor.z, r.x, r.z);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function resolveSocialEncounter(a: SurvivorState, b: SurvivorState, ctx: AIWorldContext): boolean {
  const midX = (a.x + b.x) * 0.5;
  const midZ = (a.z + b.z) * 0.5;

  // Face each other warmly
  a.facing = Math.atan2(b.x - a.x, b.z - a.z);
  b.facing = Math.atan2(a.x - b.x, a.z - b.z);

  const curRel = a.relationships[b.id] ?? 0;

  // 1. Check if they can form a family & move onto the same homestead!
  if (
    curRel >= 72 &&
    !a.partnerId &&
    !b.partnerId &&
    a.householdId !== b.householdId
  ) {
    a.partnerId = b.id;
    a.partnerName = b.name;
    b.partnerId = a.id;
    b.partnerName = a.name;

    // Move into the player-owned or more established homestead
    const aPriority = (a.ownerUid ? 100 : 0) + a.structuresBuilt * 5;
    const bPriority = (b.ownerUid ? 100 : 0) + b.structuresBuilt * 5;
    const host = aPriority >= bPriority ? a : b;
    const mover = host === a ? b : a;

    const oldHousehold = mover.householdId;
    mover.householdId = host.householdId;
    mover.homeX = host.homeX;
    mover.homeZ = host.homeZ;
    // Reassign any structures owned by mover to the unified family household
    for (const st of ctx.structures) {
      if (st.householdId === oldHousehold) {
        st.householdId = host.householdId;
      }
    }

    a.relationships[b.id] = 100;
    b.relationships[a.id] = 100;
    a.needs.social = 100;
    b.needs.social = 100;
    a.needs.mood = Math.min(100, a.needs.mood + 24);
    b.needs.mood = Math.min(100, b.needs.mood + 24);
    a.socialCooldown = 480;
    b.socialCooldown = 480;

    a.action = 'socializing';
    b.action = 'socializing';
    a.actionLabel = `Celebrating family with ${b.name}`;
    b.actionLabel = `Moving in with ${a.name}`;
    a.thought = `${b.name} and I are starting a family together at our homestead!`;
    b.thought = `Moving my belongings over to ${host.name}'s land—we're a family now!`;
    a.targetX = a.x;
    a.targetZ = a.z;
    b.targetX = b.x;
    b.targetZ = b.z;
    a.actionTimer = 30;
    b.actionTimer = 30;

    ctx.addChronicle(
      `${host.name} and ${mover.name} became partners! ${mover.name} moved into ${host.name}'s homestead.`,
      'milestone'
    );
    ctx.onSocialEncounter?.(a, b, 'partner');
    return true;
  }

  // 2. Check if they can barter/trade resources!
  type TradeItem = 'wood' | 'stone' | 'food';
  const tradeOffer = (giver: SurvivorState, receiver: SurvivorState): TradeItem | null => {
    if (giver.inventory.food >= 5 && receiver.inventory.food <= 2) return 'food';
    if (giver.inventory.wood >= 6 && receiver.inventory.wood <= 3) return 'wood';
    if (giver.inventory.stone >= 4 && receiver.inventory.stone <= 2) return 'stone';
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

    const gain = 18;
    a.relationships[b.id] = Math.min(100, curRel + gain);
    b.relationships[a.id] = Math.min(100, (b.relationships[a.id] ?? 0) + gain);
    a.needs.social = Math.min(100, a.needs.social + 28);
    b.needs.social = Math.min(100, b.needs.social + 28);
    a.needs.mood = Math.min(100, a.needs.mood + 10);
    b.needs.mood = Math.min(100, b.needs.mood + 10);
    a.socialCooldown = 360;
    b.socialCooldown = 360;

    a.action = 'trading';
    b.action = 'trading';
    a.actionLabel = `Trading with ${b.name}`;
    b.actionLabel = `Trading with ${a.name}`;
    a.targetX = a.x;
    a.targetZ = a.z;
    b.targetX = b.x;
    b.targetZ = b.z;
    a.actionTimer = 24;
    b.actionTimer = 24;

    if (offerAB && offerBA) {
      a.thought = `Swapped ${qtyAB} ${offerAB} with ${b.name} for ${qtyBA} ${offerBA}. Fair trade!`;
      b.thought = `Great barter with ${a.name}—got ${qtyAB} ${offerAB} for ${qtyBA} ${offerBA}.`;
      ctx.addChronicle(
        `${a.name} traded ${qtyAB} ${offerAB} with ${b.name} for ${qtyBA} ${offerBA}.`,
        'blessing'
      );
    } else if (offerAB) {
      a.thought = `Shared ${qtyAB} ${offerAB} with ${b.name}—neighbors look out for each other.`;
      b.thought = `${a.name} kindly shared ${qtyAB} ${offerAB} with me!`;
      ctx.addChronicle(`${a.name} shared ${qtyAB} ${offerAB} with ${b.name}.`, 'blessing');
    } else if (offerBA) {
      b.thought = `Shared ${qtyBA} ${offerBA} with ${a.name}.`;
      a.thought = `${b.name} kindly shared ${qtyBA} ${offerBA} with me!`;
      ctx.addChronicle(`${b.name} shared ${qtyBA} ${offerBA} with ${a.name}.`, 'blessing');
    }
    ctx.onSocialEncounter?.(a, b, 'trade');
    return true;
  }

  // 3. Friendly neighborhood conversation!
  const relGain = 18 + Math.floor(Math.random() * 10);
  const nextRel = Math.min(100, curRel + relGain);
  a.relationships[b.id] = nextRel;
  b.relationships[a.id] = Math.min(100, (b.relationships[a.id] ?? 0) + relGain);
  a.needs.social = Math.min(100, a.needs.social + 34);
  b.needs.social = Math.min(100, b.needs.social + 34);
  a.needs.mood = Math.min(100, a.needs.mood + 9);
  b.needs.mood = Math.min(100, b.needs.mood + 9);
  a.socialCooldown = 300;
  b.socialCooldown = 300;

  a.action = 'socializing';
  b.action = 'socializing';
  a.actionLabel = `Chatting with ${b.name}`;
  b.actionLabel = `Chatting with ${a.name}`;
  a.targetX = a.x;
  a.targetZ = a.z;
  b.targetX = b.x;
  b.targetZ = b.z;
  a.actionTimer = 22;
  b.actionTimer = 22;

  const closeBond = nextRel >= 55;
  a.thought =
    a.partnerId === b.id
      ? `Catching up with ${b.name}—always grateful to share this valley together.`
      : closeBond
        ? `Always wonderful seeing ${b.name}. Maybe we should build a home together.`
        : `Had a pleasant chat with ${b.name} out in the valley.`;
  b.thought =
    b.partnerId === a.id
      ? `Checking in with ${a.name} about the homestead.`
      : closeBond
        ? `Growing close with ${a.name} after our talks across the valley.`
        : `Good to bump into ${a.name}—breaks up the quiet afternoon.`;

  if (curRel === 0) {
    ctx.addChronicle(`${a.name} met ${b.name} in the valley and exchanged stories.`, 'neutral');
  } else if (nextRel >= 55 && curRel < 55) {
    ctx.addChronicle(`${a.name} and ${b.name} became close friends.`, 'blessing');
  }
  ctx.onSocialEncounter?.(a, b, 'chat');
  void midX;
  void midZ;
  return true;
}

/**
 * Step a survivor's autonomous utility AI.
 * @param simDt Simulated real-world seconds elapsed this tick (1x Live = real seconds; 60x = 60x faster)
 * @param visualDt Unscaled visual seconds for smooth limb/tool animations
 */
export function stepSurvivorAI(simDt: number, visualDt: number, ctx: AIWorldContext) {
  const s = ctx.survivor;
  if (!s.alive) return;

  if (s.hitFlash > 0) {
    s.hitFlash = Math.max(0, s.hitFlash - visualDt * 2.5);
  }
  if (s.socialCooldown > 0) {
    s.socialCooldown = Math.max(0, s.socialCooldown - simDt);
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

  // Can warm by household campfire OR any neighbor's campfire within reach
  const activeCampfire =
    hhStructures.find((st) => st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel > 5) ||
    ctx.structures.find(
      (st) =>
        st.kind === 'campfire' &&
        st.buildProgress >= 1 &&
        st.fuel > 5 &&
        dist2D(s.x, s.z, st.x, st.z) < 16
    );
  const nearFire = activeCampfire
    ? dist2D(s.x, s.z, activeCampfire.x, activeCampfire.z) < 4.8
    : false;
  const insideShelter = bestHome
    ? dist2D(s.x, s.z, bestHome.x, bestHome.z) < STRUCTURE_BLUEPRINTS[bestHome.kind].radius + 1.5
    : false;

  // =========================================================================
  // 1. REAL-TIME HUMAN PHYSIOLOGY (1:1 REAL SECONDS SCALE)
  // =========================================================================
  const hungerPerSec = s.action === 'sleeping' ? 100 / 108000 : 100 / 54000;
  s.needs.hunger = Math.max(0, s.needs.hunger - hungerPerSec * simDt);

  // Social/curiosity need decays gently so satisfied AIs eventually roam to meet neighbors
  const socialDrainPerSec = s.partnerId ? 100 / 48000 : 100 / 26000;
  if (s.action !== 'sleeping' && s.action !== 'socializing' && s.action !== 'trading') {
    s.needs.social = Math.max(0, s.needs.social - socialDrainPerSec * simDt);
  }

  // Warmth responds authentically to real local temperature (°C) & weather
  let targetWarmth = 88;
  if (ctx.temperatureC < 16) {
    targetWarmth = Math.max(4, 88 - (16 - ctx.temperatureC) * 4.2);
  }
  if (ctx.weather === 'rain') targetWarmth -= 14;
  if (ctx.weather === 'storm') targetWarmth -= 22;
  if (ctx.weather === 'icy') targetWarmth -= 30;
  if (ctx.weather === 'snow') targetWarmth -= 34;

  if (insideShelter) {
    const shelterBonus = bestHome ? STRUCTURE_BLUEPRINTS[bestHome.kind].shelterBonus : 35;
    targetWarmth = Math.min(100, targetWarmth + shelterBonus * 0.8 + 25);
  }
  if (nearFire) {
    targetWarmth = Math.min(100, targetWarmth + 62);
  }
  targetWarmth = Math.max(0, Math.min(100, targetWarmth));

  const warmthRate = targetWarmth > s.needs.warmth ? 0.14 : 0.032;
  const wDiff = targetWarmth - s.needs.warmth;
  s.needs.warmth += Math.sign(wDiff) * Math.min(Math.abs(wDiff), warmthRate * simDt);
  s.needs.warmth = Math.max(0, Math.min(100, s.needs.warmth));

  // Energy
  if (s.action === 'sleeping') {
    const sleepRate = insideShelter ? 100 / 25200 : 100 / 34000;
    s.needs.energy = Math.min(100, s.needs.energy + sleepRate * simDt);
  } else if (
    s.action === 'warming' ||
    s.action === 'praying' ||
    s.action === 'idle' ||
    s.action === 'socializing' ||
    s.action === 'trading'
  ) {
    s.needs.energy = Math.min(100, s.needs.energy + (100 / 90000) * simDt);
  } else {
    const isHeavyWork = s.action === 'chopping' || s.action === 'mining' || s.action === 'building';
    const energyDrain = isHeavyWork ? 100 / 48000 : 100 / 64000;
    s.needs.energy = Math.max(0, s.needs.energy - energyDrain * simDt);
  }

  // Mood
  const moodTarget =
    s.needs.hunger * 0.28 +
    s.needs.warmth * 0.24 +
    s.needs.energy * 0.18 +
    s.needs.social * 0.14 +
    (bestHome ? 16 : 4) +
    (s.partnerId ? 8 : 0) +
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
    s.needs.health -= (100 / 14400) * simDt;
    deathCause = 'starvation';
  }
  if (s.needs.warmth <= 1.0) {
    s.needs.health -= (100 / 12600) * simDt;
    deathCause = deathCause || 'hypothermia';
  }
  if (s.needs.hunger > 45 && s.needs.warmth > 35 && s.needs.health < 100) {
    const healRate = s.action === 'sleeping' ? 100 / 18000 : 100 / 36000;
    s.needs.health = Math.min(100, s.needs.health + healRate * simDt);
  }

  if (s.needs.health <= 0) {
    s.needs.health = 0;
    s.alive = false;
    s.action = 'dead';
    s.actionLabel = 'Perished';
    s.causeOfDeath = deathCause || 'the wrath of the heavens';
    s.thought = 'The valley grows quiet...';
    s.toolVisual = 'none';
    s.carryVisual = 'none';
    ctx.onSurvivorDied(s, s.causeOfDeath);
    return;
  }

  // Snack from carried food when hungry
  if (
    s.needs.hunger < 45 &&
    s.inventory.food > 0 &&
    s.action !== 'eating' &&
    s.action !== 'fleeing'
  ) {
    s.inventory.food -= 1;
    s.needs.hunger = Math.min(100, s.needs.hunger + 38);
    s.needs.mood = Math.min(100, s.needs.mood + 5);
    s.thought = 'Eating some gathered provisions to stay strong.';
  }

  // Carry visual
  if (s.inventory.wood >= 3 && s.action !== 'sleeping') s.carryVisual = 'wood';
  else if (s.inventory.stone >= 2 && s.action !== 'sleeping') s.carryVisual = 'stone';
  else if (s.inventory.food >= 2 && s.action !== 'sleeping') s.carryVisual = 'food';
  else s.carryVisual = 'none';

  // =========================================================================
  // 1.5 ORGANIC NEIGHBORHOOD ENCOUNTERS (CHAT, BARTER, FAMILY)
  // =========================================================================
  if (
    !ctx.isOfflineCatchup &&
    s.socialCooldown <= 0 &&
    s.action !== 'sleeping' &&
    s.action !== 'fleeing' &&
    s.action !== 'grieving' &&
    s.action !== 'socializing' &&
    s.action !== 'trading'
  ) {
    for (const other of ctx.allSurvivors) {
      if (other.id === s.id || !other.alive || other.socialCooldown > 0) continue;
      if (
        other.action === 'sleeping' ||
        other.action === 'fleeing' ||
        other.action === 'socializing' ||
        other.action === 'trading'
      ) {
        continue;
      }
      if (dist2D(s.x, s.z, other.x, other.z) < 3.1) {
        resolveSocialEncounter(s, other, ctx);
        return;
      }
    }
  }

  // Occasional family expansion for established paired households with a real shelter
  if (
    !ctx.isOfflineCatchup &&
    s.partnerId &&
    ctx.onWelcomeFamilyMember &&
    ctx.allSurvivors.filter((a) => a.alive).length < 10 &&
    bestHome &&
    (bestHome.kind === 'cabin' || bestHome.kind === 'cottage' || bestHome.kind === 'grandhall') &&
    s.needs.hunger > 55 &&
    s.needs.health > 75 &&
    s.ageDays >= 0.45 &&
    Math.random() < simDt / 43200
  ) {
    const partner = ctx.allSurvivors.find((o) => o.id === s.partnerId && o.alive);
    if (partner && dist2D(s.x, s.z, partner.x, partner.z) < 12) {
      ctx.onWelcomeFamilyMember(s, partner, bestHome.x + 1.6, bestHome.z + 1.4);
    }
  }

  // If currently walking to visit another AI, keep target updated toward them
  if (s.action === 'socializing' && s.targetEntityId) {
    const peer = ctx.allSurvivors.find((o) => o.id === s.targetEntityId && o.alive);
    if (peer) {
      s.targetX = peer.x;
      s.targetZ = peer.z;
      if (dist2D(s.x, s.z, peer.x, peer.z) < 3.1) {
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

  // =========================================================================
  // 2. NATURAL WALKING MOVEMENT TOWARD TARGET
  // =========================================================================
  const distToTarget = dist2D(s.x, s.z, s.targetX, s.targetZ);
  const arrivalRadius =
    s.action === 'building' || s.action === 'repairing'
      ? 2.35
      : s.action === 'chopping' ||
          s.action === 'mining' ||
          s.action === 'foraging' ||
          s.action === 'gathering_crate'
        ? 1.55
        : s.action === 'warming'
          ? 2.1
          : s.action === 'sleeping'
            ? 1.4
            : s.action === 'socializing'
              ? 2.4
              : 0.9;

  if (distToTarget > arrivalRadius) {
    const baseSpeed =
      s.action === 'fleeing'
        ? 5.2
        : s.needs.energy < 15
          ? 1.9
          : ctx.iceCover > 0.45
            ? 2.2
            : ctx.snowCover > 0.5
              ? 2.6
              : 3.3;

    const step = Math.min(distToTarget, baseSpeed * simDt);
    const dx = (s.targetX - s.x) / distToTarget;
    const dz = (s.targetZ - s.z) / distToTarget;
    const nx = s.x + dx * step;
    const nz = s.z + dz * step;

    if (ctx.isOfflineCatchup) {
      s.x = nx;
      s.z = nz;
    } else if (isWalkable(nx, nz)) {
      s.x = nx;
      s.z = nz;
    } else {
      const perpX = s.x - dz * step;
      const perpZ = s.z + dx * step;
      if (isWalkable(perpX, perpZ)) {
        s.x = perpX;
        s.z = perpZ;
      } else {
        s.decisionCooldown = 0;
        s.action = 'idle';
        s.targetEntityId = null;
      }
    }

    const desiredFacing = Math.atan2(dx, dz);
    let angleDiff = desiredFacing - s.facing;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    s.facing += angleDiff * Math.min(1, visualDt * 10);
    s.walkCycle += visualDt * baseSpeed * 3.1;

    s.toolVisual = isNightTime(ctx.timeOfDay) ? 'torch' : 'none';

    if (s.action === 'fleeing') {
      s.actionTimer -= simDt;
      if (s.actionTimer <= 0) {
        s.action = 'idle';
        s.decisionCooldown = 0.5;
      }
    }
    return;
  }

  // =========================================================================
  // 3. EXECUTING CURRENT ARRIVED ACTION
  // =========================================================================
  if (s.action === 'socializing' || s.action === 'trading') {
    s.toolVisual = 'none';
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.targetEntityId = null;
      s.decisionCooldown = 0.6;
    }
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

  if (s.action === 'foraging') {
    const res = ctx.resources.find((r) => r.id === s.targetEntityId && r.amount > 0);
    if (!res) {
      s.action = 'idle';
      s.decisionCooldown = 0.3;
      return;
    }
    s.toolVisual = 'none';
    s.workSwingPhase += visualDt * 6.5;
    s.actionTimer -= simDt * (1 + (s.skills.foraging - 1) * 0.12);
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, 2);
      res.amount -= gained;
      res.shakeTimer = 0.35;
      s.inventory.food += gained;
      s.skills.foraging += 0.14;
      ctx.onResourceHarvested(res, false);
      if (s.needs.hunger < 74 && s.inventory.food > 0) {
        s.inventory.food -= 1;
        s.needs.hunger = Math.min(100, s.needs.hunger + 38);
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
      s.needs.mood = Math.min(100, s.needs.mood + 18);
      s.blessingsReceived += 1;
      res.amount = 0;
      ctx.onResourceHarvested(res, true);
      ctx.addChronicle(
        `${s.name} unpacked a divine supply crate (+6 wood, +4 stone, +4 food).`,
        'blessing'
      );
      s.thought = 'Provisions from above! This will save hours of hauling.';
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
    s.actionTimer -= simDt * (1 + (s.skills.woodcutting - 1) * 0.14);
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, 3);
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
    s.actionTimer -= simDt * (1 + (s.skills.masonry - 1) * 0.14);
    if (s.actionTimer <= 0) {
      const gained = Math.min(res.amount, 2);
      res.amount -= gained;
      s.inventory.stone += gained;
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
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      if (garden.cropGrowth >= 0.95) {
        garden.cropGrowth = 0.12;
        s.inventory.food += 5;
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
    const durationSec = Math.max(120, bp.buildDurationSec);
    const weatherMod =
      ctx.weather === 'storm'
        ? 0.65
        : ctx.weather === 'snow' || ctx.weather === 'icy'
          ? 0.78
          : ctx.weather === 'rain'
            ? 0.88
            : 1.0;
    const skillMod = 1 + (s.skills.architecture - 1) * 0.08;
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
    st.hp = Math.min(st.maxHp, st.hp + 0.16 * simDt);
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
    if (fire && fire.fuel < 75 && s.inventory.wood > 0) {
      s.inventory.wood -= 1;
      fire.fuel = Math.min(100, fire.fuel + 55);
    }
    s.actionTimer -= simDt;
    if (s.needs.warmth > 85 || s.actionTimer <= 0 || !fire || fire.fuel <= 5) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  if (s.action === 'sleeping') {
    s.toolVisual = 'none';
    const awakeTime = !isNightTime(ctx.timeOfDay) && s.needs.energy > 68;
    if (s.needs.energy >= 96 || awakeTime || s.needs.hunger < 18) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
      s.thought =
        ctx.temperatureC <= 1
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
      s.decisionCooldown = 0.6;
    }
    return;
  }

  if (s.action === 'wandering') {
    s.toolVisual = isNightTime(ctx.timeOfDay) ? 'torch' : 'none';
    s.actionTimer -= simDt;
    if (s.actionTimer <= 0) {
      s.action = 'idle';
      s.decisionCooldown = 0.5;
    }
    return;
  }

  // =========================================================================
  // 4. AUTONOMOUS UTILITY AI DECISION BRAIN
  // =========================================================================
  s.decisionCooldown -= simDt;
  if (s.decisionCooldown > 0) return;
  s.decisionCooldown = 1.2;

  // Priority 1: Critical Hunger
  if (s.needs.hunger < 50 || (s.inventory.food < 2 && s.needs.hunger < 76)) {
    const ripeGarden = hhStructures.find(
      (st) => st.kind === 'garden' && st.buildProgress >= 1 && st.cropGrowth >= 0.92
    );
    if (ripeGarden) {
      s.action = 'farming';
      s.actionLabel = 'Harvesting garden';
      s.thought = 'The garden crops are ripe and ready for harvest.';
      s.targetEntityId = ripeGarden.id;
      s.targetX = ripeGarden.x;
      s.targetZ = ripeGarden.z;
      s.actionTimer = 42;
      return;
    }
    const crate = findNearestResource(s, ctx.resources, (r) => r.kind === 'crate' && r.amount > 0);
    if (crate && dist2D(s.x, s.z, crate.x, crate.z) < 20) {
      s.action = 'gathering_crate';
      s.actionLabel = 'Opening supply crate';
      s.thought = 'A gift crate! Maybe there is food inside.';
      s.targetEntityId = crate.id;
      s.targetX = crate.x;
      s.targetZ = crate.z;
      s.actionTimer = 20;
      return;
    }
    const bush = findNearestResource(s, ctx.resources, (r) => r.kind === 'berries' && r.amount > 0);
    if (bush) {
      s.action = 'foraging';
      s.actionLabel = 'Foraging wild berries';
      s.thought =
        s.needs.hunger < 30
          ? 'My stomach aches... I need berries fast!'
          : 'Foraging wild berries for the hours ahead.';
      s.targetEntityId = bush.id;
      s.targetX = bush.x;
      s.targetZ = bush.z;
      s.actionTimer = 38;
      return;
    }
  }

  // Priority 2: Freezing / Warmth
  if (s.needs.warmth < 44) {
    if (activeCampfire) {
      s.action = 'warming';
      s.actionLabel = 'Warming by campfire';
      s.thought =
        ctx.weather === 'icy'
          ? `It is ${ctx.temperatureC}°C and icy out—huddling by the fire to thaw out.`
          : ctx.weather === 'snow'
            ? `Snow chills to the bone (${ctx.temperatureC}°C). Staying near the embers.`
            : `Warming up by the campfire (${ctx.temperatureC}°C outside).`;
      s.targetEntityId = activeCampfire.id;
      s.targetX = activeCampfire.x;
      s.targetZ = activeCampfire.z;
      s.actionTimer = 420;
      return;
    }
    if (bestHome) {
      s.action = 'sleeping';
      s.actionLabel = `Sheltering in ${STRUCTURE_BLUEPRINTS[bestHome.kind].name}`;
      s.thought = `Taking shelter from the ${ctx.conditionText.toLowerCase()} (${ctx.temperatureC}°C).`;
      s.targetEntityId = bestHome.id;
      s.targetX = bestHome.x;
      s.targetZ = bestHome.z;
      return;
    }
  }

  // Priority 3: Exhaustion or Night Sleep
  if (s.needs.energy < 22 || (isNightTime(ctx.timeOfDay) && s.needs.energy < 58)) {
    if (bestHome) {
      s.action = 'sleeping';
      s.actionLabel = `Resting in ${STRUCTURE_BLUEPRINTS[bestHome.kind].name}`;
      s.thought = s.partnerName
        ? `Resting safely indoors with ${s.partnerName}.`
        : 'Resting safely indoors through the night.';
      s.targetEntityId = bestHome.id;
      s.targetX = bestHome.x;
      s.targetZ = bestHome.z;
      return;
    }
    const tree = findNearestResource(
      s,
      ctx.resources,
      (r) => (r.kind === 'oak' || r.kind === 'pine') && r.amount > 0
    );
    s.action = 'sleeping';
    s.actionLabel = tree ? 'Sleeping beneath a tree' : 'Resting on the grass';
    s.thought = tree
      ? 'No roof yet—hunkering down beneath these pine boughs for the night.'
      : 'Resting under the open night sky.';
    s.targetEntityId = tree ? tree.id : null;
    s.targetX = tree ? tree.x + 1.1 : s.x;
    s.targetZ = tree ? tree.z + 1.1 : s.z;
    return;
  }

  // Priority 4: Grab nearby God-dropped supply crates
  const nearbyCrate = findNearestResource(
    s,
    ctx.resources,
    (r) => r.kind === 'crate' && r.amount > 0 && dist2D(s.x, s.z, r.x, r.z) < 20
  );
  if (nearbyCrate) {
    s.action = 'gathering_crate';
    s.actionLabel = 'Collecting divine crate';
    s.thought = 'A blessed crate appeared in the clearing! Let me unpack it.';
    s.targetEntityId = nearbyCrate.id;
    s.targetX = nearbyCrate.x;
    s.targetZ = nearbyCrate.z;
    s.actionTimer = 20;
    return;
  }

  // Priority 5: Refuel dying household campfire
  const dyingFire = hhStructures.find(
    (st) => st.kind === 'campfire' && st.buildProgress >= 1 && st.fuel < 28
  );
  if (dyingFire && s.inventory.wood > 0) {
    s.action = 'warming';
    s.actionLabel = 'Stoking the campfire';
    s.thought = 'Feeding fresh timber to the fire before it dies out.';
    s.targetEntityId = dyingFire.id;
    s.targetX = dyingFire.x;
    s.targetZ = dyingFire.z;
    s.actionTimer = 45;
    return;
  }

  // Priority 6: Repair damaged household structure
  const damaged = hhStructures.find(
    (st) => st.buildProgress >= 1 && st.hp < st.maxHp * 0.78 && st.kind !== 'gravestone'
  );
  if (damaged) {
    s.action = 'repairing';
    s.actionLabel = `Repairing ${STRUCTURE_BLUEPRINTS[damaged.kind].name}`;
    s.thought = `Our ${STRUCTURE_BLUEPRINTS[damaged.kind].name} took damage. Patching it back up.`;
    s.targetEntityId = damaged.id;
    s.targetX = damaged.x;
    s.targetZ = damaged.z;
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

  // Priority 7.5: Bored / Curious -> Wander over to meet a neighbor, chat, or barter!
  if (
    s.needs.social < 56 &&
    s.socialCooldown <= 0 &&
    s.needs.hunger > 45 &&
    s.needs.warmth > 45 &&
    s.needs.energy > 35
  ) {
    const others = ctx.allSurvivors.filter(
      (o) => o.id !== s.id && o.alive && o.action !== 'sleeping' && o.action !== 'fleeing'
    );
    if (others.length > 0) {
      // Prefer visiting a partner or someone they haven't spoken to recently
      others.sort((a, b) => {
        const scoreA =
          (s.partnerId === a.id ? 25 : 0) +
          (s.relationships[a.id] ?? 0) * 0.25 -
          dist2D(s.x, s.z, a.x, a.z) * 0.5;
        const scoreB =
          (s.partnerId === b.id ? 25 : 0) +
          (s.relationships[b.id] ?? 0) * 0.25 -
          dist2D(s.x, s.z, b.x, b.z) * 0.5;
        return scoreB - scoreA;
      });
      const peer = others[0];
      s.action = 'socializing';
      s.actionLabel = `Visiting ${peer.name}`;
      s.thought = `Feeling restless—going to wander over and see what ${peer.name} is up to.`;
      s.targetEntityId = peer.id;
      s.targetX = peer.x;
      s.targetZ = peer.z;
      s.actionTimer = 60;
      return;
    }
  }

  // Priority 8: Continue incomplete household blueprint OR plan next structure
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
          `${s.name} staked out a ${bp.name} (~${formatDurationCompact(bp.buildDurationSec)} build).`,
          'neutral'
        );
        s.thought =
          ctx.temperatureC <= 2 && (nextKind === 'campfire' || nextKind === 'leanto')
            ? `It is ${ctx.temperatureC}°C out—I need a ${bp.name} right away.`
            : `Staking out a ${bp.name}. This will take around ${formatDurationCompact(bp.buildDurationSec)}.`;
      }
    }
  }

  if (blueprintSite) {
    const needWood = blueprintSite.woodRequired - blueprintSite.woodDelivered;
    const needStone = blueprintSite.stoneRequired - blueprintSite.stoneDelivered;

    if (needWood > 0 && s.inventory.wood < Math.min(needWood, 4)) {
      const tree = findNearestResource(
        s,
        ctx.resources,
        (r) => (r.kind === 'pine' || r.kind === 'oak') && r.amount > 0
      );
      if (tree) {
        s.action = 'chopping';
        s.actionLabel = 'Chopping timber';
        s.thought = `Felling timber for the ${STRUCTURE_BLUEPRINTS[blueprintSite.kind].name}.`;
        s.targetEntityId = tree.id;
        s.targetX = tree.x;
        s.targetZ = tree.z;
        s.actionTimer = 52;
        return;
      }
    }

    if (needStone > 0 && s.inventory.stone < Math.min(needStone, 3)) {
      const rock = findNearestResource(s, ctx.resources, (r) => r.kind === 'rock' && r.amount > 0);
      if (rock) {
        s.action = 'mining';
        s.actionLabel = 'Quarrying stone';
        s.thought = `Quarrying stone for the ${STRUCTURE_BLUEPRINTS[blueprintSite.kind].name}.`;
        s.targetEntityId = rock.id;
        s.targetX = rock.x;
        s.targetZ = rock.z;
        s.actionTimer = 62;
        return;
      }
    }

    if (
      (needWood <= 0 && needStone <= 0) ||
      (needWood > 0 && s.inventory.wood > 0) ||
      (needStone > 0 && s.inventory.stone > 0)
    ) {
      const bp = STRUCTURE_BLUEPRINTS[blueprintSite.kind];
      s.action = 'building';
      s.actionLabel = `Building ${bp.name} (${Math.round(blueprintSite.buildProgress * 100)}%)`;
      s.thought = `Working on the ${bp.name}.`;
      s.targetEntityId = blueprintSite.id;
      s.targetX = blueprintSite.x;
      s.targetZ = blueprintSite.z;
      return;
    }
  }

  // Priority 9: Visit Sky Shrine occasionally
  const shrine = ctx.structures.find((st) => st.kind === 'shrine' && st.buildProgress >= 1);
  if (shrine && Math.random() < 0.25) {
    s.action = 'praying';
    s.actionLabel = 'Contemplating the sky';
    s.thought = 'Looking skyward at the Shrine. Whatever weather arrives, Hearthvale endures.';
    s.targetEntityId = shrine.id;
    s.targetX = shrine.x + 1.6;
    s.targetZ = shrine.z + 1.6;
    s.actionTimer = 180;
    return;
  }

  // Priority 10: Stockpile food if low
  if (s.inventory.food < 5) {
    const bush = findNearestResource(s, ctx.resources, (r) => r.kind === 'berries' && r.amount > 0);
    if (bush) {
      s.action = 'foraging';
      s.actionLabel = 'Foraging berries';
      s.thought = 'Stocking up on berries in case freezing weather sets in.';
      s.targetEntityId = bush.id;
      s.targetX = bush.x;
      s.targetZ = bush.z;
      s.actionTimer = 38;
      return;
    }
  }

  // Priority 11: Bored wander — sometimes roam across districts to chance upon another resident!
  const otherAlive = ctx.allSurvivors.filter((o) => o.id !== s.id && o.alive);
  if (otherAlive.length > 0 && Math.random() < 0.42 && s.socialCooldown <= 0) {
    const targetPeer = otherAlive[Math.floor(Math.random() * otherAlive.length)];
    s.action = 'socializing';
    s.actionLabel = `Strolling toward ${targetPeer.name}`;
    s.thought = `Bored around camp—wandering over to see if ${targetPeer.name} wants to talk or trade.`;
    s.targetEntityId = targetPeer.id;
    s.targetX = targetPeer.x;
    s.targetZ = targetPeer.z;
    s.actionTimer = 60;
    return;
  }

  // Gentle local meadow stroll around own homestead
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 12;
    const wx = s.homeX + Math.cos(a) * r;
    const wz = s.homeZ + Math.sin(a) * r;
    if (isWalkable(wx, wz) && Math.hypot(wx, wz) < PLAYABLE_RADIUS - 2) {
      s.action = 'wandering';
      s.actionLabel = 'Exploring the valley';
      s.thought =
        ctx.weather === 'icy'
          ? `Crisp ${ctx.temperatureC}°C air—watching my step on the frost.`
          : ctx.weather === 'rain'
            ? 'Listening to the rain across the meadow.'
            : 'Taking in the valley breeze.';
      s.targetEntityId = null;
      s.targetX = wx;
      s.targetZ = wz;
      s.actionTimer = 35;
      return;
    }
  }
}
