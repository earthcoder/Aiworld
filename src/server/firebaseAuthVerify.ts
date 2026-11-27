import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);

const JWKS = createRemoteJWKSet(FIREBASE_JWKS_URL);

let cachedProjectId: string | null = null;

function resolveFirebaseProjectId(): string {
  if (cachedProjectId !== null) return cachedProjectId;
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  if (fromEnv) {
    cachedProjectId = fromEnv;
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) {
        cachedProjectId = parsed.projectId.trim();
        return cachedProjectId;
      }
    }
  } catch {
    // ignore missing config
  }
  cachedProjectId = '';
  return '';
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName: string;
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Google's public
 * Secure Token JWKS endpoint (RS256). Works seamlessly on both AI Studio and
 * self-hosted VPS deployments without requiring firebase-admin IAM credentials.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    return null;
  }
  const projectId = resolveFirebaseProjectId();
  if (!projectId) return null;

  try {
    const { payload } = await jwtVerify(idToken, JWKS, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim() : '';
    const emailVerified = payload.email_verified === true;
    const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';

    if (!uid || !/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) return null;
    if (!email || !emailVerified) return null;

    const displayName = (rawName || email.split('@')[0] || 'Traveler').slice(0, 48);
    return { uid, email, displayName };
  } catch {
    return null;
  }
}
