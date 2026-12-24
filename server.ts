import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

type UserRole = 'Admin' | 'Editor' | 'Viewer';
type UserStatus = 'pending' | 'approved' | 'suspended';

type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'AUTO_LOGOUT'
  | 'REGISTER'
  | 'USER_APPROVED'
  | 'ROLE_CHANGED'
  | 'POST_CREATED'
  | 'POST_UPDATED'
  | 'POST_DELETED'
  | 'CSV_IMPORTED'
  | 'BLUEPRINT_UPDATED'
  | 'SETTINGS_UPDATED';

const CLIENT_ALLOWED_ACTIONS = new Set<AuditAction>([
  'POST_CREATED',
  'POST_UPDATED',
  'POST_DELETED',
  'CSV_IMPORTED',
  'BLUEPRINT_UPDATED',
  'SETTINGS_UPDATED',
]);

const VALID_ROLES = new Set<UserRole>(['Admin', 'Editor', 'Viewer']);

interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  passwordHash: string;
  mfaEnabled: boolean;
  totpSecret?: string;
  pendingTotpSecret?: string;
  lastLoginAt: string | null;
  createdAt: string;
}

interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AuditLogEntry {
  id: string;
  timestamp: string; // YYYY-MM-DD HH:mm:ss (Malaysia Time UTC+8)
  userEmail: string;
  role: UserRole | 'Pending';
  action: AuditAction;
  module: string;
  details: string;
}

interface ServerStore {
  users: StoredUser[];
  auditLogs: AuditLogEntry[];
}

interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  lastActivityAt: number;
}

interface MfaChallengeRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const AUTH_RATE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const AUTH_MAX_ATTEMPTS = 20;
const DATA_DIR = path.resolve(process.cwd(), '.tjw-server-data');
const STORE_PATH = path.resolve(DATA_DIR, 'auth-audit-store.json');

const sessions = new Map<string, SessionRecord>();
const mfaChallenges = new Map<string, MfaChallengeRecord>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + AUTH_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= AUTH_MAX_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

// --- Timezone helper: Malaysia Time (UTC+8) YYYY-MM-DD HH:mm:ss ---
function formatMalaysiaTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}

// --- Password Hashing (scrypt + per-user random salt) ---
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hexHash] = storedHash.split(':');
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// --- RFC 6238 TOTP (HMAC-SHA1, 30s step, 6 digits) ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

function generateTotpAtCounter(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(secretBase32: string, rawCode: string): boolean {
  const cleaned = rawCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  const targetBuf = Buffer.from(cleaned, 'utf8');
  for (let offset = -1; offset <= 1; offset++) {
    const candidate = generateTotpAtCounter(secretBase32, currentStep + offset);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      candidateBuf.length === targetBuf.length &&
      crypto.timingSafeEqual(candidateBuf, targetBuf)
    ) {
      return true;
    }
  }
  return false;
}

function buildOtpAuthUri(email: string, secretBase32: string): string {
  const issuer = 'TJW Marketing Hub';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email)}`;
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

// --- Persistence Helpers ---
function loadStore(): ServerStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { users: [], auditLogs: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return { users: [], auditLogs: [] };
  }
}

let store: ServerStore = loadStore();

function saveStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    mfaEnabled: user.mfaEnabled,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const record: AuditLogEntry = {
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    timestamp: formatMalaysiaTimestamp(),
    ...entry,
  };
  store.auditLogs.unshift(record);
  if (store.auditLogs.length > 5000) {
    store.auditLogs = store.auditLogs.slice(0, 5000);
  }
  saveStore();
  return record;
}

function ensureEnvAdminBootstrap(): void {
  const envEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  if (!envEmail || !envPassword || envPassword.length < 8) return;

  const existing = store.users.find((u) => u.email.toLowerCase() === envEmail);
  if (!existing) {
    store.users.push({
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name: 'TJW Administrator',
      email: envEmail,
      role: 'Admin',
      status: 'approved',
      passwordHash: hashPassword(envPassword),
      mfaEnabled: false,
      lastLoginAt: null,
      createdAt: formatMalaysiaTimestamp(),
    });
    saveStore();
  }
}

ensureEnvAdminBootstrap();

function hasAnyAdmin(): boolean {
  return store.users.some((u) => u.role === 'Admin' && u.status === 'approved');
}

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(token, {
    token,
    userId,
    createdAt: now,
    lastActivityAt: now,
  });
  return token;
}

function revokeUserSessions(userId: string): void {
  for (const [token, rec] of sessions.entries()) {
    if (rec.userId === userId) {
      sessions.delete(token);
    }
  }
}

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

// --- Auth Middlewares ---
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const session = sessions.get(token);
  if (!session) {
    res.status(401).json({ error: 'Session invalid or expired.' });
    return;
  }

  const user = store.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'approved') {
    sessions.delete(token);
    res.status(401).json({ error: 'Account is no longer active.' });
    return;
  }

  if (Date.now() - session.lastActivityAt > IDLE_TIMEOUT_MS) {
    sessions.delete(token);
    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: 'AUTO_LOGOUT',
      module: 'Authentication',
      details: 'Session automatically terminated after 10 minutes of inactivity.',
    });
    res.status(401).json({ error: 'Session expired due to inactivity.', code: 'IDLE_TIMEOUT' });
    return;
  }

  session.lastActivityAt = Date.now();
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.authUser || req.authUser.role !== 'Admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- Authentication Endpoints ---
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({ needsAdminSetup: !hasAnyAdmin() });
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    if (hasAnyAdmin()) {
      res.status(403).json({ error: 'Initial administrator account has already been configured.' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length > 100) {
      res.status(400).json({ error: 'Please enter a valid full name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid corporate email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const nowTs = formatMalaysiaTimestamp();
    const adminUser: StoredUser = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      role: 'Admin',
      status: 'approved',
      passwordHash: hashPassword(password),
      mfaEnabled: false,
      lastLoginAt: nowTs,
      createdAt: nowTs,
    };

    store.users.push(adminUser);
    saveStore();

    appendAudit({
      userEmail: adminUser.email,
      role: 'Admin',
      action: 'REGISTER',
      module: 'Authentication',
      details: 'Initial Administrator account created.',
    });
    appendAudit({
      userEmail: adminUser.email,
      role: 'Admin',
      action: 'LOGIN',
      module: 'Authentication',
      details: 'Signed in via initial Admin setup.',
    });

    const token = createSession(adminUser.id);
    res.status(201).json({
      status: 'authenticated',
      token,
      user: toPublicUser(adminUser),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    if (!hasAnyAdmin()) {
      res.status(400).json({ error: 'Please complete Initial Admin Setup before registering team accounts.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length > 100) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newUser: StoredUser = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      role: 'Viewer',
      status: 'pending',
      passwordHash: hashPassword(password),
      mfaEnabled: false,
      lastLoginAt: null,
      createdAt: formatMalaysiaTimestamp(),
    };

    store.users.push(newUser);
    saveStore();

    appendAudit({
      userEmail: newUser.email,
      role: 'Pending',
      action: 'REGISTER',
      module: 'Authentication',
      details: `New user registered (${newUser.name}) — awaiting Admin approval.`,
    });

    res.status(201).json({
      status: 'pending',
      user: toPublicUser(newUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `login:${req.ip || 'local'}:${email}`;
    if (!checkAuthRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status === 'pending') {
      res.status(200).json({
        status: 'pending',
        user: toPublicUser(user),
      });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({
        error: 'Your account has been suspended. Contact a TJW Administrator for assistance.',
      });
      return;
    }

    if (user.mfaEnabled && user.totpSecret) {
      const challengeToken = crypto.randomBytes(24).toString('hex');
      mfaChallenges.set(challengeToken, {
        token: challengeToken,
        userId: user.id,
        expiresAt: Date.now() + MFA_CHALLENGE_TTL_MS,
      });
      res.json({
        status: 'mfa_required',
        mfaChallengeToken: challengeToken,
        email: user.email,
      });
      return;
    }

    user.lastLoginAt = formatMalaysiaTimestamp();
    saveStore();

    const token = createSession(user.id);
    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: 'LOGIN',
      module: 'Authentication',
      details: 'Signed in with email and password.',
    });

    res.json({
      status: 'authenticated',
      token,
      user: toPublicUser(user),
    });
  });

  app.post('/api/auth/verify-2fa', (req, res) => {
    const mfaChallengeToken =
      typeof req.body?.mfaChallengeToken === 'string' ? req.body.mfaChallengeToken.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const rateKey = `mfa:${req.ip || 'local'}:${mfaChallengeToken.slice(0, 12)}`;
    if (!checkAuthRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many verification attempts. Please sign in again later.' });
      return;
    }

    const challenge = mfaChallenges.get(mfaChallengeToken);
    if (!challenge || challenge.expiresAt < Date.now()) {
      mfaChallenges.delete(mfaChallengeToken);
      res.status(401).json({ error: 'Verification session expired. Please sign in again.' });
      return;
    }

    const user = store.users.find((u) => u.id === challenge.userId);
    if (!user || user.status !== 'approved' || !user.totpSecret) {
      mfaChallenges.delete(mfaChallengeToken);
      res.status(401).json({ error: 'Unable to verify 2FA for this account.' });
      return;
    }

    if (!verifyTotpCode(user.totpSecret, code)) {
      res.status(401).json({ error: 'Invalid 6-digit authenticator code. Please try again.' });
      return;
    }

    mfaChallenges.delete(mfaChallengeToken);
    user.lastLoginAt = formatMalaysiaTimestamp();
    saveStore();

    const token = createSession(user.id);
    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: 'LOGIN',
      module: 'Authentication',
      details: 'Signed in with email, password, and TOTP 2FA verification.',
    });

    res.json({
      status: 'authenticated',
      token,
      user: toPublicUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.post('/api/auth/keepalive', requireAuth, (_req: AuthedRequest, res) => {
    res.json({ ok: true, serverTime: formatMalaysiaTimestamp() });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const reason = req.body?.reason === 'auto_logout' ? 'auto_logout' : 'manual';
    if (req.authToken) {
      sessions.delete(req.authToken);
    }

    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: reason === 'auto_logout' ? 'AUTO_LOGOUT' : 'LOGOUT',
      module: 'Authentication',
      details:
        reason === 'auto_logout'
          ? 'Automatically logged out after 10 minutes of inactivity.'
          : 'User signed out manually.',
    });

    res.json({ ok: true });
  });

  // --- User 2FA Self-Service Endpoints ---
  app.post('/api/auth/2fa/setup', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const secret = generateTotpSecret();
    user.pendingTotpSecret = secret;
    saveStore();

    res.json({
      secret,
      otpAuthUri: buildOtpAuthUri(user.email, secret),
    });
  });

  app.post('/api/auth/2fa/enable', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!user.pendingTotpSecret) {
      res.status(400).json({ error: 'Please generate a 2FA QR code first.' });
      return;
    }
    if (!verifyTotpCode(user.pendingTotpSecret, code)) {
      res.status(400).json({ error: 'Invalid 6-digit code. Check your authenticator app and try again.' });
      return;
    }

    user.totpSecret = user.pendingTotpSecret;
    delete user.pendingTotpSecret;
    user.mfaEnabled = true;
    saveStore();

    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: 'SETTINGS_UPDATED',
      module: 'Security',
      details: 'Enabled TOTP 2FA authenticator on own account.',
    });

    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/2fa/disable', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!user.mfaEnabled || !user.totpSecret) {
      res.status(400).json({ error: '2FA is not currently enabled.' });
      return;
    }
    if (!verifyTotpCode(user.totpSecret, code)) {
      res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
      return;
    }

    user.mfaEnabled = false;
    delete user.totpSecret;
    delete user.pendingTotpSecret;
    saveStore();

    appendAudit({
      userEmail: user.email,
      role: user.role,
      action: 'SETTINGS_UPDATED',
      module: 'Security',
      details: 'Disabled TOTP 2FA authenticator on own account.',
    });

    res.json({ user: toPublicUser(user) });
  });

  // --- Admin User Management Endpoints ---
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const statusOrder: Record<UserStatus, number> = {
      pending: 0,
      approved: 1,
      suspended: 2,
    };
    const sorted = [...store.users]
      .sort((a, b) => {
        const diff = statusOrder[a.status] - statusOrder[b.status];
        if (diff !== 0) return diff;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map(toPublicUser);
    res.json({ users: sorted });
  });

  app.post('/api/admin/users/:id/approve', requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const role = req.body?.role as UserRole;
    if (!VALID_ROLES.has(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }

    target.status = 'approved';
    target.role = role;
    saveStore();

    appendAudit({
      userEmail: admin.email,
      role: admin.role,
      action: 'USER_APPROVED',
      module: 'Users & Security',
      details: `Approved ${target.email} (${target.name}) with role ${role}.`,
    });

    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/admin/users/:id/reject', requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const targetIndex = store.users.findIndex((u) => u.id === req.params.id);
    if (targetIndex === -1) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const target = store.users[targetIndex];
    if (target.status !== 'pending') {
      res.status(400).json({ error: 'Only pending registrations can be rejected.' });
      return;
    }

    store.users.splice(targetIndex, 1);
    saveStore();

    appendAudit({
      userEmail: admin.email,
      role: admin.role,
      action: 'SETTINGS_UPDATED',
      module: 'Users & Security',
      details: `Rejected pending registration for ${target.email} (${target.name}).`,
    });

    res.json({ ok: true });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextRole = req.body?.role as UserRole;
    if (!VALID_ROLES.has(nextRole)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }

    if (target.role === 'Admin' && nextRole !== 'Admin') {
      const activeAdmins = store.users.filter(
        (u) => u.role === 'Admin' && u.status === 'approved'
      );
      if (activeAdmins.length <= 1) {
        res.status(400).json({ error: 'Cannot demote the last remaining active Administrator.' });
        return;
      }
    }

    const prevRole = target.role;
    target.role = nextRole;
    saveStore();

    appendAudit({
      userEmail: admin.email,
      role: admin.role,
      action: 'ROLE_CHANGED',
      module: 'Users & Security',
      details: `Changed role for ${target.email} from ${prevRole} to ${nextRole}.`,
    });

    res.json({ user: toPublicUser(target) });
  });

  app.patch('/api/admin/users/:id/status', requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextStatus = req.body?.status as UserStatus;
    if (nextStatus !== 'approved' && nextStatus !== 'suspended') {
      res.status(400).json({ error: 'Status must be approved or suspended.' });
      return;
    }
    if (target.id === admin.id && nextStatus === 'suspended') {
      res.status(400).json({ error: 'You cannot suspend your own account.' });
      return;
    }
    if (target.role === 'Admin' && nextStatus === 'suspended') {
      const activeAdmins = store.users.filter(
        (u) => u.role === 'Admin' && u.status === 'approved'
      );
      if (activeAdmins.length <= 1) {
        res.status(400).json({ error: 'Cannot suspend the last active Administrator.' });
        return;
      }
    }

    target.status = nextStatus;
    if (nextStatus === 'suspended') {
      revokeUserSessions(target.id);
    }
    saveStore();

    appendAudit({
      userEmail: admin.email,
      role: admin.role,
      action: 'SETTINGS_UPDATED',
      module: 'Users & Security',
      details: `${nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} account ${target.email}.`,
    });

    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/admin/users/:id/reset-2fa', requireAdmin, (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    target.mfaEnabled = false;
    delete target.totpSecret;
    delete target.pendingTotpSecret;
    saveStore();

    appendAudit({
      userEmail: admin.email,
      role: admin.role,
      action: 'SETTINGS_UPDATED',
      module: 'Users & Security',
      details: `Reset 2FA enrollment for ${target.email}.`,
    });

    res.json({ user: toPublicUser(target) });
  });

  // --- Audit Trail Endpoints (Read-Only for Admins; Append-Only for Events) ---
  app.get('/api/audit', requireAdmin, (_req, res) => {
    res.json({ logs: store.auditLogs });
  });

  app.post('/api/audit/events', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'Viewer') {
      res.status(403).json({ error: 'Viewers cannot perform write operations.' });
      return;
    }

    const action = req.body?.action as AuditAction;
    if (!CLIENT_ALLOWED_ACTIONS.has(action)) {
      res.status(400).json({ error: 'Unsupported audit event action.' });
      return;
    }

    if (action === 'SETTINGS_UPDATED' && user.role !== 'Admin') {
      res.status(403).json({ error: 'Only Administrators can modify workspace settings.' });
      return;
    }

    const moduleName =
      typeof req.body?.module === 'string' && req.body.module.trim()
        ? req.body.module.trim().slice(0, 80)
        : 'Workspace';
    const details =
      typeof req.body?.details === 'string' && req.body.details.trim()
        ? req.body.details.trim().slice(0, 500)
        : action;

    const record = appendAudit({
      userEmail: user.email,
      role: user.role,
      action,
      module: moduleName,
      details,
    });

    res.status(201).json({ entry: record });
  });

  // --- Mount Vite in dev or serve static dist in production ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TJW Marketing Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
