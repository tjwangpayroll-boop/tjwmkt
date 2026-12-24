import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EmailEntry,
  calcEngagementRate,
  createId,
  formatMonthLabel,
} from '../../types/marketing';
import { safeExternalUrl } from '../../types/auth';
import { exportEmailToCsv, mapRowsToEmail } from '../../lib/spreadsheet';
import { ImportModal } from '../ImportModal';

interface EmailTrackerTabProps {
  entries: EmailEntry[];
  audienceCount: number;
  targetMarkets: string[];
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onUpdateAudienceCount: (count: number) => void;
  onAddEntry: (entry: EmailEntry) => void;
  onUpdateEntry: (entry: EmailEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportEntries: (entries: EmailEntry[], mode: 'append' | 'replace') => void;
}

interface EmailFormState {
  topic: string;
  link: string;
  date: string;
  goal: string;
  targetMarket: string;
  usp: string;
  timeFrame: string;
  reach: string;
  engagements: string;
  enquiryCount: string;
  enquiryNotes: string;
}

function createEmptyEmailForm(defaultMarket: string): EmailFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    topic: '',
    link: '',
    date: today,
    goal: '',
    targetMarket: defaultMarket,
    usp: '',
    timeFrame: formatMonthLabel(today),
    reach: '',
    engagements: '',
    enquiryCount: '0',
    enquiryNotes: '',
  };
}

export const EmailTrackerTab: React.FC<EmailTrackerTabProps> = ({
  entries,
  audienceCount,
  targetMarkets,
  canEditContent = true,
  canImportCsv = true,
  onUpdateAudienceCount,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportEntries,
}) => {
  const [audienceDraft, setAudienceDraft] = useState(String(audienceCount));
  const [isEditingAudience, setIsEditingAudience] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EmailFormState>(() =>
    createEmptyEmailForm(targetMarkets[0] || 'Sdn Bhd')
  );
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const summary = useMemo(() => {
    const totalReach = entries.reduce((sum, e) => sum + (Number(e.reach) || 0), 0);
    const totalEngagements = entries.reduce((sum, e) => sum + (Number(e.engagements) || 0), 0);
    const totalEnquiries = entries.reduce((sum, e) => sum + (Number(e.enquiryCount) || 0), 0);
    const avgRate = calcEngagementRate(totalEngagements, totalReach);
    return { totalReach, totalEngagements, totalEnquiries, avgRate };
  }, [entries]);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries]
  );

  const openAddForm = () => {
    setEditingId(null);
    setForm(createEmptyEmailForm(targetMarkets[0] || 'Sdn Bhd'));
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (entry: EmailEntry) => {
    setEditingId(entry.id);
    setForm({
      topic: entry.topic,
      link: entry.link,
      date: entry.date,
      goal: entry.goal,
      targetMarket: entry.targetMarket,
      usp: entry.usp,
      timeFrame: entry.timeFrame,
      reach: String(entry.reach),
      engagements: String(entry.engagements),
      enquiryCount: String(entry.enquiryCount),
      enquiryNotes: entry.enquiryNotes,
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const computedFormRate = calcEngagementRate(
    Math.max(0, Number(form.engagements) || 0),
    Math.max(0, Number(form.reach) || 0)
  );

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.topic.trim()) {
      setFormError('Please enter an email campaign topic.');
      return;
    }
    const payload: EmailEntry = {
      id: editingId || createId('em'),
      topic: form.topic.trim(),
      link: form.link.trim(),
      date: form.date || new Date().toISOString().slice(0, 10),
      goal: form.goal.trim(),
      targetMarket: form.targetMarket || targetMarkets[0] || 'Sdn Bhd',
      usp: form.usp.trim(),
      timeFrame: form.timeFrame.trim() || formatMonthLabel(form.date),
      reach: Math.max(0, Number(form.reach) || 0),
      engagements: Math.max(0, Number(form.engagements) || 0),
      enquiryCount: Math.max(0, Number(form.enquiryCount) || 0),
      enquiryNotes: form.enquiryNotes.trim(),
    };
    if (editingId) {
      onUpdateEntry(payload);
    } else {
      onAddEntry(payload);
    }
    setIsFormOpen(false);
    setEditingId(null);
  };

  const saveAudienceCount = () => {
    const parsed = Math.max(0, Math.round(Number(audienceDraft) || 0));
    onUpdateAudienceCount(parsed);
    setAudienceDraft(String(parsed));
    setIsEditingAudience(false);
  };

  return (
    <div className="space-y-5">
      {/* Metric Strip with Editable Audience Count */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Email Audience (MailChimp)</span>
            {canEditContent && !isEditingAudience && (
              <button
                type="button"
                onClick={() => {
                  setAudienceDraft(String(audienceCount));
                  setIsEditingAudience(true);
                }}
                className="text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A]"
              >
                Edit
              </button>
            )}
          </div>
          {canEditContent && isEditingAudience ? (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={audienceDraft}
                onChange={(e) => setAudienceDraft(e.target.value)}
                aria-label="Email Audience Count"
                className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-sm text-[#0F294A] focus:border-[#1D5B9B] focus:outline-none"
              />
              <button
                type="button"
                onClick={saveAudienceCount}
                className="rounded bg-[#0F294A] p-1.5 text-white hover:bg-[#163A66]"
                aria-label="Save audience count"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingAudience(false)}
                className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                aria-label="Cancel editing audience count"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {audienceCount.toLocaleString()}
            </div>
          )}
        </div>

        <div className="p-4 sm:border-l lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Cumulative Reach</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.totalReach.toLocaleString()}
          </div>
        </div>

        <div className="p-4 border-t lg:border-t-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Avg. Engagement %</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.avgRate.toFixed(2)}%
          </div>
        </div>

        <div className="p-4 border-t sm:border-l lg:border-t-0 lg:border-l-0 border-slate-200">
          <span className="text-xs font-medium text-slate-500">Email Enquiries</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.totalEnquiries.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 tabular-nums">
          {entries.length} MailChimp campaign records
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
            onClick={() => exportEmailToCsv(sortedEntries)}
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
              Add Email Campaign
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
              {editingId ? 'Edit Email Campaign' : 'Add MailChimp Campaign Record'}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm((prev) => ({ ...prev, topic: e.target.value }))}
                placeholder="Campaign subject or topic"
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
                    timeFrame: prev.timeFrame || formatMonthLabel(nextDate),
                  }));
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Campaign Link
              </label>
              <input
                type="text"
                value={form.link}
                onChange={(e) => setForm((prev) => ({ ...prev, link: e.target.value }))}
                placeholder="https://tjwang.com.my/..."
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Market
              </label>
              <select
                value={form.targetMarket}
                onChange={(e) => setForm((prev) => ({ ...prev, targetMarket: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              >
                {targetMarkets.map((segment) => (
                  <option key={segment} value={segment}>
                    {segment}
                  </option>
                ))}
                {form.targetMarket && !targetMarkets.includes(form.targetMarket) && (
                  <option value={form.targetMarket}>{form.targetMarket}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Time Frame</label>
              <input
                type="text"
                value={form.timeFrame}
                onChange={(e) => setForm((prev) => ({ ...prev, timeFrame: e.target.value }))}
                placeholder="e.g. Q4 2026 or Dec 2026"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Goal</label>
              <input
                type="text"
                value={form.goal}
                onChange={(e) => setForm((prev) => ({ ...prev, goal: e.target.value }))}
                placeholder="e.g. Drive advisory consultations"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">USP</label>
              <input
                type="text"
                value={form.usp}
                onChange={(e) => setForm((prev) => ({ ...prev, usp: e.target.value }))}
                placeholder="Unique value proposition or hook"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reach</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Engagements</label>
              <input
                type="number"
                min={0}
                value={form.engagements}
                onChange={(e) => setForm((prev) => ({ ...prev, engagements: e.target.value }))}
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Enquiry Count
              </label>
              <input
                type="number"
                min={0}
                value={form.enquiryCount}
                onChange={(e) => setForm((prev) => ({ ...prev, enquiryCount: e.target.value }))}
                placeholder="0"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Enquiry / Lead Notes
            </label>
            <textarea
              rows={2}
              value={form.enquiryNotes}
              onChange={(e) => setForm((prev) => ({ ...prev, enquiryNotes: e.target.value }))}
              placeholder="Summary of client replies, company leads, or follow-up actions"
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
              {editingId ? 'Save Campaign' : 'Add Campaign'}
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {sortedEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No email campaigns logged yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Record MailChimp campaigns or import your CSV/Excel sheet to track reach and enquiries.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium min-w-[200px]">Topic & Link</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Date</th>
                  <th className="px-3 py-3 font-medium min-w-[140px]">Goal</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Target Market</th>
                  <th className="px-3 py-3 font-medium min-w-[150px]">USP</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Time Frame</th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">Reach</th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Engagements
                  </th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Engagement %
                  </th>
                  <th className="px-3 py-3 font-medium min-w-[180px]">Enquiry / Lead Notes</th>
                  {canEditContent && (
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedEntries.map((entry) => {
                  const rate = calcEngagementRate(entry.engagements, entry.reach);
                  const safeLink = safeExternalUrl(entry.link);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">{entry.topic}</div>
                        {safeLink && (
                          <a
                            href={safeLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#1D5B9B] hover:underline"
                          >
                            <span className="max-w-[180px] truncate">{safeLink}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {entry.date}
                      </td>
                      <td className="px-3 py-3 align-top text-slate-600">
                        {entry.goal || '—'}
                      </td>
                      <td className="px-3 py-3 align-top font-medium text-slate-700 whitespace-nowrap">
                        {entry.targetMarket}
                      </td>
                      <td className="px-3 py-3 align-top text-slate-600">
                        {entry.usp || '—'}
                      </td>
                      <td className="px-3 py-3 align-top text-slate-600 whitespace-nowrap">
                        {entry.timeFrame || '—'}
                      </td>
                      <td className="px-3 py-3 align-top text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {entry.reach > 0 ? entry.reach.toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-3 align-top text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {entry.engagements > 0 ? entry.engagements.toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-3 align-top text-right font-mono font-semibold text-[#1D5B9B] tabular-nums whitespace-nowrap">
                        {entry.reach > 0 ? `${rate.toFixed(2)}%` : '—'}
                      </td>
                      <td className="px-3 py-3 align-top text-slate-600">
                        {entry.enquiryCount > 0 && (
                          <span className="font-mono font-medium text-[#0F294A] mr-1.5">
                            ({entry.enquiryCount})
                          </span>
                        )}
                        <span>{entry.enquiryNotes || '—'}</span>
                      </td>
                      {canEditContent && (
                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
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
          title="Email (MailChimp) Tracker"
          expectedColumns={[
            'Topic',
            'Link',
            'Date',
            'Goal',
            'Target Market',
            'USP',
            'Time Frame',
            'Reach',
            'Engagements',
            'Enquiry Count',
            'Enquiry/Lead Notes',
          ]}
          templateFilename="tjw-email-mailchimp-template.csv"
          templateSampleRow={[
            'Form E & EA Compliance Guide 2027',
            'https://tjwang.com.my/insights/form-ea',
            '2027-01-14',
            'Drive payroll advisory leads',
            'Sdn Bhd',
            'Avoid LHDN late filing penalties',
            'Jan 2027',
            '1405',
            '590',
            '6',
            '6 HR managers requested payroll quotation',
          ]}
          onClose={() => setIsImportOpen(false)}
          onImportRows={(rows, mode) => {
            const mapped = mapRowsToEmail(rows, targetMarkets[0] || 'Sdn Bhd');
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
