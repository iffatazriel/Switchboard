import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import { DATA_DIR } from './db.js';

const TOKEN_FILE = path.join(DATA_DIR, 'auth-token');

function loadOrCreateToken(): string {
  if (process.env.SWITCHBOARD_TOKEN) return process.env.SWITCHBOARD_TOKEN;
  try {
    const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    /* create below */
  }
  const token = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
  return token;
}

export const AUTH_TOKEN = loadOrCreateToken();

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function splitEnv(name: string): string[] {
  return (process.env[name] || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

const EXTRA_HOSTS = splitEnv('SWITCHBOARD_ALLOWED_HOSTS');
const EXTRA_ORIGINS = splitEnv('SWITCHBOARD_ALLOWED_ORIGINS');

function hostnameOf(hostHeader: string): string {
  const h = hostHeader.trim().toLowerCase();
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1);
  return h.split(':')[0];
}

// Blocks DNS-rebinding: only requests addressed to a loopback name (or an explicitly allowed host) are served
export function isAllowedHost(hostHeader: string | undefined | null): boolean {
  if (!hostHeader) return false;
  const name = hostnameOf(hostHeader);
  return LOOPBACK_HOSTS.has(name) || EXTRA_HOSTS.includes(name) || EXTRA_HOSTS.includes(hostHeader.toLowerCase());
}

export function isAllowedOrigin(origin: string | undefined | null): boolean {
  if (!origin) return true; // non-browser clients (curl, CLI) send no Origin
  try {
    const u = new URL(origin);
    if (EXTRA_ORIGINS.includes(u.origin.toLowerCase())) return true;
    return (u.protocol === 'http:' || u.protocol === 'https:') && LOOPBACK_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function tokensMatch(candidate: string | undefined | null): boolean {
  if (!candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(AUTH_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function bearerFrom(header: string | undefined | null): string {
  if (!header) return '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim();
}

export function isUpgradeAuthorized(req: IncomingMessage): boolean {
  if (!isAllowedHost(req.headers.host)) return false;
  const url = new URL(req.url || '/', 'http://localhost');
  return tokensMatch(url.searchParams.get('token'));
}
