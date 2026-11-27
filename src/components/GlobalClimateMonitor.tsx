import React from 'react';
import { X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ClimateForecastPoint, WeatherType } from '../game/types';

interface GlobalClimateMonitorProps {
  forecast: ClimateForecastPoint[];
  advisory: string;
  locationName?: string;
  realTimeSynced?: boolean;
  onClose: () => void;
}

const WEATHER_DOT_COLORS: Record<WeatherType, string> = {
  clear: '#e5b869',
  rain: '#60a5fa',
  icy: '#67e8f9',
  snow: '#dbeafe',
  storm: '#f87171',
};

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Clear',
  rain: 'Rain',
  icy: 'Icy',
  snow: 'Snow',
  storm: 'Storm',
};

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: ClimateForecastPoint;
}

const WeatherPointDot: React.FC<CustomDotProps> = ({ cx, cy, payload }) => {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) return null;
  const fill = WEATHER_DOT_COLORS[payload.weather];
  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.isCurrent ? 4.5 : 3}
      fill={fill}
      stroke="#131715"
      strokeWidth={1.4}
    />
  );
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: { payload: ClimateForecastPoint }[];
}

const ClimateTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const color = WEATHER_DOT_COLORS[pt.weather];
  return (
    <div className="rounded-lg bg-[#111513] border border-[#f3f1ea]/16 px-3 py-2 text-xs text-[#f3f1ea] shadow-lg">
      <div className="font-mono tabular-nums text-[#b5b2a6] mb-1">
        Day {pt.day} · {pt.hourLabel}
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-[#f3f1ea] font-semibold">{pt.tempC}°C</span>
        <span style={{ color }}>{pt.conditionText || WEATHER_LABELS[pt.weather]}</span>
      </div>
      <div className="text-[11px] text-[#9c998d] font-mono tabular-nums mt-0.5">
        Intensity {pt.severity}%
      </div>
    </div>
  );
};

export const GlobalClimateMonitor: React.FC<GlobalClimateMonitorProps> = ({
  forecast,
  advisory,
  locationName,
  realTimeSynced,
  onClose,
}) => {
  const temps = forecast.map((f) => f.tempC);
  const rawMin = temps.length > 0 ? Math.min(...temps) : -10;
  const rawMax = temps.length > 0 ? Math.max(...temps) : 25;
  const minBound = Math.floor(Math.min(rawMin - 4, -5) / 5) * 5;
  const maxBound = Math.ceil(Math.max(rawMax + 4, 20) / 5) * 5;
  const span = maxBound - minBound;
  const step = span > 45 ? 15 : 10;
  const ticks: number[] = [];
  for (let t = Math.ceil(minBound / step) * step; t <= maxBound; t += step) {
    ticks.push(t);
  }
  const showFreezingLine = minBound <= 0 && maxBound >= 0;

  return (
    <div className="w-full rounded-xl bg-[#131715]/92 border border-[#f3f1ea]/14 px-4 py-3 text-xs text-[#f3f1ea]">
      {/* Header row with title, inline weather color key, and close button */}
      <div className="flex items-center justify-between gap-3 mb-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
          <span className="font-semibold text-[#f5f2ea] text-sm whitespace-nowrap">
            Global Climate Monitor
          </span>
          <span className="text-[11px] text-[#9e9b90] whitespace-nowrap truncate">
            {realTimeSynced && locationName
              ? `48h Live Forecast · ${locationName}`
              : '48h Forecast · Temp (°C) & Weather'}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-[#b5b2a6]">
            {(['clear', 'rain', 'icy', 'snow', 'storm'] as WeatherType[]).map((w) => (
              <span key={w} className="flex items-center gap-1 whitespace-nowrap">
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: WEATHER_DOT_COLORS[w] }}
                />
                <span>{WEATHER_LABELS[w]}</span>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close climate monitor"
            className="p-1 rounded-md text-[#a9a69a] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Actionable intervention advisory line */}
      <div className="text-[11px] text-[#c7c3b7] mb-2 truncate">{advisory}</div>

      {/* Recharts Dual-Axis Line Chart (Temperature °C + Weather Intensity) */}
      <div className="w-full h-[116px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={forecast} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(243, 241, 234, 0.08)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              interval={3}
              tick={{ fill: '#9e9b90', fontSize: 10, fontFamily: 'var(--font-mono)' }}
              axisLine={{ stroke: 'rgba(243, 241, 234, 0.12)' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="temp"
              domain={[minBound, maxBound]}
              ticks={ticks}
              tickFormatter={(v: number) => `${v}°`}
              tick={{ fill: '#b5b2a6', fontSize: 10, fontFamily: 'var(--font-mono)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis yAxisId="sev" orientation="right" domain={[0, 100]} hide />
            {showFreezingLine && (
              <ReferenceLine
                yAxisId="temp"
                y={0}
                stroke="#93c5fd"
                strokeOpacity={0.4}
                strokeDasharray="4 4"
              />
            )}
            <Tooltip content={<ClimateTooltip />} />
            <Line
              yAxisId="sev"
              type="monotone"
              dataKey="severity"
              stroke="#7aa2c4"
              strokeOpacity={0.45}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            <Line
              yAxisId="temp"
              type="monotone"
              dataKey="tempC"
              stroke="#e5b869"
              strokeWidth={2}
              dot={<WeatherPointDot />}
              activeDot={{ r: 5, fill: '#f7f4ec', stroke: '#e5b869', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
