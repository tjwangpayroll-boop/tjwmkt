import * as XLSX from 'xlsx';
import {
  ALL_CHANNELS,
  ALL_POST_STATUSES,
  ALL_REPLY_STATUSES,
  ChannelKey,
  ContentPost,
  EmailEntry,
  FacebookEntry,
  GoogleReviewEntry,
  PostStatus,
  ReviewReplyStatus,
  WhatsAppEntry,
  calcEngagementRate,
  createId,
  formatMonthLabel,
} from '../types/marketing';

export const ATTACHED_TJW_CSV_PATHS = {
  calendar: '/assets/aistudio/tjw_content_calendar_2025_2026_a0e1bf43.csv',
  facebook: '/assets/aistudio/tjw_blueprint_facebook_17ceb636.csv',
  email: '/assets/aistudio/tjw_blueprint_email_926b8153.csv',
  whatsapp: '/assets/aistudio/tjw_blueprint_whatsapp_a0759a96.csv',
} as const;

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPostsToCsv(posts: ContentPost[], filename = 'tjw-content-calendar.csv'): void {
  const headers = [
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
  ];
  const rows = posts.map((post) => [
    post.postingDate,
    post.criteria,
    post.topic,
    post.pic,
    post.channels.includes('Email (MailChimp)') ? 'True' : 'False',
    post.channels.includes('Facebook') ? 'True' : 'False',
    post.channels.includes('WhatsApp') ? 'True' : 'False',
    post.channels.includes('TJW Website') ? 'True' : 'False',
    post.channels.includes('LinkedIn') ? 'True' : 'False',
    post.status,
    post.notes,
  ]);
  downloadCsv(filename, headers, rows);
}

export function exportFacebookToCsv(entries: FacebookEntry[]): void {
  const headers = [
    'Topic',
    'Month',
    'Date',
    'Reach (views)',
    'Likes/Shares/Comments',
    'Engagement',
    'Engagement %',
  ];
  const rows = entries.map((e) => [
    e.topic,
    e.month,
    e.date,
    e.reach,
    e.likesSharesComments,
    e.engagement,
    `${calcEngagementRate(e.engagement, e.reach).toFixed(2)}%`,
  ]);
  downloadCsv('tjw-facebook-blueprint.csv', headers, rows);
}

export function exportEmailToCsv(entries: EmailEntry[]): void {
  const headers = [
    'Topic',
    'Link',
    'Date',
    'Goal',
    'Target Market',
    'USP',
    'Time Frame',
    'Reach',
    'Engagements',
    'Engagement %',
    'Enquiry Count',
    'Enquiry/Lead Notes',
  ];
  const rows = entries.map((e) => [
    e.topic,
    e.link,
    e.date,
    e.goal,
    e.targetMarket,
    e.usp,
    e.timeFrame,
    e.reach || '',
    e.engagements || '',
    e.reach > 0 ? `${calcEngagementRate(e.engagements, e.reach).toFixed(2)}%` : '',
    e.enquiryCount || '',
    e.enquiryNotes,
  ]);
  downloadCsv('tjw-email-mailchimp-blueprint.csv', headers, rows);
}

export function exportWhatsAppToCsv(entries: WhatsAppEntry[]): void {
  const headers = [
    'Topic',
    'Date',
    'Community Members',
    'Enquiry Count',
    'Company/Lead Notes',
  ];
  const rows = entries.map((e) => [
    e.topic,
    e.date,
    e.communityMembers,
    e.enquiryCount,
    e.leadNotes,
  ]);
  downloadCsv('tjw-whatsapp-blueprint.csv', headers, rows);
}

export function exportReviewsToCsv(entries: GoogleReviewEntry[]): void {
  const headers = ['Date', 'Reviewer Name', 'Rating', 'Review Summary', 'Reply Status'];
  const rows = entries.map((e) => [
    e.date,
    e.reviewerName,
    e.rating,
    e.reviewSummary,
    e.replyStatus,
  ]);
  downloadCsv('tjw-google-reviews.csv', headers, rows);
}

export function parseCsvText(csvText: string): Record<string, unknown>[] {
  const workbook = XLSX.read(csvText, { type: 'string', raw: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
}

export async function readSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
  if (isCsv) {
    const text = await file.text();
    return parseCsvText(text);
  }
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('No worksheets found in the uploaded file.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
}

function normalizeHeader(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getField(row: Record<string, unknown>, candidates: string[]): string {
  const normalizedMap = new Map<string, unknown>();
  for (const [key, val] of Object.entries(row)) {
    normalizedMap.set(normalizeHeader(key), val);
  }
  for (const candidate of candidates) {
    const val = normalizedMap.get(normalizeHeader(candidate));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseNumber(val: string, fallback = 0): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function parseOptionalIsoDate(val: string): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === 'tbc') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const slashMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    const mm = String(Math.min(12, Math.max(1, month))).padStart(2, '0');
    const dd = String(Math.min(31, Math.max(1, day))).padStart(2, '0');
    return `${y}-${mm}-${dd}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

function isTruthyFlag(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return ['yes', 'y', 'true', '1', 'x', '✓', 'checked', 'on'].includes(lower);
}

function normalizeCriteriaLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'e-invoice' || lower === 'e-invoice sharing') return 'E-invoice';
  if (lower === 'public holiday') return 'Public Holiday';
  if (lower === 'company event' || lower === 'company activity') return 'Company Event';
  if (lower === 'new regulations' || lower === 'new regulation') return 'New Regulation';
  if (lower === 'perkeso' || lower === 'perkeso sharing') return 'Perkeso';
  if (lower === 'tax sharing' || lower === 'tax knowledge' || lower === 'tax relief') {
    return 'Tax Sharing';
  }
  if (lower === 'useful info') return 'Useful info';
  if (lower === 'festival' || lower === 'chinese festival') return 'Festival';
  if (lower === 'reminder' || lower === 'notice') return 'Reminder';
  if (lower === 'news' || lower === 'latest news' || lower === 'tjw news' || lower === 'ros news' || lower === 'kwsp news') {
    return 'News';
  }
  return trimmed;
}

export function mapRowsToPosts(
  rows: Record<string, unknown>[],
  _defaultCriteria = '',
  _defaultPic = ''
): ContentPost[] {
  const todayIso = new Date().toISOString().slice(0, 10);

  return rows
    .map((row): ContentPost | null => {
      const topic = getField(row, ['Topic', 'Title', 'Content Topic', 'Post Topic', 'Subject']);
      if (!topic) return null;

      const sourceSheet = getField(row, ['Source_Sheet', 'Source Sheet', 'Sheet']);
      const dateStr = getField(row, ['Posting_Date', 'Posting Date', 'Date', 'Publish Date', 'Scheduled Date']);
      const postingDate = parseOptionalIsoDate(dateStr);

      const rawCriteria = getField(row, ['Criteria', 'Category', 'Tag', 'Type']);
      const criteria = normalizeCriteriaLabel(rawCriteria) || _defaultCriteria;

      const pic = getField(row, ['Assigned PIC', 'PIC', 'Owner', 'Assignee']) || _defaultPic;
      const baseNotes = getField(row, ['Notes/Links', 'Notes', 'Links', 'Remarks', 'Link']);
      const rawStatus = getField(row, ['Status', 'State']);

      const channels: ChannelKey[] = [];
      const combinedChannels = getField(row, ['Channels', 'Channel', 'Platform', 'Platforms']);
      if (combinedChannels) {
        const lower = combinedChannels.toLowerCase();
        if (lower.includes('email') || lower.includes('mailchimp')) channels.push('Email (MailChimp)');
        if (lower.includes('facebook') || lower.includes('fb')) channels.push('Facebook');
        if (lower.includes('whatsapp') || lower.includes('wa')) channels.push('WhatsApp');
        if (lower.includes('website') || lower.includes('web') || lower.includes('tjw')) channels.push('TJW Website');
        if (lower.includes('linkedin')) channels.push('LinkedIn');
      }

      const channelColumns: Array<[ChannelKey, string[]]> = [
        ['Email (MailChimp)', ['Email_MailChimp', 'Email (MailChimp)', 'Email', 'MailChimp']],
        ['Facebook', ['Facebook', 'FB']],
        ['WhatsApp', ['WhatsApp', 'WA']],
        ['TJW Website', ['TJW_Website', 'TJW Website', 'Website', 'Web']],
        ['LinkedIn', ['LinkedIn']],
      ];
      for (const [channelKey, cols] of channelColumns) {
        if (!channels.includes(channelKey) && isTruthyFlag(getField(row, cols))) {
          channels.push(channelKey);
        }
      }

      let status: PostStatus = 'Idea';
      let notes = baseNotes;
      const matchedStatus = ALL_POST_STATUSES.find(
        (s) => s.toLowerCase() === rawStatus.toLowerCase()
      );
      if (matchedStatus) {
        status = matchedStatus;
      } else if (rawStatus.toLowerCase().includes('pending') || rawStatus.toLowerCase().includes('review')) {
        status = 'Drafting';
        notes = notes ? `${rawStatus} | ${notes}` : rawStatus;
      } else if (rawStatus.toLowerCase() === 'planned') {
        if (!postingDate && channels.length === 0) {
          status = 'Idea';
        } else if (!postingDate || postingDate >= todayIso) {
          status = 'Scheduled';
        } else {
          status = 'Published';
        }
      } else if (postingDate && postingDate >= todayIso) {
        status = 'Scheduled';
      } else if (postingDate) {
        status = 'Published';
      }

      return {
        id: createId('post'),
        postingDate,
        sourceSheet: sourceSheet || undefined,
        criteria,
        topic,
        pic,
        channels,
        status,
        notes,
      };
    })
    .filter((item): item is ContentPost => item !== null);
}

export function mapRowsToFacebook(rows: Record<string, unknown>[]): FacebookEntry[] {
  return rows
    .map((row) => {
      const topic = getField(row, ['Topic', 'Post', 'Post Topic', 'Title', 'Content']);
      if (!topic) return null;
      const date = parseOptionalIsoDate(getField(row, ['Date', 'Posting Date', 'Published Date']));
      const month = getField(row, ['Month']) || (date ? formatMonthLabel(date) : '');
      const reach = parseNumber(getField(row, ['Reach (views)', 'Reach', 'Views', 'Impressions']));

      const combinedRaw = getField(row, [
        'Likes_Shares_Comments',
        'Likes/Shares/Comments',
        'Likes Shares Comments',
        'Interactions',
      ]);
      let likesSharesComments = 0;
      if (combinedRaw) {
        const parts = combinedRaw.split(/[/,|]/).map((p) => parseNumber(p));
        likesSharesComments = parts.reduce((sum, n) => sum + n, 0);
      } else {
        likesSharesComments =
          parseNumber(getField(row, ['Likes', 'Reactions'])) +
          parseNumber(getField(row, ['Shares'])) +
          parseNumber(getField(row, ['Comments']));
      }

      const explicitEngagement = parseNumber(
        getField(row, ['Engagement', 'Engagements', 'Total Engagement']),
        -1
      );
      const engagement = explicitEngagement >= 0 ? explicitEngagement : likesSharesComments;

      return {
        id: createId('fb'),
        topic,
        month,
        date,
        reach,
        likesSharesComments,
        engagement,
      };
    })
    .filter((item): item is FacebookEntry => item !== null);
}

export function mapRowsToEmail(
  rows: Record<string, unknown>[],
  defaultMarket = 'Sdn Bhd'
): EmailEntry[] {
  return rows
    .map((row) => {
      const topic = getField(row, ['Topic', 'Campaign', 'Subject', 'Title']);
      if (!topic) return null;
      const date = parseOptionalIsoDate(getField(row, ['Date', 'Send Date', 'Sent Date']));
      const reach = parseNumber(getField(row, ['Reach', 'Recipients', 'Sent', 'Delivered']));
      const engagements = parseNumber(getField(row, ['Engagements', 'Engagement', 'Opens', 'Clicks']));
      const enquiryNotes = getField(row, [
        'Enquiry_Notes',
        'Enquiry/Lead Notes',
        'Enquiry Notes',
        'Lead Notes',
        'Notes',
      ]);
      const rawEnquiryCount = getField(row, ['Enquiry_Count', 'Enquiry Count', 'Enquiries', 'Leads']);
      const enquiryCount = rawEnquiryCount
        ? parseNumber(rawEnquiryCount)
        : enquiryNotes
          ? 1
          : 0;

      return {
        id: createId('em'),
        topic,
        link: getField(row, ['Link', 'URL', 'Campaign Link']),
        date,
        goal: getField(row, ['Goal', 'Objective']),
        targetMarket:
          getField(row, ['Target_Market', 'Target Market', 'Market', 'Segment', 'Audience']) ||
          defaultMarket,
        usp: getField(row, ['USP', 'Key Message', 'Value Proposition']),
        timeFrame:
          getField(row, ['Time_Frame', 'Time Frame', 'Timeframe', 'Period', 'Month']) ||
          (date ? formatMonthLabel(date) : ''),
        reach,
        engagements,
        enquiryCount,
        enquiryNotes,
      };
    })
    .filter((item): item is EmailEntry => item !== null);
}

export function mapRowsToWhatsApp(
  rows: Record<string, unknown>[],
  defaultMembers = 242
): WhatsAppEntry[] {
  return rows
    .map((row) => {
      const topic = getField(row, ['Topic', 'Broadcast', 'Message Topic', 'Title']);
      if (!topic) return null;
      const date = parseOptionalIsoDate(getField(row, ['Date', 'Send Date', 'Broadcast Date']));
      return {
        id: createId('wa'),
        topic,
        date,
        communityMembers: parseNumber(
          getField(row, ['Community_Members', 'Community Members', 'Members', 'Audience', 'Group Size']),
          defaultMembers
        ),
        enquiryCount: parseNumber(getField(row, ['Enquiries', 'Enquiry_Count', 'Enquiry Count', 'Leads'])),
        leadNotes: getField(row, ['Lead_Notes', 'Company/Lead Notes', 'Lead Notes', 'Company Notes', 'Notes']),
      };
    })
    .filter((item): item is WhatsAppEntry => item !== null);
}

export function mapRowsToReviews(rows: Record<string, unknown>[]): GoogleReviewEntry[] {
  return rows
    .map((row) => {
      const reviewerName = getField(row, ['Reviewer Name', 'Reviewer', 'Author', 'Name', 'Client']);
      const reviewSummary = getField(row, ['Review Summary', 'Summary', 'Review', 'Comment', 'Feedback']);
      if (!reviewerName && !reviewSummary) return null;
      const date = parseOptionalIsoDate(getField(row, ['Date', 'Review Date']));
      const ratingRaw = parseNumber(getField(row, ['Rating', 'Stars', 'Score']), 5);
      const rating = Math.min(5, Math.max(1, Math.round(ratingRaw)));
      const rawStatus = getField(row, ['Reply Status', 'Status', 'Replied']);
      const matchedStatus = ALL_REPLY_STATUSES.find(
        (s) => s.toLowerCase() === rawStatus.toLowerCase()
      );
      const replyStatus: ReviewReplyStatus =
        matchedStatus || (rawStatus.toLowerCase() === 'yes' ? 'Replied' : 'Pending');

      return {
        id: createId('gr'),
        date,
        reviewerName: reviewerName || 'Anonymous Client',
        rating,
        reviewSummary,
        replyStatus,
      };
    })
    .filter((item): item is GoogleReviewEntry => item !== null);
}

export async function loadAttachedTjwCsvDatasets(): Promise<{
  posts: ContentPost[];
  facebook: FacebookEntry[];
  email: EmailEntry[];
  whatsapp: WhatsAppEntry[];
}> {
  const [calendarText, facebookText, emailText, whatsappText] = await Promise.all([
    fetch(ATTACHED_TJW_CSV_PATHS.calendar).then((r) => {
      if (!r.ok) throw new Error('Failed to load content calendar CSV');
      return r.text();
    }),
    fetch(ATTACHED_TJW_CSV_PATHS.facebook).then((r) => {
      if (!r.ok) throw new Error('Failed to load Facebook blueprint CSV');
      return r.text();
    }),
    fetch(ATTACHED_TJW_CSV_PATHS.email).then((r) => {
      if (!r.ok) throw new Error('Failed to load Email blueprint CSV');
      return r.text();
    }),
    fetch(ATTACHED_TJW_CSV_PATHS.whatsapp).then((r) => {
      if (!r.ok) throw new Error('Failed to load WhatsApp blueprint CSV');
      return r.text();
    }),
  ]);

  return {
    posts: mapRowsToPosts(parseCsvText(calendarText)),
    facebook: mapRowsToFacebook(parseCsvText(facebookText)),
    email: mapRowsToEmail(parseCsvText(emailText)),
    whatsapp: mapRowsToWhatsApp(parseCsvText(whatsappText)),
  };
}

export function ensureValidChannels(channels: ChannelKey[]): ChannelKey[] {
  return channels.filter((c) => ALL_CHANNELS.includes(c));
}
