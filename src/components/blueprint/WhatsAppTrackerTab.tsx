import React, { useMemo, useState } from 'react';
import { Check, Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { WhatsAppEntry, createId } from '../../types/marketing';
import { exportWhatsAppToCsv, mapRowsToWhatsApp } from '../../lib/spreadsheet';
import { ImportModal } from '../ImportModal';

interface WhatsAppTrackerTabProps {
  entries: WhatsAppEntry[];
  baselineMembers: number;
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onUpdateBaselineMembers: (count: number) => void;
  onAddEntry: (entry: WhatsAppEntry) => void;
  onUpdateEntry: (entry: WhatsAppEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportEntries: (entries: WhatsAppEntry[], mode: 'append' | 'replace') => void;
}

interface WhatsAppFormState {
  topic: string;
  date: string;
  communityMembers: string;
  enquiryCount: string;
  leadNotes: string;
}

export const WhatsAppTrackerTab: React.FC<WhatsAppTrackerTabProps> = ({
  entries,
  baselineMembers,
  canEditContent = true,
  canImportCsv = true,
  onUpdateBaselineMembers,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportEntries,
}) => {
  const [membersDraft, setMembersDraft] = useState(String(baselineMembers));
  const [isEditingMembers, setIsEditingMembers] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WhatsAppFormState>({
    topic: '',
    date: new Date().toISOString().slice(0, 10),
    communityMembers: String(baselineMembers),
    enquiryCount: '0',
    leadNotes: '',
  });
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries]
  );

  const summary = useMemo(() => {
    const totalEnquiries = entries.reduce((sum, e) => sum + (Number(e.enquiryCount) || 0), 0);
    const avgEnquiries = entries.length > 0 ? totalEnquiries / entries.length : 0;
    return { totalEnquiries, avgEnquiries };
  }, [entries]);

  const openAddForm = () => {
    setEditingId(null);
    setForm({
      topic: '',
      date: new Date().toISOString().slice(0, 10),
      communityMembers: String(baselineMembers),
      enquiryCount: '0',
      leadNotes: '',
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (entry: WhatsAppEntry) => {
    setEditingId(entry.id);
    setForm({
      topic: entry.topic,
      date: entry.date,
      communityMembers: String(entry.communityMembers),
      enquiryCount: String(entry.enquiryCount),
      leadNotes: entry.leadNotes,
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.topic.trim()) {
      setFormError('Please enter a broadcast topic.');
      return;
    }
    const payload: WhatsAppEntry = {
      id: editingId || createId('wa'),
      topic: form.topic.trim(),
      date: form.date || new Date().toISOString().slice(0, 10),
      communityMembers: Math.max(0, Number(form.communityMembers) || 0),
      enquiryCount: Math.max(0, Number(form.enquiryCount) || 0),
      leadNotes: form.leadNotes.trim(),
    };
    if (editingId) {
      onUpdateEntry(payload);
    } else {
      onAddEntry(payload);
    }
    setIsFormOpen(false);
    setEditingId(null);
  };

  const saveMembersCount = () => {
    const parsed = Math.max(0, Math.round(Number(membersDraft) || 0));
    onUpdateBaselineMembers(parsed);
    setMembersDraft(String(parsed));
    setIsEditingMembers(false);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              WhatsApp Community Members
            </span>
            {canEditContent && !isEditingMembers && (
              <button
                type="button"
                onClick={() => {
                  setMembersDraft(String(baselineMembers));
                  setIsEditingMembers(true);
                }}
                className="text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A]"
              >
                Edit
              </button>
            )}
          </div>
          {canEditContent && isEditingMembers ? (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                value={membersDraft}
                onChange={(e) => setMembersDraft(e.target.value)}
                aria-label="WhatsApp Community Members"
                className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-sm text-[#0F294A] focus:border-[#1D5B9B] focus:outline-none"
              />
              <button
                type="button"
                onClick={saveMembersCount}
                className="rounded bg-[#0F294A] p-1.5 text-white hover:bg-[#163A66]"
                aria-label="Save community members count"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingMembers(false)}
                className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                aria-label="Cancel editing members count"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {baselineMembers.toLocaleString()}
            </div>
          )}
        </div>

        <div className="p-4">
          <span className="text-xs font-medium text-slate-500">Total Enquiries Logged</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.totalEnquiries.toLocaleString()}
          </div>
        </div>

        <div className="p-4">
          <span className="text-xs font-medium text-slate-500">Avg. Enquiries / Broadcast</span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
            {summary.avgEnquiries.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 tabular-nums">
          {entries.length} WhatsApp Community broadcasts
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
            onClick={() => exportWhatsAppToCsv(sortedEntries)}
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
              Add Broadcast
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
              {editingId ? 'Edit WhatsApp Broadcast' : 'Add WhatsApp Community Record'}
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
                placeholder="Broadcast topic or shared resource"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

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

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Members</label>
                <input
                  type="number"
                  min={0}
                  value={form.communityMembers}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, communityMembers: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Enquiries</label>
                <input
                  type="number"
                  min={0}
                  value={form.enquiryCount}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, enquiryCount: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company / Lead Notes
            </label>
            <textarea
              rows={2}
              value={form.leadNotes}
              onChange={(e) => setForm((prev) => ({ ...prev, leadNotes: e.target.value }))}
              placeholder="Client company names, service questions, follow-up PIC"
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
              {editingId ? 'Save Record' : 'Add Record'}
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {sortedEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No WhatsApp Community records yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Log community updates and resulting enquiries or import a spreadsheet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Topic</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Date</th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Community Members
                  </th>
                  <th className="px-3 py-3 text-right font-medium whitespace-nowrap">
                    Enquiry Count
                  </th>
                  <th className="px-3 py-3 font-medium min-w-[240px]">Company / Lead Notes</th>
                  {canEditContent && (
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900">{entry.topic}</td>
                    <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {entry.communityMembers.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-[#1D5B9B] tabular-nums whitespace-nowrap">
                      {entry.enquiryCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{entry.leadNotes || '—'}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canImportCsv && (
        <ImportModal
          isOpen={isImportOpen}
          title="WhatsApp Community Tracker"
          expectedColumns={[
            'Topic',
            'Date',
            'Community Members',
            'Enquiry Count',
            'Company/Lead Notes',
          ]}
          templateFilename="tjw-whatsapp-template.csv"
          templateSampleRow={[
            '2027 Statutory Filing Calendar PDF',
            '2027-01-07',
            '248',
            '7',
            '4 Sdn Bhd directors asked about annual audit scheduling',
          ]}
          onClose={() => setIsImportOpen(false)}
          onImportRows={(rows, mode) => {
            const mapped = mapRowsToWhatsApp(rows, baselineMembers);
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
