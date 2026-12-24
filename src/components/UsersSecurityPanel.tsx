import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldAlert, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { ALL_USER_ROLES, AuthUser, UserRole } from '../types/auth';
import { authService } from '../lib/auth';

interface UsersSecurityPanelProps {
  currentUser: AuthUser;
  onCurrentUserUpdated: (user: AuthUser) => void;
}

function statusTextClass(status: AuthUser['status']): string {
  switch (status) {
    case 'approved':
      return 'text-emerald-700';
    case 'pending':
      return 'text-amber-700';
    case 'suspended':
      return 'text-red-700';
  }
}

function statusLabel(status: AuthUser['status']): string {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'pending':
      return 'Pending';
    case 'suspended':
      return 'Suspended';
  }
}

export const UsersSecurityPanel: React.FC<UsersSecurityPanelProps> = ({
  currentUser,
  onCurrentUserUpdated,
}) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingRoles, setPendingRoles] = useState<Record<string, UserRole>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRejectId, setConfirmRejectId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await authService.listUsers();
      setUsers(list);
      setPendingRoles((prev) => {
        const next = { ...prev };
        for (const u of list) {
          if (u.status === 'pending' && !next[u.id]) {
            next[u.id] = 'Editor';
          }
        }
        return next;
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load users.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleApprove = async (user: AuthUser) => {
    const assignedRole = pendingRoles[user.id] || 'Editor';
    setBusyId(user.id);
    setFeedback(null);
    try {
      const updated = await authService.approveUser(user.id, assignedRole);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setFeedback({
        type: 'ok',
        text: `Approved ${updated.name} (${updated.email}) as ${updated.role}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to approve user.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (user: AuthUser) => {
    setBusyId(user.id);
    setFeedback(null);
    try {
      await authService.rejectUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setConfirmRejectId(null);
      setFeedback({
        type: 'ok',
        text: `Rejected registration for ${user.email}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reject registration.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeRole = async (user: AuthUser, nextRole: UserRole) => {
    if (user.role === nextRole) return;
    setBusyId(user.id);
    setFeedback(null);
    try {
      const updated = await authService.updateUserRole(user.id, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      if (updated.id === currentUser.id) {
        onCurrentUserUpdated(updated);
      }
      setFeedback({
        type: 'ok',
        text: `Updated ${updated.email} role to ${updated.role}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to change role.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (user: AuthUser) => {
    const nextStatus = user.status === 'suspended' ? 'approved' : 'suspended';
    setBusyId(user.id);
    setFeedback(null);
    try {
      const updated = await authService.updateUserStatus(user.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setFeedback({
        type: 'ok',
        text: `${updated.email} is now ${statusLabel(updated.status)}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update user status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReset2FA = async (user: AuthUser) => {
    setBusyId(user.id);
    setFeedback(null);
    try {
      const updated = await authService.resetUserTwoFactor(user.id);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      if (updated.id === currentUser.id) {
        onCurrentUserUpdated(updated);
      }
      setFeedback({
        type: 'ok',
        text: `Reset 2FA enrollment for ${updated.email}. They can now sign in and re-enroll.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reset 2FA.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = users.filter((u) => u.status === 'pending').length;

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0F294A]">
            User Accounts &amp; Approval Queue
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {users.length} total accounts ·{' '}
            <span className={pendingCount > 0 ? 'font-medium text-amber-700' : ''}>
              {pendingCount} pending approval
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`mx-6 mt-4 rounded-md border px-3.5 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-y border-slate-200 bg-slate-50/80 text-slate-500">
            <tr>
              <th className="px-6 py-3 font-medium whitespace-nowrap">Name</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Email</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Role</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">2FA Status</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Last Login (MYT)</th>
              <th className="px-6 py-3 text-right font-medium whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                  Loading user accounts...
                </td>
              </tr>
            ) : (
              users.map((user) => {
                const isSelf = user.id === currentUser.id;
                const isBusy = busyId === user.id;

                return (
                  <tr
                    key={user.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      user.status === 'pending' ? 'bg-amber-50/35' : ''
                    }`}
                  >
                    <td className="px-6 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                      {user.name}
                      {isSelf && <span className="ml-1.5 text-[11px] text-slate-400">(You)</span>}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">
                      {user.email}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {user.status === 'pending' ? (
                        <select
                          aria-label={`Assign role for ${user.email}`}
                          value={pendingRoles[user.id] || 'Editor'}
                          onChange={(e) =>
                            setPendingRoles((prev) => ({
                              ...prev,
                              [user.id]: e.target.value as UserRole,
                            }))
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#1D5B9B] focus:outline-none"
                        >
                          {ALL_USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          aria-label={`Change role for ${user.email}`}
                          value={user.role}
                          disabled={isBusy}
                          onChange={(e) => handleChangeRole(user, e.target.value as UserRole)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#0F294A] focus:border-[#1D5B9B] focus:outline-none disabled:opacity-50"
                        >
                          {ALL_USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3.5 font-medium whitespace-nowrap ${statusTextClass(
                        user.status
                      )}`}
                    >
                      {statusLabel(user.status)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {user.mfaEnabled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Enabled
                        </span>
                      ) : (
                        <span className="text-slate-500">Not Enabled</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {user.lastLoginAt || 'Never'}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {user.status === 'pending' ? (
                        confirmRejectId === user.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReject(user)}
                              className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                            >
                              Confirm Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRejectId(null)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApprove(user)}
                              className="inline-flex items-center gap-1 rounded bg-[#0F294A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#163A66] disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Approve &amp; Assign Role
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRejectId(user.id)}
                              className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 hover:border-red-200"
                            >
                              Reject
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {user.mfaEnabled && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReset2FA(user)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              title="Reset 2FA if user lost their phone"
                            >
                              <ShieldAlert className="h-3 w-3" />
                              Reset 2FA
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(user)}
                              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                user.status === 'suspended'
                                  ? 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                                  : 'border-slate-200 bg-white text-red-600 hover:bg-red-50 hover:border-red-200'
                              }`}
                            >
                              {user.status === 'suspended' ? (
                                <>
                                  <UserCheck className="h-3 w-3" />
                                  Reactivate
                                </>
                              ) : (
                                <>
                                  <UserX className="h-3 w-3" />
                                  Suspend
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
