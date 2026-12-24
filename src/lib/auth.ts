import { AuthUser, UserRole, UserStatus } from '../types/auth';
import { formatMalaysiaTimestamp, isSupabaseConfigured, supabase } from './supabase';
import { auditService } from './audit';

/**
 * Modular Authentication, MFA (TOTP 2FA) & Profile Management Service Layer.
 *
 * When VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured:
 * - Authenticates via Supabase Auth (`signInWithPassword`, `signUp`, `signOut`)
 * - Enforces TOTP MFA via `supabase.auth.mfa` (`getAuthenticatorAssuranceLevel`,
 *   `listFactors`, `enroll`, `challenge`, `verify`, `unenroll`)
 * - Loads role & approval status from `public.profiles` and blocks `pending` & `suspended` users
 * - Records authentication and user management events in `public.audit_logs`
 *
 * Falls back cleanly to the Express `/api/*` backend when Supabase env vars are unset.
 */

let inMemoryAccessToken: string | null = null;
let activeUserSnapshot: AuthUser | null = null;
let sessionExpiredListener: (() => void) | null = null;
let pendingEnrollmentFactorId: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
}

export function getActiveUserSnapshot(): AuthUser | null {
  return activeUserSnapshot;
}

export function setActiveUserSnapshot(user: AuthUser | null): void {
  activeUserSnapshot = user;
}

export function onSessionExpired(callback: (() => void) | null): void {
  sessionExpiredListener = callback;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    auth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (auth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));

  if (response.status === 401 && auth && inMemoryAccessToken) {
    clearAccessToken();
    setActiveUserSnapshot(null);
    sessionExpiredListener?.();
  }

  if (!response.ok) {
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

interface SupabaseProfileRow {
  id: string;
  email?: string | null;
  full_name?: string | null;
  name?: string | null;
  role?: string | null;
  status?: string | null;
  approval_status?: string | null;
  mfa_enabled?: boolean | null;
  totp_enabled?: boolean | null;
  two_factor_enabled?: boolean | null;
  last_login_at?: string | null;
  created_at?: string | null;
}

function normalizeRole(raw: unknown): UserRole {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'admin') return 'Admin';
  if (value === 'editor') return 'Editor';
  return 'Viewer';
}

function normalizeStatus(raw: unknown): UserStatus {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'approved' || value === 'active') return 'approved';
  if (value === 'suspended' || value === 'disabled' || value === 'rejected') return 'suspended';
  return 'pending';
}

function mapProfileRow(
  row: SupabaseProfileRow,
  fallback?: { email?: string; name?: string; hasVerifiedTotp?: boolean }
): AuthUser {
  const email = (row.email || fallback?.email || '').trim();
  const displayName =
    (row.full_name || row.name || fallback?.name || email.split('@')[0] || 'Team Member').trim();

  const mfaFromProfile = Boolean(row.mfa_enabled ?? row.totp_enabled ?? row.two_factor_enabled);
  const mfaEnabled =
    typeof fallback?.hasVerifiedTotp === 'boolean' ? fallback.hasVerifiedTotp : mfaFromProfile;

  const formatOptTs = (raw?: string | null): string | null => {
    if (!raw) return null;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) return raw;
    return formatMalaysiaTimestamp(raw);
  };

  return {
    id: row.id,
    name: displayName,
    email,
    role: normalizeRole(row.role),
    status: normalizeStatus(row.status ?? row.approval_status),
    mfaEnabled,
    lastLoginAt: formatOptTs(row.last_login_at),
    createdAt: formatOptTs(row.created_at) || '',
  };
}

async function fetchSupabaseProfile(
  userId: string,
  fallback?: { email?: string; name?: string }
): Promise<AuthUser | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Unable to load user profile from Supabase.');
  }

  if (!data) {
    return null;
  }

  return mapProfileRow(data as SupabaseProfileRow, fallback);
}

async function hasVerifiedTotpFactor(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return false;
  return (data.totp || []).some((factor) => factor.status === 'verified');
}

async function syncProfileLastLoginAndMfa(userId: string, mfaEnabled?: boolean): Promise<void> {
  if (!supabase) return;
  const updatePayload: Record<string, unknown> = {
    last_login_at: new Date().toISOString(),
  };
  if (typeof mfaEnabled === 'boolean') {
    updatePayload.mfa_enabled = mfaEnabled;
  }
  const { error } = await supabase.from('profiles').update(updatePayload).eq('id', userId);
  if (error && (error.code === 'PGRST204' || error.code === '42703')) {
    // Retry with only last_login_at if mfa_enabled column is not present
    await supabase
      .from('profiles')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', userId);
  }
}

export type LoginResult =
  | { status: 'authenticated'; token: string; user: AuthUser }
  | { status: 'mfa_required'; mfaChallengeToken: string; email: string }
  | { status: 'pending'; user: AuthUser };

export type RestoreSessionResult =
  | { status: 'authenticated'; user: AuthUser }
  | { status: 'mfa_required'; mfaChallengeToken: string; email: string }
  | { status: 'pending'; user: AuthUser }
  | { status: 'suspended'; message: string }
  | { status: 'unauthenticated' };

export const authService = {
  isSupabaseEnabled(): boolean {
    return isSupabaseConfigured;
  },

  async getBootstrapStatus(): Promise<{ needsAdminSetup: boolean }> {
    if (isSupabaseConfigured && supabase) {
      return { needsAdminSetup: false };
    }
    return apiRequest<{ needsAdminSetup: boolean }>('/api/auth/bootstrap-status', {
      auth: false,
    });
  },

  async restoreSession(): Promise<RestoreSessionResult> {
    if (!isSupabaseConfigured || !supabase) {
      return { status: 'unauthenticated' };
    }

    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData.session?.user) {
      setActiveUserSnapshot(null);
      return { status: 'unauthenticated' };
    }

    const supaUser = sessionData.session.user;
    const fallbackMeta = {
      email: supaUser.email || '',
      name:
        (supaUser.user_metadata?.full_name as string | undefined) ||
        (supaUser.user_metadata?.name as string | undefined) ||
        '',
    };

    const profile = await fetchSupabaseProfile(supaUser.id, fallbackMeta);
    if (!profile || profile.status === 'pending') {
      await supabase.auth.signOut();
      setActiveUserSnapshot(null);
      return {
        status: 'pending',
        user: profile || {
          id: supaUser.id,
          name: fallbackMeta.name || fallbackMeta.email.split('@')[0] || 'Team Member',
          email: fallbackMeta.email,
          role: 'Viewer',
          status: 'pending',
          mfaEnabled: false,
          lastLoginAt: null,
          createdAt: formatMalaysiaTimestamp(),
        },
      };
    }

    if (profile.status === 'suspended') {
      await supabase.auth.signOut();
      setActiveUserSnapshot(null);
      return {
        status: 'suspended',
        message: 'Your account has been suspended. Contact a TJW Administrator for assistance.',
      };
    }

    // Check Authenticator Assurance Level: require AAL2 verification if enrolled
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      setActiveUserSnapshot(null);
      return {
        status: 'mfa_required',
        mfaChallengeToken: 'supabase-aal2',
        email: profile.email,
      };
    }

    const verifiedTotp = await hasVerifiedTotpFactor();
    const resolvedUser: AuthUser = {
      ...profile,
      mfaEnabled: verifiedTotp || profile.mfaEnabled,
    };
    setActiveUserSnapshot(resolvedUser);
    return { status: 'authenticated', user: resolvedUser };
  },

  async bootstrapAdmin(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ status: 'authenticated'; token: string; user: AuthUser }> {
    const res = await apiRequest<{ status: 'authenticated'; token: string; user: AuthUser }>(
      '/api/auth/bootstrap-admin',
      {
        method: 'POST',
        body: input,
        auth: false,
      }
    );
    setAccessToken(res.token);
    setActiveUserSnapshot(res.user);
    return res;
  },

  async register(input: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ status: 'pending'; user: AuthUser }> {
    if (isSupabaseConfigured && supabase) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const trimmedName = input.name.trim();

      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: input.password,
        options: {
          data: {
            full_name: trimmedName,
            name: trimmedName,
          },
        },
      });

      if (error) {
        throw new Error(error.message || 'Registration failed.');
      }

      const newUserId = data.user?.id || '';
      if (newUserId) {
        // Ensure a pending profile row exists (if not already inserted by a Postgres trigger)
        const { error: upsertErr } = await supabase.from('profiles').upsert(
          {
            id: newUserId,
            email: normalizedEmail,
            full_name: trimmedName,
            role: 'Viewer',
            status: 'pending',
            mfa_enabled: false,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
        if (upsertErr && (upsertErr.code === 'PGRST204' || upsertErr.code === '42703')) {
          await supabase.from('profiles').upsert(
            {
              id: newUserId,
              email: normalizedEmail,
              name: trimmedName,
              role: 'Viewer',
              status: 'pending',
            },
            { onConflict: 'id', ignoreDuplicates: true }
          );
        }

        await auditService.recordEvent({
          action: 'REGISTER',
          module: 'Authentication',
          details: `New user registered (${trimmedName}) — awaiting Admin approval.`,
          userId: newUserId,
          userEmail: normalizedEmail,
          role: 'Pending',
        });
      }

      // Always sign out immediately so pending users never retain an active session
      await supabase.auth.signOut();
      setActiveUserSnapshot(null);

      return {
        status: 'pending',
        user: {
          id: newUserId,
          name: trimmedName,
          email: normalizedEmail,
          role: 'Viewer',
          status: 'pending',
          mfaEnabled: false,
          lastLoginAt: null,
          createdAt: formatMalaysiaTimestamp(),
        },
      };
    }

    return apiRequest<{ status: 'pending'; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },

  async login(input: { email: string; password: string }): Promise<LoginResult> {
    if (isSupabaseConfigured && supabase) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: input.password,
      });

      if (error || !data.user) {
        throw new Error(error?.message || 'Invalid email or password.');
      }

      const fallbackMeta = {
        email: data.user.email || normalizedEmail,
        name:
          (data.user.user_metadata?.full_name as string | undefined) ||
          (data.user.user_metadata?.name as string | undefined) ||
          '',
      };

      // Load role and approval status from public.profiles
      const profile = await fetchSupabaseProfile(data.user.id, fallbackMeta);

      if (!profile || profile.status === 'pending') {
        await supabase.auth.signOut();
        setActiveUserSnapshot(null);
        return {
          status: 'pending',
          user: profile || {
            id: data.user.id,
            name: fallbackMeta.name || normalizedEmail.split('@')[0] || 'Team Member',
            email: normalizedEmail,
            role: 'Viewer',
            status: 'pending',
            mfaEnabled: false,
            lastLoginAt: null,
            createdAt: formatMalaysiaTimestamp(),
          },
        };
      }

      if (profile.status === 'suspended') {
        await supabase.auth.signOut();
        setActiveUserSnapshot(null);
        throw new Error(
          'Your account has been suspended. Contact a TJW Administrator for assistance.'
        );
      }

      // Check Authenticator Assurance Level for TOTP 2FA
      const { data: aalData, error: aalError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

      if (aalError) {
        await supabase.auth.signOut();
        throw new Error(aalError.message || 'Unable to check two-factor authentication status.');
      }

      if (aalData?.nextLevel === 'aal2' && aalData?.currentLevel !== 'aal2') {
        setActiveUserSnapshot(null);
        return {
          status: 'mfa_required',
          mfaChallengeToken: 'supabase-aal2',
          email: profile.email,
        };
      }

      const verifiedTotp = await hasVerifiedTotpFactor();
      await syncProfileLastLoginAndMfa(data.user.id, verifiedTotp);

      const authenticatedUser: AuthUser = {
        ...profile,
        mfaEnabled: verifiedTotp,
        lastLoginAt: formatMalaysiaTimestamp(),
      };
      setActiveUserSnapshot(authenticatedUser);

      await auditService.recordEvent({
        action: 'LOGIN',
        module: 'Authentication',
        details: 'Signed in with email and password.',
        userId: authenticatedUser.id,
        userEmail: authenticatedUser.email,
        role: authenticatedUser.role,
      });

      return {
        status: 'authenticated',
        token: data.session?.access_token || '',
        user: authenticatedUser,
      };
    }

    const res = await apiRequest<LoginResult>('/api/auth/login', {
      method: 'POST',
      body: input,
      auth: false,
    });
    if (res.status === 'authenticated') {
      setAccessToken(res.token);
      setActiveUserSnapshot(res.user);
    }
    return res;
  },

  async verifyTwoFactor(input: {
    mfaChallengeToken: string;
    code: string;
  }): Promise<{ status: 'authenticated'; token: string; user: AuthUser }> {
    if (isSupabaseConfigured && supabase) {
      const cleanedCode = input.code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanedCode)) {
        throw new Error('Enter a valid 6-digit verification code.');
      }

      const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) {
        throw new Error(factorsError.message || 'Unable to list 2FA factors.');
      }

      const totpFactor =
        factorsData.totp.find((f) => f.status === 'verified') || factorsData.totp[0];
      if (!totpFactor) {
        throw new Error('No TOTP authenticator factor found for this account.');
      }

      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: totpFactor.id,
      });
      if (challengeError || !challengeData) {
        throw new Error(challengeError?.message || 'Unable to initiate 2FA challenge.');
      }

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challengeData.id,
        code: cleanedCode,
      });
      if (verifyError) {
        throw new Error(verifyError.message || 'Invalid 6-digit authenticator code.');
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const supaUser = sessionData.session?.user;
      if (!supaUser) {
        throw new Error('Session expired during verification. Please sign in again.');
      }

      const profile = await fetchSupabaseProfile(supaUser.id, {
        email: supaUser.email || '',
      });

      if (!profile || profile.status !== 'approved') {
        await supabase.auth.signOut();
        setActiveUserSnapshot(null);
        throw new Error('Account is not approved for workspace access.');
      }

      await syncProfileLastLoginAndMfa(supaUser.id, true);

      const verifiedUser: AuthUser = {
        ...profile,
        mfaEnabled: true,
        lastLoginAt: formatMalaysiaTimestamp(),
      };
      setActiveUserSnapshot(verifiedUser);

      await auditService.recordEvent({
        action: 'LOGIN',
        module: 'Authentication',
        details: 'Signed in with email, password, and TOTP 2FA verification.',
        userId: verifiedUser.id,
        userEmail: verifiedUser.email,
        role: verifiedUser.role,
      });

      return {
        status: 'authenticated',
        token: sessionData.session?.access_token || '',
        user: verifiedUser,
      };
    }

    const res = await apiRequest<{ status: 'authenticated'; token: string; user: AuthUser }>(
      '/api/auth/verify-2fa',
      {
        method: 'POST',
        body: input,
        auth: false,
      }
    );
    setAccessToken(res.token);
    setActiveUserSnapshot(res.user);
    return res;
  },

  async cancelPendingMfa(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      setActiveUserSnapshot(null);
      await supabase.auth.signOut().catch(() => {});
    }
  },

  async keepAlive(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.getSession().catch(() => {});
      return;
    }
    if (!inMemoryAccessToken) return;
    await apiRequest<{ ok: boolean }>('/api/auth/keepalive', { method: 'POST' });
  },

  async logout(reason: 'manual' | 'auto_logout' = 'manual'): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const snapshot = activeUserSnapshot;
      // Record audit event BEFORE signing out so Supabase RLS sees the authenticated JWT
      await auditService.recordEvent({
        action: reason === 'auto_logout' ? 'AUTO_LOGOUT' : 'LOGOUT',
        module: 'Authentication',
        details:
          reason === 'auto_logout'
            ? 'Automatically logged out after 10 minutes of inactivity.'
            : 'User signed out manually.',
        userId: snapshot?.id,
        userEmail: snapshot?.email,
        role: snapshot?.role,
      });

      setActiveUserSnapshot(null);
      clearAccessToken();
      await supabase.auth.signOut().catch(() => {});
      return;
    }

    const token = inMemoryAccessToken;
    clearAccessToken();
    setActiveUserSnapshot(null);
    if (!token) return;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason }),
      });
    } catch {
      // Session already cleared client-side
    }
  },

  // --- Self-Service 2FA ---
  async setupTwoFactor(): Promise<{ secret: string; otpAuthUri: string; factorId?: string }> {
    if (isSupabaseConfigured && supabase) {
      // Clean up any stale unverified TOTP factors so re-starting setup succeeds cleanly
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const unverifiedTotp = (existing?.all || []).filter(
        (f) => f.factor_type === 'totp' && f.status !== 'verified'
      );
      for (const stale of unverifiedTotp) {
        await supabase.auth.mfa.unenroll({ factorId: stale.id }).catch(() => {});
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'TJW Marketing Hub',
      });

      if (error || !data?.totp) {
        throw new Error(error?.message || 'Unable to start TOTP 2FA enrollment.');
      }

      pendingEnrollmentFactorId = data.id;
      return {
        factorId: data.id,
        secret: data.totp.secret,
        otpAuthUri: data.totp.uri,
      };
    }

    return apiRequest<{ secret: string; otpAuthUri: string }>('/api/auth/2fa/setup', {
      method: 'POST',
    });
  },

  async enableTwoFactor(code: string, factorId?: string): Promise<{ user: AuthUser }> {
    if (isSupabaseConfigured && supabase) {
      const cleanedCode = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanedCode)) {
        throw new Error('Please enter a valid 6-digit verification code.');
      }

      let targetFactorId = factorId || pendingEnrollmentFactorId;
      if (!targetFactorId) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const pendingFactor = (factors?.all || []).find(
          (f) => f.factor_type === 'totp' && f.status !== 'verified'
        );
        targetFactorId = pendingFactor?.id || null;
      }

      if (!targetFactorId) {
        throw new Error('Please generate a 2FA QR code first.');
      }

      const { data: challengeData, error: challengeErr } = await supabase.auth.mfa.challenge({
        factorId: targetFactorId,
      });
      if (challengeErr || !challengeData) {
        throw new Error(challengeErr?.message || 'Unable to create 2FA verification challenge.');
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: targetFactorId,
        challengeId: challengeData.id,
        code: cleanedCode,
      });
      if (verifyErr) {
        throw new Error(verifyErr.message || 'Invalid 6-digit code. Please check your authenticator app.');
      }

      pendingEnrollmentFactorId = null;

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id || activeUserSnapshot?.id || '';
      if (userId) {
        await supabase
          .from('profiles')
          .update({ mfa_enabled: true })
          .eq('id', userId)
          .then(() => {});
      }

      const refreshed =
        (userId
          ? await fetchSupabaseProfile(userId, { email: userData.user?.email || '' })
          : null) || activeUserSnapshot;

      if (!refreshed) {
        throw new Error('Unable to refresh user profile after enabling 2FA.');
      }

      const updatedUser: AuthUser = { ...refreshed, mfaEnabled: true };
      setActiveUserSnapshot(updatedUser);

      await auditService.recordEvent({
        action: 'SETTINGS_UPDATED',
        module: 'Security',
        details: 'Enabled TOTP 2FA authenticator on own account.',
        userId: updatedUser.id,
        userEmail: updatedUser.email,
        role: updatedUser.role,
      });

      return { user: updatedUser };
    }

    const res = await apiRequest<{ user: AuthUser }>('/api/auth/2fa/enable', {
      method: 'POST',
      body: { code },
    });
    setActiveUserSnapshot(res.user);
    return res;
  },

  async disableTwoFactor(code: string): Promise<{ user: AuthUser }> {
    if (isSupabaseConfigured && supabase) {
      const cleanedCode = code.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanedCode)) {
        throw new Error('Enter a valid 6-digit code from your authenticator app.');
      }

      const { data: factorsData, error: factorsErr } = await supabase.auth.mfa.listFactors();
      if (factorsErr) {
        throw new Error(factorsErr.message || 'Unable to inspect enrolled 2FA factors.');
      }

      const verifiedTotp = (factorsData.totp || []).find((f) => f.status === 'verified');
      if (!verifiedTotp) {
        throw new Error('No active TOTP 2FA factor found.');
      }

      // Confirm possession of current authenticator before unenrolling
      const { data: challengeData, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: verifiedTotp.id,
      });
      if (chErr || !challengeData) {
        throw new Error(chErr?.message || 'Unable to verify authenticator code.');
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: verifiedTotp.id,
        challengeId: challengeData.id,
        code: cleanedCode,
      });
      if (verErr) {
        throw new Error(verErr.message || 'Invalid 6-digit authenticator code.');
      }

      const { error: unenrollErr } = await supabase.auth.mfa.unenroll({
        factorId: verifiedTotp.id,
      });
      if (unenrollErr) {
        throw new Error(unenrollErr.message || 'Unable to disable 2FA.');
      }

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id || activeUserSnapshot?.id || '';
      if (userId) {
        await supabase
          .from('profiles')
          .update({ mfa_enabled: false })
          .eq('id', userId)
          .then(() => {});
      }

      const refreshed =
        (userId
          ? await fetchSupabaseProfile(userId, { email: userData.user?.email || '' })
          : null) || activeUserSnapshot;

      if (!refreshed) {
        throw new Error('Unable to refresh user profile after disabling 2FA.');
      }

      const updatedUser: AuthUser = { ...refreshed, mfaEnabled: false };
      setActiveUserSnapshot(updatedUser);

      await auditService.recordEvent({
        action: 'SETTINGS_UPDATED',
        module: 'Security',
        details: 'Disabled TOTP 2FA authenticator on own account.',
        userId: updatedUser.id,
        userEmail: updatedUser.email,
        role: updatedUser.role,
      });

      return { user: updatedUser };
    }

    const res = await apiRequest<{ user: AuthUser }>('/api/auth/2fa/disable', {
      method: 'POST',
      body: { code },
    });
    setActiveUserSnapshot(res.user);
    return res;
  },

  // --- Admin User Management ---
  async listUsers(): Promise<AuthUser[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message || 'Unable to load user profiles from Supabase.');
      }

      const statusOrder: Record<UserStatus, number> = {
        pending: 0,
        approved: 1,
        suspended: 2,
      };

      return ((data as SupabaseProfileRow[]) || [])
        .map((row) => mapProfileRow(row))
        .sort((a, b) => {
          const diff = statusOrder[a.status] - statusOrder[b.status];
          if (diff !== 0) return diff;
          return b.createdAt.localeCompare(a.createdAt);
        });
    }

    const res = await apiRequest<{ users: AuthUser[] }>('/api/admin/users');
    return res.users;
  },

  async approveUser(userId: string, role: UserRole): Promise<AuthUser> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .update({ status: 'approved', role })
        .eq('id', userId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Unable to approve user.');
      }

      const updated = mapProfileRow(data as SupabaseProfileRow);
      await auditService.recordEvent({
        action: 'USER_APPROVED',
        module: 'Users & Security',
        details: `Approved ${updated.email} (${updated.name}) with role ${updated.role}.`,
      });
      return updated;
    }

    const res = await apiRequest<{ user: AuthUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/approve`,
      {
        method: 'POST',
        body: { role },
      }
    );
    return res.user;
  },

  async rejectUser(userId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const target = await fetchSupabaseProfile(userId);
      const { error } = await supabase.from('profiles').delete().eq('id', userId);
      if (error) {
        // Fallback to marking suspended if RLS disallows DELETE on profiles
        const { error: fallbackErr } = await supabase
          .from('profiles')
          .update({ status: 'suspended' })
          .eq('id', userId);
        if (fallbackErr) {
          throw new Error(fallbackErr.message || 'Unable to reject pending user.');
        }
      }

      await auditService.recordEvent({
        action: 'SETTINGS_UPDATED',
        module: 'Users & Security',
        details: `Rejected pending registration for ${target?.email || userId}.`,
      });
      return;
    }

    await apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}/reject`, {
      method: 'POST',
    });
  },

  async updateUserRole(userId: string, role: UserRole): Promise<AuthUser> {
    if (isSupabaseConfigured && supabase) {
      const existing = await fetchSupabaseProfile(userId);
      const { data, error } = await supabase
        .from('profiles')
        .update({ role })
        .eq('id', userId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Unable to update user role.');
      }

      const updated = mapProfileRow(data as SupabaseProfileRow);
      if (activeUserSnapshot?.id === updated.id) {
        setActiveUserSnapshot(updated);
      }

      await auditService.recordEvent({
        action: 'ROLE_CHANGED',
        module: 'Users & Security',
        details: `Changed role for ${updated.email} from ${existing?.role || 'Unknown'} to ${updated.role}.`,
      });
      return updated;
    }

    const res = await apiRequest<{ user: AuthUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: { role },
      }
    );
    return res.user;
  },

  async updateUserStatus(userId: string, status: 'approved' | 'suspended'): Promise<AuthUser> {
    if (isSupabaseConfigured && supabase) {
      if (activeUserSnapshot?.id === userId && status === 'suspended') {
        throw new Error('You cannot suspend your own account.');
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({ status })
        .eq('id', userId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Unable to update user status.');
      }

      const updated = mapProfileRow(data as SupabaseProfileRow);
      await auditService.recordEvent({
        action: 'SETTINGS_UPDATED',
        module: 'Users & Security',
        details: `${status === 'suspended' ? 'Suspended' : 'Reactivated'} account ${updated.email}.`,
      });
      return updated;
    }

    const res = await apiRequest<{ user: AuthUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: 'PATCH',
        body: { status },
      }
    );
    return res.user;
  },

  async resetUserTwoFactor(userId: string): Promise<AuthUser> {
    if (isSupabaseConfigured && supabase) {
      // If resetting own account, unenroll all TOTP factors directly via Supabase MFA API
      if (activeUserSnapshot?.id === userId) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        for (const f of factors?.all || []) {
          if (f.factor_type === 'totp') {
            await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
          }
        }
      } else {
        // Optional Postgres RPC for resetting another user's MFA factors via SECURITY DEFINER
        await supabase.rpc('admin_reset_user_2fa', { target_user_id: userId }).then(() => {});
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({ mfa_enabled: false })
        .eq('id', userId)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Unable to reset 2FA enrollment.');
      }

      const updated = mapProfileRow(data as SupabaseProfileRow, { hasVerifiedTotp: false });
      if (activeUserSnapshot?.id === updated.id) {
        setActiveUserSnapshot(updated);
      }

      await auditService.recordEvent({
        action: 'SETTINGS_UPDATED',
        module: 'Users & Security',
        details: `Reset 2FA enrollment for ${updated.email}.`,
      });
      return updated;
    }

    const res = await apiRequest<{ user: AuthUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/reset-2fa`,
      { method: 'POST' }
    );
    return res.user;
  },
};
