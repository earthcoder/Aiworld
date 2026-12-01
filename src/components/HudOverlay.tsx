import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Hammer,
  Heart,
  Map as MapIcon,
  MapPin,
  Mountain,
  Pause,
  Play,
  Radio,
  Shield,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Swords,
  Trees,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  JOB_LABELS,
  TRAIT_CATALOG,
  type AuthUserInfo,
  type BrainFocus,
  type GodTool,
  type HudSnapshot,
  type WeatherMode,
} from '../game/types';
import { GlobalClimateMonitor } from './GlobalClimateMonitor';
import { RealMapMinimap } from './RealMapMinimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  authUser: AuthUserInfo | null;
  showPlayerModal: boolean;
  dockHidden: boolean;
  showClimate: boolean;
  showMinimap: boolean;
  onToggleDock: () => void;
  onToggleClimate: () => void;
  onToggleMinimap: () => void;
  onTogglePlayerModal: () => void;
  onSelectSurvivor: (id: string) => void;
  onCycleSurvivor: (delta: number) => void;
  onFocusPosition: (x: number, z: number) => void;
  onCancelPlacement: () => void;
  onSelectTool: (tool: GodTool) => void;
  onSelectWeather: (mode: WeatherMode) => void;
  onSetSpeed: (speed: number) => void;
  onToggleFollow: () => void;
  onToggleMute: () => void;
  onResume: () => void;
  onReincarnate: () => void;
  onCloseInspect: () => void;
  onRequestThought: (survivorId: string) => void;
  onWhisper: (survivorId: string, message: string) => void;
  isAdminUser?: boolean;
  onOpenAdmin?: () => void;
  onRefreshLocation: () => Promise<{ ok: boolean; message: string } | undefined>;
  onSearchLocation: (city: string) => Promise<{ ok: boolean; message: string } | undefined>;
  onToggleLocationLock: (locked: boolean) => void;
}

const FOCUS_LABELS: Record<BrainFocus, string> = {
  forage: 'Foraging',
  chop: 'Woodcutting',
  mine: 'Mining & Digging',
  build: 'Building',
  craft: 'Crafting',
  hunt: 'Hunting',
  socialize: 'Socializing',
  explore: 'Exploring',
  rest: 'Resting',
  stoke_fire: 'Tending Hearth',
  dance: 'Dancing',
  streak: 'Streaking',
  dress: 'Getting Dressed',
  heckle: 'Heckling',
  slack_off: 'Slacking Off',
  celebrate: 'Celebrating',
  gift: 'Sharing Gift',
  steal: 'Sneaking',
  breakaway: 'Breaking Away',
};

const SEASON_STYLE: Record<string, { label: string; color: string }> = {
  spring: { label: 'Spring', color: 'text-[#8ee0a2]' },
  summer: { label: 'Summer', color: 'text-[#f2d07b]' },
  autumn: { label: 'Autumn', color: 'text-[#e89e64]' },
  winter: { label: 'Winter', color: 'text-[#9bd8f5]' },
};

const TOOL_ITEMS: {
  id: GodTool;
  keyNum: string;
  label: string;
  tone: 'neutral' | 'bless' | 'wrath';
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'observe', keyNum: '1', label: 'Observe', tone: 'neutral', icon: Eye },
  { id: 'tree', keyNum: '2', label: 'Tree', tone: 'bless', icon: Trees },
  { id: 'berries', keyNum: '3', label: 'Berries', tone: 'bless', icon: Sprout },
  { id: 'rock', keyNum: '4', label: 'Rock', tone: 'bless', icon: Mountain },
  { id: 'crate', keyNum: '5', label: 'Crate', tone: 'bless', icon: Box },
  { id: 'smite', keyNum: '6', label: 'Smite', tone: 'wrath', icon: Zap },
  { id: 'meteor', keyNum: '7', label: 'Meteor', tone: 'wrath', icon: Flame },
];

const WEATHER_ITEMS: { id: WeatherMode; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'auto', label: 'Auto', icon: Sparkles },
  { id: 'clear', label: 'Clear', icon: Sun },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'icy', label: 'Icy', icon: Snowflake },
  { id: 'snow', label: 'Snow', icon: CloudSnow },
  { id: 'storm', label: 'Storm', icon: CloudLightning },
];

function meterColor(
  value: number,
  kind: 'health' | 'hunger' | 'warmth' | 'energy' | 'mood' | 'social'
): string {
  if (value <= 25) return 'bg-[#e05252]';
  if (kind === 'health') return 'bg-[#56b870]';
  if (kind === 'hunger') return 'bg-[#d99b43]';
  if (kind === 'warmth') return 'bg-[#e07c4a]';
  if (kind === 'energy') return 'bg-[#5b9bd5]';
  if (kind === 'social') return 'bg-[#d97aa6]';
  return 'bg-[#a68ad9]';
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  authUser,
  showPlayerModal,
  dockHidden,
  showClimate,
  showMinimap,
  onToggleDock,
  onToggleClimate,
  onToggleMinimap,
  onTogglePlayerModal,
  onSelectSurvivor,
  onCycleSurvivor,
  onFocusPosition,
  onCancelPlacement,
  onSelectTool,
  onSelectWeather,
  onSetSpeed,
  onToggleFollow,
  onToggleMute,
  onResume,
  onReincarnate,
  onCloseInspect,
  onRequestThought,
  onWhisper,
  isAdminUser = false,
  onOpenAdmin,
}) => {
  const [showChronicle, setShowChronicle] = useState(false);
  const [showMind, setShowMind] = useState(false);
  const [mobileStatusExpanded, setMobileStatusExpanded] = useState(false);
  const [thinkingCooldown, setThinkingCooldown] = useState(false);
  const [whisperDraft, setWhisperDraft] = useState('');
  const [whisperSent, setWhisperSent] = useState(false);

  const handleReflectNow = () => {
    if (!hud.survivor || thinkingCooldown) return;
    onRequestThought(hud.survivor.id);
    setThinkingCooldown(true);
    window.setTimeout(() => setThinkingCooldown(false), 8000);
  };

  const handleSendWhisper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hud.survivor || !hud.survivor.alive) return;
    const clean = whisperDraft.trim();
    if (clean.length < 2) return;
    onWhisper(hud.survivor.id, clean);
    setWhisperDraft('');
    setWhisperSent(true);
    window.setTimeout(() => setWhisperSent(false), 5000);
  };

  const seasonMeta = SEASON_STYLE[hud.season || 'spring'] ?? SEASON_STYLE.spring;

  const weatherLabel =
    hud.weather === 'clear'
      ? 'Clear'
      : hud.weather === 'rain'
        ? 'Rain'
        : hud.weather === 'icy'
          ? 'Icy'
          : hud.weather === 'snow'
            ? 'Snow'
            : 'Storm';

  const displayCondition =
    hud.weatherMode === 'live' && hud.conditionText ? hud.conditionText : weatherLabel;

  const s = hud.survivor;

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* ====================================================================
          TOP-LEFT STATUS STRIP (Compact 1-Line Collapsible Bar on Mobile,
          Full Card on Desktop — Zero Backdrop Filter over WebGL)
          ==================================================================== */}
      <div className="pointer-events-auto fixed top-2 left-2 right-2 sm:top-4 sm:left-4 sm:right-auto sm:w-auto sm:max-w-[min(460px,92vw)] rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/12 px-2.5 py-1.5 sm:px-4 sm:py-3 text-[#f3f1ea]">
        {/* Mobile Compact Header Row (< sm): Keeps ≥85% of phone screen clear for 3D valley */}
        <div className="flex sm:hidden items-center justify-between gap-1.5 min-h-[40px]">
          {!s ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
                <span className="text-xs font-semibold text-[#f5f2ea] truncate">Hearthvale</span>
                <span className="text-[11px] font-mono text-[#a8a599] shrink-0">
                  {hud.temperatureC}°C
                </span>
              </div>
              <button
                type="button"
                onClick={onTogglePlayerModal}
                className="min-h-[40px] px-3 rounded-lg bg-[#e5a94c] text-[#171510] font-semibold text-xs whitespace-nowrap cursor-pointer"
              >
                Found Tribe
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1 min-w-0 flex-1">
                {hud.survivorsSummary.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onCycleSurvivor(-1)}
                    aria-label="Previous resident"
                    className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#232a26] active:bg-[#313b35] text-[#d6d2c6] cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileStatusExpanded((v) => !v)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 min-h-[40px] px-1 text-left cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                    style={{ backgroundColor: s.tunicColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-xs font-semibold text-[#f7f4ec] truncate">
                      {s.isLeader && <Crown className="w-3 h-3 text-[#e5b869] shrink-0" />}
                      <span className="truncate">{s.name}</span>
                      <span className="text-[#6f6d65]" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-[#b9b6aa] shrink-0">
                        {hud.temperatureC}°C
                      </span>
                    </div>
                    <div className="text-[11px] text-[#b9b6aa] truncate leading-tight">
                      {s.actionLabel}
                    </div>
                  </div>
                </button>
                {hud.survivorsSummary.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onCycleSurvivor(1)}
                    aria-label="Next resident"
                    className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#232a26] active:bg-[#313b35] text-[#d6d2c6] cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMind((v) => !v)}
                  aria-label="Toggle mind and memories"
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    showMind
                      ? 'bg-[#e5a94c] text-[#151410]'
                      : 'bg-[#232a26] text-[#d6d2c6]'
                  }`}
                >
                  <Brain className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileStatusExpanded((v) => !v)}
                  aria-label={mobileStatusExpanded ? 'Collapse status details' : 'Expand status details'}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#232a26] text-[#d6d2c6] cursor-pointer"
                >
                  {mobileStatusExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Full Status Body: Always visible on desktop (sm:block), expandable on mobile */}
        <div
          className={`${
            mobileStatusExpanded ? 'block mt-2 pt-2 border-t border-[#f3f1ea]/10' : 'hidden'
          } sm:block sm:mt-0 sm:pt-0 sm:border-t-0`}
        >
          {/* Shared Survival Valley Header */}
          <div className="flex items-center justify-between gap-3 text-xs text-[#b9b6aa] mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
              <span className="truncate font-medium text-[#e7e3d8]">Hearthvale Valley</span>
              <span className="text-[#6f6d65]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onTogglePlayerModal}
                className="text-[11px] text-[#9ee0b1] hover:underline cursor-pointer whitespace-nowrap"
              >
                {hud.homeZones.length} {hud.homeZones.length === 1 ? 'tribe' : 'tribes'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#a8a599] shrink-0">
              <span className={seasonMeta.color}>{seasonMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.speed === 0 ? 'Paused' : '1:1'}</span>
              <span aria-hidden="true">·</span>
              <span>Day {hud.day}</span>
            </div>
          </div>

          {/* Local Clock, Temperature & Live Condition */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums text-xs text-[#b9b6aa] mb-1.5">
            <span className="text-[#f3f1ea] font-medium">{hud.timeString}</span>
            <span aria-hidden="true">·</span>
            <span>{hud.dayPhaseLabel}</span>
            <span aria-hidden="true">·</span>
            <span className={hud.temperatureC <= 0 ? 'text-[#7dd3fc] font-medium' : 'text-[#f3f1ea]'}>
              {hud.temperatureC}°C
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{displayCondition}</span>
          </div>

          {/* Resident switcher & meters OR pristine valley Found Tribe callout */}
          {!s ? (
            <div className="pt-1 space-y-2">
              <p className="text-xs text-[#c9c5b8] leading-snug">
                Pristine wilderness valley · 10 open clearings · {hud.settlement.wildlifeCount ?? 0} roaming wildlife.
              </p>
              <button
                type="button"
                onClick={onTogglePlayerModal}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-xs transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Pick Zone & Customize Your 5 Settlers</span>
              </button>
            </div>
          ) : (
            <>
              <div className="hidden sm:flex items-center justify-between gap-2 text-sm mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {hud.survivorsSummary.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onCycleSurvivor(-1)}
                      title="Previous resident ([)"
                      aria-label="Previous resident"
                      className="p-0.5 rounded bg-[#232a26] hover:bg-[#313b35] text-[#c8c4b8] hover:text-white cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                    style={{ backgroundColor: s.tunicColor }}
                  />
                  <span
                    className="font-semibold text-[#f7f4ec] whitespace-nowrap flex items-center gap-1"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {s.isLeader && (
                      <Crown className="w-3.5 h-3.5 text-[#e5b869] shrink-0" aria-label="Elected Leader" />
                    )}
                    <span>{s.name}</span>
                  </span>
                  {hud.survivorsSummary.length > 1 && (
                    <>
                      <span className="text-[11px] font-mono tabular-nums text-[#9c998d] shrink-0">
                        {Math.max(
                          1,
                          hud.survivorsSummary.findIndex((item) => item.id === hud.selectedSurvivorId) + 1
                        )}
                        /{hud.survivorsSummary.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCycleSurvivor(1)}
                        title="Next resident (])"
                        aria-label="Next resident"
                        className="p-0.5 rounded bg-[#232a26] hover:bg-[#313b35] text-[#c8c4b8] hover:text-white cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <span className="text-xs text-[#9c998d]" aria-hidden="true">·</span>
                  <span className="text-xs text-[#e5b869] whitespace-nowrap">
                    {s.lifeStage === 'child'
                      ? 'Child'
                      : s.isLeader
                        ? 'Elected Leader'
                        : JOB_LABELS[s.job ?? 'unassigned']}
                  </span>
                  <span className="text-xs text-[#9c998d]" aria-hidden="true">·</span>
                  <span className="text-xs text-[#d6d2c6] truncate">{s.actionLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMind((v) => !v)}
                  title="View Personality, Goals & Memory Journal"
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    showMind
                      ? 'bg-[#e5a94c] text-[#151410]'
                      : 'bg-[#232a26] hover:bg-[#313b35] text-[#d6d2c6]'
                  }`}
                >
                  <Brain className="w-3 h-3 shrink-0" />
                  <span>Mind</span>
                </button>
              </div>

              {/* Traits & Crafted Gear (Unboxed, clean ·-separated text) */}
              {(s.traits?.length > 0 || s.toolTier > 0 || s.hasSpear || s.hasFurCloak || s.hasMobilityAid || s.isStreaking) && (
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] mb-1">
                  {(s.traits ?? []).map((t, idx) => {
                    const info = TRAIT_CATALOG[t];
                    const cls =
                      info?.category === 'challenge'
                        ? 'text-[#f0a39c]'
                        : info?.category === 'skill'
                          ? 'text-[#9ee0b1]'
                          : 'text-[#ebd083]';
                    return (
                      <React.Fragment key={t}>
                        {idx > 0 && <span className="text-[#6f6d65]" aria-hidden="true">·</span>}
                        <span className={cls} title={info?.summary}>
                          {info?.name || t}
                        </span>
                      </React.Fragment>
                    );
                  })}
                  {(s.toolTier > 0 || s.hasSpear || s.hasFurCloak || s.hasMobilityAid) && (
                    <>
                      <span className="text-[#6f6d65]" aria-hidden="true">·</span>
                      <span className="text-[#b5c9d8]">
                        {[
                          s.toolTier >= 2 ? 'Iron Tools' : s.toolTier === 1 ? 'Stone Tools' : null,
                          s.hasSpear ? 'Spear' : null,
                          s.hasFurCloak ? 'Fur Cloak' : null,
                          s.hasMobilityAid ? 'Mobility Aid' : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </>
                  )}
                  {s.isStreaking && (
                    <>
                      <span className="text-[#6f6d65]" aria-hidden="true">·</span>
                      <span className="text-[#f5b971] font-medium">Streaking</span>
                    </>
                  )}
                </div>
              )}

              {/* Family / Partner / Faction / Rivals / Leader / Player-Owner subtle metadata row */}
              {(s.parentNames || s.factionName || s.partnerName || s.rivalsCount > 0 || s.ownerName || (hud.leaderName && !s.isLeader)) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#b9b6aa] mb-1">
                  {s.parentNames && (
                    <span className="text-[#ebd083]">
                      Parents: {s.parentNames[0]} &amp; {s.parentNames[1]}
                    </span>
                  )}
                  {s.factionName && (
                    <span className="text-[#f5b971] truncate">Camp: {s.factionName}</span>
                  )}
                  {s.partnerName && (
                    <span className="flex items-center gap-1 text-[#efb3c8]">
                      <Heart className="w-3 h-3 shrink-0" />
                      <span>Partner: {s.partnerName}</span>
                    </span>
                  )}
                  {s.rivalsCount > 0 && (
                    <span className="flex items-center gap-1 text-[#ef857d]">
                      <Swords className="w-3 h-3 shrink-0" />
                      <span>
                        {s.rivalsCount} {s.rivalsCount === 1 ? 'Rival' : 'Rivals'}
                      </span>
                    </span>
                  )}
                  {hud.leaderName && !s.isLeader && (
                    <span className="flex items-center gap-1 text-[#e5b869]">
                      <Crown className="w-3 h-3 shrink-0" />
                      <span>Leader: {hud.leaderName}</span>
                    </span>
                  )}
                  {s.ownerName && (
                    <span className="flex items-center gap-1 text-[#9ee0b1] truncate">
                      <Shield className="w-3 h-3 shrink-0" />
                      <span className="truncate">Tribe: {s.ownerName}</span>
                    </span>
                  )}
                </div>
              )}

              {/* Live Speech or Autonomous Thought line */}
              <p className="text-xs leading-snug line-clamp-2 sm:line-clamp-1 mb-1">
                {s.speechText ? (
                  <span className="text-[#f4e2b8]">“{s.speechText}”</span>
                ) : (
                  <span className="text-[#a9a69a]">“{s.thought}”</span>
                )}
              </p>

              {/* Personal Goal & Current Focus */}
              {s.personalGoal && (
                <p className="text-[11px] text-[#9eb8a6] leading-snug line-clamp-1 mb-2">
                  {s.aiFocus ? `${FOCUS_LABELS[s.aiFocus]} · ` : ''}
                  Goal: {s.personalGoal}
                </p>
              )}

              {/* Active Real-Time Construction Progress (Shown only when building) */}
              {hud.activeBuildStatus && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#ebd083] font-mono tabular-nums mb-2 truncate">
                  <Hammer className="w-3 h-3 shrink-0" />
                  <span className="truncate">{hud.activeBuildStatus}</span>
                </div>
              )}

              {/* Compact Vital Meters: 3-column on phones, 6-column on desktop */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-2">
                {(
                  [
                    { key: 'health', label: 'Health', val: s.needs.health },
                    { key: 'hunger', label: 'Food', val: s.needs.hunger },
                    { key: 'warmth', label: 'Warmth', val: s.needs.warmth },
                    { key: 'energy', label: 'Energy', val: s.needs.energy },
                    { key: 'mood', label: 'Mood', val: s.needs.mood },
                    { key: 'social', label: 'Social', val: s.needs.social },
                  ] as const
                ).map((m) => (
                  <div key={m.key} className="min-w-0">
                    <div className="flex items-center justify-between text-[10px] mb-1">
                      <span className="text-[#b3b0a4] truncate">{m.label}</span>
                      <span className="font-mono tabular-nums text-[#e6e2d6]">
                        {Math.round(m.val)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#2a302c] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-transform duration-150 origin-left ${meterColor(
                          m.val,
                          m.key
                        )}`}
                        style={{ transform: `scaleX(${Math.max(0.02, m.val / 100)})` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Unboxed carried inventory & valley counts */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#a8a599] font-mono tabular-nums pt-1 border-t border-[#f3f1ea]/8">
                <span>
                  Wood {s.inventory.wood} · Stone {s.inventory.stone} · Ore {s.inventory.ore ?? 0} · Food{' '}
                  {s.inventory.food} · Hide {s.inventory.hide ?? 0}
                </span>
                <span>
                  Built {hud.settlement.completedStructures} · Wild {hud.settlement.wildlifeCount ?? 0}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ====================================================================
          TOP-CENTER PLACEMENT MODE / PROTECTED HOME ZONE NOTICE
          ==================================================================== */}
      {hud.placementMode !== 'none' && (
        <div className="pointer-events-auto fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-xl bg-[#131f19]/95 border border-[#56b870]/45 px-4 py-2 text-xs text-[#e8f5ec]">
          <MapPin className="w-3.5 h-3.5 text-[#7fd49c] shrink-0" />
          <span>
            {hud.placementMode === 'spawn_agent'
              ? 'Click an open spot on the valley map to drop your 5 settlers & protected Home Zone'
              : 'Click an open spot on the valley map to place your protected Home Zone'}
          </span>
          <button
            type="button"
            onClick={onCancelPlacement}
            className="px-2 py-0.5 rounded-md bg-[#25332b] hover:bg-[#31443a] text-[#f3f1ea] font-medium cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      )}

      {hud.placementMode === 'none' && hud.zoneNotice && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-xl bg-[#241b13]/95 border border-[#e5a94c]/45 px-3.5 py-2 text-xs text-[#f6d9a6]">
          <ShieldAlert className="w-3.5 h-3.5 text-[#e5a94c] shrink-0" />
          <span>{hud.zoneNotice}</span>
        </div>
      )}

      {hud.placementMode === 'none' && !hud.zoneNotice && hud.activeWorldEvent && (
        <div className="pointer-events-none hidden sm:flex fixed top-4 left-1/2 -translate-x-1/2 z-20 items-center gap-2 rounded-xl bg-[#161b18]/94 border border-[#e5a94c]/35 px-3.5 py-1.5 text-xs text-[#f4e2b8]">
          <Sparkles className="w-3.5 h-3.5 text-[#e5a94c] shrink-0" />
          <span className="font-medium">{hud.activeWorldEvent.title}</span>
          <span className="text-[#a9a69a] hidden md:inline">
            · {hud.activeWorldEvent.description}
          </span>
        </div>
      )}

      {/* ====================================================================
          TOP-RIGHT COLLAPSIBLE VALLEY MAP RADAR (Compact, Zero Blur)
          ==================================================================== */}
      {showMinimap && hud.mapData && (
        <RealMapMinimap
          mapData={hud.mapData}
          onClose={onToggleMinimap}
          onSelectSurvivor={onSelectSurvivor}
          onFocusPosition={onFocusPosition}
        />
      )}

      {/* ====================================================================
          OPTIONAL COMPACT CLIMATE / MIND / INSPECT / CHRONICLE DRAWER
          ==================================================================== */}
      {(showClimate || hud.inspected || showChronicle || (showMind && s)) && !dockHidden && (
        <div className="pointer-events-auto fixed bottom-[82px] sm:bottom-[92px] left-1/2 -translate-x-1/2 w-[min(880px,96vw)] max-h-[54vh] sm:max-h-none overflow-y-auto sm:overflow-visible flex flex-col gap-2 items-center">
          {showMind && s && (
            <div className="w-full rounded-xl bg-[#131715]/95 border border-[#f3f1ea]/16 px-4 py-3 text-xs text-[#e7e3d8]">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#f3f1ea]/10">
                <div className="flex items-center gap-2 min-w-0">
                  <Brain className="w-4 h-4 text-[#e5b869] shrink-0" />
                  <span
                    className="font-semibold text-sm text-[#f7f4ec] truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {s.name}
                    {s.nickname ? ` “${s.nickname}”` : ''} — Mind & Memories
                  </span>
                  {s.aiFocus && (
                    <span className="text-[11px] text-[#9ee0b1] font-mono shrink-0">
                      Focus: {FOCUS_LABELS[s.aiFocus]}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hud.brainStatus?.enabled && s.alive && (
                    <button
                      type="button"
                      disabled={thinkingCooldown}
                      onClick={handleReflectNow}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        thinkingCooldown
                          ? 'bg-[#252c28] text-[#8d8a80] cursor-not-allowed'
                          : 'bg-[#e5a94c] hover:bg-[#eeb863] text-[#151410] cursor-pointer'
                      }`}
                    >
                      {thinkingCooldown ? 'Reflecting…' : 'Reflect Now'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMind(false)}
                    aria-label="Close mind panel"
                    className="p-1 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {hud.brainStatus && (!hud.brainStatus.enabled || hud.brainStatus.lastError) && (
                <div className="mb-2.5 px-2.5 py-1.5 rounded-lg bg-[#241d15] border border-[#e5a94c]/30 text-[11px] text-[#e7c58a]">
                  {!hud.brainStatus.enabled
                    ? 'Deep mind reflections are inactive on this server — settlers are running on survival instincts.'
                    : hud.brainStatus.lastError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Personality, Goal & Opinions of Others */}
                <div className="space-y-2.5">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9c998d] mb-0.5">
                      Personality
                    </div>
                    <p className="text-[#e7e3d8] leading-snug">{s.personalitySummary}</p>
                    {(s.childhood || s.adulthood) && (
                      <p className="text-[11px] text-[#9c998d] mt-0.5">
                        Background: {[s.childhood, s.adulthood].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9c998d] mb-0.5">
                      Personal Goal
                    </div>
                    <p className="text-[#9ee0b1] leading-snug">{s.personalGoal}</p>
                  </div>

                  {/* Whisper a Thought — Anonymous Gut-Feeling Suggestion */}
                  {s.alive && (
                    <form onSubmit={handleSendWhisper} className="space-y-1.5 pt-1 border-t border-[#f3f1ea]/10">
                      <label
                        htmlFor="whisper-input"
                        className="block text-[10px] uppercase tracking-wider text-[#e5b869]"
                      >
                        Whisper a Gut Feeling to {s.name}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="whisper-input"
                          type="text"
                          maxLength={140}
                          value={whisperDraft}
                          onChange={(e) => setWhisperDraft(e.target.value)}
                          placeholder={`e.g. "Check the east cliff overlook" or "Bring Rowan a gift"`}
                          className="flex-1 min-h-[34px] rounded-lg bg-[#0e1210] border border-[#f3f1ea]/15 px-2.5 text-xs text-[#f7f4ec] placeholder:text-[#78756b] focus:outline-none focus:border-[#e5a94c]"
                        />
                        <button
                          type="submit"
                          disabled={whisperDraft.trim().length < 2}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            whisperDraft.trim().length >= 2
                              ? 'bg-[#e5a94c] hover:bg-[#eeb863] text-[#151410] cursor-pointer'
                              : 'bg-[#232a26] text-[#7a776e] cursor-not-allowed'
                          }`}
                        >
                          Whisper
                        </button>
                      </div>
                      {(whisperSent || s.pendingWhisper) && (
                        <p className="text-[11px] text-[#9ee0b1]">
                          {s.pendingWhisper
                            ? `Whisper lingering in mind: “${s.pendingWhisper}”`
                            : 'Gut feeling whispered — waiting for their next thought.'}
                        </p>
                      )}
                    </form>
                  )}

                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9c998d] mb-1">
                      Opinions of Neighbors
                    </div>
                    {s.opinions.length === 0 ? (
                      <p className="text-[#8e8b80] italic">
                        Has not formed strong opinions of anyone yet.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {s.opinions.map((op) => (
                          <div key={op.id} className="leading-snug">
                            <span className="font-medium text-[#f3f1ea]">{op.name}</span>{' '}
                            <span
                              className={`font-mono tabular-nums text-[11px] ${
                                op.score >= 25
                                  ? 'text-[#7fd49c]'
                                  : op.score <= -20
                                    ? 'text-[#ef857d]'
                                    : 'text-[#b5b2a6]'
                              }`}
                            >
                              ({op.score >= 0 ? `+${op.score}` : op.score})
                            </span>
                            <span className="text-[#c4c0b4]"> — “{op.note}”</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Memory Journal */}
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#9c998d] mb-1">
                    Memory Journal ({s.memories.length})
                  </div>
                  {s.memories.length === 0 ? (
                    <p className="text-[#8e8b80] italic">
                      Fresh arrival — memories of talks and milestones will appear here as life unfolds.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {s.memories.map((m, idx) => (
                        <div key={`${m.day}-${m.timeStr}-${idx}`} className="flex gap-2 leading-snug">
                          <span className="font-mono tabular-nums text-[11px] text-[#8e8b80] shrink-0">
                            D{m.day} {m.timeStr}
                          </span>
                          <span
                            className={
                              m.sentiment === 'positive'
                                ? 'text-[#9ee0b1]'
                                : m.sentiment === 'negative'
                                  ? 'text-[#f0a39c]'
                                  : 'text-[#dad6cb]'
                            }
                          >
                            {m.summary}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {(hud.inspected || showChronicle) && (
            <div className="w-full flex flex-col sm:flex-row gap-2.5 justify-center">
              {hud.inspected && (
                <div className="flex-1 rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 px-4 py-3 text-xs">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div>
                      <div className="font-semibold text-[#f5f2ea] text-sm">{hud.inspected.title}</div>
                      <div className="text-[#c8c4b8]">{hud.inspected.subtitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={onCloseInspect}
                      aria-label="Close inspection"
                      className="p-1 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-0.5 text-[#b5b2a6] font-mono tabular-nums mt-1.5">
                    {hud.inspected.details.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>
              )}

              {showChronicle && (
                <div className="flex-1 rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 px-4 py-3 text-xs max-h-40 overflow-y-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-[#f5f2ea]">Valley Chronicle</span>
                    <button
                      type="button"
                      onClick={() => setShowChronicle(false)}
                      aria-label="Close chronicle"
                      className="p-1 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {hud.chronicle.slice(0, 12).map((entry) => (
                      <div key={entry.id} className="flex gap-2 leading-snug">
                        <span className="font-mono tabular-nums text-[#8e8b80] shrink-0">
                          D{entry.day} {entry.timeStr}
                        </span>
                        <span
                          className={
                            entry.tone === 'blessing'
                              ? 'text-[#7fd49c]'
                              : entry.tone === 'disaster' || entry.tone === 'danger'
                                ? 'text-[#ef857d]'
                                : entry.tone === 'milestone'
                                  ? 'text-[#ebd083]'
                                  : 'text-[#d4d0c5]'
                          }
                        >
                          {entry.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {showClimate && (
            <GlobalClimateMonitor
              forecast={hud.climateForecast}
              advisory={hud.climateAdvisory}
              locationName={hud.locationName}
              realTimeSynced={hud.weatherMode === 'live'}
              onClose={onToggleClimate}
            />
          )}
        </div>
      )}

      {/* ====================================================================
          UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK
          (Single Slim Scrollable Bar on Mobile with ≥44px Touch Targets)
          ==================================================================== */}
      <div
        className={`pointer-events-none fixed bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 w-[min(1080px,96vw)] flex flex-col items-center transition-transform duration-200 ease-out ${
          dockHidden ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#131715]/92 border border-b-0 border-[#f3f1ea]/14 text-[11px] font-medium text-[#cbc7bb] hover:text-white cursor-pointer whitespace-nowrap"
        >
          {dockHidden ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide</span>
            </>
          )}
        </button>

        {/* Main Horizontal Dock Surface: single scrollable strip on phones, full bar on desktop */}
        <div className="pointer-events-auto w-full rounded-xl bg-[#131715]/94 border border-[#f3f1ea]/14 px-2 py-1.5 sm:px-3 sm:py-2 flex flex-nowrap overflow-x-auto lg:overflow-visible items-center justify-start lg:justify-between gap-1.5 sm:gap-2">
          {/* Zone 1: God Powers */}
          <div className="flex items-center gap-1 shrink-0">
            {TOOL_ITEMS.map((tool) => {
              const Icon = tool.icon;
              const active = hud.activeTool === tool.id;
              const activeCls =
                tool.tone === 'wrath'
                  ? 'bg-[#b93838] text-white'
                  : tool.tone === 'bless'
                    ? 'bg-[#2f7d55] text-white'
                    : 'bg-[#e5a94c] text-[#151410]';
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  title={`${tool.label} (${tool.keyNum})`}
                  aria-label={tool.label}
                  className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? activeCls
                      : 'text-[#d4d0c5] hover:bg-[#f3f1ea]/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className={active ? 'inline' : 'hidden sm:inline'}>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div className="w-px h-6 bg-[#f3f1ea]/12 shrink-0" />

          {/* Zone 2: Weather Controls */}
          <div className="flex items-center gap-0.5 shrink-0">
            {WEATHER_ITEMS.map((w) => {
              const Icon = w.icon;
              const active = hud.weatherMode === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWeather(w.id)}
                  title={`Weather: ${w.label}`}
                  aria-label={`Weather: ${w.label}`}
                  className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#364d5c] text-[#f3f7fa]'
                      : 'text-[#b5b2a6] hover:bg-[#f3f1ea]/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">{w.label}</span>
                </button>
              );
            })}
          </div>

          <div className="w-px h-6 bg-[#f3f1ea]/12 shrink-0" />

          {/* Zone 3: Real-Time Speed, Tribes, Follow, Map, Climate, Chronicle & Sound */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSetSpeed(hud.speed === 0 ? 1 : 0)}
              aria-label={hud.speed === 0 ? 'Resume real-time simulation' : 'Pause simulation'}
              title="Pause / Resume Live 1:1 (Space)"
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                hud.speed === 0
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#d4d0c5] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              {hud.speed === 0 ? <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
              <span className="hidden sm:inline font-mono tabular-nums">{hud.speed === 0 ? 'Paused' : '1:1'}</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlayerModal}
              title={
                authUser
                  ? `Tribes & Valley Zones (${authUser.displayName}) (P)`
                  : 'Sign in with Google to found your 5-settler tribe & zone (P)'
              }
              aria-label="Tribes and Valley Zones"
              className={`min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showPlayerModal
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : authUser
                    ? 'bg-[#25382e] text-[#9ee0b1] hover:bg-[#2f473b]'
                    : 'bg-[#232a26] text-[#f3f1ea] hover:bg-[#2f3833]'
              }`}
            >
              <Users className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{authUser ? 'Tribes' : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFollow}
              title={
                !hud.followSurvivor
                  ? 'Follow Settler — Orbit Cam (F)'
                  : hud.followCamMode === 'shoulder'
                    ? 'Shoulder Follow-Cam Active — Click to stop (F)'
                    : 'Orbit Follow-Cam Active — Click for Shoulder Cam (F)'
              }
              aria-label="Follow survivor camera"
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                hud.followSurvivor
                  ? hud.followCamMode === 'shoulder'
                    ? 'bg-[#2f7d55] text-white'
                    : 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <Crosshair className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              {hud.followSurvivor && (
                <span className="hidden sm:inline">
                  {hud.followCamMode === 'shoulder' ? 'Shoulder' : 'Follow'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMinimap}
              title="Hearthvale Valley Map (G)"
              aria-label="Toggle Hearthvale Valley Map"
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                showMinimap && hud.mapData
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <MapIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleClimate}
              title="Global Climate Monitor (C)"
              aria-label="Toggle Global Climate Monitor"
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                showClimate
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowChronicle((v) => !v)}
              title="Valley Chronicle"
              aria-label="Toggle chronicle"
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                showChronicle
                  ? 'bg-[#f3f1ea]/18 text-white'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <BookOpen className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
            </button>

            {isAdminUser && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title="Admin Console"
                aria-label="Open admin console"
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg text-[#e5a94c] hover:bg-[#e5a94c]/15 transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ====================================================================
          PAUSE / SURVIVOR FALLEN MODAL
          ==================================================================== */}
      {(hud.phase === 'paused' || hud.phase === 'fallen') && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0c0f0e]/72 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#161b18] border border-[#f3f1ea]/14 p-6 text-[#f3f1ea]">
            <div className="text-xs text-[#b5b2a6] mb-1">
              {hud.phase === 'fallen' && s
                ? `Generation ${s.generation} · Day ${hud.day}`
                : `Day ${hud.day} · ${hud.timeString}`}
            </div>
            <h2
              className="text-2xl font-semibold text-[#f7f4ec] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.phase === 'fallen' && s ? `${s.name} Has Perished` : 'World Paused'}
            </h2>
            <p className="text-sm text-[#c6c2b6] leading-relaxed mb-5">
              {hud.phase === 'fallen' && s
                ? `Succumbed to ${s.causeOfDeath || 'the elements'} after ${s.ageDays.toFixed(
                    1
                  )} days in Hearthvale. Their settlement remains standing for the next tribe.`
                : 'Time stands still over the valley. Resume whenever you are ready.'}
            </p>

            {/* Survival Ledger */}
            {s && (
              <div className="grid grid-cols-2 gap-3 py-3 border-y border-[#f3f1ea]/10 mb-6 text-xs">
                <div>
                  <div className="text-[#9e9b90]">Era Reached</div>
                  <div className="font-medium text-[#e5b869] mt-0.5">{s.stageName}</div>
                </div>
                <div>
                  <div className="text-[#9e9b90]">Structures Built</div>
                  <div className="font-mono tabular-nums text-[#f3f1ea] mt-0.5">
                    {s.structuresBuilt}
                  </div>
                </div>
                <div>
                  <div className="text-[#9e9b90]">Blessings Received</div>
                  <div className="font-mono tabular-nums text-[#7fd49c] mt-0.5">
                    {s.blessingsReceived}
                  </div>
                </div>
                <div>
                  <div className="text-[#9e9b90]">Disasters Endured</div>
                  <div className="font-mono tabular-nums text-[#ef857d] mt-0.5">
                    {s.disastersEndured}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              {hud.phase === 'fallen' ? (
                <button
                  type="button"
                  onClick={onReincarnate}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Send New Survivor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onResume}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Resume World
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
