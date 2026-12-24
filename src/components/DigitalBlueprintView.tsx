import React from 'react';
import {
  BlueprintSubTab,
  EmailEntry,
  FacebookEntry,
  GoogleReviewEntry,
  MarketingHubData,
  WhatsAppEntry,
} from '../types/marketing';
import { FacebookTrackerTab } from './blueprint/FacebookTrackerTab';
import { EmailTrackerTab } from './blueprint/EmailTrackerTab';
import { WhatsAppTrackerTab } from './blueprint/WhatsAppTrackerTab';
import { GoogleReviewsTab } from './blueprint/GoogleReviewsTab';

interface DigitalBlueprintViewProps {
  data: MarketingHubData;
  activeSubTab: BlueprintSubTab;
  canEditContent?: boolean;
  canImportCsv?: boolean;
  onChangeSubTab: (subTab: BlueprintSubTab) => void;
  onUpdateAudienceSetting: (
    field: 'facebookFollowers' | 'emailAudience' | 'whatsappMembers',
    value: number
  ) => void;
  onAddFacebook: (entry: FacebookEntry) => void;
  onUpdateFacebook: (entry: FacebookEntry) => void;
  onDeleteFacebook: (id: string) => void;
  onImportFacebook: (entries: FacebookEntry[], mode: 'append' | 'replace') => void;
  onAddEmail: (entry: EmailEntry) => void;
  onUpdateEmail: (entry: EmailEntry) => void;
  onDeleteEmail: (id: string) => void;
  onImportEmail: (entries: EmailEntry[], mode: 'append' | 'replace') => void;
  onAddWhatsApp: (entry: WhatsAppEntry) => void;
  onUpdateWhatsApp: (entry: WhatsAppEntry) => void;
  onDeleteWhatsApp: (id: string) => void;
  onImportWhatsApp: (entries: WhatsAppEntry[], mode: 'append' | 'replace') => void;
  onAddReview: (entry: GoogleReviewEntry) => void;
  onUpdateReview: (entry: GoogleReviewEntry) => void;
  onDeleteReview: (id: string) => void;
  onImportReviews: (entries: GoogleReviewEntry[], mode: 'append' | 'replace') => void;
}

const SUB_TABS: Array<{ id: BlueprintSubTab; label: string }> = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'email', label: 'Email (MailChimp)' },
  { id: 'whatsapp', label: 'WhatsApp Community' },
  { id: 'reviews', label: 'Google Reviews' },
];

export const DigitalBlueprintView: React.FC<DigitalBlueprintViewProps> = ({
  data,
  activeSubTab,
  canEditContent = true,
  canImportCsv = true,
  onChangeSubTab,
  onUpdateAudienceSetting,
  onAddFacebook,
  onUpdateFacebook,
  onDeleteFacebook,
  onImportFacebook,
  onAddEmail,
  onUpdateEmail,
  onDeleteEmail,
  onImportEmail,
  onAddWhatsApp,
  onUpdateWhatsApp,
  onDeleteWhatsApp,
  onImportWhatsApp,
  onAddReview,
  onUpdateReview,
  onDeleteReview,
  onImportReviews,
}) => {
  return (
    <div className="space-y-5">
      {/* Header & Channel Sub-Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F294A]">
            Digital Blueprint Tracker
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Track channel reach, engagement percentages, lead enquiries, and Google reviews.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Digital Blueprint Channels"
          className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 border border-slate-200/70"
        >
          {SUB_TABS.map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSubTab(tab.id)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#0F294A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Tab */}
      {activeSubTab === 'facebook' && (
        <FacebookTrackerTab
          entries={data.facebook}
          followerCount={data.settings.facebookFollowers}
          canEditContent={canEditContent}
          canImportCsv={canImportCsv}
          onUpdateFollowerCount={(val) => onUpdateAudienceSetting('facebookFollowers', val)}
          onAddEntry={onAddFacebook}
          onUpdateEntry={onUpdateFacebook}
          onDeleteEntry={onDeleteFacebook}
          onImportEntries={onImportFacebook}
        />
      )}

      {activeSubTab === 'email' && (
        <EmailTrackerTab
          entries={data.email}
          audienceCount={data.settings.emailAudience}
          targetMarkets={data.settings.targetMarkets}
          canEditContent={canEditContent}
          canImportCsv={canImportCsv}
          onUpdateAudienceCount={(val) => onUpdateAudienceSetting('emailAudience', val)}
          onAddEntry={onAddEmail}
          onUpdateEntry={onUpdateEmail}
          onDeleteEntry={onDeleteEmail}
          onImportEntries={onImportEmail}
        />
      )}

      {activeSubTab === 'whatsapp' && (
        <WhatsAppTrackerTab
          entries={data.whatsapp}
          baselineMembers={data.settings.whatsappMembers}
          canEditContent={canEditContent}
          canImportCsv={canImportCsv}
          onUpdateBaselineMembers={(val) => onUpdateAudienceSetting('whatsappMembers', val)}
          onAddEntry={onAddWhatsApp}
          onUpdateEntry={onUpdateWhatsApp}
          onDeleteEntry={onDeleteWhatsApp}
          onImportEntries={onImportWhatsApp}
        />
      )}

      {activeSubTab === 'reviews' && (
        <GoogleReviewsTab
          entries={data.googleReviews}
          canEditContent={canEditContent}
          canImportCsv={canImportCsv}
          onAddEntry={onAddReview}
          onUpdateEntry={onUpdateReview}
          onDeleteEntry={onDeleteReview}
          onImportEntries={onImportReviews}
        />
      )}
    </div>
  );
};
