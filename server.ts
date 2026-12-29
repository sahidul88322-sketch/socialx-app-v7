import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const OWNER_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'sahidul88322@gmail.com')
  .trim()
  .toLowerCase();
const SESSION_SECRET =
  (process.env.OWNER_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const CREDENTIAL_FILE = path.resolve(process.cwd(), '.owner-auth.json');

interface StoredOwnerCredential {
  salt: string;
  hash: string;
  claimedAt: number;
}

const revokedTokenIds = new Set<string>();
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvPassword(): string {
  return (process.env.OWNER_ADMIN_PASSWORD || '').trim();
}

function readStoredCredential(): StoredOwnerCredential | null {
  try {
    if (!fs.existsSync(CREDENTIAL_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(CREDENTIAL_FILE, 'utf8')) as Partial<StoredOwnerCredential>;
    if (
      typeof raw.salt === 'string' &&
      raw.salt.length >= 16 &&
      typeof raw.hash === 'string' &&
      raw.hash.length >= 64
    ) {
      return {
        salt: raw.salt,
        hash: raw.hash,
        claimedAt: typeof raw.claimedAt === 'number' ? raw.claimedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredCredential(password: string): void {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const payload: StoredOwnerCredential = {
    salt,
    hash,
    claimedAt: Date.now(),
  };
  fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(payload), {
    encoding: 'utf8',
    mode: 0o600,
    flag: 'wx',
  });
}

function verifyPasswordTimingSafe(input: string, envPass: string, stored: StoredOwnerCredential | null): boolean {
  if (!input || typeof input !== 'string') return false;
  if (envPass) {
    const a = crypto.scryptSync(input, 'socialx-owner-env-salt', 64);
    const b = crypto.scryptSync(envPass, 'socialx-owner-env-salt', 64);
    return crypto.timingSafeEqual(a, b);
  }
  if (!stored) return false;
  const candidate = crypto.scryptSync(input, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function issueSessionToken(email: string): { token: string; expiresAt: number } {
  const jti = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ jti, email, role: 'owner', exp: expiresAt })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifySessionToken(
  token: string | undefined | null
): { jti: string; email: string; role: 'owner'; exp: number } | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      jti?: string;
      email?: string;
      role?: string;
      exp?: number;
    };
    if (
      !parsed.jti ||
      !parsed.email ||
      parsed.role !== 'owner' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now() ||
      revokedTokenIds.has(parsed.jti)
    ) {
      return null;
    }
    return {
      jti: parsed.jti,
      email: parsed.email,
      role: 'owner',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    return { allowed: true };
  }
  if (entry.count >= 5) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const entry = failedAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    failedAttempts.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/owner/status', (req: Request, res: Response) => {
    const envPass = getEnvPassword();
    const stored = readStoredCredential();
    const session = verifySessionToken(extractBearerToken(req));
    res.json({
      configured: Boolean(envPass || stored),
      source: envPass ? 'env' : stored ? 'claimed' : 'none',
      authenticated: Boolean(session),
      expiresAt: session?.exp ?? null,
    });
  });

  app.get('/api/owner/session', (req: Request, res: Response) => {
    const session = verifySessionToken(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ authenticated: false, error: 'Owner session required.' });
      return;
    }
    res.json({
      authenticated: true,
      role: session.role,
      expiresAt: session.exp,
    });
  });

  app.post('/api/owner/setup', (req: Request, res: Response) => {
    const envPass = getEnvPassword();
    const existing = readStoredCredential();
    if (envPass || existing) {
      res.status(409).json({
        error: 'Owner password is already configured on the server.',
      });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (email !== OWNER_EMAIL) {
      res.status(403).json({
        error: 'Only the platform owner account can claim initial owner access.',
      });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'Owner password must be between 8 and 128 characters.',
      });
      return;
    }
    try {
      writeStoredCredential(password);
      const session = issueSessionToken(email);
      res.status(201).json({
        authenticated: true,
        token: session.token,
        expiresAt: session.expiresAt,
      });
    } catch {
      res.status(409).json({
        error: 'Owner password was already claimed.',
      });
    }
  });

  app.post('/api/owner/login', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const limitCheck = checkRateLimit(ip);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${limitCheck.retryAfterSec}s.`,
      });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envPass = getEnvPassword();
    const stored = readStoredCredential();

    if (!envPass && !stored) {
      res.status(428).json({
        error: 'Owner password is not configured yet. Please complete initial setup.',
      });
      return;
    }

    if (email !== OWNER_EMAIL || !verifyPasswordTimingSafe(password, envPass, stored)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid owner email or password.' });
      return;
    }

    clearFailedAttempts(ip);
    const session = issueSessionToken(email);
    res.json({
      authenticated: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/owner/logout', (req: Request, res: Response) => {
    const session = verifySessionToken(extractBearerToken(req));
    if (session) {
      revokedTokenIds.add(session.jti);
    }
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SocialX server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
