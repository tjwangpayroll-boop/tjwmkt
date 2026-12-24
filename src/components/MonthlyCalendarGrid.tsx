import React, { useMemo } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { ContentPost, JohorHoliday, PostStatus } from '../types/marketing';
import { diffDaysIso, formatShortDisplayDate } from '../data/johorHolidays';

interface MonthlyCalendarGridProps {
  year: number;
  monthIndex: number; // 0-indexed (0 = Jan, 11 = Dec)
  monthName: string;
  todayIso: string;
  posts: ContentPost[];
  allPostsForDetection: ContentPost[];
  holidays: JohorHoliday[];
  showHolidays: boolean;
  onToggleShowHolidays: (show: boolean) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onJumpToYearMonth: (year: number, monthIndex: number) => void;
  onAddPostOnDate: (dateIso: string) => void;
  onEditPost: (post: ContentPost) => void;
  onPlanWishingPost: (holiday: JohorHoliday) => void;
  onOpenAddCustomHoliday: () => void;
  onDeleteCustomHoliday: (id: string) => void;
  canEditContent?: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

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

function getHolidayStyle(holiday: JohorHoliday): {
  container: string;
  label: string;
  button: string;
  typeText: string;
  typeColor: string;
} {
  if (holiday.category === 'johor_state') {
    return {
      container: 'border-sky-200/90 bg-sky-50/90 text-[#0F294A]',
      label: 'text-[#0F294A]',
      button:
        'text-[#1D5B9B] hover:bg-sky-200/60 hover:text-[#0F294A]',
      typeText: 'Johor State',
      typeColor: 'text-[#1D5B9B]',
    };
  }
  return {
    container: 'border-amber-200/90 bg-amber-50/90 text-amber-950',
    label: 'text-amber-950',
    button:
      'text-amber-800 hover:bg-amber-200/70 hover:text-amber-950',
    typeText:
      holiday.category === 'festival'
        ? 'Festival'
        : holiday.category === 'custom'
          ? 'Custom'
          : 'Public Holiday',
    typeColor: 'text-amber-700',
  };
}

function hasExistingWishingPost(holiday: JohorHoliday, allPosts: ContentPost[]): boolean {
  const holidayWords = holiday.name
    .toLowerCase()
    .replace(/\(day \d+\)/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  return allPosts.some((post) => {
    if (!post.postingDate) return false;
    const daysDiff = Math.abs(diffDaysIso(post.postingDate, holiday.date));
    if (daysDiff > 7) return false;
    const topicLower = post.topic.toLowerCase();
    if (holidayWords.some((word) => topicLower.includes(word))) return true;
    return (
      (post.criteria === 'Public Holiday' || post.criteria === 'Festival') &&
      daysDiff <= 3
    );
  });
}

export const MonthlyCalendarGrid: React.FC<MonthlyCalendarGridProps> = ({
  year,
  monthIndex,
  monthName,
  todayIso,
  posts,
  allPostsForDetection,
  holidays,
  showHolidays,
  onToggleShowHolidays,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onJumpToYearMonth,
  onAddPostOnDate,
  onEditPost,
  onPlanWishingPost,
  onOpenAddCustomHoliday,
  onDeleteCustomHoliday,
  canEditContent = true,
}) => {
  // Build Monday-first calendar cells for the active month
  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ dateIso: string | null; dayNumber: number | null }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateIso: null, dayNumber: null });
    }
    const mm = String(monthIndex + 1).padStart(2, '0');
    for (let day = 1; day <= daysInMonth; day++) {
      const dd = String(day).padStart(2, '0');
      cells.push({
        dateIso: `${year}-${mm}-${dd}`,
        dayNumber: day,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateIso: null, dayNumber: null });
    }
    return cells;
  }, [year, monthIndex]);

  // Index posts cleanly by ISO date (deduplicated by id)
  const postsByDate = useMemo(() => {
    const map = new Map<string, ContentPost[]>();
    const seen = new Set<string>();
    for (const post of posts) {
      if (!post.postingDate || seen.has(post.id)) continue;
      seen.add(post.id);
      const bucket = map.get(post.postingDate) || [];
      bucket.push(post);
      map.set(post.postingDate, bucket);
    }
    return map;
  }, [posts]);

  // Index holidays cleanly by ISO date (deduplicated by id)
  const holidaysByDate = useMemo(() => {
    const map = new Map<string, JohorHoliday[]>();
    if (!showHolidays) return map;
    const seen = new Set<string>();
    for (const h of holidays) {
      if (!h.date || seen.has(h.id)) continue;
      seen.add(h.id);
      const bucket = map.get(h.date) || [];
      bucket.push(h);
      map.set(h.date, bucket);
    }
    return map;
  }, [holidays, showHolidays]);

  // Upcoming Festivals & Holidays (Next 60 Days from todayIso)
  const upcomingFestivals = useMemo(() => {
    return holidays
      .filter((h) => {
        const diff = diffDaysIso(todayIso, h.date);
        return diff >= 0 && diff <= 60;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, todayIso]);

  const monthHolidaysCount = useMemo(() => {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    return holidays.filter((h) => h.date.startsWith(prefix)).length;
  }, [holidays, year, monthIndex]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_316px] items-start">
      {/* Main Interactive Monthly Grid */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {/* Calendar Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrevMonth}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="min-w-[144px] text-center text-sm font-semibold text-[#0F294A]">
              {monthName} {year}
            </h2>
            <button
              type="button"
              onClick={onNextMonth}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onJumpToday}
              className="ml-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Today
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 select-none">
              <input
                type="checkbox"
                checked={showHolidays}
                onChange={(e) => onToggleShowHolidays(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F294A] cursor-pointer"
              />
              <span className="font-medium whitespace-nowrap">
                Show Johor Holidays &amp; Festivals
              </span>
            </label>

            {canEditContent && (
              <button
                type="button"
                onClick={onOpenAddCustomHoliday}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Add Custom Holiday / Festival
              </button>
            )}
          </div>
        </div>

        {/* Subtle Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs border border-amber-300 bg-amber-100"
                aria-hidden="true"
              />
              Public Holidays &amp; Festivals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs border border-sky-300 bg-sky-100"
                aria-hidden="true"
              />
              Johor State Holidays
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-300 bg-white"
                aria-hidden="true"
              />
              Scheduled / Imported Posts
            </span>
          </div>
          {showHolidays && (
            <span className="tabular-nums text-slate-500">
              {monthHolidaysCount} {monthHolidaysCount === 1 ? 'holiday' : 'holidays'} in {monthName}
            </span>
          )}
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-2 py-2 text-xs font-medium text-slate-500 text-center border-r border-slate-200/60 last:border-r-0"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Monthly Grid Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/80">
          {calendarCells.map((cell, index) => {
            const isToday = cell.dateIso === todayIso;
            const dayPosts = cell.dateIso ? postsByDate.get(cell.dateIso) || [] : [];
            const dayHolidays = cell.dateIso ? holidaysByDate.get(cell.dateIso) || [] : [];

            return (
              <div
                key={cell.dateIso ?? `empty-${index}`}
                className={`min-h-[128px] p-2 transition-colors ${
                  cell.dateIso
                    ? isToday
                      ? 'bg-[#0F294A]/[0.025]'
                      : 'bg-white hover:bg-slate-50/40'
                    : 'bg-slate-50/60'
                }`}
              >
                {cell.dateIso && (
                  <>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono text-xs font-medium tabular-nums ${
                          isToday
                            ? 'rounded bg-[#0F294A] px-1.5 py-0.5 text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                      {canEditContent && (
                        <button
                          type="button"
                          onClick={() => onAddPostOnDate(cell.dateIso!)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-[#0F294A] transition-colors"
                          title={`Add post on ${cell.dateIso}`}
                          aria-label={`Add post on ${cell.dateIso}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <div className="mt-1.5 space-y-1.5">
                      {/* Johor Holiday & Festival Overlays */}
                      {dayHolidays.map((holiday) => {
                        const styles = getHolidayStyle(holiday);
                        return (
                          <div
                            key={holiday.id}
                            className={`group rounded border px-1.5 py-1 text-[11px] leading-snug ${styles.container}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span
                                className={`font-medium line-clamp-2 ${styles.label}`}
                                title={`${holiday.name} (${styles.typeText})`}
                              >
                                {holiday.name}
                              </span>
                              {canEditContent && (
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onPlanWishingPost(holiday)}
                                    className={`rounded px-1 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${styles.button}`}
                                    title={`Plan Facebook wishing post for ${holiday.name}`}
                                    aria-label={`Plan Facebook wishing post for ${holiday.name}`}
                                  >
                                    + FB
                                  </button>
                                  {holiday.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteCustomHoliday(holiday.id)}
                                      className="rounded p-0.5 text-amber-700/70 hover:bg-red-100 hover:text-red-700 transition-colors"
                                      title={`Remove custom holiday ${holiday.name}`}
                                      aria-label={`Remove custom holiday ${holiday.name}`}
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* Content Calendar Posts (Imported CSV + User Planned) */}
                      {dayPosts.map((post) =>
                        canEditContent ? (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => onEditPost(post)}
                            className="block w-full rounded border border-slate-200 bg-slate-50/90 px-2 py-1.5 text-left hover:border-[#1D5B9B] hover:bg-white transition-colors"
                          >
                            <div className="truncate text-[11px] font-medium text-[#0F294A]">
                              {post.topic}
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                              <span className="truncate">
                                {post.pic || post.criteria || 'Post'}
                              </span>
                              <span
                                className={`shrink-0 font-medium ${statusColorClass(post.status)}`}
                              >
                                {post.status}
                              </span>
                            </div>
                          </button>
                        ) : (
                          <div
                            key={post.id}
                            className="block w-full rounded border border-slate-200 bg-slate-50/90 px-2 py-1.5 text-left"
                          >
                            <div className="truncate text-[11px] font-medium text-[#0F294A]">
                              {post.topic}
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                              <span className="truncate">
                                {post.pic || post.criteria || 'Post'}
                              </span>
                              <span
                                className={`shrink-0 font-medium ${statusColorClass(post.status)}`}
                              >
                                {post.status}
                              </span>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Festivals (Next 60 Days) Sidebar Widget */}
      <aside
        aria-label="Upcoming Festivals Next 60 Days"
        className="rounded-lg border border-slate-200 bg-white overflow-hidden"
      >
        <div className="border-b border-slate-200 px-4 py-3.5">
          <h3 className="text-sm font-semibold text-[#0F294A]">
            Upcoming Festivals (Next 60 Days)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Johor public holidays &amp; custom dates from {formatShortDisplayDate(todayIso)}
          </p>
        </div>

        {upcomingFestivals.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-xs font-medium text-slate-700">
              No holidays in the next 60 days
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Add a custom festival or company milestone to plan ahead.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {upcomingFestivals.map((holiday) => {
              const daysAway = diffDaysIso(todayIso, holiday.date);
              const styles = getHolidayStyle(holiday);
              const alreadyPlanned = hasExistingWishingPost(holiday, allPostsForDetection);
              const [hYear, hMonth] = holiday.date.split('-').map(Number);

              const countdownLabel =
                daysAway === 0
                  ? 'Today'
                  : daysAway === 1
                    ? 'Tomorrow'
                    : `In ${daysAway} days`;

              return (
                <li key={holiday.id} className="px-4 py-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToYearMonth(hYear, hMonth - 1)}
                      className="min-w-0 text-left group"
                      title="Jump to this month on calendar"
                    >
                      <div className="text-xs font-semibold text-[#0F294A] group-hover:text-[#1D5B9B] transition-colors">
                        {holiday.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">
                          {formatShortDisplayDate(holiday.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{countdownLabel}</span>
                      </div>
                      <div className={`mt-0.5 text-[11px] font-medium ${styles.typeColor}`}>
                        {styles.typeText}
                      </div>
                    </button>

                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {canEditContent && (
                        <button
                          type="button"
                          onClick={() => onPlanWishingPost(holiday)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F294A] hover:border-[#1D5B9B] hover:bg-[#0F294A] hover:text-white transition-colors whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          Plan FB Post
                        </button>
                      )}
                      {alreadyPlanned && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Post planned
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {canEditContent && (
          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3">
            <button
              type="button"
              onClick={onOpenAddCustomHoliday}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 transition-colors"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              + Add Custom Holiday / Festival
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
