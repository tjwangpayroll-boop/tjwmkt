import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Star, Trash2, Upload, X } from 'lucide-react';
import {
  ALL_REPLY_STATUSES,
  GoogleReviewEntry,
  ReviewReplyStatus,
  createId,
} from '../../types/marketing';
import { exportReviewsToCsv, mapRowsToReviews } from '../../lib/spreadsheet';
import { ImportModal } from '../ImportModal';

interface GoogleReviewsTabProps {
  entries: GoogleReviewEntry[];
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onAddEntry: (entry: GoogleReviewEntry) => void;
  onUpdateEntry: (entry: GoogleReviewEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportEntries: (entries: GoogleReviewEntry[], mode: 'append' | 'replace') => void;
}

interface ReviewFormState {
  date: string;
  reviewerName: string;
  rating: string;
  reviewSummary: string;
  replyStatus: ReviewReplyStatus;
}

function createEmptyReviewForm(): ReviewFormState {
  return {
    date: new Date().toISOString().slice(0, 10),
    reviewerName: '',
    rating: '5',
    reviewSummary: '',
    replyStatus: 'Pending',
  };
}

function replyStatusColor(status: ReviewReplyStatus): string {
  switch (status) {
    case 'Replied':
      return 'text-emerald-700';
    case 'Drafting':
      return 'text-[#1D5B9B]';
    default:
      return 'text-amber-700';
  }
}

export const GoogleReviewsTab: React.FC<GoogleReviewsTabProps> = ({
  entries,
  canEditContent = true,
  canImportCsv = true,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportEntries,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ReviewFormState>(createEmptyReviewForm);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries]
  );

  const summary = useMemo(() => {
    const total = entries.length;
    const avg =
      total > 0 ? entries.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / total : 0;
    const replied = entries.filter((r) => r.replyStatus === 'Replied').length;
    const pending = entries.filter((r) => r.replyStatus !== 'Replied').length;
    return { total, avg, replied, pending };
  }, [entries]);

  const openAddForm = () => {
    setEditingId(null);
    setForm(createEmptyReviewForm());
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (entry: GoogleReviewEntry) => {
    setEditingId(entry.id);
    setForm({
      date: entry.date,
      reviewerName: entry.reviewerName,
      rating: String(entry.rating),
      reviewSummary: entry.reviewSummary,
      replyStatus: entry.replyStatus,
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.reviewerName.trim()) {
      setFormError('Please enter the reviewer name.');
      return;
    }
    const ratingVal = Math.min(5, Math.max(1, Math.round(Number(form.rating) || 5)));
    const payload: GoogleReviewEntry = {
      id: editingId || createId('gr'),
      date: form.date || new Date().toISOString().slice(0, 10),
      reviewerName: form.reviewerName.trim(),
      rating: ratingVal,
      reviewSummary: form.reviewSummary.trim(),
      replyStatus: form.replyStatus,
    };
    if (editingId) {
      onUpdateEntry(payload);
    } else {
      onAddEntry(payload);
    }
    setIsFormOpen(false);
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4">
          <span className="text-xs font-medium text-slate-500">Average Rating</span>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {summary.avg.toFixed(1)}
            </span>
            <span className="text-xs text-slate-500">/ 5.0</span>
          </div>
        </div>

        <div className="p-4 sm:border-l lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Total Reviews</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.total}
          </div>
        </div>

        <div className="p-4 border-t lg:border-t-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Replied</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {summary.replied}
          </div>
        </div>

        <div className="p-4 border-t sm:border-l lg:border-t-0 lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Pending Reply</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {summary.pending}
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 tabular-nums">
          {entries.length} Google Business Profile reviews tracked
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
            onClick={() => exportReviewsToCsv(sortedEntries)}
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
              Add Review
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
              {editingId ? 'Edit Google Review' : 'Add Google Review Record'}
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reviewer Name
              </label>
              <input
                type="text"
                value={form.reviewerName}
                onChange={(e) => setForm((prev) => ({ ...prev, reviewerName: e.target.value }))}
                placeholder="Client or reviewer name"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rating (1–5)
              </label>
              <select
                value={form.rating}
                onChange={(e) => setForm((prev) => ({ ...prev, rating: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              >
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Average</option>
                <option value="2">2 — Fair</option>
                <option value="1">1 — Poor</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reply Status</label>
              <select
                value={form.replyStatus}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    replyStatus: e.target.value as ReviewReplyStatus,
                  }))
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              >
                {ALL_REPLY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Review Summary</label>
            <textarea
              rows={2}
              value={form.reviewSummary}
              onChange={(e) => setForm((prev) => ({ ...prev, reviewSummary: e.target.value }))}
              placeholder="Key feedback or excerpt from the client review"
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
            />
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
              {editingId ? 'Save Review' : 'Add Review'}
            </button>
          </div>
        </form>
      )}

      {/* Reviews Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {sortedEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No Google Reviews recorded yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Track client feedback and reply status across TJW Google Business listings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Date</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Reviewer Name</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Rating</th>
                  <th className="px-3 py-3 font-medium min-w-[260px]">Review Summary</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Reply Status</th>
                  {canEditContent && (
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap align-top">
                      {entry.date}
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-900 whitespace-nowrap align-top">
                      {entry.reviewerName}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1">
                        <div className="flex items-center" aria-label={`${entry.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${
                                star <= entry.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="ml-1 font-mono text-[11px] text-slate-600 tabular-nums">
                          {entry.rating}/5
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-600 align-top">
                      {entry.reviewSummary || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap align-top">
                      {canEditContent ? (
                        <select
                          aria-label={`Reply status for ${entry.reviewerName}`}
                          value={entry.replyStatus}
                          onChange={(e) =>
                            onUpdateEntry({
                              ...entry,
                              replyStatus: e.target.value as ReviewReplyStatus,
                            })
                          }
                          className={`rounded border border-transparent bg-transparent py-0.5 text-xs font-medium hover:border-slate-200 focus:border-[#1D5B9B] focus:bg-white focus:outline-none cursor-pointer ${replyStatusColor(
                            entry.replyStatus
                          )}`}
                        >
                          {ALL_REPLY_STATUSES.map((st) => (
                            <option key={st} value={st} className="text-slate-800">
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`text-xs font-medium ${replyStatusColor(entry.replyStatus)}`}>
                          {entry.replyStatus}
                        </span>
                      )}
                    </td>
                    {canEditContent && (
                      <td className="px-4 py-3 text-right whitespace-nowrap align-top">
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
                              aria-label={`Edit review by ${entry.reviewerName}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete review by ${entry.reviewerName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canImportCsv && (
        <ImportModal
          isOpen={isImportOpen}
          title="Google Reviews Tracker"
          expectedColumns={['Date', 'Reviewer Name', 'Rating', 'Review Summary', 'Reply Status']}
          templateFilename="tjw-google-reviews-template.csv"
          templateSampleRow={[
            '2027-01-10',
            'David Wong',
            '5',
            'Professional corporate secretarial and tax filing guidance.',
            'Pending',
          ]}
          onClose={() => setIsImportOpen(false)}
          onImportRows={(rows, mode) => {
            const mapped = mapRowsToReviews(rows);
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
