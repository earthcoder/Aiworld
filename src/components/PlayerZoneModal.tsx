import React, { useEffect, useState } from 'react';
import { Crosshair, LogIn, LogOut, MapPin, Shield, UserPlus, Users, X } from 'lucide-react';
import { RESIDENT_TUNIC_PALETTE } from '../game/ai';
import type { PlacementDraft } from '../game/engine';
import type { AuthUserInfo, HomeZone, HudSurvivorSummary } from '../game/types';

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
  onAutoSpawn: (draft: PlacementDraft) => void;
  onStartZoneClaim: (draft: PlacementDraft) => void;
  onFocusSurvivor: (id: string) => void;
  onFocusZone: (zone: HomeZone) => void;
  onClose: () => void;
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
  onStartZoneClaim,
  onFocusSurvivor,
  onFocusZone,
  onClose,
}) => {
  const mySurvivor = authUser
    ? survivors.find((s) => s.ownerUid === authUser.uid && s.alive) ?? null
    : null;
  const myZone = authUser
    ? homeZones.find((z) => z.ownerUid === authUser.uid) ?? null
    : null;

  const defaultFirst = authUser?.displayName?.split(/\s+/)[0] || 'Lyra';
  const [survivorName, setSurvivorName] = useState(mySurvivor?.name || defaultFirst);
  const [zoneLabel, setZoneLabel] = useState(
    myZone?.label || `${defaultFirst}'s Homestead`
  );
  const [tunicColor, setTunicColor] = useState(
    mySurvivor?.tunicColor || myZone?.color || RESIDENT_TUNIC_PALETTE[3]
  );

  useEffect(() => {
    if (myZone) {
      setZoneLabel(myZone.label);
      setTunicColor(myZone.color);
    } else if (authUser) {
      const first = authUser.displayName.split(/\s+/)[0] || 'Traveler';
      setZoneLabel(`${first}'s Homestead`);
    }
    if (mySurvivor) {
      setSurvivorName(mySurvivor.name);
      setTunicColor(mySurvivor.tunicColor);
    }
  }, [authUser, mySurvivor, myZone]);

  const buildDraft = (): PlacementDraft => ({
    survivorName: survivorName.trim().slice(0, 24) || defaultFirst,
    tunicColor,
    zoneLabel: zoneLabel.trim().slice(0, 32) || `${defaultFirst}'s Homestead`,
  });

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0c0f0e]/74 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#161b18] border border-[#f3f1ea]/14 p-5 text-[#f3f1ea] max-h-[88vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#f3f1ea]/10">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#e5b869]" />
            <h2
              className="text-lg font-semibold text-[#f7f4ec]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Players & Protected Home Zones
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Players and Zones modal"
            className="p-1 rounded-lg text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Section */}
        {!authUser ? (
          <div className="py-4 space-y-4">
            <p className="text-xs text-[#c6c2b6] leading-relaxed">
              Sign in with your Google account to add your own autonomous AI resident to Hearthvale and claim a protected Home Zone. Other players cannot use God Tools inside your Home Zone, while residents remain free to roam, trade, and start families across the valley.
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
                  <div className="text-[11px] text-[#9e9b90] truncate">
                    {authUser.email}
                  </div>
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

            {/* Player's AI Resident */}
            {mySurvivor ? (
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                      style={{ backgroundColor: mySurvivor.tunicColor }}
                    />
                    <span className="text-sm font-semibold text-[#f7f4ec] truncate">
                      {mySurvivor.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusSurvivor(mySurvivor.id);
                      onClose();
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2a332e] hover:bg-[#36423c] text-xs text-[#e5b869] cursor-pointer shrink-0"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Focus</span>
                  </button>
                </div>
                <div className="text-xs text-[#b9b6aa]">
                  {mySurvivor.actionLabel}
                  {mySurvivor.partnerName ? ` · Partner: ${mySurvivor.partnerName}` : ''}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5b869]">
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Your AI Resident & Home Zone</span>
                </div>

                <div className="space-y-2">
                  <label className="block">
                    <span className="text-[11px] text-[#b5b2a6]">Resident Name</span>
                    <input
                      type="text"
                      maxLength={24}
                      value={survivorName}
                      onChange={(e) => setSurvivorName(e.target.value)}
                      placeholder="e.g. Lyra"
                      className="mt-1 w-full rounded-lg bg-[#131715] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] focus:outline-none focus:border-[#e5b869]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-[#b5b2a6]">Home Zone Name</span>
                    <input
                      type="text"
                      maxLength={32}
                      value={zoneLabel}
                      onChange={(e) => setZoneLabel(e.target.value)}
                      placeholder="e.g. North Clearing"
                      className="mt-1 w-full rounded-lg bg-[#131715] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] focus:outline-none focus:border-[#e5b869]"
                    />
                  </label>

                  <div>
                    <span className="text-[11px] text-[#b5b2a6]">Tunic & Territory Color</span>
                    <div className="mt-1.5 flex items-center gap-2">
                      {RESIDENT_TUNIC_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTunicColor(hex)}
                          aria-label={`Select color ${hex}`}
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

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onStartSpawnPlacement(buildDraft());
                      onClose();
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-xs cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pick Spot on Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAutoSpawn(buildDraft())}
                    className="py-2 px-3 rounded-lg bg-[#28312c] hover:bg-[#333f39] text-[#e6e2d6] font-medium text-xs cursor-pointer whitespace-nowrap"
                  >
                    Auto-Place
                  </button>
                </div>
              </div>
            )}

            {/* Claim or Move Protected Home Zone */}
            <div className="rounded-xl bg-[#1c221f] border border-[#f3f1ea]/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f1ea]">
                  <Shield className="w-3.5 h-3.5 text-[#7fd49c]" />
                  <span>{myZone ? 'Your Protected Home Zone' : 'Claim Protected Home Zone'}</span>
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
                    Jump to Zone
                  </button>
                )}
              </div>

              {mySurvivor && (
                <input
                  type="text"
                  maxLength={32}
                  value={zoneLabel}
                  onChange={(e) => setZoneLabel(e.target.value)}
                  placeholder="Home Zone Name"
                  className="w-full rounded-lg bg-[#131715] border border-[#f3f1ea]/14 px-2.5 py-1.5 text-xs text-[#f3f1ea] focus:outline-none focus:border-[#e5b869]"
                />
              )}

              <button
                type="button"
                onClick={() => {
                  onStartZoneClaim(buildDraft());
                  onClose();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#27382e] hover:bg-[#31483b] border border-[#56b870]/30 text-[#b7ecc6] font-medium text-xs cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{myZone ? 'Move Home Zone on Map' : 'Place Home Zone on Map'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Active Home Zones Directory */}
        <div className="pt-3 border-t border-[#f3f1ea]/10 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#9e9b90]">
            <span>Active Valley Home Zones</span>
            <span className="font-mono tabular-nums">{homeZones.length}</span>
          </div>
          {homeZones.length === 0 ? (
            <div className="text-xs text-[#8f8c82]">
              No protected Home Zones claimed yet. Sign in to claim your own corner of Hearthvale.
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
                    <span className="text-xs text-[#f3f1ea] truncate">{zone.label}</span>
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
