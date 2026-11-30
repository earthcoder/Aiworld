import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Crosshair,
  Crown,
  Flame,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Pencil,
  RotateCcw,
  Shield,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  HAIR_PALETTE,
  HAIR_STYLES,
  HAT_STYLES,
  RESIDENT_TUNIC_PALETTE,
  rollSingleSettlerDraft,
  rollStarterSquadDraft,
  sanitizeAppearance,
  SKIN_PALETTE,
} from '../game/ai';
import type { PlacementDraft } from '../game/engine';
import { PLAYABLE_RADIUS, VALLEY_ZONES, type ValleyZonePreset } from '../game/terrainMath';
import {
  JOB_LABELS,
  TRAIT_CATALOG,
  type AuthUserInfo,
  type HairStyle,
  type HatStyle,
  type HomeZone,
  type HudSurvivorSummary,
  type SettlerAppearance,
  type SquadMemberDraft,
  type TraitId,
} from '../game/types';

interface PlayerZoneModalProps {
  authUser: AuthUserInfo | null;
  authBusy: boolean;
  authError: string | null;
  actionFeedback: { ok: boolean; text: string } | null;
  survivors: HudSurvivorSummary[];
  homeZones: HomeZone[];
  onSignIn: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onStartSpawnPlacement: (draft: PlacementDraft) => void;
  onAutoSpawn: (draft: PlacementDraft, x?: number, z?: number) => void;
  onRenameSurvivor: (survivorId: string, newName: string) => void;
  onRenameZone: (label: string, color?: string) => void;
  onDisbandTribe: () => void;
  onResetWorld: () => void;
  onStartZoneClaim: (draft: PlacementDraft) => void;
  onFocusSurvivor: (id: string) => void;
  onFocusZone: (zone: HomeZone) => void;
  onFocusPosition: (x: number, z: number) => void;
  onClose: () => void;
}

function traitToneClass(traitId: TraitId): string {
  const cat = TRAIT_CATALOG[traitId]?.category;
  if (cat === 'challenge') return 'bg-[#3a1f1f] border-[#ef857d]/35 text-[#f4b0a9]';
  if (cat === 'skill') return 'bg-[#1a2e22] border-[#56b870]/35 text-[#9ee0b1]';
  return 'bg-[#31291a] border-[#e5b869]/35 text-[#efd28a]';
}

function zoneRatings(preset: ValleyZonePreset): {
  timber: number;
  ore: number;
  forage: number;
  warmth: number;
} {
  if (preset.biome === 'forest') return { timber: 95, ore: 45, forage: 85, warmth: 72 };
  if (preset.biome === 'iron_hills') return { timber: 50, ore: 96, forage: 55, warmth: 62 };
  if (preset.biome === 'highland') return { timber: 65, ore: 82, forage: 52, warmth: 42 };
  return { timber: 72, ore: 55, forage: 90, warmth: 84 };
}

function recommendDraftRole(traits: TraitId[]): string {
  if (traits.includes('charismatic')) return 'Candidate for Elected Leader';
  if (traits.includes('blind') || traits.includes('one_legged')) {
    return traits.includes('hearth_keeper') ? 'Hearth Caretaker' : 'Bench Crafter & Builder';
  }
  if (traits.includes('sharp_eyed')) return 'Hunter & Scout';
  if (traits.includes('iron_miner')) return 'Miner & Quarry Digger';
  if (traits.includes('master_builder')) return 'Master Builder';
  if (traits.includes('green_thumb')) return 'Forager & Farmer';
  if (traits.includes('hearth_keeper') || traits.includes('frail')) return 'Hearth Caretaker';
  return 'All-Round Pioneer';
}

function computeDraftSkills(member: SquadMemberDraft) {
  const traits = member.traits;
  const base = member.startingSkills ?? { foraging: 3, woodcutting: 3, masonry: 3, architecture: 3 };
  const foraging = Math.min(10, Math.max(1, Math.round(base.foraging ?? 3)));
  const woodcutting = Math.min(10, Math.max(1, Math.round(base.woodcutting ?? 3)));
  const mining = Math.min(10, Math.max(1, Math.round(base.masonry ?? 3)));
  const building = Math.min(10, Math.max(1, Math.round(base.architecture ?? 3)));
  const incapableHunt = traits.includes('blind') || traits.includes('one_legged');
  const hunting = incapableHunt
    ? 0
    : Math.min(10, traits.includes('sharp_eyed') ? 9 : traits.includes('hot_headed') ? 6 : 3);
  const social = Math.min(
    10,
    traits.includes('charismatic')
      ? 9
      : traits.includes('romantic') || traits.includes('kind_hearted')
        ? 7
        : traits.includes('stubborn')
          ? 2
          : 4
  );

  return [
    {
      label: 'Building',
      val: building,
      passion: traits.includes('master_builder') ? 2 : building >= 6 ? 1 : 0,
      disabled: false,
    },
    {
      label: 'Mining',
      val: mining,
      passion: traits.includes('iron_miner') ? 2 : mining >= 6 ? 1 : 0,
      disabled: false,
    },
    {
      label: 'Woodcutting',
      val: woodcutting,
      passion: traits.includes('hearth_keeper') ? 2 : woodcutting >= 6 ? 1 : 0,
      disabled: false,
    },
    {
      label: 'Plants & Forage',
      val: foraging,
      passion: traits.includes('green_thumb') ? 2 : foraging >= 6 ? 1 : 0,
      disabled: false,
    },
    {
      label: 'Hunting',
      val: hunting,
      passion: traits.includes('sharp_eyed') ? 2 : hunting >= 6 ? 1 : 0,
      disabled: incapableHunt,
    },
    {
      label: 'Social',
      val: social,
      passion: traits.includes('charismatic') ? 2 : social >= 7 ? 1 : 0,
      disabled: false,
    },
  ];
}

function getHealthConditions(traits: TraitId[]): string[] {
  const list: string[] = [];
  if (traits.includes('blind')) list.push('Blind (both eyes — wears blindfold)');
  if (traits.includes('one_legged')) list.push('Missing right leg (wooden peg / crutch)');
  if (traits.includes('frail')) list.push('Frail constitution (tires faster in cold)');
  return list;
}

/** Crisp RimWorld-inspired 2D SVG Portrait matching the 3D Three.js survivor appearance. */
const SettlerPortrait: React.FC<{
  appearance?: SettlerAppearance;
  tunicColor: string;
  traits?: TraitId[];
  size?: number;
}> = ({ appearance, tunicColor, traits = [], size = 76 }) => {
  const app = sanitizeAppearance(appearance, tunicColor);
  const isBlind = traits.includes('blind');
  const isOneLegged = traits.includes('one_legged');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      className="shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Subtle framed backdrop */}
      <rect x="2" y="2" width="76" height="76" rx="10" fill="#121614" stroke="#f3f1ea" strokeOpacity="0.14" strokeWidth="1.5" />

      {/* Back hair layer for long / wild */}
      {app.hairStyle === 'long' && (
        <path
          d="M23 30 Q21 52 26 57 L54 57 Q59 52 57 30 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}
      {app.hairStyle === 'wild' && (
        <g fill={app.hairColor} stroke="#101211" strokeWidth="1.8">
          <circle cx="23" cy="24" r="9" />
          <circle cx="57" cy="24" r="9" />
          <circle cx="40" cy="14" r="10" />
        </g>
      )}
      {app.hairStyle === 'bun' && (
        <circle cx="40" cy="12" r="8" fill={app.hairColor} stroke="#101211" strokeWidth="2" />
      )}

      {/* Body / Tunic (RimWorld pawn silhouette) */}
      <path
        d="M27 52 C27 45 53 45 53 52 L55 72 C55 75 25 75 25 72 Z"
        fill={app.tunicColor}
        stroke="#101211"
        strokeWidth="2.2"
      />
      {/* Leather Belt & Brass Buckle */}
      <rect x="26" y="61" width="28" height="4.5" fill="#4f3622" stroke="#101211" strokeWidth="1.3" />
      <rect x="37" y="60.5" width="6" height="5.5" rx="1" fill="#d9b15f" stroke="#101211" strokeWidth="1" />
      {/* Cream Scarf */}
      <path d="M30 48 Q40 53 50 48" fill="none" stroke="#e6dcc6" strokeWidth="4" strokeLinecap="round" />

      {/* Head */}
      <circle cx="40" cy="31" r="15.5" fill={app.skinColor} stroke="#101211" strokeWidth="2.2" />

      {/* Eyes OR Cloth Blindfold */}
      {isBlind ? (
        <rect
          x="24.5"
          y="27"
          width="31"
          height="6.5"
          rx="2.5"
          fill="#e7dec8"
          stroke="#101211"
          strokeWidth="1.5"
        />
      ) : (
        <g fill="#161817">
          <circle cx="34.5" cy="31.5" r="2.2" />
          <circle cx="45.5" cy="31.5" r="2.2" />
        </g>
      )}

      {/* Front Hair Styles */}
      {app.hairStyle === 'short' && (
        <path
          d="M24 28 C24 14 56 14 56 28 C51 22 45 21 40 22 C34 21 28 23 24 28 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}
      {app.hairStyle === 'long' && (
        <path
          d="M24 29 C24 13 56 13 56 29 C50 22 44 21 40 22 C35 21 29 22 24 29 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}
      {app.hairStyle === 'bun' && (
        <path
          d="M25 27 C26 14 54 14 55 27 C49 22 31 22 25 27 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}
      {app.hairStyle === 'wild' && (
        <path
          d="M24 28 C25 14 55 14 56 28 L49 22 L43 26 L37 21 L31 25 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="1.8"
        />
      )}
      {app.hairStyle === 'mohawk' && (
        <path
          d="M35 23 L37 9 L43 9 L45 23 Z"
          fill={app.hairColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}

      {/* Headgear Styles */}
      {app.hatStyle === 'explorer' && (
        <g>
          <path d="M27 21 L40 6 L53 21 Z" fill={app.tunicColor} stroke="#101211" strokeWidth="2" />
          <ellipse cx="40" cy="21" rx="22" ry="4.5" fill="#5e3e24" stroke="#101211" strokeWidth="2" />
        </g>
      )}
      {app.hatStyle === 'beanie' && (
        <g>
          <path
            d="M24 24 C24 10 56 10 56 24 Z"
            fill={app.tunicColor}
            stroke="#101211"
            strokeWidth="2"
          />
          <rect x="23" y="21" width="34" height="5" rx="2.5" fill="#e6dcc6" stroke="#101211" strokeWidth="1.6" />
          <circle cx="40" cy="10" r="4" fill="#e6dcc6" stroke="#101211" strokeWidth="1.6" />
        </g>
      )}
      {app.hatStyle === 'hood' && (
        <path
          d="M21 38 C20 11 60 11 59 38 C55 24 49 18 40 18 C31 18 25 24 21 38 Z"
          fill={app.tunicColor}
          stroke="#101211"
          strokeWidth="2"
        />
      )}
      {app.hatStyle === 'headband' && (
        <rect x="24" y="21.5" width="32" height="5" rx="2" fill={app.tunicColor} stroke="#101211" strokeWidth="1.6" />
      )}

      {/* One-legged peg badge in lower-right corner */}
      {isOneLegged && (
        <g transform="translate(56, 56)">
          <rect x="0" y="0" width="18" height="18" rx="4" fill="#3a1f1f" stroke="#ef857d" strokeWidth="1.2" />
          <line x1="9" y1="4" x2="9" y2="14" stroke="#d8a264" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="6" y1="6" x2="12" y2="6" stroke="#d8a264" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

/** Interactive 2D RimWorld-style Valley Overview Map plotting all 10 zones, river & lake. */
const ValleyOverviewMap2D: React.FC<{
  selectedPresetId: string;
  homeZones: HomeZone[];
  authUserUid: string | null;
  onSelectPreset: (preset: ValleyZonePreset) => void;
}> = ({ selectedPresetId, homeZones, authUserUid, onSelectPreset }) => {
  const size = 340;
  const half = size / 2;
  const extent = PLAYABLE_RADIUS + 14;
  const toSvgX = (x: number) => half + (x / extent) * (half - 16);
  const toSvgY = (z: number) => half + (z / extent) * (half - 16);
  const scaleR = (r: number) => (r / extent) * (half - 16);

  // Sample Crystal River path matching terrainMath.ts riverCenterX(z)
  const riverPts: string[] = [];
  for (let z = -66; z <= 56; z += 4) {
    const rx = -18 + Math.sin(z * 0.055) * 9 + Math.cos(z * 0.025) * 4;
    riverPts.push(`${toSvgX(rx).toFixed(1)},${toSvgY(z).toFixed(1)}`);
  }

  return (
    <div className="relative rounded-xl bg-[#101614] border border-[#f3f1ea]/12 overflow-hidden">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-auto block select-none">
        {/* Alpine Outer Ring */}
        <rect x="0" y="0" width={size} height={size} fill="#141d19" />
        <circle cx={half} cy={half} r={scaleR(PLAYABLE_RADIUS + 8)} fill="#1d2c22" stroke="#2c4133" strokeWidth="1.5" />
        <circle cx={half} cy={half} r={scaleR(PLAYABLE_RADIUS)} fill="#243829" stroke="#536b54" strokeDasharray="4 4" strokeWidth="1" />

        {/* Subtle Biome Tint Regions */}
        {/* Iron Hills (West + North-Center) */}
        <ellipse cx={toSvgX(-42)} cy={toSvgY(-4)} rx="34" ry="28" fill="#3a3d3b" opacity="0.45" />
        <ellipse cx={toSvgX(6)} cy={toSvgY(-28)} rx="32" ry="22" fill="#3c3f3d" opacity="0.45" />
        {/* Northern Highland */}
        <ellipse cx={toSvgX(-6)} cy={toSvgY(-48)} rx="36" ry="18" fill="#465258" opacity="0.42" />
        {/* Forests (NE, SE, NW) */}
        <ellipse cx={toSvgX(34)} cy={toSvgY(-24)} rx="34" ry="24" fill="#1a3121" opacity="0.6" />
        <ellipse cx={toSvgX(28)} cy={toSvgY(30)} rx="32" ry="24" fill="#1a3121" opacity="0.6" />
        <ellipse cx={toSvgX(-40)} cy={toSvgY(-30)} rx="30" ry="24" fill="#1a3121" opacity="0.6" />

        {/* Crystal River & Southwater Lake */}
        <polyline
          points={riverPts.join(' ')}
          fill="none"
          stroke="#2f6f87"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <polyline
          points={riverPts.join(' ')}
          fill="none"
          stroke="#64b3cf"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
        <ellipse
          cx={toSvgX(-16)}
          cy={toSvgY(54)}
          rx={scaleR(15)}
          ry={scaleR(10)}
          fill="#2f6f87"
          stroke="#64b3cf"
          strokeWidth="1.5"
          opacity="0.9"
        />

        {/* Two Stone River Crossings (z=-14 and z=16) */}
        {[-14, 16].map((fz) => {
          const fx = -18 + Math.sin(fz * 0.055) * 9 + Math.cos(fz * 0.025) * 4;
          return (
            <rect
              key={fz}
              x={toSvgX(fx) - 7}
              y={toSvgY(fz) - 3}
              width="14"
              height="6"
              rx="1.5"
              fill="#a89f8d"
              stroke="#1b201d"
              strokeWidth="1"
            />
          );
        })}

        {/* Existing Claimed Friend Home Zones */}
        {homeZones.map((hz) => (
          <g key={hz.id}>
            <circle
              cx={toSvgX(hz.x)}
              cy={toSvgY(hz.z)}
              r={scaleR(hz.radius)}
              fill={hz.color}
              fillOpacity="0.22"
              stroke={hz.color}
              strokeWidth="1.5"
            />
            <circle cx={toSvgX(hz.x)} cy={toSvgY(hz.z)} r="3.5" fill={hz.color} stroke="#101512" strokeWidth="1" />
          </g>
        ))}

        {/* 10 Clickable Valley Zone Presets */}
        {VALLEY_ZONES.map((preset) => {
          const cx = toSvgX(preset.x);
          const cy = toSvgY(preset.z);
          const takenBy = homeZones.find(
            (hz) =>
              (!authUserUid || hz.ownerUid !== authUserUid) &&
              Math.hypot(hz.x - preset.x, hz.z - preset.z) < 15
          );
          const isSelected = selectedPresetId === preset.id;
          const biomeFill =
            preset.biome === 'iron_hills'
              ? '#8f969c'
              : preset.biome === 'highland'
                ? '#98b4c4'
                : preset.biome === 'forest'
                  ? '#68b37c'
                  : '#c8c47a';

          return (
            <g
              key={preset.id}
              onClick={() => onSelectPreset(preset)}
              className={takenBy ? 'cursor-not-allowed' : 'cursor-pointer'}
            >
              <circle
                cx={cx}
                cy={cy}
                r={scaleR(preset.radius)}
                fill={isSelected ? '#e5a94c' : takenBy ? '#4a2a2a' : biomeFill}
                fillOpacity={isSelected ? 0.28 : takenBy ? 0.25 : 0.13}
                stroke={isSelected ? '#f5c76e' : takenBy ? '#c96f67' : '#d6d2c6'}
                strokeOpacity={isSelected ? 1 : takenBy ? 0.7 : 0.36}
                strokeWidth={isSelected ? 2 : 1}
              />
              {isSelected && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={scaleR(preset.radius) + 4}
                  fill="none"
                  stroke="#f5c76e"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 5 : 3.8}
                fill={takenBy ? '#ef857d' : isSelected ? '#f5c76e' : biomeFill}
                stroke="#111513"
                strokeWidth="1.4"
              />
              <text
                x={cx}
                y={cy + 13}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight={isSelected ? '700' : '600'}
                fill={isSelected ? '#fff2c9' : takenBy ? '#df9992' : '#dedad0'}
                stroke="#0d1210"
                strokeWidth="2.4"
                paintOrder="stroke"
              >
                {preset.name}
              </text>
              {takenBy && (
                <text
                  x={cx}
                  y={cy + 22}
                  textAnchor="middle"
                  fontSize="7"
                  fill="#f0a39c"
                  stroke="#0d1210"
                  strokeWidth="2"
                  paintOrder="stroke"
                >
                  {takenBy.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Compass rose N */}
        <text x={size - 16} y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#a8a599">
          N
        </text>
        <text x="12" y={size - 10} fontSize="8" fill="#8f8c82">
          Click any clearing to preview terrain & resources
        </text>
      </svg>
    </div>
  );
};

export const PlayerZoneModal: React.FC<PlayerZoneModalProps> = ({
  authUser,
  authBusy,
  authError,
  actionFeedback,
  survivors,
  homeZones,
  onSignIn,
  onSignOut,
  onStartSpawnPlacement,
  onAutoSpawn,
  onRenameSurvivor,
  onRenameZone,
  onDisbandTribe,
  onResetWorld,
  onStartZoneClaim,
  onFocusSurvivor,
  onFocusZone,
  onFocusPosition,
  onClose,
}) => {
  const mySurvivors = authUser
    ? survivors.filter((s) => s.ownerUid === authUser.uid && s.alive)
    : [];
  const myZone = authUser
    ? homeZones.find((z) => z.ownerUid === authUser.uid) ?? null
    : null;

  const defaultFirst = authUser?.displayName?.split(/\s+/)[0] || 'Hearth';
  const [embarkStep, setEmbarkStep] = useState<'map' | 'settlers'>('map');
  const [squadDraft, setSquadDraft] = useState<SquadMemberDraft[]>(() => rollStarterSquadDraft());
  const [selectedSettlerIdx, setSelectedSettlerIdx] = useState(0);
  const [zoneLabel, setZoneLabel] = useState(myZone?.label || `${defaultFirst} Tribe`);
  const [tunicColor, setTunicColor] = useState(
    myZone?.color || mySurvivors[0]?.tunicColor || RESIDENT_TUNIC_PALETTE[3]
  );
  const [pendingEmbarkAfterSignIn, setPendingEmbarkAfterSignIn] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [confirmResetValley, setConfirmResetValley] = useState(false);

  const isPresetClaimed = (preset: ValleyZonePreset) =>
    homeZones.some(
      (hz) =>
        (!authUser || hz.ownerUid !== authUser.uid) &&
        Math.hypot(hz.x - preset.x, hz.z - preset.z) < 15
    );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    const open = VALLEY_ZONES.find((p) => !isPresetClaimed(p)) ?? VALLEY_ZONES[0];
    return open.id;
  });

  // Inline rename state for already-spawned player settlers
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');

  useEffect(() => {
    if (myZone) {
      setZoneLabel(myZone.label);
      setTunicColor(myZone.color);
    } else if (authUser && (zoneLabel === 'Hearth Tribe' || !zoneLabel.trim())) {
      const first = authUser.displayName.split(/\s+/)[0] || 'Traveler';
      setZoneLabel(`${first} Tribe`);
    }
  }, [authUser, myZone]);

  const selectedPreset =
    VALLEY_ZONES.find((p) => p.id === selectedPresetId) ?? VALLEY_ZONES[0];
  const selectedPresetTaken = isPresetClaimed(selectedPreset);
  const activeSettler = squadDraft[selectedSettlerIdx] ?? squadDraft[0];
  const activeAppearance = sanitizeAppearance(activeSettler.appearance, activeSettler.tunicColor);

  const updateSettler = (index: number, updater: (prev: SquadMemberDraft) => SquadMemberDraft) => {
    setSquadDraft((prev) => prev.map((m, i) => (i === index ? updater(m) : m)));
  };

  const updateActiveAppearance = (patch: Partial<SettlerAppearance>) => {
    updateSettler(selectedSettlerIdx, (m) => {
      const nextApp = sanitizeAppearance({ ...m.appearance, ...patch }, m.tunicColor);
      return {
        ...m,
        tunicColor: nextApp.tunicColor,
        appearance: nextApp,
      };
    });
  };

  const handleRandomizeOne = (index: number) => {
    const keepColor = squadDraft[index]?.tunicColor;
    const rolled = rollSingleSettlerDraft({
      forceChallenge: Math.random() < 0.34,
      tunicColor: keepColor,
    });
    updateSettler(index, () => rolled);
  };

  const handleRandomizeAll = () => {
    setSquadDraft(rollStarterSquadDraft());
  };

  const buildDraft = (): PlacementDraft => {
    const cleanedMembers: SquadMemberDraft[] = squadDraft.map((m, idx) => {
      const app = sanitizeAppearance(m.appearance, m.tunicColor);
      return {
        name: m.name.trim().slice(0, 22) || `Settler ${idx + 1}`,
        nickname: m.nickname?.trim().slice(0, 18) || undefined,
        age: m.age ?? 28,
        childhood: m.childhood,
        adulthood: m.adulthood,
        traits: m.traits,
        tunicColor: app.tunicColor,
        appearance: app,
        startingSkills: m.startingSkills,
      };
    });
    return {
      survivorName: cleanedMembers[0]?.name || defaultFirst,
      tunicColor,
      zoneLabel: zoneLabel.trim().slice(0, 32) || `${defaultFirst} Tribe`,
      members: cleanedMembers,
    };
  };

  // If user clicked "Sign in with Google & Embark", trigger spawn right after auth succeeds
  useEffect(() => {
    if (pendingEmbarkAfterSignIn && authUser && mySurvivors.length === 0) {
      setPendingEmbarkAfterSignIn(false);
      // Small delay so WebSocket auth:token handshake completes cleanly before spawnSquad
      const t = window.setTimeout(() => {
        onAutoSpawn(buildDraft(), selectedPreset.x, selectedPreset.z);
        onFocusPosition(selectedPreset.x, selectedPreset.z);
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [pendingEmbarkAfterSignIn, authUser, mySurvivors.length]);

  const handleEmbarkClick = async () => {
    if (selectedPresetTaken) return;
    if (!authUser) {
      setPendingEmbarkAfterSignIn(true);
      const ok = await onSignIn();
      if (!ok) {
        setPendingEmbarkAfterSignIn(false);
      }
      return;
    }
    onAutoSpawn(buildDraft(), selectedPreset.x, selectedPreset.z);
    onFocusPosition(selectedPreset.x, selectedPreset.z);
  };

  const ratings = zoneRatings(selectedPreset);
  const skillsList = computeDraftSkills(activeSettler);
  const healthConds = getHealthConditions(activeSettler.traits);
  const incapableHunt =
    activeSettler.traits.includes('blind') || activeSettler.traits.includes('one_legged');

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0c0f0e]/78 p-3 sm:p-5">
      <div className="w-full max-w-4xl rounded-2xl bg-[#161b18] border border-[#f3f1ea]/15 p-4 sm:p-5 text-[#f3f1ea] max-h-[92vh] overflow-y-auto">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#f3f1ea]/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#e5b869]" />
            <h2
              className="text-lg font-semibold text-[#f7f4ec]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {mySurvivors.length > 0 ? 'Manage Your Tribe' : 'Found Your Tribe — Hearthvale Valley'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {authUser ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#c6c2b6] hidden sm:inline truncate max-w-[160px]">
                  {authUser.displayName}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onSignOut()}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#242c28] hover:bg-[#303a35] text-[11px] text-[#d6d2c6] cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignIn()}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#25312a] hover:bg-[#304037] border border-[#56b870]/35 text-[11px] font-medium text-[#b7ecc6] cursor-pointer"
              >
                <LogIn className="w-3 h-3" />
                <span>{authBusy ? 'Signing in…' : 'Sign in with Google'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tribe Studio"
              className="p-1.5 rounded-lg text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Error / Action Feedback Banners */}
        {authError && (
          <div className="mt-3 rounded-lg bg-[#3a1f1f] border border-[#ef857d]/35 px-3 py-2 text-xs text-[#f5b4af]">
            {authError}
          </div>
        )}
        {actionFeedback && (
          <div
            className={`mt-3 rounded-lg px-3 py-2 text-xs border ${
              actionFeedback.ok
                ? 'bg-[#1a2e22] border-[#56b870]/35 text-[#9ee0b1]'
                : 'bg-[#3a1f1f] border-[#ef857d]/35 text-[#f5b4af]'
            }`}
          >
            {actionFeedback.text}
          </div>
        )}

        {/* ================================================================
            BRANCH A: RIMWORLD-STYLE 2-STEP EMBARK STUDIO (No Living Tribe)
            ================================================================ */}
        {mySurvivors.length === 0 ? (
          <div className="pt-3.5 space-y-4">
            {/* Step Switcher Tabs */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEmbarkStep('map')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  embarkStep === 'map'
                    ? 'bg-[#2a382f] border-[#e5b869] text-[#fff3d2]'
                    : 'bg-[#1b211e] border-[#f3f1ea]/10 text-[#b4b0a4] hover:text-white'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5 text-[#e5b869]" />
                <span>1. 2D Valley Map & Zone</span>
              </button>
              <button
                type="button"
                onClick={() => setEmbarkStep('settlers')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  embarkStep === 'settlers'
                    ? 'bg-[#2a382f] border-[#e5b869] text-[#fff3d2]'
                    : 'bg-[#1b211e] border-[#f3f1ea]/10 text-[#b4b0a4] hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 text-[#e5b869]" />
                <span>2. Customize 5 Settlers</span>
              </button>
              <span className="ml-auto text-[11px] font-mono text-[#9c998d] hidden sm:inline">
                {VALLEY_ZONES.filter((p) => !isPresetClaimed(p)).length} / {VALLEY_ZONES.length} clearings open
              </span>
            </div>

            {/* STEP 1: INTERACTIVE 2D VALLEY OVERVIEW MAP */}
            {embarkStep === 'map' && (
              <div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-4 items-start">
                <ValleyOverviewMap2D
                  selectedPresetId={selectedPreset.id}
                  homeZones={homeZones}
                  authUserUid={authUser?.uid ?? null}
                  onSelectPreset={(preset) => {
                    if (!isPresetClaimed(preset)) {
                      setSelectedPresetId(preset.id);
                    }
                    onFocusPosition(preset.x, preset.z);
                  }}
                />

                <div className="space-y-3.5">
                  {/* Selected Zone Inspector */}
                  <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-[#e5b869]">
                          Selected Landing Zone
                        </div>
                        <h3 className="text-base font-semibold text-[#f7f4ec]">
                          {selectedPreset.name}
                        </h3>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#252f29] border border-[#f3f1ea]/12 text-[10px] font-mono uppercase text-[#d8d4c8]">
                        {selectedPreset.biome.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#b9b6aa] leading-relaxed">
                      {selectedPreset.summary}
                    </p>

                    {/* Resource Abundance Bars */}
                    <div className="space-y-1.5 pt-1">
                      {[
                        { label: 'Timber & Pine', val: ratings.timber, color: 'bg-[#5fa872]' },
                        { label: 'Stone & Iron Ore', val: ratings.ore, color: 'bg-[#8ea1b5]' },
                        { label: 'Berries & Wildlife', val: ratings.forage, color: 'bg-[#d99b43]' },
                        { label: 'Shelter & Warmth', val: ratings.warmth, color: 'bg-[#e07c4a]' },
                      ].map((row) => (
                        <div key={row.label} className="grid grid-cols-[108px_1fr_30px] items-center gap-2 text-[11px]">
                          <span className="text-[#a8a599]">{row.label}</span>
                          <div className="h-2 rounded-full bg-[#121614] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.color}`}
                              style={{ width: `${row.val}%` }}
                            />
                          </div>
                          <span className="font-mono text-right text-[#d8d4c8]">{row.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tribe Name & Banner Color */}
                  <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5b869]">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Tribe Name & Banner Color</span>
                    </div>
                    <input
                      type="text"
                      maxLength={32}
                      value={zoneLabel}
                      onChange={(e) => setZoneLabel(e.target.value)}
                      placeholder="e.g. Ironwood Clan"
                      className="w-full rounded-lg bg-[#121614] border border-[#f3f1ea]/15 px-3 py-2 text-xs text-[#f7f4ec] focus:outline-none focus:border-[#e5b869]"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {RESIDENT_TUNIC_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTunicColor(hex)}
                          aria-label={`Select tribe banner color ${hex}`}
                          className={`w-6 h-6 rounded-md cursor-pointer border-2 transition-transform ${
                            tunicColor === hex
                              ? 'border-[#fff3c4] scale-110'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Step 1 Actions */}
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={selectedPresetTaken}
                      onClick={() => setEmbarkStep('settlers')}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] disabled:opacity-50 text-[#171510] font-semibold text-sm cursor-pointer"
                    >
                      <span>Next: Customize Your 5 Settlers</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {authUser && (
                      <button
                        type="button"
                        onClick={() => {
                          onStartSpawnPlacement(buildDraft());
                          onClose();
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#232b26] hover:bg-[#2d3832] text-xs text-[#dedad0] cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#e5b869]" />
                        <span>Or Click Custom Spot on 3D Map</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: RIMWORLD-STYLE 5-SETTLER CHARACTER SHEET & LOOK CUSTOMIZER */}
            {embarkStep === 'settlers' && (
              <div className="grid grid-cols-1 md:grid-cols-[195px_1fr] gap-3.5 items-start">
                {/* Left Settler List Rail */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#a8a599] px-0.5">
                    <span className="font-semibold text-[#e6e2d6]">Your 5 Settlers</span>
                    <button
                      type="button"
                      onClick={handleRandomizeAll}
                      className="flex items-center gap-1 text-[#e5b869] hover:underline cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>Roll All</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1.5">
                    {squadDraft.map((mem, idx) => {
                      const active = idx === selectedSettlerIdx;
                      const hasChallenge = mem.traits.some(
                        (t) => TRAIT_CATALOG[t]?.category === 'challenge'
                      );
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedSettlerIdx(idx)}
                          className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#26332b] border-[#e5b869] text-white'
                              : 'bg-[#1a201d] border-[#f3f1ea]/10 hover:border-[#f3f1ea]/25 text-[#d6d2c6]'
                          }`}
                        >
                          <SettlerPortrait
                            appearance={mem.appearance}
                            tunicColor={mem.tunicColor}
                            traits={mem.traits}
                            size={40}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold truncate">
                              {mem.name || `Settler ${idx + 1}`}
                            </div>
                            <div className="text-[10px] text-[#9e9b90] truncate">
                              {mem.traits.map((t) => TRAIT_CATALOG[t]?.name).join(' · ')}
                            </div>
                            {hasChallenge && (
                              <div className="text-[9px] text-[#f0a39c] font-mono">
                                Special condition
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right RimWorld Character Sheet */}
                <div className="rounded-xl bg-[#1b201d] border border-[#f3f1ea]/12 p-3.5 sm:p-4 space-y-3.5">
                  {/* Top Bar: Name, Nickname, Age, Live Portrait, Big Randomize Button */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#f3f1ea]/10">
                    <div className="flex items-start gap-3 flex-1 min-w-[230px]">
                      <SettlerPortrait
                        appearance={activeAppearance}
                        tunicColor={activeAppearance.tunicColor}
                        traits={activeSettler.traits}
                        size={78}
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="grid grid-cols-[1.2fr_1fr] gap-1.5">
                          <div>
                            <label className="block text-[9px] uppercase tracking-wider text-[#9c998d] mb-0.5">
                              Name
                            </label>
                            <input
                              type="text"
                              maxLength={22}
                              value={activeSettler.name}
                              onChange={(e) =>
                                updateSettler(selectedSettlerIdx, (m) => ({
                                  ...m,
                                  name: e.target.value,
                                }))
                              }
                              className="w-full rounded bg-[#111513] border border-[#f3f1ea]/16 px-2 py-1 text-xs font-semibold text-white focus:outline-none focus:border-[#e5b869]"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase tracking-wider text-[#9c998d] mb-0.5">
                              Nickname
                            </label>
                            <input
                              type="text"
                              maxLength={18}
                              value={activeSettler.nickname || ''}
                              onChange={(e) =>
                                updateSettler(selectedSettlerIdx, (m) => ({
                                  ...m,
                                  nickname: e.target.value,
                                }))
                              }
                              placeholder="Optional"
                              className="w-full rounded bg-[#111513] border border-[#f3f1ea]/14 px-2 py-1 text-xs text-[#e5b869] focus:outline-none focus:border-[#e5b869]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#b4b0a4]">
                          <span>Age {activeSettler.age ?? 28}</span>
                          <span className="text-[#5d5b54]">·</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#232f29] text-[#9ee0b1] text-[10px]">
                            {zoneLabel || 'New Arrivals'}
                          </span>
                          <span className="text-[#5d5b54]">·</span>
                          <span className="text-[#d6d2c6]">
                            {recommendDraftRole(activeSettler.traits)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRandomizeOne(selectedSettlerIdx)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6c5433] hover:bg-[#82663f] border border-[#d6b274]/45 text-[#fff6df] font-semibold text-xs cursor-pointer shrink-0"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Randomize</span>
                    </button>
                  </div>

                  {/* Appearance / Look Customizer Strip */}
                  <div className="rounded-lg bg-[#131815] border border-[#f3f1ea]/8 p-2.5 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#e5b869]">
                      Edit Look (Rendered in 3D)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      {/* Skin + Hair Color */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-11 text-[#9e9b90] shrink-0">Skin</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {SKIN_PALETTE.map((s) => (
                              <button
                                key={s.hex}
                                type="button"
                                title={s.label}
                                onClick={() => updateActiveAppearance({ skinColor: s.hex })}
                                className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                                  activeAppearance.skinColor === s.hex
                                    ? 'border-[#fff3c4] scale-110'
                                    : 'border-black/40'
                                }`}
                                style={{ backgroundColor: s.hex }}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="w-11 text-[#9e9b90] shrink-0">Hair</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {HAIR_PALETTE.map((h) => (
                              <button
                                key={h.hex}
                                type="button"
                                title={h.label}
                                onClick={() => updateActiveAppearance({ hairColor: h.hex })}
                                className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                                  activeAppearance.hairColor === h.hex
                                    ? 'border-[#fff3c4] scale-110'
                                    : 'border-black/40'
                                }`}
                                style={{ backgroundColor: h.hex }}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="w-11 text-[#9e9b90] shrink-0">Tunic</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {RESIDENT_TUNIC_PALETTE.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateActiveAppearance({ tunicColor: hex })}
                                className={`w-5 h-5 rounded cursor-pointer border-2 ${
                                  activeAppearance.tunicColor === hex
                                    ? 'border-[#fff3c4] scale-110'
                                    : 'border-black/40'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Hair Style + Headgear */}
                      <div className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="w-11 text-[#9e9b90] shrink-0 pt-0.5">Style</span>
                          <div className="flex flex-wrap gap-1">
                            {HAIR_STYLES.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() =>
                                  updateActiveAppearance({ hairStyle: st.id as HairStyle })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer border ${
                                  activeAppearance.hairStyle === st.id
                                    ? 'bg-[#2c3b32] border-[#e5b869] text-white'
                                    : 'bg-[#1c221f] border-[#f3f1ea]/10 text-[#b4b0a4] hover:text-white'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <span className="w-11 text-[#9e9b90] shrink-0 pt-0.5">Hat</span>
                          <div className="flex flex-wrap gap-1">
                            {HAT_STYLES.map((ht) => (
                              <button
                                key={ht.id}
                                type="button"
                                onClick={() =>
                                  updateActiveAppearance({ hatStyle: ht.id as HatStyle })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer border ${
                                  activeAppearance.hatStyle === ht.id
                                    ? 'bg-[#2c3b32] border-[#e5b869] text-white'
                                    : 'bg-[#1c221f] border-[#f3f1ea]/10 text-[#b4b0a4] hover:text-white'
                                }`}
                              >
                                {ht.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3-Column RimWorld Sheet: Backstory/Traits | Skills & Passions | Health */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                    {/* Col 1: Backstory, Traits, Incapable Of */}
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#9c998d]">Childhood</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#262d29] text-[#e6e2d6] truncate">
                            {activeSettler.childhood || 'Valley youth'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#9c998d]">Adulthood</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#262d29] text-[#e6e2d6] truncate">
                            {activeSettler.adulthood || 'Frontier pioneer'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#e5b869]">Traits</div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeSettler.traits.map((t) => (
                            <span
                              key={t}
                              title={TRAIT_CATALOG[t]?.summary}
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium ${traitToneClass(t)}`}
                            >
                              {TRAIT_CATALOG[t]?.name || t}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-[#9e9b90] leading-snug">
                          {activeSettler.traits
                            .map((t) => TRAIT_CATALOG[t]?.summary)
                            .filter(Boolean)
                            .join(' ')}
                        </p>
                      </div>

                      <div className="space-y-0.5">
                        <div className="text-[11px] font-semibold text-[#e5b869]">Incapable of</div>
                        <div className="text-[11px] text-[#a8a599]">
                          {incapableHunt ? 'Hunting wildlife' : 'None'}
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Skills & Passions */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#e5b869]">Skills</div>
                      <div className="space-y-1.5">
                        {skillsList.map((sk) => (
                          <div
                            key={sk.label}
                            className="grid grid-cols-[88px_18px_1fr] items-center gap-1 text-[11px]"
                          >
                            <span className={sk.disabled ? 'text-[#6c6a63]' : 'text-[#d4d0c5] truncate'}>
                              {sk.label}
                            </span>
                            <span className="flex items-center justify-end text-[#f2a649]">
                              {sk.passion >= 2 ? (
                                <>
                                  <Flame className="w-2.5 h-2.5 fill-[#f2a649]" />
                                  <Flame className="w-2.5 h-2.5 fill-[#f2a649] -ml-0.5" />
                                </>
                              ) : sk.passion === 1 ? (
                                <Flame className="w-2.5 h-2.5 fill-[#e5b869]" />
                              ) : null}
                            </span>
                            <div className="relative h-4 rounded-sm bg-[#121614] border border-[#f3f1ea]/8 overflow-hidden flex items-center">
                              {!sk.disabled && (
                                <div
                                  className="h-full bg-[#3e4841]"
                                  style={{ width: `${Math.max(8, sk.val * 10)}%` }}
                                />
                              )}
                              <span className="absolute left-1.5 font-mono text-[10px] text-[#f2efe6]">
                                {sk.disabled ? '—' : sk.val}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Col 3: Health & Embark Summary */}
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-[#e5b869]">Health</div>
                        {healthConds.length === 0 ? (
                          <div className="text-[11px] text-[#7f7d75] italic">
                            (no health conditions)
                          </div>
                        ) : (
                          <ul className="space-y-1 text-[11px] text-[#f0a39c]">
                            {healthConds.map((c) => (
                              <li key={c}>• {c}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg bg-[#141916] border border-[#f3f1ea]/8 p-2.5 space-y-1 text-[11px]">
                        <div className="text-[#9c998d]">Landing Clearing</div>
                        <div className="font-semibold text-[#f3f1ea]">{selectedPreset.name}</div>
                        <div className="text-[10px] text-[#9e9b90]">
                          All 5 settlers arrive together with basic rations and start building
                          fire, tools & shelter in real time.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2 Footer Embark Bar */}
            {embarkStep === 'settlers' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f3f1ea]/10">
                <button
                  type="button"
                  onClick={() => setEmbarkStep('map')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#232b26] hover:bg-[#2f3933] text-xs text-[#dedad0] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to 2D Map</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {authUser && (
                    <button
                      type="button"
                      onClick={() => {
                        onStartSpawnPlacement(buildDraft());
                        onClose();
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#26322b] hover:bg-[#314137] border border-[#56b870]/30 text-xs text-[#b7ecc6] cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Click 3D Map Instead</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={selectedPresetTaken || authBusy}
                    onClick={() => void handleEmbarkClick()}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] disabled:opacity-50 text-[#171510] font-semibold text-sm cursor-pointer"
                  >
                    {authUser ? (
                      <>
                        <Compass className="w-4 h-4" />
                        <span>Embark at {selectedPreset.name}</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>
                          {authBusy ? 'Signing in…' : `Sign in with Google & Embark at ${selectedPreset.name}`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ================================================================
             BRANCH B: MANAGE EXISTING LIVING TRIBE
             ================================================================ */
          <div className="pt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4 items-start">
              {/* Tribe Settlers List */}
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e5b869]">
                    {myZone ? `${myZone.label} (${mySurvivors.length})` : `Your Tribe (${mySurvivors.length})`}
                  </span>
                  <span className="text-[11px] text-[#9e9b90]">Click pencil to rename</span>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {mySurvivors.map((mem) => {
                    const isEditing = editingId === mem.id;
                    return (
                      <div
                        key={mem.id}
                        className="flex items-center gap-2.5 rounded-lg bg-[#141916] border border-[#f3f1ea]/8 p-2"
                      >
                        <SettlerPortrait
                          appearance={mem.appearance}
                          tunicColor={mem.tunicColor}
                          traits={mem.traits}
                          size={44}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {isEditing ? (
                                <form
                                  className="flex items-center gap-1 flex-1"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const cleaned = editNameValue.trim();
                                    if (cleaned) onRenameSurvivor(mem.id, cleaned);
                                    setEditingId(null);
                                  }}
                                >
                                  <input
                                    type="text"
                                    maxLength={22}
                                    value={editNameValue}
                                    onChange={(e) => setEditNameValue(e.target.value)}
                                    autoFocus
                                    className="flex-1 min-w-0 rounded bg-[#1b221e] border border-[#e5b869]/60 px-2 py-0.5 text-xs text-white focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    aria-label="Save name"
                                    className="p-1 rounded bg-[#2d5239] text-[#d5f5df] cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    aria-label="Cancel rename"
                                    className="p-1 rounded bg-[#2a2f2c] text-[#b5b2a6] cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  {mem.isLeader && (
                                    <Crown className="w-3.5 h-3.5 text-[#f2c464] shrink-0" />
                                  )}
                                  <span className="text-xs font-semibold text-[#f5f2ea] truncate">
                                    {mem.name}
                                    {mem.nickname ? ` “${mem.nickname}”` : ''}
                                  </span>
                                  <span className="text-[10px] text-[#9e9b90] truncate">
                                    · {JOB_LABELS[mem.job ?? 'unassigned']}
                                  </span>
                                </>
                              )}
                            </div>

                            {!isEditing && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(mem.id);
                                    setEditNameValue(mem.name);
                                  }}
                                  title="Rename settler"
                                  className="p-1 rounded bg-[#232b26] hover:bg-[#2e3832] text-[#c4c0b4] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onFocusSurvivor(mem.id);
                                    onClose();
                                  }}
                                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#2a332e] hover:bg-[#36423c] text-[11px] text-[#e5b869] cursor-pointer"
                                >
                                  <Crosshair className="w-3 h-3" />
                                  <span>Focus</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="text-[10px] text-[#a9a69a] truncate">
                            {(mem.traits ?? []).map((t) => TRAIT_CATALOG[t]?.name).join(' · ')} —{' '}
                            {mem.actionLabel}
                            {mem.partnerName ? ` · Partner: ${mem.partnerName}` : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tribe Zone Controls + Disband & Reroll */}
              <div className="space-y-3">
                <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f1ea]">
                      <Shield className="w-3.5 h-3.5 text-[#7fd49c]" />
                      <span>Protected Tribe Zone</span>
                    </div>
                    {myZone && (
                      <button
                        type="button"
                        onClick={() => {
                          onFocusZone(myZone);
                          onClose();
                        }}
                        className="text-[11px] text-[#e5b869] hover:underline cursor-pointer"
                      >
                        Jump to Camp
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={zoneLabel}
                      onChange={(e) => setZoneLabel(e.target.value)}
                      placeholder="Tribe Name"
                      className="flex-1 rounded-lg bg-[#131715] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] focus:outline-none focus:border-[#e5b869]"
                    />
                    {myZone && (
                      <button
                        type="button"
                        onClick={() => onRenameZone(zoneLabel, tunicColor)}
                        className="px-3 py-1.5 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-xs cursor-pointer"
                      >
                        Save
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {RESIDENT_TUNIC_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            setTunicColor(hex);
                            if (myZone) onRenameZone(zoneLabel, hex);
                          }}
                          className={`w-5 h-5 rounded cursor-pointer border-2 ${
                            tunicColor === hex ? 'border-[#fff3c4]' : 'border-transparent opacity-80'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onStartZoneClaim(buildDraft());
                        onClose();
                      }}
                      className="flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-[#27382e] hover:bg-[#31483b] border border-[#56b870]/30 text-[#b7ecc6] font-medium text-[11px] cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Relocate</span>
                    </button>
                  </div>
                </div>

                {/* Disband & Recreate Tribe */}
                <div className="rounded-xl bg-[#1c201d] border border-[#ef857d]/20 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-[#f0a39c]">
                    Want a Fresh 5-Settler Roll or New Zone?
                  </div>
                  <p className="text-[11px] text-[#9e9b90] leading-snug">
                    Disbanding removes only your tribe and reopens the 2D Valley Map & settler
                    customizer without affecting other players.
                  </p>
                  {!confirmDisband ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDisband(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#352020] hover:bg-[#462929] border border-[#ef857d]/30 text-[#f5b4af] text-xs font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Disband & Recreate My Tribe</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDisband(false);
                          setEmbarkStep('map');
                          setSquadDraft(rollStarterSquadDraft());
                          onDisbandTribe();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#c4453d] hover:bg-[#d6544b] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Disband
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDisband(false)}
                        className="px-3 py-1.5 rounded-lg bg-[#272d2a] text-[#d6d2c6] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Active Tribes Directory + Optional World Wipe */}
        <div className="mt-4 pt-3 border-t border-[#f3f1ea]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9e9b90]">
            <span>Active Tribes:</span>
            {homeZones.length === 0 ? (
              <span className="text-[#c6c2b6]">None yet — all 10 valley clearings are open</span>
            ) : (
              homeZones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => {
                    onFocusZone(zone);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1d2420] hover:bg-[#28312c] border border-[#f3f1ea]/10 text-[#e6e2d6] cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: zone.color }} />
                  <span>{zone.label}</span>
                </button>
              ))
            )}
          </div>

          {survivors.length > 0 && (
            <div className="flex items-center gap-1.5">
              {!confirmResetValley ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetValley(true)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#222724] hover:bg-[#312424] text-[11px] text-[#a8a599] hover:text-[#f0a39c] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Wipe Valley</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmResetValley(false);
                      setEmbarkStep('map');
                      onResetWorld();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#c4453d] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Confirm Wipe All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetValley(false)}
                    className="px-2 py-1 rounded-lg bg-[#262c29] text-[#d6d2c6] text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
