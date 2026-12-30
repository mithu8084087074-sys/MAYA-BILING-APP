import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export interface AuthSession {
  token: string;
  userId: string | null;
  role: 'user' | 'owner';
  businessId: string | null;
  expiresAt: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthSession;
    }
  }
}

export function hashSecret(secret: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifySecret(secret: string, storedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const target = Buffer.from(storedHash, 'hex');
    if (derived.length !== target.length) return false;
    return crypto.timingSafeEqual(derived, target);
  } catch {
    return false;
  }
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export function createSession(
  role: 'user' | 'owner',
  userId: string | null,
  businessId: string | null,
  ttlHours = 24 * 7
): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + ttlHours * 3600 * 1000);
  db.prepare(
    `INSERT INTO sessions (token, user_id, role, business_id, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(token, userId, role, businessId, now.toISOString(), expires.toISOString());
  return { token, expiresAt: expires.toISOString() };
}

export function deleteSession(token: string) {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

export function updateSessionBusiness(token: string, businessId: string) {
  db.prepare(`UPDATE sessions SET business_id = ? WHERE token = ?`).run(businessId, token);
}

export function setAuthCookie(res: Response, req: Request, token: string, cookieName: string, maxAgeSeconds: number) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const headerVal = attrs.join('; ');
  if (!existing) {
    res.setHeader('Set-Cookie', headerVal);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, headerVal]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), headerVal]);
  }
}

export function clearAuthCookie(res: Response, req: Request, cookieName: string) {
  setAuthCookie(res, req, '', cookieName, 0);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export function extractToken(req: Request, rolePreference: 'user' | 'owner'): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const name = rolePreference === 'owner' ? 'maya_owner_session' : 'maya_user_session';
  if (cookies[name]) {
    return { token: cookies[name], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function lookupSession(token: string): AuthSession | null {
  const row = db
    .prepare(
      `SELECT token, user_id, role, business_id, expires_at
       FROM sessions WHERE token = ?`
    )
    .get(token) as { token: string; user_id: string | null; role: string; business_id: string | null; expires_at: string } | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    return null;
  }
  return {
    token: row.token,
    userId: row.user_id,
    role: row.role === 'owner' ? 'owner' : 'user',
    businessId: row.business_id,
    expiresAt: row.expires_at,
  };
}

function verifyMutationCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'MayaBilling') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractToken(req, 'user');
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  if (viaCookie && !verifyMutationCsrf(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const session = lookupSession(token);
  if (!session || session.role !== 'user' || !session.userId) {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
    return;
  }
  const user = db.prepare(`SELECT status FROM users WHERE id = ?`).get(session.userId) as { status: string } | undefined;
  if (!user || user.status !== 'active') {
    deleteSession(token);
    res.status(403).json({ error: 'Account is deactivated. Contact support.' });
    return;
  }
  req.auth = session;
  next();
}

export function requireBusiness(req: Request, res: Response, next: NextFunction) {
  requireUser(req, res, () => {
    if (!req.auth?.businessId) {
      res.status(400).json({ error: 'Please complete Business Registration first.' });
      return;
    }
    const biz = db
      .prepare(`SELECT id, status FROM businesses WHERE id = ? AND user_id = ?`)
      .get(req.auth.businessId, req.auth.userId) as { id: string; status: string } | undefined;
    if (!biz) {
      res.status(404).json({ error: 'Registered business not found.' });
      return;
    }
    if (biz.status !== 'active') {
      res.status(403).json({ error: 'Your business account is currently deactivated.' });
      return;
    }
    next();
  });
}

export function requireOwner(req: Request, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractToken(req, 'owner');
  if (!token) {
    res.status(401).json({ error: 'Owner authentication required.' });
    return;
  }
  if (viaCookie && !verifyMutationCsrf(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const session = lookupSession(token);
  if (!session || session.role !== 'owner') {
    res.status(401).json({ error: 'Owner session expired. Please sign in again.' });
    return;
  }
  req.auth = session;
  next();
}

export function isValidImageDataUrl(val: unknown): val is string {
  if (typeof val !== 'string' || !val) return false;
  if (val.length > 3_500_000) return false; // ~2.5MB decoded limit
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

export function logActivity(
  actorType: 'user' | 'owner' | 'system',
  actorId: string,
  actorName: string,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  const id = `log_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO activity_logs (id, actor_type, actor_id, actor_name, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, actorType, actorId, actorName, action, entityType, entityId, details, new Date().toISOString());
}
