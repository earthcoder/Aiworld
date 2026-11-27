import React from 'react';
import { Compass, X } from 'lucide-react';
import type { HudMapData } from '../game/types';
import { PLAYABLE_RADIUS } from '../game/terrainMath';

interface RealMapMinimapProps {
  mapData: HudMapData;
  onClose: () => void;
  onSelectSurvivor?: (id: string) => void;
}

const VIEW_EXTENT = 34; // world units shown from center in each direction

function toSvgPoints(pts: [number, number][]): string {
  return pts.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ');
}

export const RealMapMinimap: React.FC<RealMapMinimapProps> = ({
  mapData,
  onClose,
  onSelectSurvivor,
}) => {
  const { profile, survivorX, survivorZ, survivors, homeZones, structures } = mapData;
  const spanMeters = Math.round(PLAYABLE_RADIUS * 2 * profile.metersPerUnit);
  const aliveResidents = survivors.filter((res) => res.alive);

  return (
    <div className="pointer-events-auto fixed top-4 right-4 z-20 w-[212px] rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 p-3 text-[#f3f1ea]">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 text-[#e5b869] shrink-0" />
          <span className="text-xs font-semibold text-[#f5f2ea] truncate">
            Real-World Map
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close real-world minimap"
          className="p-0.5 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Crisp Top-Down Real-Neighborhood Vector Radar */}
      <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#1a221d] border border-[#f3f1ea]/10">
        <svg
          viewBox={`${-VIEW_EXTENT} ${-VIEW_EXTENT} ${VIEW_EXTENT * 2} ${VIEW_EXTENT * 2}`}
          className="w-full h-full block"
          role="img"
          aria-label={`Top-down map of ${profile.locationName}`}
        >
          {/* Playable valley ring */}
          <circle
            cx={0}
            cy={0}
            r={PLAYABLE_RADIUS}
            fill="#223026"
            stroke="#5a6e5c"
            strokeWidth={0.45}
            strokeDasharray="1.8 1.6"
          />

          {/* Parks & Forests */}
          {profile.parks.map((park, i) => (
            <polygon
              key={`pk_${i}`}
              points={toSvgPoints(park.points)}
              fill={park.kind === 'forest' ? '#2c5433' : '#35663b'}
              fillOpacity={0.78}
            />
          ))}

          {/* Lakes & Rivers */}
          {profile.waters.map((w, i) =>
            w.kind === 'lake' ? (
              <polygon
                key={`wt_${i}`}
                points={toSvgPoints(w.points)}
                fill="#2f6f83"
                fillOpacity={0.9}
              />
            ) : (
              <polyline
                key={`wt_${i}`}
                points={toSvgPoints(w.points)}
                fill="none"
                stroke="#398399"
                strokeWidth={Math.max(1.1, w.width ?? 1.5)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )
          )}

          {/* Weathered Neighborhood Building Footprints */}
          {profile.buildings.map((b, i) => (
            <polygon
              key={`bd_${i}`}
              points={toSvgPoints(b.points)}
              fill="#636a64"
              fillOpacity={0.62}
            />
          ))}

          {/* Real Streets & Paths */}
          {profile.roads.map((road, i) => (
            <polyline
              key={`rd_${i}`}
              points={toSvgPoints(road.points)}
              fill="none"
              stroke={
                road.kind === 'major'
                  ? '#cfc3ab'
                  : road.kind === 'local'
                    ? '#9e9584'
                    : '#7b715e'
              }
              strokeWidth={road.kind === 'major' ? 1.15 : road.kind === 'local' ? 0.72 : 0.45}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Protected Player Home Zones */}
          {homeZones.map((zone) => (
            <circle
              key={zone.id}
              cx={zone.x}
              cy={zone.z}
              r={zone.radius}
              fill={zone.color}
              fillOpacity={0.14}
              stroke={zone.color}
              strokeWidth={0.6}
              strokeDasharray="2.0 1.3"
            >
              <title>{`${zone.label} (${zone.ownerName})`}</title>
            </circle>
          ))}

          {/* Built Structures */}
          {structures.map((st) => (
            <rect
              key={st.id}
              x={st.x - 1.05}
              y={st.z - 1.05}
              width={2.1}
              height={2.1}
              rx={0.35}
              fill={st.complete ? '#e5a94c' : '#8fd3a8'}
              stroke="#141815"
              strokeWidth={0.4}
            />
          ))}

          {/* All Autonomous Residents */}
          {aliveResidents.length > 0 ? (
            aliveResidents.map((res) => (
              <g
                key={res.id}
                onClick={() => onSelectSurvivor?.(res.id)}
                className={onSelectSurvivor ? 'cursor-pointer' : undefined}
              >
                <title>
                  {res.ownerName ? `${res.name} (by ${res.ownerName})` : res.name}
                </title>
                {res.selected && (
                  <circle
                    cx={res.x}
                    cy={res.z}
                    r={2.55}
                    fill="none"
                    stroke="#fff3c4"
                    strokeWidth={0.6}
                  />
                )}
                <circle
                  cx={res.x}
                  cy={res.z}
                  r={res.selected ? 1.65 : 1.35}
                  fill={res.tunicColor}
                  stroke={res.selected ? '#fff3c4' : '#141815'}
                  strokeWidth={0.55}
                />
              </g>
            ))
          ) : (
            <circle
              cx={survivorX}
              cy={survivorZ}
              r={1.7}
              fill="#fff3c4"
              stroke="#d97706"
              strokeWidth={0.65}
            />
          )}
        </svg>

        {/* North indicator */}
        <div className="pointer-events-none absolute top-1.5 right-2 text-[10px] font-mono font-semibold text-[#d8d4c8]/85">
          N
        </div>
        {/* Scale readout */}
        <div className="pointer-events-none absolute bottom-1.5 left-2 text-[10px] font-mono tabular-nums text-[#c4c0b4]/85">
          ~{spanMeters}m
        </div>
      </div>

      {/* Nearby Real Landmarks, Residents & Zones */}
      <div className="mt-2 space-y-1 text-[11px]">
        <div className="flex items-center justify-between text-[#b9b6aa] font-mono tabular-nums">
          <span>
            {aliveResidents.length} residents · {homeZones.length} zones
          </span>
          {profile.waters.length > 0 && (
            <span className="text-[#7dd3fc]">{profile.waters.length} water</span>
          )}
        </div>
        {profile.landmarks.length > 0 && (
          <div className="text-[#d6d2c6] truncate" title={profile.landmarks.join(', ')}>
            {profile.landmarks.slice(0, 2).join(' · ')}
          </div>
        )}
        <div className="text-[10px] text-[#8d8a7f]">{profile.attribution}</div>
      </div>
    </div>
  );
};
