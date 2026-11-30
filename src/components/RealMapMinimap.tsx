import React, { useMemo } from 'react';
import { Compass, X } from 'lucide-react';
import type { HudMapData } from '../game/types';
import {
  getLakePolygon,
  getRiverPolyline,
  PLAYABLE_RADIUS,
  VALLEY_ZONES,
} from '../game/terrainMath';

interface RealMapMinimapProps {
  mapData: HudMapData;
  onClose: () => void;
  onSelectSurvivor?: (id: string) => void;
  onFocusPosition?: (x: number, z: number) => void;
}

function toSvgPoints(pts: [number, number][]): string {
  return pts.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ');
}

export const RealMapMinimap: React.FC<RealMapMinimapProps> = ({
  mapData,
  onClose,
  onSelectSurvivor,
  onFocusPosition,
}) => {
  const { survivorX, survivorZ, survivors, homeZones, structures } = mapData;
  const radius = mapData.playableRadius || PLAYABLE_RADIUS;
  const viewExtent = radius + 8;
  const aliveResidents = survivors.filter((res) => res.alive);

  const riverPts = useMemo(() => toSvgPoints(getRiverPolyline()), []);
  const lakePts = useMemo(() => toSvgPoints(getLakePolygon(28)), []);

  return (
    <div className="pointer-events-auto fixed top-16 right-2 sm:top-4 sm:right-4 z-20 w-[184px] sm:w-[236px] rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 p-2.5 sm:p-3 text-[#f3f1ea]">
      <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
          <span className="text-xs font-semibold text-[#f5f2ea] truncate">
            {mapData.worldName || 'Hearthvale Valley'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close valley map"
          className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1 sm:p-0.5 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top-Down Dedicated Survival Valley Radar */}
      <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#17201b] border border-[#f3f1ea]/10">
        <svg
          viewBox={`${-viewExtent} ${-viewExtent} ${viewExtent * 2} ${viewExtent * 2}`}
          className="w-full h-full block"
          role="img"
          aria-label="Top-down map of Hearthvale Valley and tribe zones"
        >
          {/* Surrounding alpine foothills silhouette */}
          <circle cx={0} cy={0} r={radius + 6} fill="#1d2822" />

          {/* Playable valley basin */}
          <circle
            cx={0}
            cy={0}
            r={radius}
            fill="#273a2b"
            stroke="#5a6e5c"
            strokeWidth={0.9}
            strokeDasharray="3.2 2.4"
          />

          {/* Subtle inner contour ring */}
          <circle
            cx={0}
            cy={0}
            r={radius * 0.52}
            fill="none"
            stroke="#3a523e"
            strokeWidth={0.55}
            strokeDasharray="2 3"
          />

          {/* Southwater Lake */}
          <polygon points={lakePts} fill="#2d6e80" fillOpacity={0.92} />

          {/* Winding Crystal River */}
          <polyline
            points={riverPts}
            fill="none"
            stroke="#368096"
            strokeWidth={4.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* 10 Natural Valley Clearing Zones (clickable to pan camera) */}
          {VALLEY_ZONES.map((preset) => {
            const claimed = homeZones.some(
              (hz) => Math.hypot(hz.x - preset.x, hz.z - preset.z) < 12
            );
            if (claimed) return null;
            return (
              <g
                key={preset.id}
                onClick={() => onFocusPosition?.(preset.x, preset.z)}
                className={onFocusPosition ? 'cursor-pointer' : undefined}
              >
                <title>{`${preset.name} (Open Zone — ${preset.summary})`}</title>
                <circle
                  cx={preset.x}
                  cy={preset.z}
                  r={preset.radius * 0.85}
                  fill="#4d6d47"
                  fillOpacity={0.22}
                  stroke="#9db394"
                  strokeOpacity={0.45}
                  strokeWidth={0.75}
                  strokeDasharray="2.2 2.2"
                />
                <circle cx={preset.x} cy={preset.z} r={1.3} fill="#c8d6be" fillOpacity={0.55} />
              </g>
            );
          })}

          {/* Claimed Player Tribe Zones */}
          {homeZones.map((zone) => (
            <g
              key={zone.id}
              onClick={() => onFocusPosition?.(zone.x, zone.z)}
              className={onFocusPosition ? 'cursor-pointer' : undefined}
            >
              <title>{`${zone.label} (Tribe of ${zone.ownerName})`}</title>
              <circle
                cx={zone.x}
                cy={zone.z}
                r={zone.radius}
                fill={zone.color}
                fillOpacity={0.2}
                stroke={zone.color}
                strokeWidth={1.3}
              />
            </g>
          ))}

          {/* Built Structures */}
          {structures.map((st) => (
            <rect
              key={st.id}
              x={st.x - 1.5}
              y={st.z - 1.5}
              width={3.0}
              height={3.0}
              rx={0.5}
              fill={st.complete ? '#e5a94c' : '#8fd3a8'}
              stroke="#141815"
              strokeWidth={0.5}
            />
          ))}

          {/* All Living Settlers */}
          {aliveResidents.length > 0 ? (
            aliveResidents.map((res) => (
              <g
                key={res.id}
                onClick={() => onSelectSurvivor?.(res.id)}
                className={onSelectSurvivor ? 'cursor-pointer' : undefined}
              >
                <title>
                  {res.ownerName ? `${res.name} (${res.ownerName})` : res.name}
                </title>
                {res.selected && (
                  <circle
                    cx={res.x}
                    cy={res.z}
                    r={4.2}
                    fill="none"
                    stroke="#fff3c4"
                    strokeWidth={1.0}
                  />
                )}
                <circle
                  cx={res.x}
                  cy={res.z}
                  r={res.selected ? 2.8 : 2.2}
                  fill={res.tunicColor}
                  stroke={res.selected ? '#fff3c4' : '#141815'}
                  strokeWidth={0.85}
                />
              </g>
            ))
          ) : (
            <circle
              cx={survivorX}
              cy={survivorZ}
              r={2.8}
              fill="#fff3c4"
              stroke="#d97706"
              strokeWidth={0.9}
            />
          )}
        </svg>

        {/* North indicator */}
        <div className="pointer-events-none absolute top-1.5 right-2 text-[10px] font-mono font-semibold text-[#d8d4c8]/85">
          N
        </div>
        {/* Open / Claimed clearing legend */}
        <div className="pointer-events-none absolute bottom-1.5 left-2 text-[10px] font-mono tabular-nums text-[#c4c0b4]/85">
          {homeZones.length}/{VALLEY_ZONES.length} zones
        </div>
      </div>

      {/* Valley Summary */}
      <div className="mt-2 space-y-1 text-[11px]">
        <div className="flex items-center justify-between text-[#b9b6aa] font-mono tabular-nums">
          <span>
            {aliveResidents.length} settlers · {homeZones.length} tribes
          </span>
          <span className="text-[#8fd3a8]">Expandable</span>
        </div>
        <div className="text-[10px] text-[#8d8a7f]">
          Click any clearing, tribe zone, or settler dot to focus camera.
        </div>
      </div>
    </div>
  );
};
