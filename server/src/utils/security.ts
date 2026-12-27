import crypto from 'crypto';
import { logger } from './logger.ts';

const RAW_JWT_SECRET = process.env.JWT_SECRET?.trim() ?? '';
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

if (!RAW_JWT_SECRET || RAW_JWT_SECRET.length < 32) {
  logger.warn(
    'JWT_SECRET is not set (or shorter than 32 chars). Using an in-memory ephemeral signing key for this process.'
  );
}

const SIGNING_KEY =
  RAW_JWT_SECRET && RAW_JWT_SECRET.length >= 32 ? RAW_JWT_SECRET : EPHEMERAL_FALLBACK_SECRET;

export const TOKEN_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export interface AccessTokenPayload {
  sub: string;
  orgId: string;
  role: string;
  email: string;
  jti: string;
  iat: number;
  exp: number;
}

const revokedJtis = new Map<string, number>();

function pruneRevokedTokens(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function revokeAccessToken(jti: string, exp: number): void {
  pruneRevokedTokens();
  revokedJtis.set(jti, exp);
}

export function isAccessTokenRevoked(jti: string): boolean {
  pruneRevokedTokens();
  return revokedJtis.has(jti);
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;

  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

function computeSignature(data: string): string {
  return base64UrlEncode(crypto.createHmac('sha256', SIGNING_KEY).update(data).digest());
}

export function signAccessToken(input: {
  userId: string;
  organizationId: string;
  roleCode: string;
  email: string;
}): { token: string; expiresInSeconds: number; payload: AccessTokenPayload } {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AccessTokenPayload = {
    sub: input.userId,
    orgId: input.organizationId,
    role: input.roleCode.toUpperCase(),
    email: input.email,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = computeSignature(`${header}.${body}`);
  return {
    token: `${header}.${body}.${signature}`,
    expiresInSeconds: TOKEN_TTL_SECONDS,
    payload,
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  if (!token || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, signatureB64] = parts;
  if (!headerB64 || !bodyB64 || !signatureB64) return null;

  const expectedSig = computeSignature(`${headerB64}.${bodyB64}`);
  const actualBuf = Buffer.from(signatureB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256') return null;

    const payload = JSON.parse(base64UrlDecode(bodyB64)) as AccessTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.orgId || !payload.role || !payload.jti || !payload.exp) {
      return null;
    }
    if (payload.exp <= now) return null;
    if (isAccessTokenRevoked(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function generateResetToken(): { plainToken: string; tokenHash: string } {
  const plainToken = crypto.randomBytes(32).toString('hex');
  return { plainToken, tokenHash: hashResetToken(plainToken) };
}

export function hashResetToken(plainToken: string): string {
  return crypto.createHash('sha256').update(plainToken).digest('hex');
}
