import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  JOB_LABELS,
  STRUCTURE_BLUEPRINTS,
  TRAIT_CATALOG,
  type BrainFocus,
  type BrainStatus,
  type SurvivorState,
  type WeatherType,
  type WorldStructure,
} from '../game/types';

export const SETTLER_BRAIN_MODEL = 'gemini-4-hydrogen';

const VALID_FOCUSES = new Set<BrainFocus>([
  'forage',
  'chop',
  'mine',
  'build',
  'craft',
  'hunt',
  'socialize',
  'explore',
  'rest',
  'stoke_fire',
  'dance',
  'streak',
  'dress',
  'heckle',
  'slack_off',
]);

export interface BrainWorldSnapshot {
  day: number;
  timeStr: string;
  dayPhaseLabel: string;
  weather: WeatherType;
  temperatureC: number;
  structures: WorldStructure[];
  tribeLabel?: string;
}

export interface SettlerThoughtResult {
  focus: BrainFocus;
  targetPersonName: string;
  thought: string;
  speech: string;
  personalGoal: string;
  personalityNote: string;
  memorySummary: string;
  sentiment: 'positive' | 'negative' | 'neutral';
}

export interface SettlerConversationResult {
  lineA: string;
  lineB: string;
  relationshipDelta: number;
  moodDeltaA: number;
  moodDeltaB: number;
  memoryA: string;
  memoryB: string;
  opinionAofB: string;
  opinionBofA: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  chronicleNote: string;
}

function clampText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampInt(raw: unknown, min: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeSentiment(raw: unknown): 'positive' | 'negative' | 'neutral' {
  if (raw === 'positive' || raw === 'negative' || raw === 'neutral') return raw;
  return 'neutral';
}

function describeTraits(s: SurvivorState): string {
  const list = (s.traits ?? []).map((t) => {
    const def = TRAIT_CATALOG[t];
    return def ? `${def.name} (${def.summary})` : t;
  });
  return list.length > 0 ? list.join('; ') : 'Balanced temperament';
}

function describePersonaHeader(s: SurvivorState): string {
  const nick = s.nickname ? ` "${s.nickname}"` : '';
  const age = s.startAge ? `${s.startAge}yo` : 'adult';
  const bg = [s.childhood, s.adulthood].filter(Boolean).join(' -> ');
  const role = s.isLeader ? 'Elected Leader' : JOB_LABELS[s.job ?? 'unassigned'];
  return `${s.name}${nick} (${age}, ${bg || 'valley settler'}, role: ${role})`;
}

export class SettlerBrainService {
  private ai: GoogleGenAI | null = null;
  private enabled = false;
  private active = false;
  private lastError: string | null = null;
  private totalThoughts = 0;
  private backoffUntilMs = 0;

  constructor() {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      this.ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      this.enabled = true;
      this.lastError = null;
    } else {
      this.enabled = false;
      this.active = false;
      this.lastError = 'Server AI key not configured; running survival instincts.';
    }
  }

  public isEnabled(): boolean {
    return this.enabled && this.ai !== null;
  }

  public isReadyNow(nowMs = Date.now()): boolean {
    return this.isEnabled() && nowMs >= this.backoffUntilMs;
  }

  public getStatus(): BrainStatus {
    return {
      enabled: this.enabled,
      active: this.active,
      model: SETTLER_BRAIN_MODEL,
      lastError: this.lastError,
      totalThoughts: this.totalThoughts,
    };
  }

  private handleApiError(err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    if (status === 429 || rawMsg.includes('429') || rawMsg.toLowerCase().includes('quota')) {
      this.backoffUntilMs = Date.now() + 60_000;
      this.lastError = 'Mind reflection rate limit reached — pausing reflections for 60s.';
      return;
    }
    if (status === 401 || status === 403 || rawMsg.includes('API key') || rawMsg.includes('403')) {
      this.backoffUntilMs = Date.now() + 180_000;
      this.active = false;
      this.lastError = 'Server AI authentication rejected — check server environment key.';
      return;
    }
    this.backoffUntilMs = Date.now() + 20_000;
    this.lastError = 'Mind reflections paused briefly due to a temporary server hiccup.';
  }

  /**
   * Ask Gemini to act as an individual settler's autonomous mind, picking a distinct
   * focus (diverging from what peers are doing), evolving their personality & personal goal,
   * and referencing their real memories and opinions of neighbors.
   */
  public async thinkForSettler(
    settler: SurvivorState,
    allSurvivors: SurvivorState[],
    world: BrainWorldSnapshot
  ): Promise<SettlerThoughtResult | null> {
    if (!this.ai || !this.isReadyNow()) return null;

    const hhStructures = world.structures.filter(
      (st) => (!st.householdId || st.householdId === settler.householdId) && st.kind !== 'gravestone'
    );
    const builtSummary =
      hhStructures.length > 0
        ? hhStructures
            .map((st) => {
              const name = STRUCTURE_BLUEPRINTS[st.kind]?.name ?? st.kind;
              return st.buildProgress >= 1
                ? `${name} (done${st.kind === 'campfire' ? `, fuel ${Math.round(st.fuel)}%` : ''})`
                : `${name} (${Math.round(st.buildProgress * 100)}% built)`;
            })
            .join(', ')
        : 'None yet (bare wilderness clearing)';

    const peers = allSurvivors.filter((o) => o.id !== settler.id && o.alive);
    const peerLines =
      peers.length > 0
        ? peers
            .slice(0, 10)
            .map((p) => {
              const rel = settler.relationships[p.id] ?? 0;
              const opinion = settler.opinions?.[p.id];
              const sameTribe = p.householdId === settler.householdId ? 'same tribe' : 'neighboring tribe';
              const focusNote = p.aiDirective?.focus ? ` [focus: ${p.aiDirective.focus}]` : '';
              const wildState = p.isStreaking
                ? ' [CURRENTLY STREAKING NAKED!]'
                : p.action === 'dancing'
                  ? ' [CURRENTLY DANCING!]'
                  : '';
              return `- ${p.name} (${sameTribe}, doing: ${p.actionLabel}${focusNote}${wildState}, relation: ${rel >= 0 ? '+' : ''}${rel}${settler.partnerId === p.id ? ', PARTNER' : ''}${opinion ? `, your opinion: "${opinion}"` : ''})`;
            })
            .join('\n')
        : 'No other settlers nearby yet.';

    const recentMemories =
      Array.isArray(settler.memories) && settler.memories.length > 0
        ? settler.memories
            .slice(0, 8)
            .map(
              (m) =>
                `- Day ${m.day} ${m.timeStr}${m.withName ? ` (with ${m.withName})` : ''}: ${m.summary}`
            )
            .join('\n')
        : '- Just arrived in Hearthvale Valley and taking stock of everything.';

    const clothingStatus = settler.isStreaking
      ? 'STREAKING NAKED right now (tossed your clothes aside — consider using "dress" soon if chilly or done!)'
      : 'Dressed normally';

    const isBlind = (settler.traits ?? []).includes('blind');
    const isOneLegged = (settler.traits ?? []).includes('one_legged');
    const isFrail = (settler.traits ?? []).includes('frail');
    const anyoneElseStreaking = peers.some((p) => p.isStreaking);

    const physicalNotes: string[] = [];
    if (isBlind) {
      physicalNotes.push(
        'YOU ARE BLIND: You CANNOT chop down trees, hunt wildlife, or build outdoor houses. Lean into workbench crafting by touch, tending the hearth, talking, advising, dancing, foraging nearby, or roaming by sound.'
      );
    }
    if (isOneLegged) {
      physicalNotes.push(
        'YOU HAVE ONE LEG: Long sprints and heavy logging/quarrying exhaust you. You prefer camp craft, gardening, hearth-tending, socializing, romance, or thoughtful local projects.'
      );
    }
    if (isFrail) {
      physicalNotes.push(
        'YOU ARE FRAIL: Avoid heavy mining or brawling wolves; favor foraging, crafting, socializing, warm hearths, or gentle roaming.'
      );
    }

    const prompt = `You ARE the living, autonomous mind of a settler in Hearthvale Valley.
THERE IS ONLY ONE RULE HERE: LIVE.
You are NOT a chore-bot following a rigid building checklist, and you NEVER imitate what everyone else is doing. Live according to YOUR actual stats, skills, physical abilities, personality, grudges, curiosity, friendships, romance, and desire to roam or grow a family.

IDENTITY:
- Who you are: ${describePersonaHeader(settler)}
- Traits: ${describeTraits(settler)}
${physicalNotes.length > 0 ? `- Physical reality: ${physicalNotes.join(' ')}\n` : ''}- Current personality sketch: ${settler.personalitySummary}
- Current personal goal: ${settler.personalGoal}
- Partner: ${settler.partnerName ? `${settler.partnerName} (romantic partner — you care about building a life & family together)` : 'Single (open to friendship, rivalry, or romance)'}
- Clothing state: ${clothingStatus}
- Skills (1-10): Foraging ${Math.floor(settler.skills.foraging)}, Woodcutting ${Math.floor(settler.skills.woodcutting)}, Mining ${Math.floor(settler.skills.masonry)}, Building ${Math.floor(settler.skills.architecture)}
- Gear: ${settler.toolTier >= 2 ? 'Iron Tools' : settler.toolTier === 1 ? 'Stone Tools' : 'Bare hands'}${settler.hasSpear ? ', Spear' : ''}${settler.hasFurCloak ? ', Fur Cloak' : ''}${settler.hasMobilityAid ? ', Mobility Aid' : ''}
- Vitals (0-100): Health ${Math.round(settler.needs.health)}, Food ${Math.round(settler.needs.hunger)}, Warmth ${Math.round(settler.needs.warmth)}, Energy ${Math.round(settler.needs.energy)}, Mood ${Math.round(settler.needs.mood)}, Social ${Math.round(settler.needs.social)}
- Inventory: ${settler.inventory.wood} wood, ${settler.inventory.stone} stone, ${settler.inventory.ore} ore, ${settler.inventory.food} food, ${settler.inventory.hide} hide

WORLD NOW:
- Day ${world.day}, ${world.timeStr} (${world.dayPhaseLabel}), ${world.weather}, ${world.temperatureC}°C
- Tribe camp (${world.tribeLabel || 'Your Camp'}) structures: ${builtSummary}

OTHER SETTLERS RIGHT NOW (react to them as an individual, NEVER copycat!):
${peerLines}

YOUR RECENT MEMORIES:
${recentMemories}

Choose your NEXT focus based on YOUR skills, stats, mood, and free will:
- explore: free-roam the valley, wander meadows & ridges, enjoy life on your own terms
- socialize: seek out a specific settler to chat, bond, flirt, grow a family, or trade (set targetPersonName!)
- forage: pick wild berries or tend/harvest garden crops (great for green thumbs & caretakers)
- craft: carve tools, spears, cloaks, or mobility aids at a workbench (ideal for skilled hands, blind or one-legged artisans)
- build: stake out or build a structure YOU personally feel like building (ONLY if you have building skill/interest or genuinely need shelter — NEVER if blind!)
- chop: fell timber for campfires & carpentry (NEVER if blind!)
- mine: quarry stone or dig deep in a Mine Pit for ore (great for miners/high masonry; avoid if blind or frail)
- hunt: track deer/rabbits for meat & hides (great for hunters/sharp-eyed; NEVER if blind or frail)
- stoke_fire: refuel or tend the campfire hearth
- rest: warm up, sleep, or take a breather
- slack_off: refuse chores, lean back, daydream, and enjoy doing nothing
- dance: spontaneously dance to celebrate, cheer up camp, or blow off steam
- heckle: march up to someone who annoys you and be genuinely snarky, rude, or petty to their face (set targetPersonName! Funny & spicy, no slurs)
- streak: VERY RARE eccentric impulse to strip naked and dash around wild — ONLY choose this in warm weather when feeling genuinely rebellious/ecstatic AND ${anyoneElseStreaking ? 'DO NOT choose streak right now because someone else is ALREADY streaking (never copycat!)' : 'only rarely (<5% of thoughts)'}
- dress: put your clothes back on if you are currently streaking naked (strongly prefer this if you have been naked for a while or it feels chilly)

Respond ONLY with JSON matching the schema. Make your thought and optional speech vivid, human, funny, and unmistakably driven by YOUR stats, traits, and memories.`;

    try {
      const response = await this.ai.models.generateContent({
        model: SETTLER_BRAIN_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              focus: {
                type: Type.STRING,
                enum: [
                  'forage',
                  'chop',
                  'mine',
                  'build',
                  'craft',
                  'hunt',
                  'socialize',
                  'explore',
                  'rest',
                  'stoke_fire',
                  'dance',
                  'streak',
                  'dress',
                  'heckle',
                  'slack_off',
                ],
                description: 'Next distinct focus or wild whim for this settler.',
              },
              targetPersonName: {
                type: Type.STRING,
                description: 'First name of peer to seek out when focus is socialize or heckle, else empty string.',
              },
              thought: {
                type: Type.STRING,
                description: 'First-person internal thought reflecting personality and memories (max 110 chars).',
              },
              speech: {
                type: Type.STRING,
                description: 'Short spoken remark out loud (max 90 chars), or empty string if silent.',
              },
              personalGoal: {
                type: Type.STRING,
                description: 'Concrete personal goal this settler cares about right now (max 85 chars).',
              },
              personalityNote: {
                type: Type.STRING,
                description: 'Updated 1-sentence evolving personality sketch (max 130 chars).',
              },
              memorySummary: {
                type: Type.STRING,
                description: 'Optional short journal note if a meaningful new plan or realization formed (max 90 chars), else empty string.',
              },
              sentiment: {
                type: Type.STRING,
                enum: ['positive', 'negative', 'neutral'],
              },
            },
            required: [
              'focus',
              'targetPersonName',
              'thought',
              'speech',
              'personalGoal',
              'personalityNote',
              'memorySummary',
              'sentiment',
            ],
          },
        },
      });

      const text = response.text;
      if (!text) return null;
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawFocus = String(parsed.focus || '') as BrainFocus;
      const focus: BrainFocus = VALID_FOCUSES.has(rawFocus) ? rawFocus : 'explore';

      this.active = true;
      this.lastError = null;
      this.totalThoughts += 1;

      return {
        focus,
        targetPersonName: clampText(parsed.targetPersonName, 24),
        thought: clampText(parsed.thought, 120) || settler.thought,
        speech: clampText(parsed.speech, 95),
        personalGoal: clampText(parsed.personalGoal, 90) || settler.personalGoal,
        personalityNote: clampText(parsed.personalityNote, 140) || settler.personalitySummary,
        memorySummary: clampText(parsed.memorySummary, 95),
        sentiment: sanitizeSentiment(parsed.sentiment),
      };
    } catch (err) {
      this.handleApiError(err);
      return null;
    }
  }

  /**
   * Generate an unscripted two-way conversation between two settlers who just met,
   * grounded in BOTH personas, their relationship history, and what they specifically
   * remember about talking to each other before.
   */
  public async converseBetweenSettlers(
    a: SurvivorState,
    b: SurvivorState,
    encounterKind: 'chat' | 'trade' | 'partner' | 'child' | 'argue' | 'vote',
    world: BrainWorldSnapshot
  ): Promise<SettlerConversationResult | null> {
    if (!this.ai || !this.isReadyNow()) return null;

    const sharedA = (a.memories ?? [])
      .filter((m) => m.withId === b.id || (m.withName && m.withName.toLowerCase() === b.name.toLowerCase()))
      .slice(0, 4)
      .map((m) => `- Day ${m.day} ${m.timeStr}: ${m.summary}`)
      .join('\n');

    const sharedB = (b.memories ?? [])
      .filter((m) => m.withId === a.id || (m.withName && m.withName.toLowerCase() === a.name.toLowerCase()))
      .slice(0, 4)
      .map((m) => `- Day ${m.day} ${m.timeStr}: ${m.summary}`)
      .join('\n');

    const relAB = a.relationships[b.id] ?? 0;
    const relBA = b.relationships[a.id] ?? 0;
    const isPartners = a.partnerId === b.id;

    const prompt = `Two autonomous survival settlers just met face-to-face in Hearthvale Valley (Day ${world.day}, ${world.timeStr}, ${world.weather}, ${world.temperatureC}°C).
Write a short, unscripted, natural 2-line exchange between them that reflects their distinct personalities, traits, and PAST MEMORIES of each other!

SETTLER A: ${describePersonaHeader(a)}${a.isStreaking ? ' [CURRENTLY STREAKING NAKED!]' : a.action === 'dancing' ? ' [CURRENTLY DANCING!]' : ''}
- Traits: ${describeTraits(a)}
- Personality: ${a.personalitySummary}
- Goal: ${a.personalGoal}
- Mood: ${Math.round(a.needs.mood)}/100, Food: ${Math.round(a.needs.hunger)}/100, Warmth: ${Math.round(a.needs.warmth)}/100
- Opinion of ${b.name}: ${a.opinions?.[b.id] || 'Still getting to know them.'}
- ${a.name}'s past memories of ${b.name}:
${sharedA || '- Never really talked before.'}

SETTLER B: ${describePersonaHeader(b)}${b.isStreaking ? ' [CURRENTLY STREAKING NAKED!]' : b.action === 'dancing' ? ' [CURRENTLY DANCING!]' : ''}
- Traits: ${describeTraits(b)}
- Personality: ${b.personalitySummary}
- Goal: ${b.personalGoal}
- Mood: ${Math.round(b.needs.mood)}/100, Food: ${Math.round(b.needs.hunger)}/100, Warmth: ${Math.round(b.needs.warmth)}/100
- Opinion of ${a.name}: ${b.opinions?.[a.id] || 'Still getting to know them.'}
- ${b.name}'s past memories of ${a.name}:
${sharedB || '- Never really talked before.'}

CONTEXT:
- Relationship scores (-100 hate to +100 love): ${a.name}->${b.name} is ${relAB}, ${b.name}->${a.name} is ${relBA}${isPartners ? ' (ROMANTIC PARTNERS)' : ''}
- Encounter trigger: ${encounterKind}

Rules:
- Keep lineA and lineB crisp, human, punchy (under 90 chars each), with zero clichés or narrator tags.
- Reference previous memories, opinions, or absurd current behavior (if either settler is STREAKING NAKED or DANCING, react hilariously — shock, teasing, cheering, or sheer secondhand embarrassment!).
- Settlers are allowed to be genuinely rude, sarcastic, petty, roast each other, gossip, or snap back when annoyed or when encounter trigger is argue (funny PG-13 RimWorld/Sims attitude; no hate speech or slurs).
- Provide concise updated memories and personal opinions each keeps about the other.
- Only include chronicleNote if something dramatic, hilarious, or heartwarming shifted (otherwise empty string).`;

    try {
      const response = await this.ai.models.generateContent({
        model: SETTLER_BRAIN_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lineA: { type: Type.STRING, description: `What ${a.name} says to ${b.name} (max 95 chars).` },
              lineB: { type: Type.STRING, description: `How ${b.name} replies to ${a.name} (max 95 chars).` },
              relationshipDelta: {
                type: Type.INTEGER,
                description: 'Change to mutual relationship score from -16 to +16.',
              },
              moodDeltaA: { type: Type.INTEGER, description: 'Mood change for A from -10 to +10.' },
              moodDeltaB: { type: Type.INTEGER, description: 'Mood change for B from -10 to +10.' },
              memoryA: {
                type: Type.STRING,
                description: `Short 1st-person memory ${a.name} keeps of talking with ${b.name} (max 95 chars).`,
              },
              memoryB: {
                type: Type.STRING,
                description: `Short 1st-person memory ${b.name} keeps of talking with ${a.name} (max 95 chars).`,
              },
              opinionAofB: {
                type: Type.STRING,
                description: `Short evolving opinion ${a.name} holds about ${b.name} (max 85 chars).`,
              },
              opinionBofA: {
                type: Type.STRING,
                description: `Short evolving opinion ${b.name} holds about ${a.name} (max 85 chars).`,
              },
              sentiment: {
                type: Type.STRING,
                enum: ['positive', 'negative', 'neutral'],
              },
              chronicleNote: {
                type: Type.STRING,
                description: 'Optional third-person valley chronicle note if notable, else empty string (max 110 chars).',
              },
            },
            required: [
              'lineA',
              'lineB',
              'relationshipDelta',
              'moodDeltaA',
              'moodDeltaB',
              'memoryA',
              'memoryB',
              'opinionAofB',
              'opinionBofA',
              'sentiment',
              'chronicleNote',
            ],
          },
        },
      });

      const text = response.text;
      if (!text) return null;
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const lineA = clampText(parsed.lineA, 95);
      const lineB = clampText(parsed.lineB, 95);
      if (!lineA || !lineB) return null;

      this.active = true;
      this.lastError = null;
      this.totalThoughts += 1;

      return {
        lineA,
        lineB,
        relationshipDelta: clampInt(parsed.relationshipDelta, -16, 16),
        moodDeltaA: clampInt(parsed.moodDeltaA, -10, 10),
        moodDeltaB: clampInt(parsed.moodDeltaB, -10, 10),
        memoryA: clampText(parsed.memoryA, 95) || `Talked with ${b.name}: "${lineB.slice(0, 50)}"`,
        memoryB: clampText(parsed.memoryB, 95) || `Talked with ${a.name}: "${lineA.slice(0, 50)}"`,
        opinionAofB: clampText(parsed.opinionAofB, 85),
        opinionBofA: clampText(parsed.opinionBofA, 85),
        sentiment: sanitizeSentiment(parsed.sentiment),
        chronicleNote: clampText(parsed.chronicleNote, 110),
      };
    } catch (err) {
      this.handleApiError(err);
      return null;
    }
  }
}
