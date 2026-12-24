import { DEFAULT_MARKETING_DATA } from '../data/seedData';
import { FacebookEntry, MarketingHubData } from '../types/marketing';

const STORAGE_KEY = 'tjw_marketing_hub_data_v2';

/**
 * Repository contract designed so localStorage can later be swapped
 * for a Turso / libSQL API client without changing UI components.
 */
export interface MarketingRepository {
  hasSavedDataSync(): boolean;
  loadSync(): MarketingHubData;
  saveSync(data: MarketingHubData): void;
  resetSync(): MarketingHubData;
  exportSnapshot(data: MarketingHubData): string;
  parseSnapshot(rawJson: string): MarketingHubData;
}

function normalizeFacebookEntries(raw: unknown): FacebookEntry[] {
  if (!Array.isArray(raw)) return DEFAULT_MARKETING_DATA.facebook;
  return raw.map((item) => {
    const rec = item as Partial<FacebookEntry> & {
      likes?: number;
      shares?: number;
      comments?: number;
    };
    const lsc =
      typeof rec.likesSharesComments === 'number'
        ? rec.likesSharesComments
        : (Number(rec.likes) || 0) + (Number(rec.shares) || 0) + (Number(rec.comments) || 0);
    return {
      id: rec.id || `fb_${Math.random().toString(36).slice(2, 8)}`,
      topic: rec.topic || '',
      month: rec.month || '',
      date: rec.date || '',
      reach: Number(rec.reach) || 0,
      likesSharesComments: lsc,
      engagement: Number(rec.engagement) || 0,
    };
  });
}

function mergeWithDefaults(parsed: Partial<MarketingHubData>): MarketingHubData {
  return {
    schemaVersion: 2,
    posts: Array.isArray(parsed.posts) ? parsed.posts : DEFAULT_MARKETING_DATA.posts,
    facebook: normalizeFacebookEntries(parsed.facebook),
    email: Array.isArray(parsed.email) ? parsed.email : DEFAULT_MARKETING_DATA.email,
    whatsapp: Array.isArray(parsed.whatsapp) ? parsed.whatsapp : DEFAULT_MARKETING_DATA.whatsapp,
    googleReviews: Array.isArray(parsed.googleReviews)
      ? parsed.googleReviews
      : DEFAULT_MARKETING_DATA.googleReviews,
    customHolidays: Array.isArray(parsed.customHolidays) ? parsed.customHolidays : [],
    settings: {
      pics:
        Array.isArray(parsed.settings?.pics) && parsed.settings.pics.length > 0
          ? parsed.settings.pics
          : DEFAULT_MARKETING_DATA.settings.pics,
      criteriaTags:
        Array.isArray(parsed.settings?.criteriaTags) && parsed.settings.criteriaTags.length > 0
          ? parsed.settings.criteriaTags
          : DEFAULT_MARKETING_DATA.settings.criteriaTags,
      targetMarkets:
        Array.isArray(parsed.settings?.targetMarkets) && parsed.settings.targetMarkets.length > 0
          ? parsed.settings.targetMarkets
          : DEFAULT_MARKETING_DATA.settings.targetMarkets,
      facebookFollowers:
        typeof parsed.settings?.facebookFollowers === 'number'
          ? parsed.settings.facebookFollowers
          : DEFAULT_MARKETING_DATA.settings.facebookFollowers,
      emailAudience:
        typeof parsed.settings?.emailAudience === 'number'
          ? parsed.settings.emailAudience
          : DEFAULT_MARKETING_DATA.settings.emailAudience,
      whatsappMembers:
        typeof parsed.settings?.whatsappMembers === 'number'
          ? parsed.settings.whatsappMembers
          : DEFAULT_MARKETING_DATA.settings.whatsappMembers,
    },
  };
}

export const marketingRepository: MarketingRepository = {
  hasSavedDataSync(): boolean {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  },

  loadSync(): MarketingHubData {
    if (typeof window === 'undefined') {
      return DEFAULT_MARKETING_DATA;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return DEFAULT_MARKETING_DATA;
      }
      const parsed = JSON.parse(raw) as Partial<MarketingHubData>;
      return mergeWithDefaults(parsed);
    } catch {
      return DEFAULT_MARKETING_DATA;
    }
  },

  saveSync(data: MarketingHubData): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors gracefully
    }
  },

  resetSync(): MarketingHubData {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    return structuredClone(DEFAULT_MARKETING_DATA);
  },

  exportSnapshot(data: MarketingHubData): string {
    return JSON.stringify(data, null, 2);
  },

  parseSnapshot(rawJson: string): MarketingHubData {
    const parsed = JSON.parse(rawJson) as Partial<MarketingHubData>;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON backup structure.');
    }
    return mergeWithDefaults(parsed);
  },
};
