import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Crosshair,
  Crown,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  Shield,
  Shuffle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { RESIDENT_TUNIC_PALETTE, rollStarterSquadDraft } from '../game/ai';
import type { PlacementDraft } from '../game/engine';
import { VALLEY_ZONES, type ValleyZonePreset } from '../game/terrainMath';
import {
  JOB_LABELS,
  TRAIT_CATALOG,
  type AuthUserInfo,
  type HomeZone,
  type HudSurvivorSummary,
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
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onStartSpawnPlacement: (draft: PlacementDraft) => void;
  onAutoSpawn: (draft: PlacementDraft, x?: number, z?: number) => void;
  onRenameSurvivor: (survivorId: string, newName: string) => void;
  onRenameZone: (label: string, color?: string) => void;
  onStartZoneClaim: (draft: PlacementDraft) => void;
  onFocusSurvivor: (id: string) => void;
  onFocusZone: (zone: HomeZone) => void;
  onFocusPosition: (x: number, z: number) => void;
  onClose: () => void;
}

function traitToneClass(traitId: TraitId): string {
  const cat = TRAIT_CATALOG[traitId]?.category;
  if (cat === 'challenge') return 'text-[#f0a39c]';
  if (cat === 'skill') return 'text-[#9ee0b1]';
  return 'text-[#ebd083]';
}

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

  const defaultFirst = authUser?.displayName?.split(/\s+/)[0] || 'Traveler';
  const [squadDraft, setSquadDraft] = useState<SquadMemberDraft[]>(() => rollStarterSquadDraft());
  const [zoneLabel, setZoneLabel] = useState(myZone?.label || `${defaultFirst} Tribe`);
  const [tunicColor, setTunicColor] = useState(
    myZone?.color || mySurvivors[0]?.tunicColor || RESIDENT_TUNIC_PALETTE[3]
  );

  // Pick a default open valley clearing (skipping Meadow Heart founders clearing if others are open)
  const isPresetClaimed = (preset: ValleyZonePreset) =>
    homeZones.some(
      (hz) =>
        (!authUser || hz.ownerUid !== authUser.uid) &&
        Math.hypot(hz.x - preset.x, hz.z - preset.z) < 15
    );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    const open = VALLEY_ZONES.slice(1).find((p) => !isPresetClaimed(p)) ?? VALLEY_ZONES[1];
    return open.id;
  });

  // Inline rename state for already-spawned player settlers
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');

  useEffect(() => {
    if (myZone) {
      setZoneLabel(myZone.label);
      setTunicColor(myZone.color);
    } else if (authUser) {
      const first = authUser.displayName.split(/\s+/)[0] || 'Traveler';
      setZoneLabel(`${first} Tribe`);
    }
  }, [authUser, myZone]);

  const handleRerollTraits = () => {
    const currentNames = squadDraft.map((m) => m.name);
    setSquadDraft(rollStarterSquadDraft(currentNames));
  };

  const handleDraftNameChange = (index: number, value: string) => {
    setSquadDraft((prev) =>
      prev.map((m, i) => (i === index ? { ...m, name: value.slice(0, 24) } : m))
    );
  };

  const buildDraft = (): PlacementDraft => {
    const cleanedMembers: SquadMemberDraft[] = squadDraft.map((m, idx) => ({
      name: m.name.trim().slice(0, 24) || `Settler ${idx + 1}`,
      traits: m.traits,
      tunicColor: m.tunicColor,
    }));
    return {
      survivorName: cleanedMembers[0]?.name || defaultFirst,
      tunicColor,
      zoneLabel: zoneLabel.trim().slice(0, 32) || `${defaultFirst} Tribe`,
      members: cleanedMembers,
    };
  };

  const selectedPreset =
    VALLEY_ZONES.find((p) => p.id === selectedPresetId) ?? VALLEY_ZONES[1];
  const selectedPresetTaken = isPresetClaimed(selectedPreset);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0c0f0e]/74 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#161b18] border border-[#f3f1ea]/14 p-5 text-[#f3f1ea] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#f3f1ea]/10">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#e5b869]" />
            <h2
              className="text-lg font-semibold text-[#f7f4ec]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tribes & Valley Zones
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tribes and Zones modal"
            className="p-1 rounded-lg text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Section */}
        {!authUser ? (
          <div className="py-4 space-y-4">
            <p className="text-xs text-[#c6c2b6] leading-relaxed">
              Sign in with Google to found your own 5-settler tribe in Hearthvale Valley. Name your
              tribe, pick one of the 10 open valley clearings (or click anywhere on the map), name
              all 5 settlers with their random traits, and watch them meet neighboring tribes in
              real time 24/7.
            </p>
            {authError && (
              <div className="rounded-lg bg-[#3a1f1f] border border-[#ef857d]/30 px-3 py-2 text-xs text-[#f5b4af]">
                {authError}
              </div>
            )}
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignIn()}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] disabled:opacity-60 text-[#171510] font-semibold text-sm transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          </div>
        ) : (
          <div className="py-4 space-y-4">
            {/* Signed-in identity row */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#f5f2ea] truncate">
                  {authUser.displayName}
                </div>
                {authUser.email && (
                  <div className="text-[11px] text-[#9e9b90] truncate">{authUser.email}</div>
                )}
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignOut()}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#252d29] hover:bg-[#313b36] text-xs text-[#d6d2c6] cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            {actionFeedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs border ${
                  actionFeedback.ok
                    ? 'bg-[#1a2e22] border-[#56b870]/35 text-[#9ee0b1]'
                    : 'bg-[#3a1f1f] border-[#ef857d]/35 text-[#f5b4af]'
                }`}
              >
                {actionFeedback.text}
              </div>
            )}

            {/* Player's Living Tribe OR 5-Settler Tribe Creator */}
            {mySurvivors.length > 0 ? (
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e5b869]">
                    {myZone ? `${myZone.label} (${mySurvivors.length})` : `Your Tribe (${mySurvivors.length})`}
                  </span>
                  <span className="text-[11px] text-[#9e9b90]">Click pencil to rename</span>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                  {mySurvivors.map((mem) => {
                    const isEditing = editingId === mem.id;
                    return (
                      <div
                        key={mem.id}
                        className="rounded-lg bg-[#141916] border border-[#f3f1ea]/8 px-2.5 py-2 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                              style={{ backgroundColor: mem.tunicColor }}
                            />
                            {isEditing ? (
                              <form
                                className="flex items-center gap-1.5 flex-1"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const cleaned = editNameValue.trim();
                                  if (cleaned) {
                                    onRenameSurvivor(mem.id, cleaned);
                                  }
                                  setEditingId(null);
                                }}
                              >
                                <input
                                  type="text"
                                  maxLength={24}
                                  value={editNameValue}
                                  onChange={(e) => setEditNameValue(e.target.value)}
                                  autoFocus
                                  className="flex-1 min-w-0 rounded bg-[#1b221e] border border-[#e5b869]/60 px-2 py-0.5 text-xs text-white focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  aria-label="Save name"
                                  className="p-1 rounded bg-[#2d5239] hover:bg-[#376646] text-[#d5f5df] cursor-pointer"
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
                                  <Crown
                                    className="w-3.5 h-3.5 text-[#f2c464] shrink-0"
                                    aria-label="Elected Leader"
                                  />
                                )}
                                <span className="text-xs font-semibold text-[#f5f2ea] truncate">
                                  {mem.name}
                                </span>
                                <span className="text-[11px] text-[#9e9b90] truncate">
                                  {JOB_LABELS[mem.job ?? 'unassigned']}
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
                                aria-label={`Rename ${mem.name}`}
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

                        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px]">
                          {(mem.traits ?? []).map((t, idx) => (
                            <React.Fragment key={t}>
                              {idx > 0 && <span className="text-[#6f6d65]">·</span>}
                              <span
                                className={traitToneClass(t)}
                                title={TRAIT_CATALOG[t]?.summary}
                              >
                                {TRAIT_CATALOG[t]?.name || t}
                              </span>
                            </React.Fragment>
                          ))}
                          <span className="text-[#6f6d65]">·</span>
                          <span className="text-[#a9a69a] truncate">
                            {mem.actionLabel}
                            {mem.partnerName ? ` · Partner: ${mem.partnerName}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-3.5">
                {/* Step 1: Tribe Name & Banner Color */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5b869]">
                    <Shield className="w-3.5 h-3.5" />
                    <span>1. Name Your Tribe</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={zoneLabel}
                      onChange={(e) => setZoneLabel(e.target.value)}
                      placeholder="e.g. Ironwood Clan"
                      className="flex-1 rounded-lg bg-[#131715] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] focus:outline-none focus:border-[#e5b869]"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      {RESIDENT_TUNIC_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTunicColor(hex)}
                          aria-label={`Select tribe color ${hex}`}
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
                </div>

                {/* Step 2: Name 5 Settlers & Roll Random Traits */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5b869]">
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>2. Name Your 5 Settlers & Roll Traits</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRerollTraits}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#26302b] hover:bg-[#324039] text-[11px] text-[#e6e2d6] cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3 text-[#e5b869]" />
                      <span>Reroll Traits</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {squadDraft.map((member, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-[#131715] border border-[#f3f1ea]/10 px-2.5 py-1.5 space-y-1"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                            style={{ backgroundColor: member.tunicColor }}
                          />
                          <span className="text-[11px] font-mono text-[#8e8b80] shrink-0">
                            #{idx + 1}
                          </span>
                          <input
                            type="text"
                            maxLength={24}
                            value={member.name}
                            onChange={(e) => handleDraftNameChange(idx, e.target.value)}
                            placeholder={`Settler ${idx + 1}`}
                            className="flex-1 min-w-0 rounded bg-[#1b211e] border border-[#f3f1ea]/12 px-2 py-1 text-xs text-[#f7f4ec] focus:outline-none focus:border-[#e5b869]"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] pl-5">
                          {member.traits.map((t, tIdx) => (
                            <React.Fragment key={t}>
                              {tIdx > 0 && <span className="text-[#6f6d65]">·</span>}
                              <span
                                className={traitToneClass(t)}
                                title={TRAIT_CATALOG[t]?.summary}
                              >
                                {TRAIT_CATALOG[t]?.name || t}
                              </span>
                            </React.Fragment>
                          ))}
                          <span className="text-[#6f6d65]">—</span>
                          <span className="text-[#969388] truncate">
                            {member.traits
                              .map((t) => TRAIT_CATALOG[t]?.summary)
                              .filter(Boolean)
                              .join('; ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Step 3: Pick an Open Valley Zone OR Place Anywhere */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5b869]">
                      <Compass className="w-3.5 h-3.5" />
                      <span>3. Pick a Valley Zone (or Place Anywhere)</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#969388]">
                      {VALLEY_ZONES.filter((p) => !isPresetClaimed(p)).length} / {VALLEY_ZONES.length} open
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {VALLEY_ZONES.map((preset) => {
                      const taken = isPresetClaimed(preset);
                      const active = selectedPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={taken}
                          onClick={() => {
                            setSelectedPresetId(preset.id);
                            onFocusPosition(preset.x, preset.z);
                          }}
                          title={preset.summary}
                          className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                            taken
                              ? 'bg-[#141816] border-[#f3f1ea]/5 opacity-45 cursor-not-allowed'
                              : active
                                ? 'bg-[#28382d] border-[#e5b869] text-white cursor-pointer'
                                : 'bg-[#141916] border-[#f3f1ea]/10 hover:border-[#f3f1ea]/25 text-[#dedad0] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-medium truncate">{preset.name}</span>
                            <span className="text-[9px] font-mono uppercase text-[#9a978c]">
                              {taken ? 'Taken' : preset.biome === 'iron_hills' ? 'Iron' : preset.biome}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={selectedPresetTaken}
                    onClick={() => {
                      onAutoSpawn(buildDraft(), selectedPreset.x, selectedPreset.z);
                      onFocusPosition(selectedPreset.x, selectedPreset.z);
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] disabled:opacity-50 text-[#171510] font-semibold text-xs cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Found Tribe at {selectedPreset.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onStartSpawnPlacement(buildDraft());
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#28312c] hover:bg-[#333f39] text-[#e6e2d6] font-medium text-xs cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#e5b869]" />
                    <span>Click Map to Place</span>
                  </button>
                </div>
              </div>
            )}

            {/* Manage / Rename / Move Tribe Zone (for players who already founded a tribe) */}
            {mySurvivors.length > 0 && (
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f1ea]">
                    <Shield className="w-3.5 h-3.5 text-[#7fd49c]" />
                    <span>{myZone ? 'Your Protected Tribe Zone' : 'Claim Tribe Zone'}</span>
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
                      Jump to Tribe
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
                      className="px-3 py-1.5 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-xs cursor-pointer whitespace-nowrap"
                    >
                      Save Name
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {RESIDENT_TUNIC_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          setTunicColor(hex);
                          if (myZone) onRenameZone(zoneLabel, hex);
                        }}
                        aria-label={`Change tribe color ${hex}`}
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
                    className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#27382e] hover:bg-[#31483b] border border-[#56b870]/30 text-[#b7ecc6] font-medium text-xs cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{myZone ? 'Relocate Zone' : 'Place Zone on Map'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Tribes Directory */}
        <div className="pt-3 border-t border-[#f3f1ea]/10 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#9e9b90]">
            <span>Tribes in Hearthvale Valley</span>
            <span className="font-mono tabular-nums">
              {homeZones.length} / {VALLEY_ZONES.length} zones · expandable
            </span>
          </div>
          {homeZones.length === 0 ? (
            <div className="text-xs text-[#8f8c82]">
              All 10 valley clearings are open. Sign in with Google to name your tribe and drop your
              first 5 settlers.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {homeZones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => {
                    onFocusZone(zone);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg bg-[#1c221f] hover:bg-[#242c28] border border-[#f3f1ea]/8 px-2.5 py-1.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: zone.color }}
                    />
                    <span className="text-xs font-medium text-[#f3f1ea] truncate">
                      {zone.label}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#9e9b90] truncate shrink-0">
                    {zone.ownerName}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
