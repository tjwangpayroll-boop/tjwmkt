import React, { useMemo, useState } from 'react';
import { Check, Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  FacebookEntry,
  calcEngagementRate,
  createId,
  formatMonthLabel,
} from '../../types/marketing';
import { exportFacebookToCsv, mapRowsToFacebook } from '../../lib/spreadsheet';
import { ImportModal } from '../ImportModal';

interface FacebookTrackerTabProps {
  entries: FacebookEntry[];
  followerCount: number;
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onUpdateFollowerCount: (count: number) => void;
  onAddEntry: (entry: FacebookEntry) => void;
  onUpdateEntry: (entry: FacebookEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportEntries: (entries: FacebookEntry[], mode: 'append' | 'replace') => void;
}

interface FacebookFormState {
  topic: string;
  month: string;
  date: string;
  reach: string;
  likesSharesComments: string;
  engagement: string;
}

function createEmptyFacebookForm(): FacebookFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    topic: '',
    month: formatMonthLabel(today),
    date: today,
    reach: '',
    likesSharesComments: '',
    engagement: '',
  };
}

export const FacebookTrackerTab: React.FC<FacebookTrackerTabProps> = ({
  entries,
  followerCount,
  canEditContent = true,
  canImportCsv = true,
  onUpdateFollowerCount,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportEntries,
}) => {
  const [followerDraft, setFollowerDraft] = useState(String(followerCount));
  const [isEditingFollower, setIsEditingFollower] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FacebookFormState>(createEmptyFacebookForm);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const summary = useMemo(() => {
    const totalReach = entries.reduce((sum, e) => sum + (Number(e.reach) || 0), 0);
    const totalEngagement = entries.reduce((sum, e) => sum + (Number(e.engagement) || 0), 0);
    const avgRate = calcEngagementRate(totalEngagement, totalReach);
    return { totalReach, totalEngagement, avgRate };
  }, [entries]);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [entries]
  );

  const openAddForm = () => {
    setEditingId(null);
    setForm(createEmptyFacebookForm());
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (entry: FacebookEntry) => {
    setEditingId(entry.id);
    setForm({
      topic: entry.topic,
      month: entry.month,
      date: entry.date,
      reach: String(entry.reach),
      likesSharesComments: String(entry.likesSharesComments),
      engagement: String(entry.engagement),
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const computedFormRate = calcEngagementRate(
    Math.max(0, Number(form.engagement) || 0),
    Math.max(0, Number(form.reach) || 0)
  );

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.topic.trim()) {
      setFormError('Please enter a post topic.');
      return;
    }
    const lsc = Math.max(0, Number(form.likesSharesComments) || 0);
    const engagementVal =
      form.engagement.trim() !== '' ? Math.max(0, Number(form.engagement) || 0) : lsc;

    const payload: FacebookEntry = {
      id: editingId || createId('fb'),
      topic: form.topic.trim(),
      date: form.date || new Date().toISOString().slice(0, 10),
      month: form.month.trim() || formatMonthLabel(form.date),
      reach: Math.max(0, Number(form.reach) || 0),
      likesSharesComments: lsc,
      engagement: engagementVal,
    };
    if (editingId) {
      onUpdateEntry(payload);
    } else {
      onAddEntry(payload);
    }
    setIsFormOpen(false);
    setEditingId(null);
  };

  const saveFollowerCount = () => {
    const parsed = Math.max(0, Math.round(Number(followerDraft) || 0));
    onUpdateFollowerCount(parsed);
    setFollowerDraft(String(parsed));
    setIsEditingFollower(false);
  };

  return (
    <div className="space-y-5">
      {/* Metric Strip with Editable Follower Count */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Facebook Followers</span>
            {canEditContent && !isEditingFollower && (
              <button
                type="button"
                onClick={() => {
                  setFollowerDraft(String(followerCount));
                  setIsEditingFollower(true);
                }}
                className="text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A]"
              >
                Edit
              </button>
            )}
          </div>
          {canEditContent && isEditingFollower ? (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={followerDraft}
                onChange={(e) => setFollowerDraft(e.target.value)}
                aria-label="Facebook Follower Count"
                className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-sm text-[#0F294A] focus:border-[#1D5B9B] focus:outline-none"
              />
              <button
                type="button"
                onClick={saveFollowerCount}
                className="rounded bg-[#0F294A] p-1.5 text-white hover:bg-[#163A66]"
                aria-label="Save follower count"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingFollower(false)}
                className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                aria-label="Cancel editing follower count"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {followerCount.toLocaleString()}
            </div>
          )}
        </div>

        <div className="p-4 sm:border-l lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Total Reach (Views)</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.totalReach.toLocaleString()}
          </div>
        </div>

        <div className="p-4 border-t lg:border-t-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Total Engagement</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.totalEngagement.toLocaleString()}
          </div>
        </div>

        <div className="p-4 border-t sm:border-l lg:border-t-0 lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Overall Engagement %</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.avgRate.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 tabular-nums">
          {entries.length} Facebook performance records
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canImportCsv && (
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV / Excel
            </button>
          )}
          <button
            type="button"
            onClick={() => exportFacebookToCsv(sortedEntries)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canEditContent && (
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#163A66] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Facebook Record
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Inline Panel */}
      {canEditContent && isFormOpen && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-[#0F294A]">
              {editingId ? 'Edit Facebook Record' : 'Add Facebook Performance Record'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm((prev) => ({ ...prev, topic: e.target.value }))}
                placeholder="Post title or campaign topic"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    date: nextDate,
                    month: formatMonthLabel(nextDate),
                  }));
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Month</label>
              <input
                type="text"
                value={form.month}
                onChange={(e) => setForm((prev) => ({ ...prev, month: e.target.value }))}
                placeholder="e.g. December"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reach (views)
              </label>
              <input
                type="number"
                min={0}
                value={form.reach}
                onChange={(e) => setForm((prev) => ({ ...prev, reach: e.target.value }))}
                placeholder="0"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Likes / Shares / Comments
              </label>
              <input
                type="number"
                min={0}
                value={form.likesSharesComments}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, likesSharesComments: e.target.value }))
                }
                placeholder="0"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Engagement</label>
              <input
                type="number"
                min={0}
                value={form.engagement}
                onChange={(e) => setForm((prev) => ({ ...prev, engagement: e.target.value }))}
                placeholder="0"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1">
                Engagement %
              </span>
              <div className="flex h-[34px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 font-mono text-sm font-medium text-[#0F294A] tabular-nums">
                {computedFormRate.toFixed(2)}%
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0F294A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#163A66]"
            >
              {editingId ? 'Save Record' : 'Add Record'}
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {sortedEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No Facebook records logged yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Add your first post performance entry or import an existing Excel/CSV tracker.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Topic</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Month</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Date</th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Reach (views)
                  </th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Likes / Shares / Comments
                  </th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Engagement
                  </th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Engagement %
                  </th>
                  {canEditContent && (
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedEntries.map((entry) => {
                  const rate = calcEngagementRate(entry.engagement, entry.reach);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-medium text-slate-900 max-w-[300px]">
                        {entry.topic}
                      </td>
                      <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                        {entry.month || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {entry.date || '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {entry.reach.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {entry.likesSharesComments.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {entry.engagement.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-[#1D5B9B] tabular-nums whitespace-nowrap">
                        {rate.toFixed(2)}%
                      </td>
                      {canEditContent && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {confirmDeleteId === entry.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteEntry(entry.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(entry)}
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F294A]"
                                aria-label={`Edit ${entry.topic}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label={`Delete ${entry.topic}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canImportCsv && (
        <ImportModal
          isOpen={isImportOpen}
          title="Facebook Tracker"
          expectedColumns={[
            'Topic',
            'Month',
            'Date',
            'Reach',
            'Likes_Shares_Comments',
            'Engagement',
          ]}
          templateFilename="tjw-facebook-template.csv"
          templateSampleRow={[
            'Mrs.Wang Birthday Event',
            'December',
            '2026-12-16',
            '5638',
            '78',
            '796',
          ]}
          onClose={() => setIsImportOpen(false)}
          onImportRows={(rows, mode) => {
            const mapped = mapRowsToFacebook(rows);
            if (mapped.length > 0) {
              onImportEntries(mapped, mode);
            }
            return { importedCount: mapped.length };
          }}
        />
      )}
    </div>
  );
};
