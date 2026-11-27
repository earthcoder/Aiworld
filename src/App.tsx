import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { TitleOverlay } from './components/TitleOverlay';
import { HearthvaleEngine } from './game/engine';
import type { GodTool, HudSnapshot, WeatherMode } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HearthvaleEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dockHidden, setDockHidden] = useState(false);
  const [showClimate, setShowClimate] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [webglLost, setWebglLost] = useState(false);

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

    return () => {
      engine.dispose();
      engineRef.current = null;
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
        }
        return;
      }

      if (e.code === 'Escape') {
        if (hud.inspected) {
          engine.clearInspect();
        } else {
          engine.togglePause();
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
        case ' ':
          e.preventDefault();
          engine.setSpeed(hud.speed === 0 ? 1 : 0);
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
  }, [hud]);

  const handleSelectTool = (tool: GodTool) => engineRef.current?.setTool(tool);
  const handleSelectWeather = (mode: WeatherMode) => engineRef.current?.setWeatherMode(mode);
  const handleSetSpeed = (spd: number) => engineRef.current?.setSpeed(spd);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111513]">
      {/* Isolated WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 w-full h-full ${
          hud?.phase === 'playing' && hud.activeTool !== 'observe' ? 'cursor-crosshair' : 'cursor-grab'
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
        <TitleOverlay onStart={() => engineRef.current?.startGame()} />
      )}

      {hud && hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          dockHidden={dockHidden}
          showClimate={showClimate}
          showMinimap={showMinimap}
          onToggleDock={() => setDockHidden((v) => !v)}
          onToggleClimate={() => setShowClimate((v) => !v)}
          onToggleMinimap={() => setShowMinimap((v) => !v)}
          onSelectTool={handleSelectTool}
          onSelectWeather={handleSelectWeather}
          onSetSpeed={handleSetSpeed}
          onToggleFollow={() => engineRef.current?.toggleFollow()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onResume={() => engineRef.current?.setPaused(false)}
          onReincarnate={() => engineRef.current?.reincarnateSurvivor()}
          onResetWorld={() => engineRef.current?.resetWorld()}
          onCloseInspect={() => engineRef.current?.clearInspect()}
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
    </div>
  );
}
