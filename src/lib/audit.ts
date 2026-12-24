import { AuditAction, AuditLogEntry, UserRole } from '../types/auth';
import { apiRequest, getAccessToken, getActiveUserSnapshot } from './auth';
import { formatMalaysiaTimestamp, isSupabaseConfigured, supabase } from './supabase';
import { downloadCsv } from './spreadsheet';

interface SupabaseAuditRow {
  id?: string | number;
  created_at?: string;
  timestamp?: string;
  user_id?: string | null;
  user_email?: string | null;
  role?: string | null;
  user_role?: string | null;
  action?: string | null;
  module?: string | null;
  details?: unknown;
}

function normalizeAuditRole(raw: unknown): UserRole | 'Pending' {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'admin') return 'Admin';
  if (value === 'editor') return 'Editor';
  if (value === 'pending') return 'Pending';
  return 'Viewer';
}

function mapSupabaseAuditRow(row: SupabaseAuditRow): AuditLogEntry {
  const rawTime = row.created_at || row.timestamp || new Date().toISOString();
  const formattedTime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(rawTime)
    ? rawTime
    : formatMalaysiaTimestamp(rawTime);

  const detailsStr =
    typeof row.details === 'string'
      ? row.details
      : row.details != null
        ? JSON.stringify(row.details)
        : '';

  return {
    id: String(row.id ?? `${rawTime}-${row.action ?? 'event'}`),
    timestamp: formattedTime,
    userEmail: row.user_email || 'unknown',
    role: normalizeAuditRole(row.role ?? row.user_role),
    action: (row.action as AuditAction) || 'SETTINGS_UPDATED',
    module: row.module || 'Workspace',
    details: detailsStr,
  };
}

/**
 * Audit Trail Service Layer.
 *
 * When VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured, writes and reads
 * immutable activity logs directly in `public.audit_logs` via Supabase.
 * Falls back to the Express /api/audit endpoints when Supabase env vars are not set.
 */
export const auditService = {
  async fetchLogs(): Promise<AuditLogEntry[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000);

      if (error) {
        throw new Error(error.message || 'Unable to load audit logs from Supabase.');
      }

      return ((data as SupabaseAuditRow[]) || []).map(mapSupabaseAuditRow);
    }

    const res = await apiRequest<{ logs: AuditLogEntry[] }>('/api/audit');
    return res.logs;
  },

  async recordEvent(input: {
    action: AuditAction;
    module: string;
    details: string;
    userId?: string;
    userEmail?: string;
    role?: UserRole | 'Pending';
  }): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      try {
        const snapshot = getActiveUserSnapshot();
        let resolvedUserId = input.userId ?? snapshot?.id ?? null;
        let resolvedEmail = input.userEmail ?? snapshot?.email ?? '';
        let resolvedRole: UserRole | 'Pending' = input.role ?? snapshot?.role ?? 'Viewer';

        if (!resolvedEmail || !resolvedUserId) {
          const { data: userData } = await supabase.auth.getUser();
          if (userData.user) {
            resolvedUserId = resolvedUserId || userData.user.id;
            resolvedEmail = resolvedEmail || userData.user.email || 'unknown';
          }
        }

        if (!resolvedEmail) return;

        const payloadWithUserId = {
          user_id: resolvedUserId,
          user_email: resolvedEmail,
          role: resolvedRole,
          action: input.action,
          module: input.module.slice(0, 80),
          details: input.details.slice(0, 500),
        };

        const { error } = await supabase.from('audit_logs').insert(payloadWithUserId);

        // Support schemas where `user_id` column is omitted or named differently
        if (error && (error.code === 'PGRST204' || error.code === '42703')) {
          const { user_id: _omitted, ...fallbackPayload } = payloadWithUserId;
          await supabase.from('audit_logs').insert(fallbackPayload);
        }
      } catch {
        // Never block UI workflow if audit logging encounters a transient network error
      }
      return;
    }

    if (!getAccessToken()) return;
    try {
      await apiRequest('/api/audit/events', {
        method: 'POST',
        body: {
          action: input.action,
          module: input.module,
          details: input.details,
        },
      });
    } catch {
      // Never block UI workflow if audit beacon encounters transient network error
    }
  },

  exportToCsv(logs: AuditLogEntry[]): void {
    const headers = [
      'Timestamp (MYT UTC+8)',
      'User Email',
      'Role',
      'Action',
      'Module',
      'Details / Changes',
    ];
    const rows = logs.map((entry) => [
      entry.timestamp,
      entry.userEmail,
      entry.role,
      entry.action,
      entry.module,
      entry.details,
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`tjw-audit-trail-${dateStamp}.csv`, headers, rows);
  },
};
