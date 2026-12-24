import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CalendarDays } from 'lucide-react';
import {
  ALL_CHANNELS,
  BlueprintSubTab,
  CHANNEL_SHORT_LABELS,
  MainTab,
  MarketingHubData,
  calcEngagementRate,
  formatMonthLabel,
} from '../types/marketing';

interface DashboardViewProps {
  data: MarketingHubData;
  canEditContent?: boolean;
  onNavigateTab: (tab: MainTab, blueprintSubTab?: BlueprintSubTab) => void;
  onOpenAddPost: () => void;
}

const MONTH_OPTIONS = [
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

function getStatusTextClass(status: string): string {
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

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  canEditContent = true,
  onNavigateTab,
  onOpenAddPost,
}) => {
  const now = useMemo(() => new Date(), []);
  const currentYear = String(now.getFullYear());
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [selectedYear, setSelectedYear] = useState<string>(
    ['2025', '2026', '2027'].includes(currentYear) ? currentYear : '2026'
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);

  const scheduledPostsMetrics = useMemo(() => {
    const inPeriod = data.posts.filter((p) => {
      if (!p.postingDate) return false;
      const [y, m] = p.postingDate.split('-');
      const matchYear = selectedYear === 'all' || y === selectedYear;
      const matchMonth = selectedMonth === 'all' || m === selectedMonth;
      return matchYear && matchMonth;
    });
    const scheduledOrPublished = inPeriod.filter(
      (p) => p.status === 'Scheduled' || p.status === 'Published'
    );
    const totalScheduledYear = data.posts.filter((p) => {
      const [y] = p.postingDate.split('-');
      return (selectedYear === 'all' || y === selectedYear) && p.status === 'Scheduled';
    }).length;
    return {
      periodTotal: inPeriod.length,
      scheduledCount: scheduledOrPublished.length,
      yearScheduledCount: totalScheduledYear,
    };
  }, [data.posts, selectedYear, selectedMonth]);

  const totalEnquiries = useMemo(() => {
    const waTotal = data.whatsapp.reduce((sum, item) => sum + (Number(item.enquiryCount) || 0), 0);
    const emailTotal = data.email.reduce((sum, item) => sum + (Number(item.enquiryCount) || 0), 0);
    return {
      total: waTotal + emailTotal,
      waTotal,
      emailTotal,
    };
  }, [data.whatsapp, data.email]);

  const channelChartData = useMemo(() => {
    return ALL_CHANNELS.map((channel) => {
      const count = data.posts.filter((post) => {
        if (!post.channels.includes(channel)) return false;
        if (selectedYear !== 'all' && !post.postingDate.startsWith(selectedYear)) return false;
        return true;
      }).length;
      return {
        channel: CHANNEL_SHORT_LABELS[channel],
        fullName: channel,
        posts: count,
      };
    });
  }, [data.posts, selectedYear]);

  const monthlyEngagementData = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        label: string;
        fbEngagement: number;
        fbReach: number;
        emailEngagement: number;
        emailReach: number;
      }
    >();

    const ensureBucket = (isoDate: string) => {
      const key = isoDate ? isoDate.slice(0, 7) : '2026-01';
      if (!map.has(key)) {
        map.set(key, {
          monthKey: key,
          label: formatMonthLabel(`${key}-01`),
          fbEngagement: 0,
          fbReach: 0,
          emailEngagement: 0,
          emailReach: 0,
        });
      }
      return map.get(key)!;
    };

    for (const fb of data.facebook) {
      if (!fb.date || fb.date < '2024-01-01') continue;
      const bucket = ensureBucket(fb.date);
      bucket.fbEngagement += Number(fb.engagement) || 0;
      bucket.fbReach += Number(fb.reach) || 0;
    }

    for (const em of data.email) {
      if (!em.date || em.date < '2024-01-01') continue;
      const bucket = ensureBucket(em.date);
      bucket.emailEngagement += Number(em.engagements) || 0;
      bucket.emailReach += Number(em.reach) || 0;
    }

    return Array.from(map.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-12)
      .map((item) => ({
        month: item.label,
        Facebook: item.fbEngagement,
        Email: item.emailEngagement,
        totalEngagement: item.fbEngagement + item.emailEngagement,
        fbRate: Number(calcEngagementRate(item.fbEngagement, item.fbReach).toFixed(2)),
        emailRate: Number(calcEngagementRate(item.emailEngagement, item.emailReach).toFixed(2)),
      }));
  }, [data.facebook, data.email]);

  const upcomingPosts = useMemo(() => {
    const todayIso = now.toISOString().slice(0, 10);
    const scheduledDated = data.posts
      .filter(
        (p) =>
          (p.status === 'Scheduled' || p.status === 'Planned') &&
          p.postingDate &&
          p.postingDate >= todayIso
      )
      .sort((a, b) => a.postingDate.localeCompare(b.postingDate));

    const scheduledUndated = data.posts.filter(
      (p) => (p.status === 'Scheduled' || p.status === 'Planned') && !p.postingDate
    );

    const combined = [...scheduledDated, ...scheduledUndated];
    if (combined.length >= 7) {
      return combined.slice(0, 7);
    }

    const existingIds = new Set(combined.map((p) => p.id));
    const fallback = data.posts
      .filter(
        (p) =>
          !existingIds.has(p.id) &&
          (p.status === 'Scheduled' || p.status === 'Planned' || p.status === 'Drafting')
      )
      .sort((a, b) => (b.postingDate || '').localeCompare(a.postingDate || ''));

    return [...combined, ...fallback].slice(0, 7);
  }, [data.posts, now]);

  const periodLabel =
    selectedMonth === 'all'
      ? selectedYear === 'all'
        ? 'All Years'
        : selectedYear
      : `${MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label.slice(0, 3) ?? ''} ${
          selectedYear === 'all' ? 'All Years' : selectedYear
        }`;

  return (
    <div className="space-y-6">
      {/* Period Selector Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F294A]">
            Marketing Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Monthly publishing velocity, audience reach, and lead enquiries across TJW channels.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter dashboard month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            {MONTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter dashboard year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1D5B9B] focus:outline-none"
          >
            <option value="all">All Years</option>
            <option value="2024">2024</option>
            <option value="2025">2025</option>
            <option value="2026">2026</option>
            <option value="2027">2027</option>
          </select>
        </div>
      </div>

      {/* Top 5 KPI Strip — single flat hairline-divided surface */}
      <section
        aria-label="Key Performance Indicators"
        className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x"
      >
        <button
          type="button"
          onClick={() => onNavigateTab('calendar')}
          className="flex flex-col justify-between p-5 text-left hover:bg-slate-50/70 transition-colors"
        >
          <span className="text-xs font-medium text-slate-500">
            Scheduled Posts ({periodLabel})
          </span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {scheduledPostsMetrics.periodTotal.toLocaleString()}
            </span>
          </div>
          <span className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {scheduledPostsMetrics.yearScheduledCount} upcoming in {selectedYear === 'all' ? 'calendar' : selectedYear}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('blueprint', 'facebook')}
          className="flex flex-col justify-between p-5 text-left hover:bg-slate-50/70 transition-colors border-t border-slate-200 sm:border-t-0 sm:border-l lg:border-l-0"
        >
          <span className="text-xs font-medium text-slate-500">Facebook Followers</span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {data.settings.facebookFollowers.toLocaleString()}
            </span>
          </div>
          <span className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {data.facebook.length} tracked posts
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('blueprint', 'email')}
          className="flex flex-col justify-between p-5 text-left hover:bg-slate-50/70 transition-colors border-t border-slate-200 lg:border-t-0"
        >
          <span className="text-xs font-medium text-slate-500">Email Audience</span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {data.settings.emailAudience.toLocaleString()}
            </span>
          </div>
          <span className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {data.email.length} MailChimp campaigns
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('blueprint', 'whatsapp')}
          className="flex flex-col justify-between p-5 text-left hover:bg-slate-50/70 transition-colors border-t border-slate-200 sm:border-l lg:border-t-0 lg:border-l-0"
        >
          <span className="text-xs font-medium text-slate-500">WhatsApp Community</span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {data.settings.whatsappMembers.toLocaleString()}
            </span>
          </div>
          <span className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {data.whatsapp.length} broadcasts logged
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('blueprint', 'whatsapp')}
          className="flex flex-col justify-between p-5 text-left hover:bg-slate-50/70 transition-colors border-t border-slate-200 lg:border-t-0"
        >
          <span className="text-xs font-medium text-slate-500">Total Enquiries</span>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {totalEnquiries.total.toLocaleString()}
            </span>
          </div>
          <span className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {totalEnquiries.waTotal} WhatsApp · {totalEnquiries.emailTotal} Email
          </span>
        </button>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Posts by Channel */}
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4 pb-5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0F294A]">Posts by Channel</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution across TJW publishing channels ({selectedYear === 'all' ? 'All Years' : selectedYear})
              </p>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channelChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="channel"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15, 41, 74, 0.08)',
                  }}
                  formatter={(value: unknown) => [`${value} posts`, 'Scheduled / Published']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName || ''
                  }
                />
                <Bar dataKey="posts" fill="#0F294A" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Engagement Trend */}
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0F294A]">
                Monthly Engagement Trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Combined MailChimp & Facebook engagement interactions by month
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-xs bg-[#0F294A]" aria-hidden="true" />
                Email
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-xs bg-[#2B73B9]" aria-hidden="true" />
                Facebook
              </span>
            </div>
          </div>

          <div className="h-[250px] w-full">
            {monthlyEngagementData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={monthlyEngagementData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 41, 74, 0.08)',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Email"
                    name="Email Engagements"
                    stroke="#0F294A"
                    strokeWidth={2.2}
                    dot={{ r: 3.5, fill: '#0F294A' }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Facebook"
                    name="Facebook Engagements"
                    stroke="#2B73B9"
                    strokeWidth={2.2}
                    dot={{ r: 3.5, fill: '#2B73B9' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Log Facebook or Email entries in the Digital Blueprint Tracker to view monthly trends.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Upcoming Posts (Next 7 Scheduled Items) */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#0F294A]">Upcoming Posts</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Next {upcomingPosts.length} scheduled items on the TJW content calendar
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('calendar')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D5B9B] hover:text-[#0F294A] transition-colors whitespace-nowrap"
          >
            Open Content Calendar
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {upcomingPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <CalendarDays className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">No upcoming posts scheduled</p>
            <p className="mt-1 text-xs text-slate-500">
              Schedule your next tax reminder, e-Invoice guide, or company update to see it here.
            </p>
            {canEditContent && (
              <button
                type="button"
                onClick={onOpenAddPost}
                className="mt-4 rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
              >
                Add First Post
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3">Topic</th>
                  <th className="px-4 py-3 whitespace-nowrap">Criteria</th>
                  <th className="px-4 py-3 whitespace-nowrap">PIC</th>
                  <th className="px-4 py-3">Channels</th>
                  <th className="px-6 py-3 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {upcomingPosts.map((post) => (
                  <tr
                    key={post.id}
                    onClick={() => onNavigateTab('calendar')}
                    className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {post.postingDate || 'TBC'}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      <div className="max-w-md truncate">{post.topic}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {post.criteria || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {post.pic || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {post.channels.length > 0
                        ? post.channels.map((ch) => CHANNEL_SHORT_LABELS[ch]).join(' · ')
                        : '—'}
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right text-xs font-medium whitespace-nowrap ${getStatusTextClass(
                        post.status
                      )}`}
                    >
                      {post.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
