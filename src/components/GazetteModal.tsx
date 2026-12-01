import React, { useMemo, useState } from 'react';
import { Newspaper, Sparkles, X } from 'lucide-react';
import type { ChronicleEntry, GazetteIssue, SeasonType } from '../game/types';

interface GazetteModalProps {
  issues: GazetteIssue[];
  chronicle: ChronicleEntry[];
  currentDay: number;
  currentSeason: SeasonType;
  populationCount: number;
  structuresBuilt: number;
  onClose: () => void;
}

export const GazetteModal: React.FC<GazetteModalProps> = ({
  issues,
  chronicle,
  currentDay,
  currentSeason,
  populationCount,
  structuresBuilt,
  onClose,
}) => {
  const sortedIssues = useMemo(
    () => [...issues].sort((a, b) => b.day - a.day),
    [issues]
  );

  // Build a live "Today's Draft" issue if today isn't published yet
  const liveIssue: GazetteIssue = useMemo(() => {
    const todayEntries = chronicle.filter((c) => c.day === currentDay);
    const highlights = (todayEntries.length > 0 ? todayEntries : chronicle)
      .slice(0, 6)
      .map((c) => `[${c.timeStr}] ${c.text}`);
    const headline =
      todayEntries[0]?.text
        ? todayEntries[0].text.slice(0, 84)
        : `Day ${currentDay} Dawns Across Hearthvale Valley`;
    return {
      day: currentDay,
      season: currentSeason,
      headline,
      summary:
        todayEntries.length > 0
          ? `${populationCount} residents and ${structuresBuilt} completed structures mark this ${currentSeason} edition as life continues to unfold in real time.`
          : `A calm ${currentSeason} stretch in the valley with ${populationCount} settlers tending hearths, exploring the hills, and shaping their homesteads.`,
      highlights:
        highlights.length > 0
          ? highlights
          : ['Settlers are settling into the valley — check back as new stories unfold.'],
      createdAtMs: Date.now(),
    };
  }, [chronicle, currentDay, currentSeason, populationCount, structuresBuilt]);

  const hasArchivedToday = sortedIssues.some((i) => i.day === currentDay);
  const allIssues = useMemo(
    () => (hasArchivedToday ? sortedIssues : [liveIssue, ...sortedIssues]),
    [sortedIssues, liveIssue, hasArchivedToday]
  );

  const [selectedDay, setSelectedDay] = useState<number>(allIssues[0]?.day ?? currentDay);
  const activeIssue = allIssues.find((i) => i.day === selectedDay) ?? allIssues[0] ?? liveIssue;
  const isLiveEdition = !hasArchivedToday && activeIssue.day === currentDay;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c0b]/82 p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#151815] border border-[#e5d8b8]/22 text-[#f3efe4] shadow-2xl">
        {/* Editorial Masthead */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b-2 border-[#e5d8b8]/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Newspaper className="w-5 h-5 text-[#e5b869] shrink-0" />
              <div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-[#b8ae97]">
                  Independent Chronicle of the Valley
                </div>
                <h2
                  className="text-xl sm:text-2xl font-semibold text-[#faf5e8] tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  The Hearthvale Gazette
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Gazette"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#a9a495] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#e5d8b8]/12 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#b5ae9d]">
            <span>
              Day {activeIssue.day} Edition ·{' '}
              <span className="capitalize text-[#e5b869]">{activeIssue.season}</span>
              {isLiveEdition ? ' · Live Wire' : ' · Archived Print'}
            </span>
            <span>
              {populationCount} Settlers · {structuresBuilt} Built
            </span>
          </div>
        </div>

        {/* Archive Issue Selector */}
        {allIssues.length > 1 && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-[#f3f1ea]/10 flex items-center gap-1.5 overflow-x-auto bg-[#111412]">
            {allIssues.map((issue) => {
              const active = issue.day === activeIssue.day;
              return (
                <button
                  key={`day-${issue.day}`}
                  type="button"
                  onClick={() => setSelectedDay(issue.day)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#e5a94c] text-[#171510] font-semibold'
                      : 'bg-[#1d221f] text-[#c2bdb0] hover:bg-[#272e2a] hover:text-white'
                  }`}
                >
                  Day {issue.day}
                  {!hasArchivedToday && issue.day === currentDay ? ' (Live)' : ''}
                </button>
              );
            })}
          </div>
        )}

        {/* Main Front-Page Story */}
        <div className="px-5 sm:px-6 py-5 space-y-5">
          <div className="space-y-2 pb-4 border-b border-[#f3f1ea]/10">
            <h3
              className="text-xl sm:text-2xl font-semibold leading-snug text-[#fbf7ec]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeIssue.headline}
            </h3>
            <p className="text-sm text-[#cec8b8] leading-relaxed">{activeIssue.summary}</p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#e5b869] font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Valley Dispatches</span>
            </div>
            <ul className="divide-y divide-[#f3f1ea]/8">
              {activeIssue.highlights.map((item, idx) => (
                <li
                  key={`day-${activeIssue.day}-h-${idx}`}
                  className="py-2.5 text-xs sm:text-sm text-[#e3dfd2] leading-relaxed flex gap-2.5"
                >
                  <span className="font-mono text-[#e5a94c] shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
