import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Crosshair,
  Eye,
  Flame,
  Hammer,
  Heart,
  LocateFixed,
  Lock,
  Map as MapIcon,
  MapPin,
  Mountain,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Trees,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { AuthUserInfo, GodTool, HudSnapshot, WeatherMode } from '../game/types';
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
  onCancelPlacement: () => void;
  onSelectTool: (tool: GodTool) => void;
  onSelectWeather: (mode: WeatherMode) => void;
  onSetSpeed: (speed: number) => void;
  onToggleFollow: () => void;
  onToggleMute: () => void;
  onResume: () => void;
  onReincarnate: () => void;
  onResetWorld: () => void;
  onCloseInspect: () => void;
  onRefreshLocation: () => Promise<{ ok: boolean; message: string } | undefined>;
  onSearchLocation: (city: string) => Promise<{ ok: boolean; message: string } | undefined>;
  onToggleLocationLock: (locked: boolean) => void;
}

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

const SPEED_ITEMS: { value: number; label: string; title: string }[] = [
  { value: 1, label: 'Live', title: 'Live 1:1 Real-Time (synced to your local clock)' },
  { value: 60, label: '60x', title: '60x Fast-Forward (1 min = 1 hour)' },
  { value: 600, label: '600x', title: '600x Time-Lapse (1 sec = 10 min)' },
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
  onCancelPlacement,
  onSelectTool,
  onSelectWeather,
  onSetSpeed,
  onToggleFollow,
  onToggleMute,
  onResume,
  onReincarnate,
  onResetWorld,
  onCloseInspect,
  onRefreshLocation,
  onSearchLocation,
  onToggleLocationLock,
}) => {
  const [showChronicle, setShowChronicle] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<string | null>(null);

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

  const handleCitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cityQuery.trim();
    if (!trimmed || locationBusy) return;
    setLocationBusy(true);
    setLocationFeedback(null);
    try {
      const res = await onSearchLocation(trimmed);
      if (res?.ok) {
        setCityQuery('');
        setShowLocationPicker(false);
      } else {
        setLocationFeedback(res?.message || 'Location not found');
      }
    } finally {
      setLocationBusy(false);
    }
  };

  const handleGpsRefresh = async () => {
    if (locationBusy) return;
    setLocationBusy(true);
    setLocationFeedback(null);
    try {
      const res = await onRefreshLocation();
      if (res?.ok) {
        setShowLocationPicker(false);
      } else {
        setLocationFeedback(res?.message || 'Location access unavailable — type your city.');
      }
    } finally {
      setLocationBusy(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* ====================================================================
          TOP-LEFT MINIMAL STATUS STRIP (Unobtrusive, No Backdrop Filter)
          ==================================================================== */}
      <div className="pointer-events-auto fixed top-4 left-4 max-w-[min(460px,92vw)] rounded-xl bg-[#131715]/88 border border-[#f3f1ea]/12 px-4 py-3 text-[#f3f1ea]">
        {/* Location, Local Time & Live Weather Metadata */}
        <div className="flex items-center justify-between gap-3 text-xs text-[#b9b6aa] mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setShowLocationPicker((v) => !v);
                setLocationFeedback(null);
              }}
              title={
                hud.locationLocked
                  ? 'Home location locked (click to unlock or view)'
                  : 'Click to change city, use GPS, or lock as Home'
              }
              className="flex items-center gap-1.5 text-left text-[#d8d4c8] hover:text-white transition-colors cursor-pointer min-w-0"
            >
              <MapPin className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
              <span className="truncate font-medium">{hud.locationName}</span>
              {hud.locationLocked && (
                <Lock className="w-3 h-3 text-[#e5b869] shrink-0" aria-label="Home location locked" />
              )}
              <ChevronDown
                className={`w-3 h-3 text-[#9c998d] shrink-0 transition-transform ${
                  showLocationPicker ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#a8a599] shrink-0">
            <span>{hud.realTimeSynced ? 'Live 1:1' : `${hud.speed}x`}</span>
            <span aria-hidden="true">·</span>
            <span>Day {hud.day}</span>
          </div>
        </div>

        {/* Inline Location Picker & Home Lock (Expandable on demand) */}
        {showLocationPicker && (
          <div className="mb-2 pt-2 border-t border-[#f3f1ea]/10 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#b5b2a6]">
                {hud.locationLocked
                  ? 'Pinned as Home — stays here from any device.'
                  : 'Pin current city so remote logins stay at Home.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onToggleLocationLock(!hud.locationLocked);
                  setLocationFeedback(null);
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.locationLocked
                    ? 'bg-[#e5a94c] text-[#171510] hover:bg-[#eeb863]'
                    : 'bg-[#232a26] text-[#d8d4c8] hover:bg-[#2d3631]'
                }`}
              >
                {hud.locationLocked ? (
                  <>
                    <Unlock className="w-3 h-3" />
                    <span>Unlock Home</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>Lock Home</span>
                  </>
                )}
              </button>
            </div>

            {!hud.locationLocked && (
              <form onSubmit={handleCitySubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Address, postcode, or city (sculpts real map)"
                  className="flex-1 min-w-0 rounded-lg bg-[#1c221f] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] placeholder:text-[#7f7d73] focus:outline-none focus:border-[#e5b869]"
                />
                <button
                  type="submit"
                  disabled={locationBusy}
                  className="px-2.5 py-1.5 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] disabled:opacity-50 text-[#171510] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {locationBusy ? '...' : 'Set'}
                </button>
                <button
                  type="button"
                  disabled={locationBusy}
                  onClick={handleGpsRefresh}
                  title="Use my current GPS location"
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#232a26] hover:bg-[#2d3631] disabled:opacity-50 text-[#d8d4c8] text-xs cursor-pointer whitespace-nowrap"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>GPS</span>
                </button>
              </form>
            )}
            {locationFeedback && (
              <div className="text-[11px] text-[#ef857d]">{locationFeedback}</div>
            )}
          </div>
        )}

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

        {/* Resident switcher, identity, stage & autonomous task */}
        <div className="flex items-center justify-between gap-2 text-sm mb-1">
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
              className="font-semibold text-[#f7f4ec] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {s.name}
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
            <span className="text-xs text-[#e5b869] whitespace-nowrap">{s.stageName}</span>
            <span className="text-xs text-[#9c998d]" aria-hidden="true">·</span>
            <span className="text-xs text-[#d6d2c6] truncate">{s.actionLabel}</span>
          </div>
        </div>

        {/* Partner / Player-Owner subtle metadata row */}
        {(s.partnerName || s.ownerName) && (
          <div className="flex items-center gap-3 text-[11px] text-[#b9b6aa] mb-1">
            {s.partnerName && (
              <span className="flex items-center gap-1 text-[#efb3c8]">
                <Heart className="w-3 h-3 shrink-0" />
                <span>Partner: {s.partnerName}</span>
              </span>
            )}
            {s.ownerName && (
              <span className="flex items-center gap-1 text-[#9ee0b1] truncate">
                <Shield className="w-3 h-3 shrink-0" />
                <span className="truncate">Added by {s.ownerName}</span>
              </span>
            )}
          </div>
        )}

        {/* Autonomous thought line */}
        <p className="text-xs text-[#a9a69a] leading-snug line-clamp-1 mb-2">
          “{s.thought}”
        </p>

        {/* Active Real-Time Construction Progress (Shown only when building) */}
        {hud.activeBuildStatus && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#ebd083] font-mono tabular-nums mb-2 truncate">
            <Hammer className="w-3 h-3 shrink-0" />
            <span className="truncate">{hud.activeBuildStatus}</span>
          </div>
        )}

        {/* Compact Vital Meters with explicit labels & tabular numbers */}
        <div className="grid grid-cols-6 gap-1.5 mb-2">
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

        {/* Unboxed carried inventory & settlement count */}
        <div className="flex items-center justify-between text-[11px] text-[#a8a599] font-mono tabular-nums pt-1 border-t border-[#f3f1ea]/8">
          <span>
            Wood {s.inventory.wood} · Stone {s.inventory.stone} · Food {s.inventory.food}
          </span>
          <span>Buildings {hud.settlement.completedStructures}</span>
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
              ? 'Click an open spot on the valley map to place your AI resident & Home Zone'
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

      {/* ====================================================================
          TOP-RIGHT COLLAPSIBLE REAL-WORLD MAP RADAR (Compact, Zero Blur)
          ==================================================================== */}
      {showMinimap && hud.mapData && (
        <RealMapMinimap
          mapData={hud.mapData}
          onClose={onToggleMinimap}
          onSelectSurvivor={onSelectSurvivor}
        />
      )}

      {/* ====================================================================
          OPTIONAL COMPACT CLIMATE / INSPECT / CHRONICLE DRAWER (Above dock)
          ==================================================================== */}
      {(showClimate || hud.inspected || showChronicle) && !dockHidden && (
        <div className="pointer-events-auto fixed bottom-[92px] left-1/2 -translate-x-1/2 w-[min(860px,94vw)] flex flex-col gap-2 items-center">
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
          ==================================================================== */}
      <div
        className={`pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(1080px,96vw)] flex flex-col items-center transition-transform duration-200 ease-out ${
          dockHidden ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#131715]/90 border border-b-0 border-[#f3f1ea]/14 text-[11px] font-medium text-[#cbc7bb] hover:text-white cursor-pointer whitespace-nowrap"
        >
          {dockHidden ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Horizontal Dock Surface */}
        <div className="pointer-events-auto w-full rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 px-3 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* Zone 1: God Powers */}
          <div className="flex items-center gap-1 overflow-x-auto">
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
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? activeCls
                      : 'text-[#d4d0c5] hover:bg-[#f3f1ea]/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block w-px h-6 bg-[#f3f1ea]/12 shrink-0" />

          {/* Zone 2: Weather Controls */}
          <div className="flex items-center gap-0.5 overflow-x-auto">
            {WEATHER_ITEMS.map((w) => {
              const Icon = w.icon;
              const active = hud.weatherMode === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWeather(w.id)}
                  title={`Weather: ${w.label}`}
                  className={`flex items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#364d5c] text-[#f3f7fa]'
                      : 'text-[#b5b2a6] hover:bg-[#f3f1ea]/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">{w.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block w-px h-6 bg-[#f3f1ea]/12 shrink-0" />

          {/* Zone 3: Real-Time Speed, Follow, Climate, Chronicle & Sound */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSetSpeed(hud.speed === 0 ? 1 : 0)}
              aria-label={hud.speed === 0 ? 'Play simulation' : 'Pause simulation'}
              title="Pause / Resume (Space)"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                hud.speed === 0
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#d4d0c5] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              {hud.speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>

            {SPEED_ITEMS.map((spd) => (
              <button
                key={spd.value}
                type="button"
                onClick={() => onSetSpeed(spd.value)}
                title={spd.title}
                className={`px-2 py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  hud.speed === spd.value
                    ? 'bg-[#f3f1ea]/18 text-white font-semibold'
                    : 'text-[#a9a69a] hover:bg-[#f3f1ea]/10 hover:text-white'
                }`}
              >
                {spd.label}
              </button>
            ))}

            <button
              type="button"
              onClick={onTogglePlayerModal}
              title={
                authUser
                  ? `Players & Home Zones (${authUser.displayName}) (P)`
                  : 'Sign in with Google to add your AI & Home Zone (P)'
              }
              aria-label="Players and Home Zones"
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showPlayerModal
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : authUser
                    ? 'bg-[#25382e] text-[#9ee0b1] hover:bg-[#2f473b]'
                    : 'bg-[#232a26] text-[#f3f1ea] hover:bg-[#2f3833]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>{authUser ? 'Zones' : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFollow}
              title="Follow Survivor (F)"
              aria-label="Follow survivor"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                hud.followSurvivor
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleMinimap}
              title="Real-World Map Radar (G)"
              aria-label="Toggle Real-World Map Radar"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                showMinimap && hud.mapData
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleClimate}
              title="Global Climate Monitor (C)"
              aria-label="Toggle Global Climate Monitor"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                showClimate
                  ? 'bg-[#e5a94c] text-[#151410]'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowChronicle((v) => !v)}
              title="Valley Chronicle"
              aria-label="Toggle chronicle"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                showChronicle
                  ? 'bg-[#f3f1ea]/18 text-white'
                  : 'text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg text-[#c9c5b8] hover:bg-[#f3f1ea]/10 hover:text-white transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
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
              {hud.phase === 'fallen'
                ? `Generation ${s.generation} · Day ${hud.day}`
                : `Day ${hud.day} · ${hud.timeString}`}
            </div>
            <h2
              className="text-2xl font-semibold text-[#f7f4ec] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.phase === 'fallen' ? `${s.name} Has Perished` : 'World Paused'}
            </h2>
            <p className="text-sm text-[#c6c2b6] leading-relaxed mb-5">
              {hud.phase === 'fallen'
                ? `Succumbed to ${s.causeOfDeath || 'the elements'} after ${s.ageDays.toFixed(
                    1
                  )} days in Hearthvale. Their settlement remains standing for the next soul.`
                : 'Time stands still over the valley. Resume watching or reset Hearthvale.'}
            </p>

            {/* Survival Ledger */}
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

            <div className="flex items-center gap-3">
              {hud.phase === 'fallen' ? (
                <button
                  type="button"
                  onClick={onReincarnate}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Send New Survivor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onResume}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Resume World
                </button>
              )}

              <button
                type="button"
                onClick={onResetWorld}
                className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#252c28] hover:bg-[#313a35] text-[#e6e2d6] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset World</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
