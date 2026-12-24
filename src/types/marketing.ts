export type ChannelKey =
  | 'Email (MailChimp)'
  | 'Facebook'
  | 'WhatsApp'
  | 'TJW Website'
  | 'LinkedIn';

export const ALL_CHANNELS: ChannelKey[] = [
  'Email (MailChimp)',
  'Facebook',
  'WhatsApp',
  'TJW Website',
  'LinkedIn',
];

export const CHANNEL_SHORT_LABELS: Record<ChannelKey, string> = {
  'Email (MailChimp)': 'Email',
  Facebook: 'Facebook',
  WhatsApp: 'WhatsApp',
  'TJW Website': 'Website',
  LinkedIn: 'LinkedIn',
};

export type PostStatus = 'Idea' | 'Planned' | 'Drafting' | 'Scheduled' | 'Published';

export const ALL_POST_STATUSES: PostStatus[] = [
  'Idea',
  'Planned',
  'Drafting',
  'Scheduled',
  'Published',
];

export interface ContentPost {
  id: string;
  postingDate: string; // YYYY-MM-DD or '' when TBC
  sourceSheet?: string; // e.g. "DEC 2026"
  criteria: string;
  topic: string;
  pic: string;
  channels: ChannelKey[];
  status: PostStatus;
  notes: string;
}

export interface FacebookEntry {
  id: string;
  topic: string;
  month: string; // e.g. "Dec" or "Dec 2026"
  date: string; // YYYY-MM-DD
  reach: number;
  likesSharesComments: number;
  engagement: number;
}

export interface EmailEntry {
  id: string;
  topic: string;
  link: string;
  date: string; // YYYY-MM-DD
  goal: string;
  targetMarket: string;
  usp: string;
  timeFrame: string;
  reach: number;
  engagements: number;
  enquiryCount: number;
  enquiryNotes: string;
}

export interface WhatsAppEntry {
  id: string;
  topic: string;
  date: string; // YYYY-MM-DD
  communityMembers: number;
  enquiryCount: number;
  leadNotes: string;
}

export type ReviewReplyStatus = 'Replied' | 'Pending' | 'Drafting';

export const ALL_REPLY_STATUSES: ReviewReplyStatus[] = [
  'Replied',
  'Pending',
  'Drafting',
];

export interface GoogleReviewEntry {
  id: string;
  date: string; // YYYY-MM-DD
  reviewerName: string;
  rating: number; // 1 to 5
  reviewSummary: string;
  replyStatus: ReviewReplyStatus;
}

export interface MarketingSettings {
  pics: string[];
  criteriaTags: string[];
  targetMarkets: string[];
  facebookFollowers: number;
  emailAudience: number;
  whatsappMembers: number;
}

export type HolidayCategory = 'public_holiday' | 'festival' | 'johor_state' | 'custom';

export interface JohorHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  category: HolidayCategory;
  suggestedCriteria: string;
  isCustom?: boolean;
}

export interface MarketingHubData {
  schemaVersion: number;
  posts: ContentPost[];
  facebook: FacebookEntry[];
  email: EmailEntry[];
  whatsapp: WhatsAppEntry[];
  googleReviews: GoogleReviewEntry[];
  customHolidays: JohorHoliday[];
  settings: MarketingSettings;
}

export type MainTab = 'dashboard' | 'calendar' | 'blueprint' | 'audit' | 'settings';
export type BlueprintSubTab = 'facebook' | 'email' | 'whatsapp' | 'reviews';

export function calcEngagementRate(engagement: number, reach: number): number {
  if (!reach || reach <= 0) return 0;
  return (engagement / reach) * 100;
}

export function formatMonthLabel(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length < 2) return isoDate;
  const year = Number(parts[0]);
  const monthIndex = Number(parts[1]) - 1;
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  if (monthIndex < 0 || monthIndex > 11 || Number.isNaN(year)) return isoDate;
  return `${monthNames[monthIndex]} ${year}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
