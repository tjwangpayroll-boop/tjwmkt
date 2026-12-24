import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Table as TableIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_CHANNELS,
  ALL_POST_STATUSES,
  CHANNEL_SHORT_LABELS,
  ChannelKey,
  ContentPost,
  JohorHoliday,
  MarketingSettings,
  PostStatus,
} from '../types/marketing';
import { safeExternalUrl } from '../types/auth';
import { JOHOR_HOLIDAYS_2026_2027, subtractDaysIso } from '../data/johorHolidays';
import { exportPostsToCsv, mapRowsToPosts } from '../lib/spreadsheet';
import { ImportModal } from './ImportModal';
import { PostFormModal } from './PostFormModal';
import { CustomHolidayModal } from './CustomHolidayModal';
import { MonthlyCalendarGrid } from './MonthlyCalendarGrid';

interface ContentCalendarViewProps {
  posts: ContentPost[];
  customHolidays: JohorHoliday[];
  settings: MarketingSettings;
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onAddPost: (post: ContentPost) => void;
  onUpdatePost: (post: ContentPost) => void;
  onDeletePost: (id: string) => void;
  onImportPosts: (posts: ContentPost[], mode: 'append' | 'replace') => void;
  onAddCustomHoliday: (holiday: JohorHoliday) => void;
  onDeleteCustomHoliday: (id: string) => void;
}

const MONTHS = [
  { value: 'all', label: 'All Months' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const YEARS = ['2024', '2025', '2026', '2027'];

function statusColorClass(status: PostStatus): string {
  switch (status) {
    case 'Published':
      return 'text-emerald-700';
    case 'Scheduled':
    case 'Planned':
      return 'text-[#1D5B9B]';
    case 'Drafting':
      return 'text-amber-700';
    default:
      return 'text-slate-500';
  }
}

function extractUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : null;
}

export const ContentCalendarView: React.FC<ContentCalendarViewProps> = ({
  posts,
  customHolidays,
  settings,
  canEditContent = true,
  canImportCsv = true,
  onAddPost,
  onUpdatePost,
  onDeletePost,
  onImportPosts,
  onAddCustomHoliday,
  onDeleteCustomHoliday,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => today.toISOString().slice(0, 10), [today]);

  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar');
  const [showJohorHolidays, setShowJohorHolidays] = useState<boolean>(true);

  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [criteriaFilter, setCriteriaFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [picFilter, setPicFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Interactive Monthly Calendar state (defaults to current month/year)
  const [calendarYear, setCalendarYear] = useState<number>(today.getFullYear());
  const [calendarMonthIndex, setCalendarMonthIndex] = useState<number>(today.getMonth());

  // Modals & Inline Editing state
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [editingModalPost, setEditingModalPost] = useState<ContentPost | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<Partial<ContentPost> | null>(null);
  const [prefillHolidayDate, setPrefillHolidayDate] = useState<string | undefined>(undefined);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(undefined);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCustomHolidayModalOpen, setIsCustomHolidayModalOpen] = useState(false);

  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState<ContentPost | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const combinedHolidays = useMemo(
    () => [...JOHOR_HOLIDAYS_2026_2027, ...customHolidays],
    [customHolidays]
  );

  const availableCriteria = useMemo(() => {
    const set = new Set<string>(settings.criteriaTags);
    for (const p of posts) {
      if (p.criteria) set.add(p.criteria);
    }
    return Array.from(set);
  }, [settings.criteriaTags, posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts
      .filter((post) => {
        const hasDate = Boolean(post.postingDate);
        const [y, m] = (post.postingDate || '').split('-');
        if (yearFilter === 'unscheduled') {
          if (hasDate) return false;
        } else if (yearFilter !== 'all' && y !== yearFilter) {
          return false;
        }
        if (monthFilter !== 'all' && m !== monthFilter) return false;
        if (criteriaFilter !== 'all' && post.criteria !== criteriaFilter) return false;
        if (
          channelFilter !== 'all' &&
          !post.channels.includes(channelFilter as ChannelKey)
        ) {
          return false;
        }
        if (picFilter === 'unassigned') {
          if (post.pic) return false;
        } else if (picFilter !== 'all' && post.pic !== picFilter) {
          return false;
        }
        if (statusFilter !== 'all' && post.status !== statusFilter) return false;
        if (q) {
          const hay = `${post.topic} ${post.notes} ${post.criteria} ${post.pic} ${post.sourceSheet || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (!a.postingDate && !b.postingDate) return 0;
        if (!a.postingDate) return 1;
        if (!b.postingDate) return -1;
        return b.postingDate.localeCompare(a.postingDate);
      });
  }, [
    posts,
    yearFilter,
    monthFilter,
    criteriaFilter,
    channelFilter,
    picFilter,
    statusFilter,
    searchQuery,
  ]);

  const hasActiveFilters =
    yearFilter !== 'all' ||
    monthFilter !== 'all' ||
    criteriaFilter !== 'all' ||
    channelFilter !== 'all' ||
    picFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim() !== '';

  const clearFilters = () => {
    setYearFilter('all');
    setMonthFilter('all');
    setCriteriaFilter('all');
    setChannelFilter('all');
    setPicFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleToggleChannelDirectly = (post: ContentPost, channel: ChannelKey) => {
    if (!canEditContent) return;
    const exists = post.channels.includes(channel);
    const nextChannels = exists
      ? post.channels.filter((c) => c !== channel)
      : [...post.channels, channel];
    onUpdatePost({ ...post, channels: nextChannels });
  };

  const startInlineEdit = (post: ContentPost) => {
    if (!canEditContent) return;
    setConfirmDeleteId(null);
    setInlineEditId(post.id);
    setInlineDraft({ ...post, channels: [...post.channels] });
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const saveInlineEdit = () => {
    if (!inlineDraft || !inlineDraft.topic.trim()) return;
    onUpdatePost({
      ...inlineDraft,
      topic: inlineDraft.topic.trim(),
      notes: inlineDraft.notes.trim(),
    });
    setInlineEditId(null);
    setInlineDraft(null);
  };

  const toggleInlineDraftChannel = (channel: ChannelKey) => {
    if (!inlineDraft) return;
    const exists = inlineDraft.channels.includes(channel);
    setInlineDraft({
      ...inlineDraft,
      channels: exists
        ? inlineDraft.channels.filter((c) => c !== channel)
        : [...inlineDraft.channels, channel],
    });
  };

  const openAddModal = (dateStr?: string) => {
    setEditingModalPost(null);
    setPrefillDraft(null);
    setPrefillHolidayDate(undefined);
    setModalDefaultDate(dateStr);
    setIsPostModalOpen(true);
  };

  const openEditModal = (post: ContentPost) => {
    setEditingModalPost(post);
    setPrefillDraft(null);
    setPrefillHolidayDate(undefined);
    setModalDefaultDate(undefined);
    setIsPostModalOpen(true);
  };

  const openPlanWishingPostModal = (holiday: JohorHoliday) => {
    const suggestedDate = subtractDaysIso(holiday.date, 2);
    const cleanHolidayName = holiday.name.replace(/\s*\(Day \d+\)$/i, '').trim();
    const criteriaChoice =
      holiday.category === 'festival'
        ? 'Festival'
        : holiday.suggestedCriteria || 'Public Holiday';

    setEditingModalPost(null);
    setModalDefaultDate(undefined);
    setPrefillHolidayDate(holiday.date);
    setPrefillDraft({
      postingDate: suggestedDate,
      criteria: criteriaChoice,
      topic: `${cleanHolidayName} Wishes`,
      pic: settings.pics[0] || '',
      channels: ['Facebook'],
      status: 'Planned',
      notes: `Wishing post planned for ${holiday.name} (${holiday.date}, Johor).`,
    });
    setIsPostModalOpen(true);
  };

  const handleSaveModal = (post: ContentPost) => {
    if (editingModalPost) {
      onUpdatePost(post);
    } else {
      onAddPost(post);
      // If user added a post while in Calendar View, jump to that post's month so they immediately see it
      if (viewMode === 'calendar' && post.postingDate) {
        const [y, m] = post.postingDate.split('-').map(Number);
        if (!Number.isNaN(y) && !Number.isNaN(m)) {
          setCalendarYear(y);
          setCalendarMonthIndex(m - 1);
        }
      }
    }
  };

  const handlePrevMonth = () => {
    if (calendarMonthIndex === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonthIndex(11);
    } else {
      setCalendarMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonthIndex === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonthIndex(0);
    } else {
      setCalendarMonthIndex((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setCalendarYear(today.getFullYear());
    setCalendarMonthIndex(today.getMonth());
  };

  const handleJumpToYearMonth = (y: number, mIndex: number) => {
    setCalendarYear(y);
    setCalendarMonthIndex(mIndex);
  };

  const calendarMonthName = MONTHS[calendarMonthIndex + 1]?.label || '';
  const defaultCustomHolidayDate = `${calendarYear}-${String(calendarMonthIndex + 1).padStart(
    2,
    '0'
  )}-15`;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F294A]">
            Content Calendar
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Interactive Johor, Malaysia monthly schedule with holiday wishing workflows and full table controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md bg-slate-100 p-0.5 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-white text-[#0F294A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Calendar View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-[#0F294A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Table View
            </button>
          </div>

          {canImportCsv && (
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
          )}

          <button
            type="button"
            onClick={() => exportPostsToCsv(filteredPosts)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {canEditContent && (
            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Post
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics or notes..."
              aria-label="Search posts"
              className="w-full rounded-md border border-slate-200 bg-slate-50/50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by Year"
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              if (e.target.value !== 'all' && e.target.value !== 'unscheduled') {
                setCalendarYear(Number(e.target.value));
              }
            }}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Years (2024–2027)</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
            <option value="unscheduled">Unscheduled / TBC</option>
          </select>

          <select
            aria-label="Filter by Month"
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              if (e.target.value !== 'all') {
                setCalendarMonthIndex(Number(e.target.value) - 1);
              }
            }}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Criteria"
            value={criteriaFilter}
            onChange={(e) => setCriteriaFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Criteria</option>
            {availableCriteria.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Channels</option>
            {ALL_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by PIC"
              value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
            >
              <option value="all">All PIC</option>
              {settings.pics.map((pic) => (
                <option key={pic} value={pic}>
                  {pic}
                </option>
              ))}
              <option value="unassigned">Unassigned</option>
            </select>

            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
            >
              <option value="all">All Status</option>
              {ALL_POST_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <span className="tabular-nums">
            Showing <strong className="font-medium text-slate-800">{filteredPosts.length}</strong> of{' '}
            {posts.length} posts
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A] transition-colors"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area: Calendar View OR Table View */}
      {viewMode === 'calendar' ? (
        <MonthlyCalendarGrid
          year={calendarYear}
          monthIndex={calendarMonthIndex}
          monthName={calendarMonthName}
          todayIso={todayIso}
          posts={filteredPosts}
          allPostsForDetection={posts}
          holidays={combinedHolidays}
          showHolidays={showJohorHolidays}
          onToggleShowHolidays={setShowJohorHolidays}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onJumpToday={handleJumpToday}
          onJumpToYearMonth={handleJumpToYearMonth}
          onAddPostOnDate={(dateIso) => openAddModal(dateIso)}
          onEditPost={openEditModal}
          onPlanWishingPost={openPlanWishingPostModal}
          onOpenAddCustomHoliday={() => setIsCustomHolidayModalOpen(true)}
          onDeleteCustomHoliday={onDeleteCustomHoliday}
          canEditContent={canEditContent}
        />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {filteredPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-700">
                No content posts match your filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust the filters above or add a new scheduled post for your marketing calendar.
              </p>
              <div className="mt-4 flex items-center gap-2.5">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Clear Filters
                  </button>
                )}
                {canEditContent && (
                  <button
                    type="button"
                    onClick={() => openAddModal()}
                    className="rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
                  >
                    + Add Post
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Posting Date</th>
                    <th className="px-3 py-3 font-medium whitespace-nowrap">Criteria</th>
                    <th className="px-3 py-3 font-medium min-w-[220px]">Topic</th>
                    <th className="px-3 py-3 font-medium whitespace-nowrap">PIC</th>
                    {ALL_CHANNELS.map((ch) => (
                      <th
                        key={ch}
                        className="px-2 py-3 text-center font-medium whitespace-nowrap"
                        title={ch}
                      >
                        {CHANNEL_SHORT_LABELS[ch]}
                      </th>
                    ))}
                    <th className="px-3 py-3 font-medium whitespace-nowrap">Status</th>
                    <th className="px-3 py-3 font-medium min-w-[160px]">Notes / Links</th>
                    {canEditContent && (
                      <th className="px-4 py-3 text-right font-medium whitespace-nowrap">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPosts.map((post) => {
                    const isEditing =
                      canEditContent && inlineEditId === post.id && inlineDraft !== null;
                    const noteUrl = safeExternalUrl(extractUrl(post.notes) || '');

                    if (isEditing && inlineDraft) {
                      return (
                        <tr key={post.id} className="bg-[#0F294A]/[0.025]">
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="date"
                              value={inlineDraft.postingDate}
                              onChange={(e) =>
                                setInlineDraft({ ...inlineDraft, postingDate: e.target.value })
                              }
                              className="w-[126px] rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-2.5 align-top">
                            <select
                              value={inlineDraft.criteria}
                              onChange={(e) =>
                                setInlineDraft({ ...inlineDraft, criteria: e.target.value })
                              }
                              className="w-[122px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            >
                              <option value="">None</option>
                              {availableCriteria.map((tag) => (
                                <option key={tag} value={tag}>
                                  {tag}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2.5 align-top">
                            <input
                              type="text"
                              value={inlineDraft.topic}
                              onChange={(e) =>
                                setInlineDraft({ ...inlineDraft, topic: e.target.value })
                              }
                              className="w-full min-w-[200px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-2.5 align-top">
                            <select
                              value={inlineDraft.pic}
                              onChange={(e) =>
                                setInlineDraft({ ...inlineDraft, pic: e.target.value })
                              }
                              className="w-[90px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            >
                              <option value="">Unassigned</option>
                              {settings.pics.map((member) => (
                                <option key={member} value={member}>
                                  {member}
                                </option>
                              ))}
                              {inlineDraft.pic && !settings.pics.includes(inlineDraft.pic) && (
                                <option value={inlineDraft.pic}>{inlineDraft.pic}</option>
                              )}
                            </select>
                          </td>
                          {ALL_CHANNELS.map((ch) => (
                            <td key={ch} className="px-2 py-2.5 text-center align-middle">
                              <input
                                type="checkbox"
                                aria-label={`Toggle ${ch}`}
                                checked={inlineDraft.channels.includes(ch)}
                                onChange={() => toggleInlineDraftChannel(ch)}
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F294A] cursor-pointer"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-2.5 align-top">
                            <select
                              value={inlineDraft.status}
                              onChange={(e) =>
                                setInlineDraft({
                                  ...inlineDraft,
                                  status: e.target.value as PostStatus,
                                })
                              }
                              className="w-[100px] rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            >
                              {ALL_POST_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2.5 align-top">
                            <input
                              type="text"
                              value={inlineDraft.notes}
                              onChange={(e) =>
                                setInlineDraft({ ...inlineDraft, notes: e.target.value })
                              }
                              className="w-full min-w-[150px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right align-top whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={saveInlineEdit}
                                className="inline-flex items-center gap-1 rounded bg-[#0F294A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#163A66]"
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineEdit}
                                className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100"
                                aria-label="Cancel inline edit"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={post.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {post.postingDate ? (
                            post.postingDate
                          ) : (
                            <span className="text-slate-400">
                              TBC{post.sourceSheet ? ` (${post.sourceSheet})` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                          {post.criteria || '—'}
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-900">{post.topic}</td>
                        <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                          {post.pic || '—'}
                        </td>
                        {ALL_CHANNELS.map((ch) => {
                          const checked = post.channels.includes(ch);
                          return (
                            <td key={ch} className="px-2 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${post.topic} - ${ch}`}
                                checked={checked}
                                disabled={!canEditContent}
                                onChange={() => handleToggleChannelDirectly(post, ch)}
                                className={`h-3.5 w-3.5 rounded border-slate-300 accent-[#0F294A] ${
                                  canEditContent ? 'cursor-pointer' : 'cursor-default opacity-75'
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="px-3 py-3 whitespace-nowrap">
                          {canEditContent ? (
                            <select
                              aria-label={`Status for ${post.topic}`}
                              value={post.status}
                              onChange={(e) =>
                                onUpdatePost({
                                  ...post,
                                  status: e.target.value as PostStatus,
                                })
                              }
                              className={`rounded border border-transparent bg-transparent py-0.5 pr-1 text-xs font-medium hover:border-slate-200 focus:border-[#1D5B9B] focus:bg-white focus:outline-none cursor-pointer ${statusColorClass(
                                post.status
                              )}`}
                            >
                              {ALL_POST_STATUSES.map((st) => (
                                <option key={st} value={st} className="text-slate-800">
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className={`text-xs font-medium ${statusColorClass(post.status)}`}>
                              {post.status}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-500">
                          <div className="flex items-center gap-1.5 max-w-[210px]">
                            <span className="truncate" title={post.notes}>
                              {post.notes || '—'}
                            </span>
                            {noteUrl && (
                              <a
                                href={noteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 text-[#1D5B9B] hover:text-[#0F294A]"
                                aria-label="Open link in new tab"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </td>
                        {canEditContent && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {confirmDeleteId === post.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePost(post.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startInlineEdit(post)}
                                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F294A] transition-colors"
                                  aria-label={`Edit ${post.topic}`}
                                  title="Inline edit"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(post.id)}
                                  className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                  aria-label={`Delete ${post.topic}`}
                                  title="Delete post"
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
      )}

      {canEditContent && (
        <>
          <PostFormModal
            isOpen={isPostModalOpen}
            initialPost={editingModalPost}
            prefillDraft={prefillDraft}
            prefillHolidayDate={prefillHolidayDate}
            defaultDate={modalDefaultDate}
            settings={settings}
            onClose={() => setIsPostModalOpen(false)}
            onSave={handleSaveModal}
          />

          <CustomHolidayModal
            isOpen={isCustomHolidayModalOpen}
            defaultDate={defaultCustomHolidayDate}
            onClose={() => setIsCustomHolidayModalOpen(false)}
            onSave={(holiday) => {
              onAddCustomHoliday(holiday);
              const [y, m] = holiday.date.split('-').map(Number);
              if (!Number.isNaN(y) && !Number.isNaN(m)) {
                setCalendarYear(y);
                setCalendarMonthIndex(m - 1);
              }
            }}
          />
        </>
      )}

      {canImportCsv && (
        <ImportModal
          isOpen={isImportModalOpen}
          title="Content Calendar"
          expectedColumns={[
            'Posting Date',
            'Criteria',
            'Topic',
            'Assigned PIC',
            'Email (MailChimp)',
            'Facebook',
            'WhatsApp',
            'TJW Website',
            'LinkedIn',
            'Status',
            'Notes/Links',
          ]}
          templateFilename="tjw-content-calendar-template.csv"
          templateSampleRow={[
            '2027-01-15',
            'Tax Sharing',
            'Form E & EA Submission Checklist 2027',
            'Nurin',
            'Yes',
            'Yes',
            'Yes',
            'Yes',
            'Yes',
            'Planned',
            'https://tjwang.com.my',
          ]}
          onClose={() => setIsImportModalOpen(false)}
          onImportRows={(rows, mode) => {
            const mapped = mapRowsToPosts(
              rows,
              settings.criteriaTags[0] || 'Useful info',
              settings.pics[0] || 'Nurin'
            );
            if (mapped.length > 0) {
              onImportPosts(mapped, mode);
            }
            return { importedCount: mapped.length };
          }}
        />
      )}
    </div>
  );
};
