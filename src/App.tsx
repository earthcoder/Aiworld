import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { FamilyTreeModal } from './components/FamilyTreeModal';
import { GazetteModal } from './components/GazetteModal';
import { HudOverlay } from './components/HudOverlay';
import { PlayerZoneModal } from './components/PlayerZoneModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  mirrorHomeZoneToFirestore,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  syncPlayerRecordsToFirestore,
} from './firebase';
import { HearthvaleEngine, type PlacementDraft } from './game/engine';
import type { AuthUserInfo, GodTool, HudSnapshot, WeatherMode } from './game/types';

function checkAdminUrlRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('admin') === '1' || window.location.hash === '#admin';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HearthvaleEngine | null>(null);
  const firebaseUserRef = useRef<User | null>(null);
  const lastDraftRef = useRef<PlacementDraft | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dockHidden, setDockHidden] = useState(false);
  const [showClimate, setShowClimate] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [showMinimap, setShowMinimap] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [showPlayerModal, setShowPlayerModal] = useState(false);
  const [showGazetteModal, setShowGazetteModal] = useState(false);
  const [showFamilyTreeModal, setShowFamilyTreeModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(() => checkAdminUrlRoute());
  const [webglLost, setWebglLost] = useState(false);

  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isAdminUser = Boolean(
    authUser?.email && authUser.email.trim().toLowerCase() === 'earthcoder@gmail.com'
  );

  // Listen for #admin hash navigation so the server owner can open the hidden Admin Console anytime
  useEffect(() => {
    const onHash = () => {
      if (checkAdminUrlRoute()) setShowAdminModal(true);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Mount Three.js engine once in an isolated container so React UI never resets WebGL
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new HearthvaleEngine(
      mount,
      (snapshot) => setHud(snapshot),
      () => setWebglLost(true)
    );
    engineRef.current = engine;

    engine.setPlayerActionListener((result) => {
      if (result.ok) {
        const msg =
          result.action === 'spawnSquad'
            ? `Your tribe (${result.survivorIds?.length ?? 5} settlers) has founded "${result.zone?.label || 'its zone'}" in Hearthvale Valley!`
            : result.action === 'renameSurvivor'
              ? 'Settler name updated!'
              : result.action === 'renameZone'
                ? `Tribe renamed to "${result.zone?.label || 'updated'}"!`
                : result.action === 'disbandTribe'
                  ? 'Your tribe disbanded—pick a new zone and customize 5 fresh settlers.'
                  : result.action === 'whisper'
                    ? 'Your quiet whisper drifted into their thoughts.'
                    : result.action === 'spawnSurvivor'
                      ? 'Your AI resident and protected tribe zone have arrived in the valley!'
                      : 'Protected tribe zone updated!';
        setActionFeedback({ ok: true, text: msg });
        if (result.action === 'spawnSquad') {
          setShowPlayerModal(false);
        }

        const fbUser = firebaseUserRef.current;
        if (fbUser) {
          if (result.zone) {
            void mirrorHomeZoneToFirestore(fbUser, result.zone);
          }
          if (
            (result.action === 'spawnSurvivor' || result.action === 'spawnSquad') &&
            lastDraftRef.current
          ) {
            void syncPlayerRecordsToFirestore(fbUser, {
              survivorName: lastDraftRef.current.survivorName,
              tunicColor: lastDraftRef.current.tunicColor,
            });
          }
        }
      } else {
        setActionFeedback({
          ok: false,
          text: result.error || 'Could not complete that action.',
        });
      }
    });

    // If auth resolved before engine mounted, push current token right away
    const existingUser = firebaseUserRef.current;
    if (existingUser) {
      void existingUser
        .getIdToken()
        .then((token) => engine.setAuthSession(token, existingUser.uid))
        .catch(() => {});
    }

    return () => {
      engine.setPlayerActionListener(undefined);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Subscribe to Firebase Google Auth state & keep server WebSocket ID token fresh
  useEffect(() => {
    let refreshTimer = 0;

    const unsubscribe = subscribeToAuth((user) => {
      window.clearInterval(refreshTimer);
      firebaseUserRef.current = user;

      if (!user) {
        setAuthUser(null);
        engineRef.current?.setAuthSession(null, null);
        return;
      }

      const displayName = user.displayName || user.email?.split('@')[0] || 'Traveler';
      setAuthUser({
        uid: user.uid,
        displayName,
        email: user.email,
        photoURL: user.photoURL,
      });
      setAuthError(null);

      const syncToken = async (forceRefresh: boolean) => {
        try {
          const token = await user.getIdToken(forceRefresh);
          engineRef.current?.setAuthSession(token, user.uid);
        } catch {
          // Will retry on next refresh or reconnect
        }
      };

      void syncToken(false);
      void syncPlayerRecordsToFirestore(user);

      // Keep RS256 Firebase ID token fresh for long-running 24/7 sessions
      refreshTimer = window.setInterval(() => {
        void syncToken(true);
      }, 45 * 60 * 1000);
    });

    return () => {
      window.clearInterval(refreshTimer);
      unsubscribe();
    };
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const engine = engineRef.current;
      if (!engine || !hud) return;

      if (hud.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
          if (hud.survivorsSummary.length === 0) {
            setShowPlayerModal(true);
          }
        }
        return;
      }

      if (e.code === 'Escape') {
        if (hud.cinematicMode) {
          engine.setCinematicMode(false);
        } else if (showAdminModal) {
          setShowAdminModal(false);
        } else if (showGazetteModal) {
          setShowGazetteModal(false);
        } else if (showFamilyTreeModal) {
          setShowFamilyTreeModal(false);
        } else if (hud.placementMode !== 'none') {
          engine.cancelPlacementMode();
        } else if (showPlayerModal) {
          setShowPlayerModal(false);
        } else if (hud.inspected) {
          engine.clearInspect();
        }
        return;
      }

      if (hud.phase !== 'playing') return;

      switch (e.key.toLowerCase()) {
        case '1':
          engine.setTool('observe');
          break;
        case '2':
          engine.setTool('tree');
          break;
        case '3':
          engine.setTool('berries');
          break;
        case '4':
          engine.setTool('rock');
          break;
        case '5':
          engine.setTool('crate');
          break;
        case '6':
          engine.setTool('smite');
          break;
        case '7':
          engine.setTool('meteor');
          break;
        case 'h':
          setDockHidden((prev) => !prev);
          break;
        case 'c':
          setShowClimate((prev) => !prev);
          break;
        case 'g':
          setShowMinimap((prev) => !prev);
          break;
        case 'p':
          setShowPlayerModal((prev) => !prev);
          break;
        case '[':
          engine.cycleSurvivor(-1);
          break;
        case ']':
          engine.cycleSurvivor(1);
          break;
        case 'f':
          engine.toggleFollow();
          break;
        case 'm':
          engine.toggleMute();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud, showPlayerModal, showAdminModal, showGazetteModal, showFamilyTreeModal]);

  const handleSelectTool = (tool: GodTool) => engineRef.current?.setTool(tool);
  const handleSelectWeather = (mode: WeatherMode) => engineRef.current?.setWeatherMode(mode);

  const handleSignIn = async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setActionFeedback(null);
    try {
      await signInWithGoogleAccount();
      return true;
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Sign-in popup was closed before finishing.'
          : err instanceof Error && err.message.includes('unauthorized-domain')
            ? 'This domain is not yet added under Firebase Authentication Authorized Domains.'
            : 'Google sign-in could not be completed. Please try again.';
      setAuthError(message);
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setActionFeedback(null);
    try {
      await signOutAccount();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStartSpawnPlacement = (draft: PlacementDraft) => {
    lastDraftRef.current = draft;
    setActionFeedback(null);
    engineRef.current?.startPlacementMode('spawn_agent', draft);
  };

  const handleAutoSpawn = (draft: PlacementDraft, x?: number, z?: number) => {
    lastDraftRef.current = draft;
    setActionFeedback(null);
    const sent = engineRef.current?.requestAutoSpawnSurvivor(draft, x, z);
    if (!sent) {
      setActionFeedback({ ok: false, text: 'Waiting for server connection — try again in a moment.' });
    }
  };

  const handleRenameSurvivor = (survivorId: string, newName: string) => {
    setActionFeedback(null);
    const sent = engineRef.current?.requestRenameSurvivor(survivorId, newName);
    if (!sent) {
      setActionFeedback({ ok: false, text: 'Waiting for server connection — try again in a moment.' });
    }
  };

  const handleRenameZone = (label: string, color?: string) => {
    setActionFeedback(null);
    const sent = engineRef.current?.requestRenameZone(label, color);
    if (!sent) {
      setActionFeedback({ ok: false, text: 'Waiting for server connection — try again in a moment.' });
    }
  };

  const handleStartZoneClaim = (draft: PlacementDraft) => {
    lastDraftRef.current = draft;
    setActionFeedback(null);
    engineRef.current?.startPlacementMode('claim_zone', draft);
  };

  const handleDisbandTribe = () => {
    setActionFeedback(null);
    const sent = engineRef.current?.requestDisbandTribe();
    if (!sent) {
      setActionFeedback({ ok: false, text: 'Waiting for server connection — try again in a moment.' });
    }
  };

  const getAdminAuthToken = useCallback(async () => {
    try {
      return firebaseUserRef.current ? await firebaseUserRef.current.getIdToken() : null;
    } catch {
      return null;
    }
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111513]">
      {/* Isolated WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 w-full h-full ${
          hud?.phase === 'playing' &&
          (hud.activeTool !== 'observe' || hud.placementMode !== 'none')
            ? 'cursor-crosshair'
            : 'cursor-grab'
        }`}
      />

      {/* WebGL Context Lost Graceful Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#121614] p-6 text-center">
          <div className="max-w-sm rounded-2xl bg-[#1a201d] border border-[#f3f1ea]/12 p-6">
            <h2
              className="text-xl font-semibold text-[#f7f4ec] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Graphics Context Paused
            </h2>
            <p className="text-sm text-[#c6c2b6] mb-4">
              The 3D viewport lost its WebGL context. Reload the page to restore Hearthvale.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#e5a94c] text-[#171510] font-semibold text-sm cursor-pointer"
            >
              Reload World
            </button>
          </div>
        </div>
      )}

      {/* Game Shell Overlays */}
      {hud && hud.phase === 'title' && (
        <TitleOverlay
          authUser={authUser}
          authBusy={authBusy}
          authError={authError}
          onStart={() => {
            engineRef.current?.startGame();
            if (hud.survivorsSummary.length === 0) {
              setShowPlayerModal(true);
            }
          }}
          onSignInAndEnter={async () => {
            const ok = await handleSignIn();
            if (ok || firebaseUserRef.current) {
              engineRef.current?.startGame();
              setShowPlayerModal(true);
            }
          }}
        />
      )}

      {hud && hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          authUser={authUser}
          showPlayerModal={showPlayerModal}
          dockHidden={dockHidden}
          showClimate={showClimate}
          showMinimap={showMinimap}
          onToggleDock={() => setDockHidden((v) => !v)}
          onToggleClimate={() => setShowClimate((v) => !v)}
          onToggleMinimap={() => setShowMinimap((v) => !v)}
          onTogglePlayerModal={() => {
            setActionFeedback(null);
            setShowPlayerModal((v) => !v);
          }}
          onOpenGazette={() => setShowGazetteModal(true)}
          onOpenFamilyTree={() => setShowFamilyTreeModal(true)}
          onSelectSurvivor={(id) => engineRef.current?.selectSurvivor(id, true)}
          onCycleSurvivor={(delta) => engineRef.current?.cycleSurvivor(delta)}
          onFocusPosition={(x, z) => engineRef.current?.focusCameraAt(x, z)}
          onCancelPlacement={() => engineRef.current?.cancelPlacementMode()}
          onSelectTool={handleSelectTool}
          onSelectWeather={handleSelectWeather}
          onToggleFollow={() => engineRef.current?.toggleFollow()}
          onToggleCinematic={() => engineRef.current?.toggleCinematicMode()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSetVolume={(vol) => engineRef.current?.setVolume(vol)}
          onReincarnate={() => engineRef.current?.reincarnateSurvivor()}
          onCloseInspect={() => engineRef.current?.clearInspect()}
          onRequestThought={(id) => engineRef.current?.requestSettlerThought(id)}
          onWhisper={(id, msg) => engineRef.current?.whisperToSettler(id, msg)}
          isAdminUser={isAdminUser}
          onOpenAdmin={() => setShowAdminModal(true)}
          onRefreshLocation={() =>
            engineRef.current
              ? engineRef.current.detectLocationAndWeather(true)
              : Promise.resolve({ ok: false, message: 'World not ready' })
          }
          onSearchLocation={(city) =>
            engineRef.current
              ? engineRef.current.setLocationByCity(city)
              : Promise.resolve({ ok: false, message: 'World not ready' })
          }
          onToggleLocationLock={(locked) => engineRef.current?.setLocationLocked(locked)}
        />
      )}

      {hud && hud.phase !== 'title' && showGazetteModal && (
        <GazetteModal
          issues={hud.gazette ?? []}
          chronicle={hud.chronicle}
          currentDay={hud.day}
          currentSeason={hud.season}
          populationCount={hud.survivorsSummary.filter((s) => s.alive).length}
          structuresBuilt={hud.settlement.completedStructures}
          onClose={() => setShowGazetteModal(false)}
        />
      )}

      {hud && hud.phase !== 'title' && showFamilyTreeModal && (
        <FamilyTreeModal
          survivors={hud.survivorsSummary}
          homeZones={hud.homeZones}
          selectedSurvivorId={hud.selectedSurvivorId}
          onSelectSurvivor={(id) => engineRef.current?.selectSurvivor(id, true)}
          onClose={() => setShowFamilyTreeModal(false)}
        />
      )}

      {hud && hud.phase !== 'title' && showPlayerModal && (
        <PlayerZoneModal
          authUser={authUser}
          authBusy={authBusy}
          authError={authError}
          actionFeedback={actionFeedback}
          survivors={hud.survivorsSummary}
          homeZones={hud.homeZones}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onStartSpawnPlacement={handleStartSpawnPlacement}
          onAutoSpawn={handleAutoSpawn}
          onRenameSurvivor={handleRenameSurvivor}
          onRenameZone={handleRenameZone}
          onDisbandTribe={handleDisbandTribe}
          onStartZoneClaim={handleStartZoneClaim}
          onFocusSurvivor={(id) => engineRef.current?.selectSurvivor(id, true)}
          onFocusZone={(zone) => engineRef.current?.focusCameraAt(zone.x, zone.z)}
          onFocusPosition={(x, z) => engineRef.current?.focusCameraAt(x, z)}
          onClose={() => setShowPlayerModal(false)}
        />
      )}

      {showAdminModal && (
        <AdminDashboardModal
          authUser={authUser}
          getAuthToken={getAdminAuthToken}
          onClose={() => {
            setShowAdminModal(false);
            if (window.location.hash === '#admin') {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
          }}
        />
      )}
    </div>
  );
}
