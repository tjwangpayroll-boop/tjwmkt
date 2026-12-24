import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ALL_CHANNELS,
  ALL_POST_STATUSES,
  ChannelKey,
  ContentPost,
  MarketingSettings,
  PostStatus,
  createId,
} from '../types/marketing';
import { subtractDaysIso } from '../data/johorHolidays';

interface PostFormModalProps {
  isOpen: boolean;
  initialPost?: ContentPost | null;
  prefillDraft?: Partial<ContentPost> | null;
  prefillHolidayDate?: string;
  defaultDate?: string;
  settings: MarketingSettings;
  onClose: () => void;
  onSave: (post: ContentPost) => void;
}

export const PostFormModal: React.FC<PostFormModalProps> = ({
  isOpen,
  initialPost,
  prefillDraft,
  prefillHolidayDate,
  defaultDate,
  settings,
  onClose,
  onSave,
}) => {
  const [postingDate, setPostingDate] = useState('');
  const [criteria, setCriteria] = useState('');
  const [topic, setTopic] = useState('');
  const [pic, setPic] = useState('');
  const [channels, setChannels] = useState<ChannelKey[]>([]);
  const [status, setStatus] = useState<PostStatus>('Planned');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialPost) {
      setPostingDate(initialPost.postingDate);
      setCriteria(initialPost.criteria);
      setTopic(initialPost.topic);
      setPic(initialPost.pic);
      setChannels([...initialPost.channels]);
      setStatus(initialPost.status);
      setNotes(initialPost.notes);
    } else if (prefillDraft) {
      setPostingDate(
        prefillDraft.postingDate ?? defaultDate ?? new Date().toISOString().slice(0, 10)
      );
      setCriteria(prefillDraft.criteria ?? settings.criteriaTags[0] ?? 'Public Holiday');
      setTopic(prefillDraft.topic ?? '');
      setPic(prefillDraft.pic ?? settings.pics[0] ?? 'Nurin');
      setChannels(
        prefillDraft.channels && prefillDraft.channels.length > 0
          ? [...prefillDraft.channels]
          : ['Facebook']
      );
      setStatus(prefillDraft.status ?? 'Planned');
      setNotes(prefillDraft.notes ?? '');
    } else {
      setPostingDate(defaultDate || new Date().toISOString().slice(0, 10));
      setCriteria(settings.criteriaTags[0] || 'Tax Sharing');
      setTopic('');
      setPic(settings.pics[0] || 'Nurin');
      setChannels(['Facebook']);
      setStatus('Scheduled');
      setNotes('');
    }
    setValidationError('');
  }, [isOpen, initialPost, prefillDraft, defaultDate, settings.criteriaTags, settings.pics]);

  if (!isOpen) return null;

  const toggleChannel = (channel: ChannelKey) => {
    setChannels((prev) =>
      prev.includes(channel) ? prev.filter((c) => c !== channel) : [...prev, channel]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setValidationError('Please enter a topic for this post.');
      return;
    }
    if (channels.length === 0) {
      setValidationError('Please select at least one distribution channel.');
      return;
    }

    onSave({
      id: initialPost ? initialPost.id : createId('post'),
      postingDate,
      criteria: criteria || settings.criteriaTags[0] || 'Useful info',
      topic: topic.trim(),
      pic: pic || settings.pics[0] || '',
      channels,
      status,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-modal-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="post-modal-title" className="text-base font-semibold text-[#0F294A]">
              {initialPost
                ? 'Edit Content Post'
                : prefillHolidayDate
                  ? 'Plan Wishing Post'
                  : 'Add Content Post'}
            </h2>
            {prefillHolidayDate && (
              <p className="mt-0.5 text-xs text-slate-500">
                Pre-filled for holiday on{' '}
                <span className="font-mono text-slate-700">{prefillHolidayDate}</span>. Adjust
                posting date or channels as needed.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close post form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-6">
            {validationError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {validationError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Posting Date
                </label>
                <input
                  type="date"
                  value={postingDate}
                  onChange={(e) => setPostingDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                />
                {prefillHolidayDate && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">Quick lead time:</span>
                    {[
                      { label: '2 days before', days: 2 },
                      { label: '1 day before', days: 1 },
                      { label: 'On holiday', days: 0 },
                    ].map((opt) => {
                      const target = subtractDaysIso(prefillHolidayDate, opt.days);
                      const isActive = postingDate === target;
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => setPostingDate(target)}
                          className={`rounded px-1.5 py-0.5 transition-colors ${
                            isActive
                              ? 'bg-[#0F294A] text-white font-medium'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Criteria
                </label>
                <select
                  value={criteria}
                  onChange={(e) => setCriteria(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                >
                  {settings.criteriaTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                  {criteria && !settings.criteriaTags.includes(criteria) && (
                    <option value={criteria}>{criteria}</option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. LHDN E-Invoice Self-Billed Checklist for Sdn Bhd"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Assigned PIC
                </label>
                <select
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {settings.pics.map((member) => (
                    <option key={member} value={member}>
                      {member}
                    </option>
                  ))}
                  {pic && !settings.pics.includes(pic) && <option value={pic}>{pic}</option>}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PostStatus)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                >
                  {ALL_POST_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-2">
                Distribution Channels
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ALL_CHANNELS.map((channel) => {
                  const checked = channels.includes(channel);
                  return (
                    <label
                      key={channel}
                      className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                        checked
                          ? 'border-[#1D5B9B] bg-[#0F294A]/[0.04] text-[#0F294A] font-medium'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChannel(channel)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F294A]"
                      />
                      <span className="truncate">{channel}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Notes / Links
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reference links, Canva deck URL, approval notes..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 rounded-b-lg">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
            >
              {initialPost ? 'Save Changes' : 'Add Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
