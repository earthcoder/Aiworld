import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Brain,
  Download,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ActiveWorldEvent, AuthUserInfo, BrainStatus, SeasonType } from '../game/types';

interface AdminTelemetry {
  status: string;
  day: number;
  season?: SeasonType;
  seasonOverride?: SeasonType | null;
  activeWorldEvent?: ActiveWorldEvent | null;
  locationName: string;
  weather: string;
  temperatureC: number;
  survivorCount: number;
  wildlifeCount: number;
  leaderName: string | null;
  homeZoneCount: number;
  structuresBuilt: number;
  connectedObservers: number;
  uptimeSec: number;
  speed: number;
  weatherMode: string;
  saveFileBytes: number;
  brain: BrainStatus;
  survivorList?: {
    id: string;
    name: string;
    alive: boolean;
    lifeStage: 'child' | 'adult';
    factionName: string | null;
    actionLabel: string;
    ageDays: number;
  }[];
}

interface AdminDashboardModalProps {
  authUser: AuthUserInfo | null;
  getAuthToken: () => Promise<string | null>;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${sec % 60}s`;
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  authUser,
  getAuthToken,
  onClose,
}) => {
  const [adminSecret, setAdminSecret] = useState('');
  const [telemetry, setTelemetry] = useState<AdminTelemetry | null>(null);
  const [actor, setActor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [intervalDraft, setIntervalDraft] = useState<number>(75);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const getAuthTokenRef = useRef(getAuthToken);
  getAuthTokenRef.current = getAuthToken;
  const adminSecretRef = useRef(adminSecret);
  adminSecretRef.current = adminSecret;
  const intervalDirtyRef = useRef(false);

  const buildHeaders = useCallback(async (secretOverride?: string): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    const secret = (secretOverride ?? adminSecretRef.current).trim();
    if (secret) {
      headers['X-Admin-Secret'] = secret;
    }
    const token = await getAuthTokenRef.current();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, []);

  const loadTelemetry = useCallback(
    async (secretOverride?: string, forceSyncInterval = false) => {
      setLoading(true);
      setError(null);
      try {
        const headers = await buildHeaders(secretOverride);
        const res = await fetch('/api/admin/status', { headers });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setTelemetry(null);
          setActor(null);
          setError(data?.error || `Admin access denied (HTTP ${res.status}).`);
          return;
        }
        setTelemetry(data.world as AdminTelemetry);
        setActor(typeof data.actor === 'string' ? data.actor : 'admin');
        if (
          typeof data.world?.brain?.intervalSec === 'number' &&
          (forceSyncInterval || !intervalDirtyRef.current)
        ) {
          setIntervalDraft(data.world.brain.intervalSec);
        }
      } catch {
        setError('Could not reach the server admin endpoint.');
      } finally {
        setLoading(false);
      }
    },
    [buildHeaders]
  );

  useEffect(() => {
    void loadTelemetry(undefined, true);
  }, [loadTelemetry, authUser?.uid]);

  const updateConfig = async (patch: {
    brainPaused?: boolean;
    brainIntervalSec?: number;
    idleSleepEnabled?: boolean;
    batchModeEnabled?: boolean;
    speed?: number;
  }) => {
    setBusyAction('config');
    setError(null);
    setNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Failed to update admin settings.');
        return;
      }
      setTelemetry(data.world as AdminTelemetry);
      if (typeof data.world?.brain?.intervalSec === 'number') {
        intervalDirtyRef.current = false;
        setIntervalDraft(data.world.brain.intervalSec);
      }
      setNotice('Server settings updated.');
    } catch {
      setError('Network error while updating settings.');
    } finally {
      setBusyAction(null);
    }
  };

  const triggerAdminEvent = async (payload: {
    eventKind?: 'festival' | 'merchant' | 'bear' | 'harvest' | 'heatwave' | 'blizzard' | 'clear';
    seasonOverride?: SeasonType | 'auto';
  }) => {
    setBusyAction('event');
    setError(null);
    setNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch('/api/admin/event', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Failed to trigger world event.');
        return;
      }
      setTelemetry(data.world as AdminTelemetry);
      setNotice(
        payload.seasonOverride
          ? payload.seasonOverride === 'auto'
            ? 'Season returned to natural calendar progression.'
            : `Valley season switched to ${payload.seasonOverride}.`
          : payload.eventKind === 'clear'
            ? 'Active valley event cleared.'
            : `Triggered ${payload.eventKind} event across Hearthvale Valley.`
      );
    } catch {
      setError('Network error while triggering event.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadBackup = async () => {
    setBusyAction('backup');
    setError(null);
    setNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch('/api/admin/backup', { headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setError(errData?.error || 'Failed to export backup.');
        return;
      }
      const text = await res.text();
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hearthvale-backup-day${telemetry?.day ?? 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('World JSON backup downloaded.');
    } catch {
      setError('Could not download backup.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Backup file exceeds 2 MB limit.');
      return;
    }
    setBusyAction('restore');
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      JSON.parse(text); // Quick client-side syntax check before upload
      const headers = await buildHeaders();
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: text,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Failed to restore world snapshot.');
        return;
      }
      setTelemetry(data.world as AdminTelemetry);
      setNotice(`Restored backup (${file.name}) cleanly.`);
    } catch {
      setError('Invalid JSON backup file or network error.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmedReset = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setBusyAction('reset');
    setError(null);
    setNotice(null);
    try {
      const headers = await buildHeaders();
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Reset request rejected.');
        return;
      }
      setResetConfirmText('');
      setNotice('Hearthvale Valley has been reset to a fresh wilderness.');
      await loadTelemetry();
    } catch {
      setError('Network error while resetting world.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c0b]/82 p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141917] border border-[#f3f1ea]/16 text-[#f3f1ea] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#f3f1ea]/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#e5a94c] shrink-0" />
            <div className="min-w-0">
              <h2
                className="text-lg font-semibold text-[#f7f4ec] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Hearthvale Admin Console
              </h2>
              <p className="text-xs text-[#a9a69a] truncate">
                {actor
                  ? `Authenticated as ${actor}`
                  : authUser?.email
                    ? `Signed in as ${authUser.email}`
                    : 'Server-verified admin access required'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadTelemetry()}
              disabled={loading}
              title="Refresh telemetry"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#222925] hover:bg-[#2d3631] text-[#d6d2c6] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin dashboard"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {error && (
            <div className="rounded-xl bg-[#2a1717] border border-[#e05252]/40 px-3.5 py-2.5 text-[#f4b4b4]">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-[#16271d] border border-[#56b870]/40 px-3.5 py-2.5 text-[#9ee0b1]">
              {notice}
            </div>
          )}

          {/* Unlock via Admin Secret when not signed in as ADMIN_EMAIL */}
          {!telemetry && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadTelemetry(adminSecret);
              }}
              className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/12 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-[#e5b869] font-medium">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Admin Authentication</span>
              </div>
              <p className="text-[#b8b5a9] leading-relaxed">
                Sign in with the configured admin Google account or enter your server{' '}
                <code className="text-[#e7e3d8] font-mono">ADMIN_SECRET</code> token to unlock
                controls.
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={adminSecret}
                  onChange={(e) => setAdminSecret(e.target.value)}
                  placeholder="Enter server ADMIN_SECRET"
                  autoComplete="off"
                  className="flex-1 min-h-[42px] rounded-lg bg-[#101412] border border-[#f3f1ea]/15 px-3 text-sm text-[#f7f4ec] focus:outline-none focus:border-[#e5a94c]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[42px] px-4 rounded-lg bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {loading ? 'Checking…' : 'Unlock'}
                </button>
              </div>
            </form>
          )}

          {telemetry && (
            <>
              {/* Section 1: World & Gemini Usage Telemetry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c998d]">
                    World Clock
                  </div>
                  <div className="text-base font-semibold font-mono tabular-nums text-[#f7f4ec] mt-0.5">
                    Day {telemetry.day}
                  </div>
                  <div className="text-[11px] text-[#9ee0b1] capitalize">
                    {telemetry.season || 'spring'} · {telemetry.temperatureC}°C
                  </div>
                </div>

                <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c998d]">
                    Population
                  </div>
                  <div className="text-base font-semibold font-mono tabular-nums text-[#f7f4ec] mt-0.5">
                    {telemetry.survivorCount} Settlers
                  </div>
                  <div className="text-[11px] text-[#b9b6aa]">
                    {telemetry.structuresBuilt} Built · {telemetry.connectedObservers} Live
                  </div>
                </div>

                <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c998d]">
                    AI Reflections
                  </div>
                  <div className="text-base font-semibold font-mono tabular-nums text-[#e5b869] mt-0.5">
                    {telemetry.brain.totalThoughts}
                  </div>
                  <div className="text-[11px] text-[#b9b6aa]">
                    Today: {telemetry.brain.callsToday ?? 0} calls
                  </div>
                </div>

                <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#9c998d]">
                    Est. AI Cost
                  </div>
                  <div className="text-base font-semibold font-mono tabular-nums text-[#7fd49c] mt-0.5">
                    ${(telemetry.brain.estimatedCostUsd ?? 0).toFixed(4)}
                  </div>
                  <div className="text-[11px] text-[#b9b6aa] font-mono tabular-nums">
                    {Math.round(((telemetry.brain.totalInputTokens ?? 0) + (telemetry.brain.totalOutputTokens ?? 0)) / 1000)}k tok
                  </div>
                </div>
              </div>

              {/* Section 2: Gemini Brain & Simulation Controls */}
              <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[#f7f4ec]">
                    <Brain className="w-4 h-4 text-[#e5b869]" />
                    <span>Autonomous AI & Simulation Controls</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#a9a69a]">
                    Model: {telemetry.brain.model} · Save: {formatBytes(telemetry.saveFileBytes)} · Up{' '}
                    {formatUptime(telemetry.uptimeSec)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void updateConfig({ brainPaused: !telemetry.brain.paused })}
                    className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl font-semibold cursor-pointer transition-colors ${
                      telemetry.brain.paused
                        ? 'bg-[#2f7d55] hover:bg-[#389164] text-white'
                        : 'bg-[#2a312d] hover:bg-[#36403b] text-[#f3f1ea]'
                    }`}
                  >
                    {telemetry.brain.paused ? (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Resume AI Brain</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pause AI Brain</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void updateConfig({ speed: telemetry.speed === 0 ? 1 : 0 })}
                    className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl font-semibold cursor-pointer transition-colors ${
                      telemetry.speed === 0
                        ? 'bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510]'
                        : 'bg-[#2a312d] hover:bg-[#36403b] text-[#f3f1ea]'
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    <span>{telemetry.speed === 0 ? 'Resume Simulation (1:1)' : 'Pause World Sim'}</span>
                  </button>
                </div>

                {/* Brain Reflection Interval Slider */}
                <div className="space-y-1.5 pt-1 border-t border-[#f3f1ea]/8">
                  <div className="flex items-center justify-between text-[#c8c4b8]">
                    <span>AI Thought Interval per Settler</span>
                    <span className="font-mono tabular-nums text-[#e5b869] font-medium">
                      {intervalDraft}s
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={15}
                      max={300}
                      step={5}
                      value={intervalDraft}
                      onChange={(e) => {
                        intervalDirtyRef.current = true;
                        setIntervalDraft(Number(e.target.value));
                      }}
                      className="flex-1 accent-[#e5a94c]"
                    />
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void updateConfig({ brainIntervalSec: intervalDraft })}
                      className="min-h-[36px] px-3 rounded-lg bg-[#25382e] hover:bg-[#2f473b] text-[#9ee0b1] font-medium cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {/* AI Cost & Rate-Limit Saver Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#f3f1ea]/8">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void updateConfig({
                        idleSleepEnabled: !(telemetry.brain.idleSleepEnabled ?? true),
                      })
                    }
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-left border transition-colors cursor-pointer ${
                      (telemetry.brain.idleSleepEnabled ?? true)
                        ? 'bg-[#1a2b22] border-[#56b870]/40 text-[#b7ecc6]'
                        : 'bg-[#222825] border-[#f3f1ea]/12 text-[#b8b5a9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-xs">
                      <span>Idle Sleep (0 Viewers)</span>
                      <span className="font-mono text-[10px]">
                        {(telemetry.brain.idleSleepEnabled ?? true)
                          ? telemetry.brain.idleSleeping
                            ? 'SLEEPING'
                            : 'ON'
                          : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      Pauses Gemini calls when nobody is watching
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void updateConfig({
                        batchModeEnabled: !(telemetry.brain.batchModeEnabled ?? true),
                      })
                    }
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-left border transition-colors cursor-pointer ${
                      (telemetry.brain.batchModeEnabled ?? true)
                        ? 'bg-[#1a2b22] border-[#56b870]/40 text-[#b7ecc6]'
                        : 'bg-[#222825] border-[#f3f1ea]/12 text-[#b8b5a9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-xs">
                      <span>Batch Thoughts (4x Saver)</span>
                      <span className="font-mono text-[10px]">
                        {(telemetry.brain.batchModeEnabled ?? true) ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[10px] opacity-80 mt-0.5">
                      Combines up to 4 settlers per Gemini request
                    </div>
                  </button>
                </div>

                {telemetry.brain.lastError && (
                  <div className="text-[11px] text-[#e7c58a] bg-[#241d15] border border-[#e5a94c]/25 rounded-lg px-3 py-2">
                    Last AI status note: {telemetry.brain.lastError}
                  </div>
                )}
              </div>

              {/* Section 3: World Events & Season Preview */}
              <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[#f7f4ec]">
                    <Sparkles className="w-4 h-4 text-[#e5b869]" />
                    <span>World Events &amp; Season Control</span>
                  </div>
                  {telemetry.activeWorldEvent && (
                    <span className="text-[11px] text-[#f2d07b] font-medium">
                      Active: {telemetry.activeWorldEvent.title}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'festival', label: 'Festival' },
                      { id: 'merchant', label: 'Merchant' },
                      { id: 'harvest', label: 'Bountiful Harvest' },
                      { id: 'bear', label: 'Grizzly Bear' },
                      { id: 'heatwave', label: 'Heatwave' },
                      { id: 'blizzard', label: 'Blizzard' },
                      { id: 'clear', label: 'Clear Event' },
                    ] as const
                  ).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void triggerAdminEvent({ eventKind: ev.id })}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        ev.id === 'clear'
                          ? 'bg-[#2a2524] hover:bg-[#3a312f] text-[#e5c2bd]'
                          : 'bg-[#242c28] hover:bg-[#313d37] text-[#ebe7dc]'
                      }`}
                    >
                      {ev.label}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#f3f1ea]/8 space-y-1.5">
                  <div className="text-[11px] text-[#b8b5a9]">
                    Season Override ({telemetry.seasonOverride ? `Locked: ${telemetry.seasonOverride}` : `Auto: ${telemetry.season || 'spring'}`})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['auto', 'spring', 'summer', 'autumn', 'winter'] as const).map((sKey) => {
                      const active =
                        sKey === 'auto'
                          ? !telemetry.seasonOverride
                          : telemetry.seasonOverride === sKey;
                      return (
                        <button
                          key={sKey}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void triggerAdminEvent({ seasonOverride: sKey })}
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs capitalize font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#e5a94c] text-[#171510] font-semibold'
                              : 'bg-[#222925] hover:bg-[#2d3631] text-[#d4d0c5]'
                          }`}
                        >
                          {sKey}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Section 4: Backup & Restore */}
              <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-4 space-y-3">
                <div className="font-semibold text-sm text-[#f7f4ec]">World Save Backup & Restore</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDownloadBackup()}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#24322b] hover:bg-[#2d4036] text-[#9ee0b1] font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Backup (.json)</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#272c2f] hover:bg-[#333a3e] text-[#dce7ef] font-semibold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Restore Backup (.json)</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleRestoreFile(e)}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Section 4: Active Settlers Overview */}
              {telemetry.survivorList && telemetry.survivorList.length > 0 && (
                <div className="rounded-xl bg-[#1a201d] border border-[#f3f1ea]/10 p-4 space-y-2">
                  <div className="font-semibold text-sm text-[#f7f4ec]">
                    Valley Residents ({telemetry.survivorList.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-[#f3f1ea]/8">
                    {telemetry.survivorList.map((r) => (
                      <div key={r.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-[#f3f1ea]">{r.name}</span>
                          {r.lifeStage === 'child' && (
                            <span className="ml-1.5 text-[10px] text-[#ebd083]">Child</span>
                          )}
                          {r.factionName && (
                            <span className="ml-1.5 text-[10px] text-[#9ee0b1]">
                              [{r.factionName}]
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#a9a69a] truncate max-w-[50%]">
                          {r.alive ? r.actionLabel : 'Fallen'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 5: Danger Zone — Confirmed World Reset */}
              <div className="rounded-xl bg-[#241616] border border-[#e05252]/30 p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-sm text-[#f4b4b4]">
                  <RotateCcw className="w-4 h-4" />
                  <span>Danger Zone — Reset Hearthvale Valley</span>
                </div>
                <p className="text-[#d2b3b3]">
                  Type <code className="font-mono font-semibold text-white">RESET</code> below to
                  wipe all settlers and structures back to pristine wilderness. Download a backup
                  first.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={resetConfirmText}
                    onChange={(e) => setResetConfirmText(e.target.value)}
                    placeholder="Type RESET to confirm"
                    className="flex-1 min-h-[40px] rounded-lg bg-[#140d0d] border border-[#e05252]/35 px-3 text-sm text-white focus:outline-none focus:border-[#e05252]"
                  />
                  <button
                    type="button"
                    disabled={
                      busyAction !== null || resetConfirmText.trim().toUpperCase() !== 'RESET'
                    }
                    onClick={() => void handleConfirmedReset()}
                    className={`min-h-[40px] px-4 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                      resetConfirmText.trim().toUpperCase() === 'RESET'
                        ? 'bg-[#b93838] hover:bg-[#cf4040] text-white cursor-pointer'
                        : 'bg-[#332222] text-[#8a6c6c] cursor-not-allowed'
                    }`}
                  >
                    Reset World
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
