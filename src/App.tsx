/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import {
  BlueprintSubTab,
  ContentPost,
  EmailEntry,
  FacebookEntry,
  GoogleReviewEntry,
  JohorHoliday,
  MainTab,
  MarketingHubData,
  MarketingSettings,
  WhatsAppEntry,
} from './types/marketing';
import { marketingRepository } from './lib/storage';
import { loadAttachedTjwCsvDatasets } from './lib/spreadsheet';
import { TjwLogo } from './components/TjwLogo';
import { DashboardView } from './components/DashboardView';
import { ContentCalendarView } from './components/ContentCalendarView';
import { DigitalBlueprintView } from './components/DigitalBlueprintView';
import { SettingsView } from './components/SettingsView';
import { PostFormModal } from './components/PostFormModal';

const NAV_ITEMS: Array<{
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'blueprint', label: 'Digital Blueprint', icon: BarChart3 },
  { id: 'settings', label: 'Settings & Branding', icon: Settings },
];

const TAB_BREADCRUMBS: Record<MainTab, string> = {
  dashboard: 'Dashboard',
  calendar: 'Content Calendar',
  blueprint: 'Digital Blueprint Tracker',
  settings: 'Settings & Branding',
};

export default function App() {
  const [hadSavedDataAtBoot] = useState<boolean>(() => marketingRepository.hasSavedDataSync());
  const [isCsvHydrated, setIsCsvHydrated] = useState<boolean>(hadSavedDataAtBoot);
  const [data, setData] = useState<MarketingHubData>(() => marketingRepository.loadSync());
  const [activeTab, setActiveTab] = useState<MainTab>('dashboard');
  const [blueprintSubTab, setBlueprintSubTab] = useState<BlueprintSubTab>('facebook');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddPostOpen, setQuickAddPostOpen] = useState(false);

  // On first load (when no saved v2 workspace exists), directly load the 4 attached TJW CSV datasets
  useEffect(() => {
    if (hadSavedDataAtBoot) return;
    let cancelled = false;

    loadAttachedTjwCsvDatasets()
      .then((loaded) => {
        if (cancelled) return;
        setData((prev) => {
          const latestWaMembers =
            loaded.whatsapp.length > 0
              ? loaded.whatsapp[loaded.whatsapp.length - 1].communityMembers
              : prev.settings.whatsappMembers;
          const next: MarketingHubData = {
            ...prev,
            posts: loaded.posts.length > 0 ? loaded.posts : prev.posts,
            facebook: loaded.facebook.length > 0 ? loaded.facebook : prev.facebook,
            email: loaded.email.length > 0 ? loaded.email : prev.email,
            whatsapp: loaded.whatsapp.length > 0 ? loaded.whatsapp : prev.whatsapp,
            settings: {
              ...prev.settings,
              whatsappMembers: latestWaMembers || prev.settings.whatsappMembers,
            },
          };
          marketingRepository.saveSync(next);
          return next;
        });
        setIsCsvHydrated(true);
      })
      .catch(() => {
        if (!cancelled) setIsCsvHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [hadSavedDataAtBoot]);

  useEffect(() => {
    if (!isCsvHydrated) return;
    marketingRepository.saveSync(data);
  }, [data, isCsvHydrated]);

  const handleNavigate = (tab: MainTab, subTab?: BlueprintSubTab) => {
    setActiveTab(tab);
    if (subTab) {
      setBlueprintSubTab(subTab);
    }
    setMobileMenuOpen(false);
  };

  // Post mutations
  const handleAddPost = (post: ContentPost) => {
    setData((prev) => ({ ...prev, posts: [...prev.posts, post] }));
  };

  const handleUpdatePost = (updated: ContentPost) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === updated.id ? updated : p)),
    }));
  };

  const handleDeletePost = (id: string) => {
    setData((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== id),
    }));
  };

  const handleImportPosts = (incoming: ContentPost[], mode: 'append' | 'replace') => {
    setData((prev) => ({
      ...prev,
      posts: mode === 'replace' ? incoming : [...prev.posts, ...incoming],
    }));
  };

  // Facebook mutations
  const handleAddFacebook = (entry: FacebookEntry) => {
    setData((prev) => ({ ...prev, facebook: [entry, ...prev.facebook] }));
  };

  const handleUpdateFacebook = (updated: FacebookEntry) => {
    setData((prev) => ({
      ...prev,
      facebook: prev.facebook.map((e) => (e.id === updated.id ? updated : e)),
    }));
  };

  const handleDeleteFacebook = (id: string) => {
    setData((prev) => ({
      ...prev,
      facebook: prev.facebook.filter((e) => e.id !== id),
    }));
  };

  const handleImportFacebook = (incoming: FacebookEntry[], mode: 'append' | 'replace') => {
    setData((prev) => ({
      ...prev,
      facebook: mode === 'replace' ? incoming : [...incoming, ...prev.facebook],
    }));
  };

  // Email mutations
  const handleAddEmail = (entry: EmailEntry) => {
    setData((prev) => ({ ...prev, email: [entry, ...prev.email] }));
  };

  const handleUpdateEmail = (updated: EmailEntry) => {
    setData((prev) => ({
      ...prev,
      email: prev.email.map((e) => (e.id === updated.id ? updated : e)),
    }));
  };

  const handleDeleteEmail = (id: string) => {
    setData((prev) => ({
      ...prev,
      email: prev.email.filter((e) => e.id !== id),
    }));
  };

  const handleImportEmail = (incoming: EmailEntry[], mode: 'append' | 'replace') => {
    setData((prev) => ({
      ...prev,
      email: mode === 'replace' ? incoming : [...incoming, ...prev.email],
    }));
  };

  // WhatsApp mutations
  const handleAddWhatsApp = (entry: WhatsAppEntry) => {
    setData((prev) => ({ ...prev, whatsapp: [entry, ...prev.whatsapp] }));
  };

  const handleUpdateWhatsApp = (updated: WhatsAppEntry) => {
    setData((prev) => ({
      ...prev,
      whatsapp: prev.whatsapp.map((e) => (e.id === updated.id ? updated : e)),
    }));
  };

  const handleDeleteWhatsApp = (id: string) => {
    setData((prev) => ({
      ...prev,
      whatsapp: prev.whatsapp.filter((e) => e.id !== id),
    }));
  };

  const handleImportWhatsApp = (incoming: WhatsAppEntry[], mode: 'append' | 'replace') => {
    setData((prev) => ({
      ...prev,
      whatsapp: mode === 'replace' ? incoming : [...incoming, ...prev.whatsapp],
    }));
  };

  // Google Review mutations
  const handleAddReview = (entry: GoogleReviewEntry) => {
    setData((prev) => ({ ...prev, googleReviews: [entry, ...prev.googleReviews] }));
  };

  const handleUpdateReview = (updated: GoogleReviewEntry) => {
    setData((prev) => ({
      ...prev,
      googleReviews: prev.googleReviews.map((e) => (e.id === updated.id ? updated : e)),
    }));
  };

  const handleDeleteReview = (id: string) => {
    setData((prev) => ({
      ...prev,
      googleReviews: prev.googleReviews.filter((e) => e.id !== id),
    }));
  };

  const handleImportReviews = (incoming: GoogleReviewEntry[], mode: 'append' | 'replace') => {
    setData((prev) => ({
      ...prev,
      googleReviews: mode === 'replace' ? incoming : [...incoming, ...prev.googleReviews],
    }));
  };

  // Settings mutations
  const handleAddCustomHoliday = (holiday: JohorHoliday) => {
    setData((prev) => ({
      ...prev,
      customHolidays: [...prev.customHolidays, holiday],
    }));
  };

  const handleDeleteCustomHoliday = (id: string) => {
    setData((prev) => ({
      ...prev,
      customHolidays: prev.customHolidays.filter((h) => h.id !== id),
    }));
  };

  const handleUpdateSettings = (nextSettings: MarketingSettings) => {
    setData((prev) => ({ ...prev, settings: nextSettings }));
  };

  const handleUpdateAudienceSetting = (
    field: 'facebookFollowers' | 'emailAudience' | 'whatsappMembers',
    value: number
  ) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [field]: value,
      },
    }));
  };

  const handleResetWorkspace = () => {
    const fresh = marketingRepository.resetSync();
    setData(fresh);
    loadAttachedTjwCsvDatasets()
      .then((loaded) => {
        setData((prev) => ({
          ...prev,
          posts: loaded.posts.length > 0 ? loaded.posts : prev.posts,
          facebook: loaded.facebook.length > 0 ? loaded.facebook : prev.facebook,
          email: loaded.email.length > 0 ? loaded.email : prev.email,
          whatsapp: loaded.whatsapp.length > 0 ? loaded.whatsapp : prev.whatsapp,
        }));
      })
      .catch(() => {
        // Keep defaults if offline
      });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0F1E33] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center border-b border-slate-200 px-5">
          <TjwLogo />
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#0F294A]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
          <div className="font-medium text-slate-700">TJW Group</div>
          <a
            href="https://tjwang.com.my/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-block text-slate-500 hover:text-[#1D5B9B] transition-colors"
          >
            tjwang.com.my
          </a>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-[260px] flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <TjwLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0F294A] text-white'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#0F294A]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar: Contextual Breadcrumb + Single Primary CTA */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                TJW Marketing Hub
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#0F294A] truncate">
                {TAB_BREADCRUMBS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setQuickAddPostOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Post
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1360px]">
            {activeTab === 'dashboard' && (
              <DashboardView
                data={data}
                onNavigateTab={handleNavigate}
                onOpenAddPost={() => setQuickAddPostOpen(true)}
              />
            )}

            {activeTab === 'calendar' && (
              <ContentCalendarView
                posts={data.posts}
                customHolidays={data.customHolidays}
                settings={data.settings}
                onAddPost={handleAddPost}
                onUpdatePost={handleUpdatePost}
                onDeletePost={handleDeletePost}
                onImportPosts={handleImportPosts}
                onAddCustomHoliday={handleAddCustomHoliday}
                onDeleteCustomHoliday={handleDeleteCustomHoliday}
              />
            )}

            {activeTab === 'blueprint' && (
              <DigitalBlueprintView
                data={data}
                activeSubTab={blueprintSubTab}
                onChangeSubTab={setBlueprintSubTab}
                onUpdateAudienceSetting={handleUpdateAudienceSetting}
                onAddFacebook={handleAddFacebook}
                onUpdateFacebook={handleUpdateFacebook}
                onDeleteFacebook={handleDeleteFacebook}
                onImportFacebook={handleImportFacebook}
                onAddEmail={handleAddEmail}
                onUpdateEmail={handleUpdateEmail}
                onDeleteEmail={handleDeleteEmail}
                onImportEmail={handleImportEmail}
                onAddWhatsApp={handleAddWhatsApp}
                onUpdateWhatsApp={handleUpdateWhatsApp}
                onDeleteWhatsApp={handleDeleteWhatsApp}
                onImportWhatsApp={handleImportWhatsApp}
                onAddReview={handleAddReview}
                onUpdateReview={handleUpdateReview}
                onDeleteReview={handleDeleteReview}
                onImportReviews={handleImportReviews}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                data={data}
                onUpdateSettings={handleUpdateSettings}
                onReplaceWorkspace={setData}
                onResetWorkspace={handleResetWorkspace}
              />
            )}
          </div>
        </main>
      </div>

      {/* Quick Add Post Modal accessible from Top Bar & Dashboard */}
      <PostFormModal
        isOpen={quickAddPostOpen}
        settings={data.settings}
        onClose={() => setQuickAddPostOpen(false)}
        onSave={(post) => {
          handleAddPost(post);
        }}
      />
    </div>
  );
}
