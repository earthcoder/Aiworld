import React, { useMemo } from 'react';
import { Crown, Eye, GitBranch, Heart, Swords, Users, X } from 'lucide-react';
import { JOB_LABELS, type HomeZone, type HudSurvivorSummary } from '../game/types';

interface FamilyTreeModalProps {
  survivors: HudSurvivorSummary[];
  homeZones: HomeZone[];
  selectedSurvivorId: string;
  onSelectSurvivor: (id: string) => void;
  onClose: () => void;
}

export const FamilyTreeModal: React.FC<FamilyTreeModalProps> = ({
  survivors,
  homeZones,
  selectedSurvivorId,
  onSelectSurvivor,
  onClose,
}) => {
  const byId = useMemo(() => {
    const map = new Map<string, HudSurvivorSummary>();
    for (const s of survivors) map.set(s.id, s);
    return map;
  }, [survivors]);

  // Group settlers by splinter camp / tribe zone / valley commons
  const groups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; subtitle: string; color: string; members: HudSurvivorSummary[] }
    >();

    for (const s of survivors) {
      let key = 'valley_commons';
      let title = 'Hearthvale Valley Commons';
      let subtitle = 'Independent valley settlers';
      let color = '#e5a94c';

      if (s.factionName) {
        key = `faction:${s.factionName}`;
        title = s.factionName;
        subtitle = 'Breakaway splinter camp';
        color = '#f59e0b';
      } else if (s.ownerUid) {
        const zone = homeZones.find((z) => z.ownerUid === s.ownerUid);
        key = `owner:${s.ownerUid}`;
        title = zone?.label || `${s.ownerName || 'Settler'}'s Tribe`;
        subtitle = s.ownerName ? `Founded by ${s.ownerName}` : 'Protected valley tribe';
        color = zone?.color || s.tunicColor || '#56b870';
      }

      const existing = map.get(key);
      if (existing) {
        existing.members.push(s);
      } else {
        map.set(key, { key, title, subtitle, color, members: [s] });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.members.length - a.members.length);
  }, [survivors, homeZones]);

  // Precompute children list per parent ID
  const childrenByParent = useMemo(() => {
    const map = new Map<string, HudSurvivorSummary[]>();
    for (const s of survivors) {
      if (s.parentIds) {
        for (const pid of s.parentIds) {
          const list = map.get(pid) ?? [];
          list.push(s);
          map.set(pid, list);
        }
      }
    }
    return map;
  }, [survivors]);

  const aliveCount = survivors.filter((s) => s.alive).length;
  const maxGen = survivors.reduce((m, s) => Math.max(m, s.generation ?? 1), 1);
  const couplesCount = Math.floor(
    survivors.filter((s) => s.alive && s.partnerId).length / 2
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c0b]/82 p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#141917] border border-[#f3f1ea]/16 text-[#f3f1ea] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#f3f1ea]/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitBranch className="w-5 h-5 text-[#9ee0b1] shrink-0" />
            <div className="min-w-0">
              <h2
                className="text-lg sm:text-xl font-semibold text-[#f7f4ec] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Bloodlines &amp; Faction Map
              </h2>
              <p className="text-xs text-[#a9a69a]">
                {aliveCount} living settlers · {groups.length}{' '}
                {groups.length === 1 ? 'camp' : 'camps'} · {couplesCount}{' '}
                {couplesCount === 1 ? 'couple' : 'couples'} · Gen {maxGen}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Family Tree"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {survivors.length === 0 ? (
            <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-6 text-center text-sm text-[#b9b6aa]">
              No settlers have arrived in Hearthvale Valley yet.
            </div>
          ) : (
            groups.map((group) => (
              <div
                key={group.key}
                className="rounded-xl bg-[#191f1c] border border-[#f3f1ea]/10 overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#f3f1ea]/10 flex items-center justify-between gap-2 bg-[#151a17]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                      style={{ backgroundColor: group.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#f7f4ec] truncate">
                        {group.title}
                      </div>
                      <div className="text-[11px] text-[#9e9b8f] truncate">{group.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-[#c4c0b4] shrink-0">
                    <Users className="w-3.5 h-3.5 text-[#9ee0b1]" />
                    <span>{group.members.length}</span>
                  </div>
                </div>

                <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {group.members.map((m) => {
                    const isSelected = m.id === selectedSurvivorId;
                    const children = childrenByParent.get(m.id) ?? [];
                    const relEntries = Object.entries(m.relationships ?? {})
                      .map(([otherId, score]) => ({
                        id: otherId,
                        name: byId.get(otherId)?.name ?? null,
                        score: Math.round(score),
                      }))
                      .filter((r): r is { id: string; name: string; score: number } => Boolean(r.name));
                    const friends = relEntries
                      .filter((r) => r.score >= 25)
                      .sort((a, b) => b.score - a.score)
                      .slice(0, 3);
                    const rivals = relEntries
                      .filter((r) => r.score <= -20)
                      .sort((a, b) => a.score - b.score)
                      .slice(0, 2);

                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 border transition-colors ${
                          isSelected
                            ? 'bg-[#222925] border-[#e5a94c]/60'
                            : 'bg-[#141816] border-[#f3f1ea]/10 hover:border-[#f3f1ea]/22'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#f7f4ec]">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                                style={{ backgroundColor: m.tunicColor }}
                              />
                              {m.isLeader && (
                                <Crown className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
                              )}
                              <span className="truncate">{m.name}</span>
                              <span className="text-[10px] font-mono text-[#9c998d] shrink-0">
                                Gen {m.generation ?? 1}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#b5b2a6] mt-0.5 truncate">
                              {!m.alive
                                ? 'Fallen'
                                : m.lifeStage === 'child'
                                  ? `Child · ${m.actionLabel}`
                                  : `${JOB_LABELS[m.job ?? 'unassigned']} · ${m.actionLabel}`}
                            </div>
                          </div>

                          {m.alive && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectSurvivor(m.id);
                                onClose();
                              }}
                              title={`Focus camera on ${m.name}`}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#232b27] hover:bg-[#e5a94c] text-[#d6d2c6] hover:text-[#151410] text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Focus</span>
                            </button>
                          )}
                        </div>

                        {/* Bloodline & Relationship Links */}
                        <div className="mt-2.5 pt-2 border-t border-[#f3f1ea]/8 space-y-1 text-[11px]">
                          {m.parentNames && (
                            <div className="text-[#ebd083]">
                              Parents: {m.parentNames[0]} &amp; {m.parentNames[1]}
                            </div>
                          )}
                          {m.partnerName && (
                            <div className="flex items-center gap-1 text-[#efb3c8]">
                              <Heart className="w-3 h-3 shrink-0" />
                              <span>Partner: {m.partnerName}</span>
                            </div>
                          )}
                          {children.length > 0 && (
                            <div className="text-[#9ee0b1]">
                              Children: {children.map((c) => c.name).join(', ')}
                            </div>
                          )}
                          {friends.length > 0 && (
                            <div className="text-[#b8d8c2]">
                              Friends:{' '}
                              {friends.map((f) => `${f.name} (+${f.score})`).join(', ')}
                            </div>
                          )}
                          {rivals.length > 0 && (
                            <div className="flex items-center gap-1 text-[#ef857d]">
                              <Swords className="w-3 h-3 shrink-0" />
                              <span>
                                Rivals: {rivals.map((r) => `${r.name} (${r.score})`).join(', ')}
                              </span>
                            </div>
                          )}
                          {!m.parentNames &&
                            !m.partnerName &&
                            children.length === 0 &&
                            friends.length === 0 &&
                            rivals.length === 0 && (
                              <div className="text-[#7f7c72] italic">
                                Settling in — relationships still forming
                              </div>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
