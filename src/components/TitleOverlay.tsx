import React from 'react';
import { LogIn, UserCheck } from 'lucide-react';
import type { AuthUserInfo } from '../game/types';

interface TitleOverlayProps {
  authUser: AuthUserInfo | null;
  authBusy: boolean;
  authError: string | null;
  onStart: () => void;
  onSignInAndEnter: () => Promise<void>;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  authUser,
  authBusy,
  authError,
  onStart,
  onSignInAndEnter,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 sm:p-12">
      {/* Soft top-to-bottom readability scrim without backdrop-filter */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(105deg, rgba(14,18,16,0.82) 0%, rgba(14,18,16,0.46) 44%, rgba(14,18,16,0.08) 100%)',
        }}
      />

      {/* Top quiet domain mark */}
      <div className="relative z-10 flex items-center gap-3 text-xs tracking-wide text-[#d8d4c8]">
        <span>Autonomous 3D Survival</span>
        <span aria-hidden="true">·</span>
        <span>God Sandbox</span>
      </div>

      {/* Main Title Lockup over calm negative space */}
      <div className="relative z-10 max-w-lg my-auto">
        <div className="flex items-center gap-4 mb-5">
          {/* Bespoke Inline SVG Hearthvale Emblem */}
          <svg
            width="54"
            height="54"
            viewBox="0 0 54 54"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="51"
              height="51"
              rx="12"
              fill="#171d1a"
              stroke="#e5b869"
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            {/* Sun arc */}
            <circle cx="35" cy="17" r="6" fill="#e5b869" fillOpacity="0.9" />
            {/* Mountain ridges */}
            <path d="M8 39L21 20L32 34L38 26L46 39H8Z" fill="#355240" />
            <path d="M16 39L26 24L36 39H16Z" fill="#4f7458" />
            {/* Hearth flame center */}
            <path
              d="M27 31C27 31 23 35.2 23 38.2C23 40.4 24.8 42 27 42C29.2 42 31 40.4 31 38.2C31 35.2 27 31 27 31Z"
              fill="#f59e0b"
            />
            <path
              d="M27 35C27 35 25.2 37.2 25.2 38.8C25.2 39.8 26 40.6 27 40.6C28 40.6 28.8 39.8 28.8 38.8C28.8 37.2 27 35 27 35Z"
              fill="#fef08a"
            />
          </svg>
          <div>
            <h1
              className="text-5xl sm:text-6xl font-semibold tracking-tight text-[#f7f4ec] leading-none"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Hearthvale
            </h1>
          </div>
        </div>

        <p className="text-base sm:text-lg text-[#e0dcd0] leading-relaxed mb-8 max-w-md">
          A shared real-time survival valley with 10 open clearings for friends and tribes—where
          autonomous settlers with random traits dig, craft, hunt wildlife, vote for leaders, fall
          in love, or clash 24/7.
        </p>

        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="px-7 py-3.5 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] active:scale-[0.98] text-[#171510] font-semibold text-sm tracking-wide transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d08a] whitespace-nowrap"
          >
            Enter World
          </button>

          {authUser ? (
            <button
              type="button"
              onClick={onStart}
              className="flex items-center gap-2 px-4 py-3.5 rounded-xl bg-[#1a2921]/92 hover:bg-[#22362b] border border-[#56b870]/35 text-[#c8f0d4] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 text-[#7fd49c]" />
              <span>Signed in as {authUser.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignInAndEnter()}
              className="flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#19201d]/92 hover:bg-[#232d28] disabled:opacity-60 border border-[#f3f1ea]/18 text-[#f3f1ea] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 text-[#e5b869]" />
              <span>{authBusy ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>

        {authError && (
          <div className="pointer-events-auto mt-3 max-w-md rounded-lg bg-[#3a1f1f]/95 border border-[#ef857d]/35 px-3 py-2 text-xs text-[#f5b4af]">
            {authError}
          </div>
        )}
      </div>

      {/* Single flat control-hint line */}
      <div className="relative z-10 text-xs text-[#c9c5b8] tracking-wide">
        Drag Orbit · Scroll Zoom · 1–7 Powers · P Sign In & Zones · [ ] Switch Residents · Space Pause
      </div>
    </div>
  );
};
