import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type { GodTool, LiveWeatherPayload, WeatherMode } from './src/game/types';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './src/server/firebaseAuthVerify';
import { fetchRealMapProfile } from './src/server/realMapService';
import { ServerWorldSimulation } from './src/server/worldSimulation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, 'data');
const GMP_ATTRIBUTION_HEADER = 'gmp_mcp_codeassist_v1_aistudio';

type HearthWeatherType = 'clear' | 'rain' | 'icy' | 'snow' | 'storm';

interface CachedWeather {
  expiresAt: number;
  payload: unknown;
}

const weatherCache = new Map<string, CachedWeather>();

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

function getAllowedAdminEmails(): Set<string> {
  const raw = (process.env.ADMIN_EMAIL || 'earthcoder@gmail.com').trim();
  const list = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(list.length > 0 ? list : ['earthcoder@gmail.com']);
}

function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAllowedAdminEmails().has(email.trim().toLowerCase());
}

function isValidAdminSecret(candidate: string | undefined): boolean {
  const configured = (process.env.ADMIN_SECRET || '').trim();
  if (!configured || configured.length < 12 || !candidate) return false;
  const a = Buffer.from(candidate.trim(), 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function authorizeAdminRequest(
  req: express.Request
): Promise<{ ok: true; actor: string } | { ok: false; status: number; error: string }> {
  const headerSecret =
    typeof req.headers['x-admin-secret'] === 'string' ? req.headers['x-admin-secret'] : undefined;
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (isValidAdminSecret(headerSecret) || isValidAdminSecret(bearerToken)) {
    return { ok: true, actor: 'admin-secret' };
  }

  if (bearerToken) {
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified) {
      return { ok: false, status: 401, error: 'Invalid or expired admin credentials.' };
    }
    if (isAdminEmail(verified.email)) {
      return { ok: true, actor: verified.email || verified.uid };
    }
    return { ok: false, status: 403, error: 'Admin privileges required.' };
  }

  return {
    ok: false,
    status: 401,
    error: 'Admin authentication required (provide admin Firebase Bearer token or X-Admin-Secret).',
  };
}

function mapConditionToWeather(
  conditionType: string | undefined,
  tempC: number,
  iceThicknessMm: number,
  thunderProb: number
): HearthWeatherType {
  const t = (conditionType || '').toUpperCase();

  if (
    t.includes('THUNDER') ||
    t.includes('STORM') ||
    t.includes('HAIL') ||
    thunderProb >= 60
  ) {
    return 'storm';
  }
  if (
    t.includes('SNOW') ||
    t.includes('BLIZZARD') ||
    t.includes('FLURR') ||
    t.includes('BLOWING_SNOW')
  ) {
    return 'snow';
  }
  if (
    t.includes('FREEZING') ||
    t.includes('ICE') ||
    t.includes('SLEET') ||
    t.includes('FROST') ||
    iceThicknessMm > 0.1 ||
    (tempC <= 0 && (t.includes('RAIN') || t.includes('DRIZZLE') || t.includes('SHOWER')))
  ) {
    return 'icy';
  }
  if (
    t.includes('RAIN') ||
    t.includes('DRIZZLE') ||
    t.includes('SHOWER')
  ) {
    return 'rain';
  }
  // Sub-zero clear/cloudy air creates icy frost & frozen pond conditions
  if (tempC <= 0.5) {
    return 'icy';
  }
  return 'clear';
}

function severityForWeather(weather: HearthWeatherType, windKph: number, precipProb: number): number {
  const base =
    weather === 'storm'
      ? 92
      : weather === 'snow'
        ? 78
        : weather === 'icy'
          ? 70
          : weather === 'rain'
            ? 50
            : 12;
  const boost = Math.min(18, Math.round(windKph * 0.25 + precipProb * 0.12));
  return Math.min(100, Math.max(5, base + (weather === 'clear' ? Math.round(boost * 0.3) : boost)));
}

async function fetchJsonWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(id);
  }
}

function isPublicIp(ip: string): boolean {
  const clean = ip.trim().replace(/^::ffff:/i, '');
  if (!clean || clean.length > 45 || !/^[0-9a-fA-F:.]+$/.test(clean)) return false;

  // Reject IPv4 private, loopback, link-local, and CGNAT ranges
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.some((p) => p < 0 || p > 255)) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    return true;
  }

  // Reject IPv6 loopback, unspecified, link-local, and unique-local
  const lower = clean.toLowerCase();
  if (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  ) {
    return false;
  }
  return clean.includes(':');
}

function extractClientIp(req: express.Request): string | null {
  const candidates: string[] = [];
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') {
    for (const part of xff.split(',')) {
      candidates.push(part.trim());
    }
  } else if (Array.isArray(xff)) {
    for (const entry of xff) {
      for (const part of entry.split(',')) {
        candidates.push(part.trim());
      }
    }
  }
  const singleHeaders = [
    req.headers['cf-connecting-ip'],
    req.headers['x-appengine-user-ip'],
    req.headers['x-real-ip'],
    req.socket?.remoteAddress,
  ];
  for (const h of singleHeaders) {
    if (typeof h === 'string') candidates.push(h.trim());
  }
  for (const raw of candidates) {
    const cleaned = raw.replace(/^::ffff:/i, '');
    if (isPublicIp(cleaned)) return cleaned;
  }
  return null;
}

async function resolveCoordinatesFromClientIp(ip: string): Promise<{ lat: number; lng: number } | null> {
  // Primary visitor-IP lookup
  try {
    const res = await fetchJsonWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 5000);
    if (
      res.ok &&
      res.data?.success !== false &&
      Number.isFinite(Number(res.data?.latitude)) &&
      Number.isFinite(Number(res.data?.longitude))
    ) {
      return { lat: Number(res.data.latitude), lng: Number(res.data.longitude) };
    }
  } catch {
    // try backup provider
  }

  // Backup visitor-IP lookup
  try {
    const res = await fetchJsonWithTimeout(
      `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`,
      {},
      5000
    );
    if (
      res.ok &&
      Number.isFinite(Number(res.data?.latitude)) &&
      Number.isFinite(Number(res.data?.longitude))
    ) {
      return { lat: Number(res.data.latitude), lng: Number(res.data.longitude) };
    }
  } catch {
    // fall through to timezone geocoding
  }
  return null;
}

const TZ_ALIAS_QUERIES: Record<string, string> = {
  'US/Pacific': 'Los Angeles, CA',
  'US/Mountain': 'Denver, CO',
  'US/Central': 'Chicago, IL',
  'US/Eastern': 'New York, NY',
  'US/Alaska': 'Anchorage, AK',
  'US/Hawaii': 'Honolulu, HI',
  'Canada/Pacific': 'Vancouver, Canada',
  'Canada/Mountain': 'Calgary, Canada',
  'Canada/Central': 'Winnipeg, Canada',
  'Canada/Eastern': 'Toronto, Canada',
};

async function resolveCoordinatesFromTimezone(
  tz: string,
  apiKey: string
): Promise<{ lat: number; lng: number } | null> {
  if (!apiKey || !tz || !/^[A-Za-z0-9_+\-/]{2,64}$/.test(tz)) return null;
  if (tz === 'UTC' || tz === 'GMT' || tz.startsWith('Etc/')) return null;

  let query = TZ_ALIAS_QUERIES[tz];
  if (!query) {
    const parts = tz.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const city = parts[parts.length - 1].replace(/_/g, ' ');
    const region = parts[0].replace(/_/g, ' ');
    query = `${city}, ${region}`;
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`;
    const res = await fetchJsonWithTimeout(url, {
      headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER },
    });
    const loc = res.data?.results?.[0]?.geometry?.location;
    if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng))) {
      return { lat: Number(loc.lat), lng: Number(loc.lng) };
    }
  } catch {
    // ignore
  }
  return null;
}

async function reverseGeocodeLabel(lat: number, lng: number, apiKey: string): Promise<string> {
  if (!apiKey) return `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=locality|administrative_area_level_1&key=${encodeURIComponent(apiKey)}`;
    const res = await fetchJsonWithTimeout(url, {
      headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER },
    });
    const first = res.data?.results?.[0];
    if (first?.address_components) {
      const comps = first.address_components as { long_name: string; short_name: string; types: string[] }[];
      const city = comps.find((c) => c.types.includes('locality') || c.types.includes('postal_town'));
      const region = comps.find((c) => c.types.includes('administrative_area_level_1'));
      const country = comps.find((c) => c.types.includes('country'));
      if (city && region) return `${city.long_name}, ${region.short_name}`;
      if (city && country) return `${city.long_name}, ${country.short_name}`;
      if (first.formatted_address) return String(first.formatted_address).split(',').slice(0, 2).join(',');
    }
  } catch {
    // fallback to coordinates
  }
  return `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
}

async function fetchGoogleWeather(lat: number, lng: number, apiKey: string) {
  const headers = { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER };

  // 1. Current real-time weather conditions
  const curUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
  curUrl.searchParams.set('key', apiKey);
  curUrl.searchParams.set('location.latitude', String(lat));
  curUrl.searchParams.set('location.longitude', String(lng));
  curUrl.searchParams.set('unitsSystem', 'METRIC');

  const curRes = await fetchJsonWithTimeout(curUrl.toString(), { headers });
  if (!curRes.ok || !curRes.data) {
    throw new Error(`Weather API currentConditions error (${curRes.status})`);
  }

  // 2. 48-hour hourly forecast (paginated up to 2 pages x 24h)
  const forecastHours: any[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < 2; page++) {
    const fUrl = new URL('https://weather.googleapis.com/v1/forecast/hours:lookup');
    fUrl.searchParams.set('key', apiKey);
    fUrl.searchParams.set('location.latitude', String(lat));
    fUrl.searchParams.set('location.longitude', String(lng));
    fUrl.searchParams.set('hours', '48');
    fUrl.searchParams.set('pageSize', '24');
    fUrl.searchParams.set('unitsSystem', 'METRIC');
    if (pageToken) fUrl.searchParams.set('pageToken', pageToken);

    const fRes = await fetchJsonWithTimeout(fUrl.toString(), { headers });
    if (!fRes.ok || !fRes.data) break;
    if (Array.isArray(fRes.data.forecastHours)) {
      forecastHours.push(...fRes.data.forecastHours);
    }
    pageToken = fRes.data.nextPageToken || null;
    if (!pageToken) break;
  }

  const cur = curRes.data;
  const curTempC = Number(cur.temperature?.degrees ?? 14);
  const feelsLikeC = Number(cur.feelsLikeTemperature?.degrees ?? curTempC);
  const windKph = Number(cur.wind?.speed?.value ?? 6);
  const humidity = Number(cur.relativeHumidity ?? 50);
  const thunderProb = Number(cur.thunderstormProbability ?? 0);
  const precipProb = Number(cur.precipitation?.probability?.percent ?? 0);
  const curType = cur.weatherCondition?.type as string | undefined;
  const curDesc = String(cur.weatherCondition?.description?.text || 'Clear');
  const mappedCurrent = mapConditionToWeather(curType, curTempC, 0, thunderProb);
  const timeZoneId = String(cur.timeZone?.id || 'UTC');

  const hourly = forecastHours.map((h) => {
    const temp = Number(h.temperature?.degrees ?? curTempC);
    const iceMm = Number(h.iceThickness?.thickness ?? 0);
    const hThunder = Number(h.thunderstormProbability ?? 0);
    const hPrecip = Number(h.precipitation?.probability?.percent ?? 0);
    const hWind = Number(h.wind?.speed?.value ?? windKph);
    const w = mapConditionToWeather(h.weatherCondition?.type, temp, iceMm, hThunder);
    return {
      startTime: String(h.interval?.startTime || ''),
      displayHour: Number(h.displayDateTime?.hours ?? 0),
      displayDay: Number(h.displayDateTime?.day ?? 1),
      tempC: Math.round(temp),
      weather: w,
      conditionText: String(h.weatherCondition?.description?.text || w),
      severity: severityForWeather(w, hWind, hPrecip),
      isDaytime: Boolean(h.isDaytime),
      iceThicknessMm: iceMm,
    };
  });

  return {
    source: 'google_weather',
    timeZoneId,
    isDaytime: Boolean(cur.isDaytime),
    current: {
      tempC: Math.round(curTempC),
      feelsLikeC: Math.round(feelsLikeC),
      weather: mappedCurrent,
      conditionText: curDesc,
      humidity,
      windKph: Math.round(windKph),
      precipProb,
      severity: severityForWeather(mappedCurrent, windKph, precipProb),
    },
    hourly,
  };
}

async function getCachedOrLiveWeatherPayload(
  lat: number,
  lng: number,
  apiKey: string
): Promise<LiveWeatherPayload | null> {
  if (!apiKey) return null;
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload as LiveWeatherPayload;
  }
  const [weatherData, locationName] = await Promise.all([
    fetchGoogleWeather(lat, lng, apiKey),
    reverseGeocodeLabel(lat, lng, apiKey),
  ]);
  const payload: LiveWeatherPayload = {
    lat,
    lng,
    locationName,
    fetchedAt: Date.now(),
    timeZoneId: weatherData.timeZoneId,
    isDaytime: weatherData.isDaytime,
    current: weatherData.current,
    hourly: weatherData.hourly,
  };
  weatherCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, payload });
  return payload;
}

const VALID_GOD_TOOLS = new Set<GodTool>([
  'tree',
  'berries',
  'rock',
  'crate',
  'smite',
  'meteor',
]);

async function createServer() {
  const app = express();
  const smallJsonParser = express.json({ limit: '16kb' });
  const restoreJsonParser = express.json({ limit: '2mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/admin/restore') return next();
    return smallJsonParser(req, res, next);
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  const broadcastJson = (payload: unknown) => {
    if (wss.clients.size === 0) return;
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  // Start the 24/7 persistent authoritative world simulation
  const worldSim = new ServerWorldSimulation({
    dataDir: DATA_DIR,
    fetchWeather: async (lat, lng) => {
      const apiKey = getMapsApiKey();
      if (!apiKey) return null;
      try {
        return await getCachedOrLiveWeatherPayload(lat, lng, apiKey);
      } catch {
        return null;
      }
    },
    fetchMapProfile: async (lat, lng, locationName) => {
      try {
        return await fetchRealMapProfile(lat, lng, locationName);
      } catch {
        return null;
      }
    },
    onTickBroadcast: (state) => broadcastJson({ type: 'world:tick', state }),
    onFxBroadcast: (fx) => broadcastJson({ type: 'world:fx', fx }),
    onMapBroadcast: (mapProfile) => broadcastJson({ type: 'world:map', mapProfile }),
  });
  worldSim.start();

  // Optional .env HOME_LOCATION pin for VPS owners (e.g. HOME_LOCATION="Denver, CO")
  const envHome = (process.env.HOME_LOCATION || '').trim();
  if (envHome && !worldSim.isLocationLocked()) {
    const apiKey = getMapsApiKey();
    if (apiKey) {
      void (async () => {
        try {
          const geocodeUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(envHome)}&key=${encodeURIComponent(apiKey)}`;
          const geoRes = await fetchJsonWithTimeout(geocodeUrl, {
            headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER },
          });
          const loc = geoRes.data?.results?.[0]?.geometry?.location;
          if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng))) {
            await worldSim.setLocationCoords(Number(loc.lat), Number(loc.lng), 'manual', true, true);
          }
        } catch {
          // ignore startup geocode error
        }
      })();
    }
  }

  // WebSocket real-time sync channel (same port as HTTP)
  wss.on('connection', (ws, req) => {
    worldSim.setConnectedObservers(wss.clients.size);
    const visitorIp = extractClientIp(req as unknown as express.Request);
    let lastPowerMs = 0;
    let lastWhisperMs = 0;
    let wsAuth: VerifiedFirebaseUser | null = null;

    // Immediately send full authoritative world state on connect/reconnect
    ws.send(JSON.stringify({ type: 'world:init', state: worldSim.getSnapshot() }));

    ws.on('message', async (rawData) => {
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        if (text.length > 12288) return;
        const msg = JSON.parse(text) as Record<string, unknown>;
        if (!msg || typeof msg.type !== 'string') return;

        switch (msg.type) {
          case 'auth:token': {
            const token = typeof msg.token === 'string' ? msg.token : '';
            if (!token) {
              wsAuth = null;
              ws.send(JSON.stringify({ type: 'auth:signedOut' }));
              break;
            }
            const verified = await verifyFirebaseIdToken(token);
            if (verified) {
              wsAuth = verified;
              ws.send(
                JSON.stringify({
                  type: 'auth:ok',
                  user: { uid: verified.uid, displayName: verified.displayName },
                })
              );
            } else {
              wsAuth = null;
              ws.send(
                JSON.stringify({
                  type: 'auth:error',
                  error: 'Could not verify Google sign-in session.',
                })
              );
            }
            break;
          }
          case 'god:power': {
            const now = Date.now();
            if (now - lastPowerMs < 120) return; // basic flood guard
            lastPowerMs = now;
            const tool = msg.tool as GodTool;
            const x = Number(msg.x);
            const z = Number(msg.z);
            if (!VALID_GOD_TOOLS.has(tool) || !Number.isFinite(x) || !Number.isFinite(z)) return;
            const res = worldSim.applyGodPower(tool, x, z, wsAuth?.uid ?? null);
            if (!res.allowed && res.ownerName) {
              ws.send(
                JSON.stringify({
                  type: 'world:fx',
                  fx: { type: 'zone_denied', x, z, ownerName: res.ownerName },
                })
              );
            }
            break;
          }
          case 'player:spawnSurvivor': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'spawnSurvivor',
                  ok: false,
                  error: 'Sign in with Google first to add your own AI resident.',
                })
              );
              break;
            }
            const survivorName = typeof msg.survivorName === 'string' ? msg.survivorName : '';
            const tunicColor = typeof msg.tunicColor === 'string' ? msg.tunicColor : '#4c7a52';
            const zoneLabel = typeof msg.zoneLabel === 'string' ? msg.zoneLabel : undefined;
            const x = typeof msg.x === 'number' && Number.isFinite(msg.x) ? msg.x : undefined;
            const z = typeof msg.z === 'number' && Number.isFinite(msg.z) ? msg.z : undefined;
            const result = worldSim.spawnPlayerSurvivor({
              uid: wsAuth.uid,
              displayName: wsAuth.displayName,
              survivorName,
              tunicColor,
              zoneLabel,
              x,
              z,
            });
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'spawnSurvivor',
                ok: result.ok,
                error: result.error,
                survivorId: result.survivor?.id,
                zone: result.zone,
              })
            );
            break;
          }
          case 'player:spawnSquad': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'spawnSquad',
                  ok: false,
                  error: 'Sign in with Google first to drop your 5-settler squad.',
                })
              );
              break;
            }
            const members = Array.isArray(msg.members) ? msg.members : [];
            const zoneLabel = typeof msg.zoneLabel === 'string' ? msg.zoneLabel : undefined;
            const zoneColor =
              typeof msg.zoneColor === 'string'
                ? msg.zoneColor
                : typeof msg.tunicColor === 'string'
                  ? msg.tunicColor
                  : undefined;
            const x = typeof msg.x === 'number' && Number.isFinite(msg.x) ? msg.x : undefined;
            const z = typeof msg.z === 'number' && Number.isFinite(msg.z) ? msg.z : undefined;
            const result = worldSim.spawnPlayerSquad({
              uid: wsAuth.uid,
              displayName: wsAuth.displayName,
              members: members as any,
              zoneLabel,
              zoneColor,
              x,
              z,
            });
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'spawnSquad',
                ok: result.ok,
                error: result.error,
                survivorId: result.survivors?.[0]?.id,
                survivorIds: result.survivors?.map((s) => s.id),
                zone: result.zone,
              })
            );
            break;
          }
          case 'player:disbandTribe': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'disbandTribe',
                  ok: false,
                  error: 'Sign in with Google first to manage your tribe.',
                })
              );
              break;
            }
            const result = worldSim.disbandPlayerTribe(wsAuth.uid);
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'disbandTribe',
                ok: result.ok,
                error: result.error,
              })
            );
            break;
          }
          case 'player:renameSurvivor': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'renameSurvivor',
                  ok: false,
                  error: 'Sign in with Google to rename your settlers.',
                })
              );
              break;
            }
            const survivorId = typeof msg.survivorId === 'string' ? msg.survivorId : '';
            const newName = typeof msg.newName === 'string' ? msg.newName : '';
            const result = worldSim.renamePlayerSurvivor({
              uid: wsAuth.uid,
              survivorId,
              newName,
            });
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'renameSurvivor',
                ok: result.ok,
                error: result.error,
                survivorId: result.survivor?.id,
              })
            );
            break;
          }
          case 'zone:claim': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'claimZone',
                  ok: false,
                  error: 'Sign in with Google first to claim a Home Zone.',
                })
              );
              break;
            }
            const label = typeof msg.label === 'string' ? msg.label : `${wsAuth.displayName}'s Zone`;
            const color = typeof msg.color === 'string' ? msg.color : '#e5a94c';
            const x = Number(msg.x);
            const z = Number(msg.z);
            const result = worldSim.claimOrMoveHomeZone({
              uid: wsAuth.uid,
              displayName: wsAuth.displayName,
              label,
              color,
              x,
              z,
            });
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'claimZone',
                ok: result.ok,
                error: result.error,
                zone: result.zone,
              })
            );
            break;
          }
          case 'zone:rename': {
            if (!wsAuth) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'renameZone',
                  ok: false,
                  error: 'Sign in with Google to rename your tribe.',
                })
              );
              break;
            }
            const label = typeof msg.label === 'string' ? msg.label : '';
            const color = typeof msg.color === 'string' ? msg.color : undefined;
            const result = worldSim.renameHomeZone({
              uid: wsAuth.uid,
              label,
              color,
            });
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'renameZone',
                ok: result.ok,
                error: result.error,
                zone: result.zone,
              })
            );
            break;
          }
          case 'world:speed': {
            const spd = Number(msg.speed);
            if (Number.isFinite(spd)) worldSim.setSpeed(spd);
            break;
          }
          case 'world:weatherMode': {
            if (typeof msg.mode === 'string') {
              worldSim.setWeatherMode(msg.mode as WeatherMode);
            }
            break;
          }
          case 'world:reincarnate': {
            worldSim.reincarnateSurvivor();
            break;
          }
          case 'world:reset': {
            if (!wsAuth || !isAdminEmail(wsAuth.email)) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'resetWorld',
                  ok: false,
                  error: 'World reset is restricted to the server admin route.',
                })
              );
              break;
            }
            worldSim.resetWorld();
            break;
          }
          case 'brain:think': {
            const survivorId = typeof msg.survivorId === 'string' ? msg.survivorId : '';
            if (survivorId) {
              worldSim.requestSettlerThought(survivorId);
            }
            break;
          }
          case 'world:whisper': {
            const now = Date.now();
            if (now - lastWhisperMs < 5_000) {
              ws.send(
                JSON.stringify({
                  type: 'player:actionResult',
                  action: 'whisper',
                  ok: false,
                  error: 'Wait a few seconds before whispering another thought.',
                })
              );
              break;
            }
            const survivorId = typeof msg.survivorId === 'string' ? msg.survivorId : '';
            const message = typeof msg.message === 'string' ? msg.message : '';
            const result = worldSim.whisperToSettler(survivorId, message);
            if (result.ok) lastWhisperMs = now;
            ws.send(
              JSON.stringify({
                type: 'player:actionResult',
                action: 'whisper',
                ok: result.ok,
                error: result.error,
                survivorId,
              })
            );
            break;
          }
          case 'world:setLocationLock': {
            if (typeof msg.locked === 'boolean') {
              worldSim.setLocationLocked(msg.locked);
            }
            break;
          }
          case 'world:setLocation': {
            const lat = Number(msg.lat);
            const lng = Number(msg.lng);
            const source =
              msg.source === 'manual' || msg.source === 'gps' || msg.source === 'auto'
                ? msg.source
                : 'auto';
            const lockAfter = msg.lock === true;
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
              await worldSim.setLocationCoords(lat, lng, source, source !== 'auto', lockAfter);
            }
            break;
          }
          case 'world:syncAutoLocation': {
            if (worldSim.hasLockedLocation()) break;
            const apiKey = getMapsApiKey();
            let geo: { lat: number; lng: number } | null = null;
            if (visitorIp) {
              geo = await resolveCoordinatesFromClientIp(visitorIp);
            }
            if (!geo && typeof msg.tz === 'string') {
              geo = await resolveCoordinatesFromTimezone(msg.tz.trim(), apiKey);
            }
            if (geo) {
              await worldSim.setLocationCoords(geo.lat, geo.lng, 'auto', false);
            }
            break;
          }
          default:
            break;
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      worldSim.setConnectedObservers(wss.clients.size);
    });
  });

  // Health check endpoint for VPS monitoring & uptime checks
  app.get('/api/world/health', (_req, res) => {
    res.json(worldSim.getHealthSummary());
  });

  // Whisper a gut-feeling intuition into an individual settler's mind
  const whisperCooldownByIp = new Map<string, number>();
  app.post('/api/world/whisper', (req, res) => {
    const ipKey = extractClientIp(req) || req.socket?.remoteAddress || 'local';
    const now = Date.now();
    const prev = whisperCooldownByIp.get(ipKey) ?? 0;
    if (now - prev < 5_000) {
      return res.status(429).json({ ok: false, error: 'Wait a few seconds before whispering again.' });
    }
    const survivorId = typeof req.body?.survivorId === 'string' ? req.body.survivorId : '';
    const message = typeof req.body?.message === 'string' ? req.body.message : '';
    const result = worldSim.whisperToSettler(survivorId, message);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    whisperCooldownByIp.set(ipKey, now);
    return res.json(result);
  });

  // Admin-only telemetry, controls, backup, restore & reset endpoints
  app.get('/api/admin/status', async (req, res) => {
    const auth = await authorizeAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    return res.json({
      ok: true,
      actor: auth.actor,
      world: worldSim.getAdminTelemetry(),
    });
  });

  app.post('/api/admin/config', async (req, res) => {
    const auth = await authorizeAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const brainPaused = typeof body.brainPaused === 'boolean' ? body.brainPaused : undefined;
    const brainIntervalSec =
      typeof body.brainIntervalSec === 'number' && Number.isFinite(body.brainIntervalSec)
        ? body.brainIntervalSec
        : undefined;
    const idleSleepEnabled =
      typeof body.idleSleepEnabled === 'boolean' ? body.idleSleepEnabled : undefined;
    const batchModeEnabled =
      typeof body.batchModeEnabled === 'boolean' ? body.batchModeEnabled : undefined;
    const speed =
      typeof body.speed === 'number' && Number.isFinite(body.speed) ? body.speed : undefined;
    const world = worldSim.updateAdminConfig({
      brainPaused,
      brainIntervalSec,
      idleSleepEnabled,
      batchModeEnabled,
      speed,
    });
    console.log(`[admin] Config updated by ${auth.actor}`, {
      brainPaused,
      brainIntervalSec,
      idleSleepEnabled,
      batchModeEnabled,
      speed,
    });
    return res.json({ ok: true, actor: auth.actor, world });
  });

  app.post('/api/admin/event', async (req, res) => {
    const auth = await authorizeAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const ALLOWED_EVENTS = new Set([
      'festival',
      'wanderer',
      'bear_sighting',
      'harvest',
      'heatwave',
      'blizzard',
      'clear',
    ]);
    const ALLOWED_SEASONS = new Set(['auto', 'spring', 'summer', 'autumn', 'winter']);
    const eventKind =
      typeof body.eventKind === 'string' && ALLOWED_EVENTS.has(body.eventKind)
        ? (body.eventKind as
            | 'festival'
            | 'wanderer'
            | 'bear_sighting'
            | 'harvest'
            | 'heatwave'
            | 'blizzard'
            | 'clear')
        : undefined;
    const seasonOverride =
      typeof body.seasonOverride === 'string' && ALLOWED_SEASONS.has(body.seasonOverride)
        ? (body.seasonOverride as 'auto' | 'spring' | 'summer' | 'autumn' | 'winter')
        : undefined;
    if (!eventKind && !seasonOverride) {
      return res.status(400).json({ ok: false, error: 'Provide a valid eventKind or seasonOverride.' });
    }
    const world = worldSim.triggerAdminEvent({ eventKind, seasonOverride });
    console.log(`[admin] Event/season triggered by ${auth.actor}`, { eventKind, seasonOverride });
    return res.json({ ok: true, actor: auth.actor, world });
  });

  app.get('/api/admin/backup', async (req, res) => {
    const auth = await authorizeAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    const snapshot = worldSim.exportBackupSnapshot();
    const filename = `hearthvale-backup-day${snapshot.day}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(JSON.stringify(snapshot, null, 2));
  });

  app.post(
    '/api/admin/restore',
    async (req, res, next) => {
      const auth = await authorizeAdminRequest(req);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, error: auth.error });
      }
      (req as express.Request & { adminActor?: string }).adminActor = auth.actor;
      return next();
    },
    restoreJsonParser,
    (req, res) => {
      const actor = (req as express.Request & { adminActor?: string }).adminActor || 'admin';
      const result = worldSim.restoreBackupSnapshot(req.body);
      if (!result.ok) {
        return res.status(400).json({ ok: false, error: result.error });
      }
      console.log(`[admin] World snapshot restored by ${actor}`);
      return res.json({
        ok: true,
        actor,
        message: 'World backup restored successfully.',
        world: worldSim.getAdminTelemetry(),
      });
    }
  );

  app.post('/api/admin/reset', async (req, res) => {
    const auth = await authorizeAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }
    worldSim.resetWorld();
    console.log(`[admin] World reset executed by ${auth.actor}`);
    return res.json({
      ok: true,
      message: 'Hearthvale Valley has been reset to a fresh wilderness.',
      actor: auth.actor,
    });
  });

  // REST snapshot fallback
  app.get('/api/world', (_req, res) => {
    res.json(worldSim.getSnapshot(true));
  });

  // Real-world map terrain profile (OpenStreetMap Overpass + Open-Meteo Elevation)
  app.get('/api/map-profile', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -85 || lat > 85 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }
    const name = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 64) : '';
    try {
      const profile = await fetchRealMapProfile(lat, lng, name);
      return res.json(profile);
    } catch {
      return res.status(502).json({ error: 'Unable to fetch real-world map data right now.' });
    }
  });

  // Live weather + hourly forecast proxy (keeps Google Maps API key server-side and CORS-safe)
  app.get('/api/weather', async (req, res) => {
    const apiKey = getMapsApiKey();
    let lat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    let lng = req.query.lng !== undefined ? Number(req.query.lng) : NaN;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      let geo: { lat: number; lng: number } | null = null;
      const clientIp = extractClientIp(req);
      if (clientIp) {
        geo = await resolveCoordinatesFromClientIp(clientIp);
      }
      if (!geo) {
        const tz = typeof req.query.tz === 'string' ? req.query.tz.trim() : '';
        geo = await resolveCoordinatesFromTimezone(tz, apiKey);
      }
      if (geo) {
        lat = geo.lat;
        lng = geo.lng;
      } else {
        return res.status(400).json({
          error: 'Coordinates unavailable. Enable browser location or enter a city.',
        });
      }
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude.' });
    }

    if (!apiKey) {
      return res.status(503).json({
        error: 'Google Maps API key is not configured on the server.',
      });
    }

    try {
      const payload = await getCachedOrLiveWeatherPayload(lat, lng, apiKey);
      return res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch weather data';
      return res.status(502).json({ error: msg });
    }
  });

  // Geocode a user-entered city or address into coordinates via Google Maps Geocoding API
  app.get('/api/geocode', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length > 120) {
      return res.status(400).json({ error: 'Please enter a valid city or location.' });
    }
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      return res.status(503).json({ error: 'Google Maps API key is not configured.' });
    }
    try {
      const geocodeUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`;
      const geoRes = await fetchJsonWithTimeout(geocodeUrl, {
        headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_HEADER },
      });
      const first = geoRes.data?.results?.[0];
      if (!first?.geometry?.location) {
        return res.status(404).json({ error: 'Location not found.' });
      }
      return res.json({
        lat: Number(first.geometry.location.lat),
        lng: Number(first.geometry.location.lng),
        locationName: String(first.formatted_address || q),
      });
    } catch {
      return res.status(502).json({ error: 'Unable to look up location.' });
    }
  });

  // Mount Vite middleware in dev, or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const gracefulShutdown = () => {
    worldSim.stop();
    wss.close();
    httpServer.close(() => process.exit(0));
  };
  process.once('SIGINT', gracefulShutdown);
  process.once('SIGTERM', gracefulShutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hearthvale 24/7 server listening on http://0.0.0.0:${PORT} (data: ${DATA_DIR})`);
  });
}

createServer();
