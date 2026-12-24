import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search, Shield } from 'lucide-react';
import { ALL_AUDIT_ACTIONS, AuditAction, AuditLogEntry } from '../types/auth';
import { auditService } from '../lib/audit';

function actionTextClass(action: AuditAction): string {
  switch (action) {
    case 'AUTO_LOGOUT':
    case 'POST_DELETED':
      return 'text-red-700';
    case 'USER_APPROVED':
    case 'LOGIN':
    case 'POST_CREATED':
      return 'text-emerald-700';
    case 'ROLE_CHANGED':
    case 'SETTINGS_UPDATED':
    case 'CSV_IMPORTED':
      return 'text-amber-700';
    default:
      return 'text-[#1D5B9B]';
  }
}

export const AuditTrailView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [userFilter, setUserFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const data = await auditService.fetchLogs();
      setLogs(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    for (const log of logs) {
      if (log.userEmail) set.add(log.userEmail);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (userFilter !== 'all' && entry.userEmail !== userFilter) return false;
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;

      const entryDate = entry.timestamp.slice(0, 10);
      if (fromDate && entryDate < fromDate) return false;
      if (toDate && entryDate > toDate) return false;

      if (q) {
        const hay =
          `${entry.userEmail} ${entry.role} ${entry.action} ${entry.module} ${entry.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, userFilter, actionFilter, fromDate, toDate, searchQuery]);

  const hasFilters =
    userFilter !== 'all' ||
    actionFilter !== 'all' ||
    fromDate !== '' ||
    toDate !== '' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setUserFilter('all');
    setActionFilter('all');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F294A]">Audit Trail</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Read-only activity log of authentication, approvals, role updates, and workspace changes
            (Malaysia Time, UTC+8).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => auditService.exportToCsv(filteredLogs)}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163A66] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Audit Log (CSV)
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search details or module..."
              aria-label="Search audit log"
              className="w-full rounded-md border border-slate-200 bg-slate-50/50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by User"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Users</option>
            {uniqueUsers.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Actions</option>
            {ALL_AUDIT_ACTIONS.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 whitespace-nowrap">From</span>
            <input
              type="date"
              aria-label="Filter start date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 whitespace-nowrap">To</span>
            <input
              type="date"
              aria-label="Filter end date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <span className="tabular-nums">
            Showing <strong className="font-medium text-slate-800">{filteredLogs.length}</strong> of{' '}
            {logs.length} immutable records
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A]"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Read-Only Audit Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500">
            Loading audit trail...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Shield className="h-7 w-7 text-slate-300" />
            <p className="mt-2.5 text-sm font-medium text-slate-700">No audit records found</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your filters or perform actions in the workspace to see live audit entries.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium whitespace-nowrap">Timestamp (MYT)</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">User Email</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Role</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Action</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Module</th>
                  <th className="px-5 py-3 font-medium min-w-[280px]">Details / Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap align-top">
                      {entry.timestamp}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-800 whitespace-nowrap align-top">
                      {entry.userEmail}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap align-top">
                      {entry.role}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono font-medium whitespace-nowrap align-top ${actionTextClass(
                        entry.action
                      )}`}
                    >
                      {entry.action}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap align-top">
                      {entry.module}
                    </td>
                    <td className="px-5 py-3 text-slate-600 align-top">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
