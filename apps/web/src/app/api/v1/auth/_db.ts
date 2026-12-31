import crypto from 'crypto';

const DEFAULT_DB_URL =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_rxlK7iSQZBD3@ep-withered-tree-ajmgfttm.c-3.us-east-2.aws.neon.tech/neondb?sslmode=require';

export async function neonQuery(query: string, params: unknown[] = []) {
  const parsed = new URL(DEFAULT_DB_URL);
  const endpoint = `https://${parsed.hostname}/sql`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': DEFAULT_DB_URL,
    },
    body: JSON.stringify({ query, params }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Neon SQL error: ${text}`);
  }

  return res.json() as Promise<{ rows: Record<string, any>[] }>;
}

const JWT_SECRET =
  process.env.SECRET_KEY ||
  'MauYDancarSonMejoresAmigosYPorEsoEstanCreandoCodePulsePlataform1234567890';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  username: string;
  role: string;
  exp?: number;
}

export function createSimpleToken(payload: Record<string, any>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

export function verifySimpleToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expected = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && Number(decoded.exp) < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!decoded.email && !decoded.sub) return null;

    return {
      sub: String(decoded.sub || ''),
      email: String(decoded.email || '').toLowerCase(),
      username: String(decoded.username || ''),
      role: String(decoded.role || 'estudiante').toLowerCase(),
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function getAuthUser(request: Request): AuthTokenPayload | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifySimpleToken(token);
}

export function isStaffUser(user: AuthTokenPayload | null): boolean {
  if (!user) return false;
  return (
    user.role === 'admin' ||
    user.role === 'instructor' ||
    user.email === 'admin@codepulse.com' ||
    user.username === 'admin'
  );
}

