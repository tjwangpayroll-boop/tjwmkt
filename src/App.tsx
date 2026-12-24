/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  FileClock,
  LayoutDashboard,
  LogOut,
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
import { AuthUser, getRolePermissions } from './types/auth';
import { marketingRepository } from './lib/storage';
import { loadAttachedTjwCsvDatasets } from './lib/spreadsheet';
import { authService, onSessionExpired } from './lib/auth';
import { auditService } from './lib/audit';
import { useIdleLogout } from './hooks/useIdleLogout';
import { TjwLogo } from './components/TjwLogo';
import { DashboardView } from './components/DashboardView';
import { ContentCalendarView } from './components/ContentCalendarView';
import { DigitalBlueprintView } from './components/DigitalBlueprintView';
import { SettingsView } from './components/SettingsView';
import { AuditTrailView } from './components/AuditTrailView';
import { PostFormModal } from './components/PostFormModal';
import { AuthGate } from './components/auth/AuthGate';
import { IdleWarningModal } from './components/auth/IdleWarningModal';

interface NavItem {
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
  { id: 'blueprint', label: 'Digital Blueprint', icon: BarChart3 },
  { id: 'audit', label: 'Audit Trail', icon: FileClock, adminOnly: true },
  { id: 'settings', label: 'Settings & Security', icon: Settings },
];

const TAB_BREADCRUMBS: Record<MainTab, string> = {
  dashboard: 'Dashboard',
  calendar: 'Content Calendar',
  blueprint: 'Digital Blueprint Tracker',
  audit: 'Audit Trail',
  settings: 'Settings & Security',
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    authService.isSupabaseEnabled()
  );
  const [initialMfaChallenge, setInitialMfaChallenge] = useState<{
    mfaChallengeToken: string;
    email: string;
  } | null>(null);
  const [initialPendingUser, setInitialPendingUser] = useState<{
    name: string;
    email: string;
  } | null>(null);
  const [idleLogoutNotice, setIdleLogoutNotice] = useState<string | null>(null);

  const [hadSavedDataAtBoot] = useState<boolean>(() => marketingRepository.hasSavedDataSync());
  const [isCsvHydrated, setIsCsvHydrated] = useState<boolean>(hadSavedDataAtBoot);
  const [data, setData] = useState<MarketingHubData>(() => marketingRepository.loadSync());
  const [activeTab, setActiveTab] = useState<MainTab>('dashboard');
  const [blueprintSubTab, setBlueprintSubTab] = useState<BlueprintSubTab>('facebook');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddPostOpen, setQuickAddPostOpen] = useState(false);

  const isAuthenticatedApproved = Boolean(currentUser && currentUser.status === 'approved');

  const permissions = useMemo(
    () => (currentUser ? getRolePermissions(currentUser.role) : null),
    [currentUser]
  );

  // Restore existing Supabase session on load while enforcing AAL2 and approved status
  useEffect(() => {
    if (!authService.isSupabaseEnabled()) {
      setRestoringSession(false);
      return;
    }
    let active = true;
    authService
      .restoreSession()
      .then((res) => {
        if (!active) return;
        if (res.status === 'authenticated') {
          setCurrentUser(res.user);
        } else if (res.status === 'mfa_required') {
          setInitialMfaChallenge({
            mfaChallengeToken: res.mfaChallengeToken,
            email: res.email,
          });
        } else if (res.status === 'pending') {
          setInitialPendingUser({
            name: res.user.name,
            email: res.user.email,
          });
        } else if (res.status === 'suspended') {
          setIdleLogoutNotice(res.message);
        }
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Listen for server-side 401 session expiry
  useEffect(() => {
    onSessionExpired(() => {
      setCurrentUser(null);
      setInitialMfaChallenge(null);
      setInitialPendingUser(null);
      setQuickAddPostOpen(false);
      setMobileMenuOpen(false);
      setActiveTab('dashboard');
      setIdleLogoutNotice('Your session has expired. Please sign in again.');
    });
    return () => {
      onSessionExpired(null);
    };
  }, []);

  // Ensure non-admins never remain on the Audit Trail tab if their role changes
  useEffect(() => {
    if (activeTab === 'audit' && permissions && !permissions.canViewAuditTrail) {
      setActiveTab('dashboard');
    }
  }, [activeTab, permissions]);

  // Only hydrate the 4 attached TJW CSV datasets AFTER an approved user authenticates
  useEffect(() => {
    if (!isAuthenticatedApproved || hadSavedDataAtBoot || isCsvHydrated) return;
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
  }, [isAuthenticatedApproved, hadSavedDataAtBoot, isCsvHydrated]);

  useEffect(() => {
    if (!isAuthenticatedApproved || !isCsvHydrated) return;
    marketingRepository.saveSync(data);
  }, [data, isAuthenticatedApproved, isCsvHydrated]);

  const handleManualLogout = useCallback(async () => {
    setQuickAddPostOpen(false);
    setMobileMenuOpen(false);
    setInitialMfaChallenge(null);
    setInitialPendingUser(null);
    await authService.logout('manual');
    setCurrentUser(null);
    setActiveTab('dashboard');
    setIdleLogoutNotice(null);
  }, []);

  const handleAutoLogout = useCallback(async () => {
    setQuickAddPostOpen(false);
    setMobileMenuOpen(false);
    setInitialMfaChallenge(null);
    setInitialPendingUser(null);
    await authService.logout('auto_logout');
    setCurrentUser(null);
    setActiveTab('dashboard');
    setIdleLogoutNotice(
      'You were automatically signed out after 10 minutes of inactivity for security.'
    );
  }, []);

  const handleStayLoggedIn = useCallback(() => {
    void authService.keepAlive();
  }, []);

  const idleLogout = useIdleLogout({
    enabled: isAuthenticatedApproved,
    warningAfterMs: 9 * 60 * 1000,
    logoutAfterMs: 10 * 60 * 1000,
    onStayLoggedIn: handleStayLoggedIn,
    onAutoLogout: handleAutoLogout,
  });

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center px-4">
        <div className="rounded-lg border border-slate-200 bg-white px-8 py-6 text-center space-y-2">
          <TjwLogo />
          <p className="text-xs text-slate-500">Verifying workspace session...</p>
        </div>
      </div>
    );
  }

  // Strict auth gate: expose ZERO marketing data to unauthenticated, pending, or unverified 2FA users
  if (!isAuthenticatedApproved || !currentUser || !permissions) {
    return (
      <AuthGate
        idleLogoutNotice={idleLogoutNotice}
        initialMfaChallenge={initialMfaChallenge}
        initialPendingUser={initialPendingUser}
        onAuthenticated={(user) => {
          setIdleLogoutNotice(null);
          setInitialMfaChallenge(null);
          setInitialPendingUser(null);
          setActiveTab('dashboard');
          setCurrentUser(user);
        }}
      />
    );
  }

  const visibleNavItems = ALL_NAV_ITEMS.filter(
    (item) => !item.adminOnly || permissions.canViewAuditTrail
  );

  const handleNavigate = (tab: MainTab, subTab?: BlueprintSubTab) => {
    if (tab === 'audit' && !permissions.canViewAuditTrail) return;
    setActiveTab(tab);
    if (subTab) {
      setBlueprintSubTab(subTab);
    }
    setMobileMenuOpen(false);
  };

  // Post mutations (guarded by RBAC + logged to Audit Trail)
  const handleAddPost = (post: ContentPost) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({ ...prev, posts: [...prev.posts, post] }));
    void auditService.recordEvent({
      action: 'POST_CREATED',
      module: 'Content Calendar',
      details: `Created post "${post.topic}" (${post.postingDate || 'TBC'}, ${post.status}).`,
    });
  };

  const handleUpdatePost = (updated: ContentPost) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === updated.id ? updated : p)),
    }));
    void auditService.recordEvent({
      action: 'POST_UPDATED',
      module: 'Content Calendar',
      details: `Updated post "${updated.topic}" (${updated.postingDate || 'TBC'}, ${updated.status}).`,
    });
  };

  const handleDeletePost = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.posts.find((p) => p.id === id);
    setData((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== id),
    }));
    void auditService.recordEvent({
      action: 'POST_DELETED',
      module: 'Content Calendar',
      details: `Deleted post "${existing?.topic || id}" (${existing?.postingDate || 'TBC'}).`,
    });
  };

  const handleImportPosts = (incoming: ContentPost[], mode: 'append' | 'replace') => {
    if (!permissions.canImportCsv) return;
    setData((prev) => ({
      ...prev,
      posts: mode === 'replace' ? incoming : [...prev.posts, ...incoming],
    }));
    void auditService.recordEvent({
      action: 'CSV_IMPORTED',
      module: 'Content Calendar',
      details: `Imported ${incoming.length} post record(s) (mode: ${mode}).`,
    });
  };

  // Facebook mutations
  const handleAddFacebook = (entry: FacebookEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({ ...prev, facebook: [entry, ...prev.facebook] }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Facebook)',
      details: `Added Facebook record "${entry.topic}" (${entry.date}).`,
    });
  };

  const handleUpdateFacebook = (updated: FacebookEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      facebook: prev.facebook.map((e) => (e.id === updated.id ? updated : e)),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Facebook)',
      details: `Updated Facebook record "${updated.topic}" (${updated.date}).`,
    });
  };

  const handleDeleteFacebook = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.facebook.find((e) => e.id === id);
    setData((prev) => ({
      ...prev,
      facebook: prev.facebook.filter((e) => e.id !== id),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Facebook)',
      details: `Deleted Facebook record "${existing?.topic || id}".`,
    });
  };

  const handleImportFacebook = (incoming: FacebookEntry[], mode: 'append' | 'replace') => {
    if (!permissions.canImportCsv) return;
    setData((prev) => ({
      ...prev,
      facebook: mode === 'replace' ? incoming : [...incoming, ...prev.facebook],
    }));
    void auditService.recordEvent({
      action: 'CSV_IMPORTED',
      module: 'Digital Blueprint (Facebook)',
      details: `Imported ${incoming.length} Facebook record(s) (mode: ${mode}).`,
    });
  };

  // Email mutations
  const handleAddEmail = (entry: EmailEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({ ...prev, email: [entry, ...prev.email] }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Email)',
      details: `Added MailChimp campaign "${entry.topic}" (${entry.date}).`,
    });
  };

  const handleUpdateEmail = (updated: EmailEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      email: prev.email.map((e) => (e.id === updated.id ? updated : e)),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Email)',
      details: `Updated MailChimp campaign "${updated.topic}" (${updated.date}).`,
    });
  };

  const handleDeleteEmail = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.email.find((e) => e.id === id);
    setData((prev) => ({
      ...prev,
      email: prev.email.filter((e) => e.id !== id),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Email)',
      details: `Deleted MailChimp campaign "${existing?.topic || id}".`,
    });
  };

  const handleImportEmail = (incoming: EmailEntry[], mode: 'append' | 'replace') => {
    if (!permissions.canImportCsv) return;
    setData((prev) => ({
      ...prev,
      email: mode === 'replace' ? incoming : [...incoming, ...prev.email],
    }));
    void auditService.recordEvent({
      action: 'CSV_IMPORTED',
      module: 'Digital Blueprint (Email)',
      details: `Imported ${incoming.length} MailChimp record(s) (mode: ${mode}).`,
    });
  };

  // WhatsApp mutations
  const handleAddWhatsApp = (entry: WhatsAppEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({ ...prev, whatsapp: [entry, ...prev.whatsapp] }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (WhatsApp)',
      details: `Added WhatsApp broadcast "${entry.topic}" (${entry.date}).`,
    });
  };

  const handleUpdateWhatsApp = (updated: WhatsAppEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      whatsapp: prev.whatsapp.map((e) => (e.id === updated.id ? updated : e)),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (WhatsApp)',
      details: `Updated WhatsApp broadcast "${updated.topic}" (${updated.date}).`,
    });
  };

  const handleDeleteWhatsApp = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.whatsapp.find((e) => e.id === id);
    setData((prev) => ({
      ...prev,
      whatsapp: prev.whatsapp.filter((e) => e.id !== id),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (WhatsApp)',
      details: `Deleted WhatsApp broadcast "${existing?.topic || id}".`,
    });
  };

  const handleImportWhatsApp = (incoming: WhatsAppEntry[], mode: 'append' | 'replace') => {
    if (!permissions.canImportCsv) return;
    setData((prev) => ({
      ...prev,
      whatsapp: mode === 'replace' ? incoming : [...incoming, ...prev.whatsapp],
    }));
    void auditService.recordEvent({
      action: 'CSV_IMPORTED',
      module: 'Digital Blueprint (WhatsApp)',
      details: `Imported ${incoming.length} WhatsApp record(s) (mode: ${mode}).`,
    });
  };

  // Google Review mutations
  const handleAddReview = (entry: GoogleReviewEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({ ...prev, googleReviews: [entry, ...prev.googleReviews] }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Reviews)',
      details: `Added Google Review by ${entry.reviewerName} (${entry.rating}/5).`,
    });
  };

  const handleUpdateReview = (updated: GoogleReviewEntry) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      googleReviews: prev.googleReviews.map((e) => (e.id === updated.id ? updated : e)),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Reviews)',
      details: `Updated Google Review by ${updated.reviewerName} (status: ${updated.replyStatus}).`,
    });
  };

  const handleDeleteReview = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.googleReviews.find((e) => e.id === id);
    setData((prev) => ({
      ...prev,
      googleReviews: prev.googleReviews.filter((e) => e.id !== id),
    }));
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint (Reviews)',
      details: `Deleted Google Review by ${existing?.reviewerName || id}.`,
    });
  };

  const handleImportReviews = (incoming: GoogleReviewEntry[], mode: 'append' | 'replace') => {
    if (!permissions.canImportCsv) return;
    setData((prev) => ({
      ...prev,
      googleReviews: mode === 'replace' ? incoming : [...incoming, ...prev.googleReviews],
    }));
    void auditService.recordEvent({
      action: 'CSV_IMPORTED',
      module: 'Digital Blueprint (Reviews)',
      details: `Imported ${incoming.length} Google Review record(s) (mode: ${mode}).`,
    });
  };

  // Custom Holidays & Settings mutations
  const handleAddCustomHoliday = (holiday: JohorHoliday) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      customHolidays: [...prev.customHolidays, holiday],
    }));
    void auditService.recordEvent({
      action: 'POST_UPDATED',
      module: 'Content Calendar',
      details: `Added custom holiday/festival "${holiday.name}" (${holiday.date}).`,
    });
  };

  const handleDeleteCustomHoliday = (id: string) => {
    if (!permissions.canEditContent) return;
    const existing = data.customHolidays.find((h) => h.id === id);
    setData((prev) => ({
      ...prev,
      customHolidays: prev.customHolidays.filter((h) => h.id !== id),
    }));
    void auditService.recordEvent({
      action: 'POST_UPDATED',
      module: 'Content Calendar',
      details: `Removed custom holiday/festival "${existing?.name || id}".`,
    });
  };

  const handleUpdateSettings = (nextSettings: MarketingSettings, changeSummary: string) => {
    if (!permissions.canManageWorkspaceSettings) return;
    setData((prev) => ({ ...prev, settings: nextSettings }));
    void auditService.recordEvent({
      action: 'SETTINGS_UPDATED',
      module: 'Settings',
      details: changeSummary,
    });
  };

  const handleUpdateAudienceSetting = (
    field: 'facebookFollowers' | 'emailAudience' | 'whatsappMembers',
    value: number
  ) => {
    if (!permissions.canEditContent) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [field]: value,
      },
    }));
    const fieldLabel =
      field === 'facebookFollowers'
        ? 'Facebook Followers'
        : field === 'emailAudience'
          ? 'Email Audience'
          : 'WhatsApp Community Members';
    void auditService.recordEvent({
      action: 'BLUEPRINT_UPDATED',
      module: 'Digital Blueprint',
      details: `Updated ${fieldLabel} count to ${value.toLocaleString()}.`,
    });
  };

  const handleReplaceWorkspace = (nextData: MarketingHubData, summary: string) => {
    if (!permissions.canWipeOrResetData) return;
    setData(nextData);
    void auditService.recordEvent({
      action: 'SETTINGS_UPDATED',
      module: 'Settings',
      details: summary,
    });
  };

  const handleResetWorkspace = () => {
    if (!permissions.canWipeOrResetData) return;
    const fresh = marketingRepository.resetSync();
    setData(fresh);
    void auditService.recordEvent({
      action: 'SETTINGS_UPDATED',
      module: 'Settings',
      details: 'Reloaded workspace data from the 4 attached TJW CSV datasets.',
    });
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
          {visibleNavItems.map((item) => {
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

        {/* Signed-in User Account & Sign Out */}
        <div className="border-t border-slate-200 px-4 py-4 space-y-3">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#0F294A]">{currentUser.name}</div>
            <div className="truncate font-mono text-[11px] text-slate-500">{currentUser.email}</div>
            <div className="mt-0.5 text-[11px] font-medium text-[#1D5B9B]">
              {currentUser.role}
              {currentUser.mfaEnabled ? ' · 2FA Active' : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleManualLogout()}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0F294A] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          <div className="pt-1 text-[11px] text-slate-400 flex items-center justify-between">
            <span>TJW Group</span>
            <a
              href="https://tjwang.com.my/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1D5B9B] transition-colors"
            >
              tjwang.com.my
            </a>
          </div>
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
              {visibleNavItems.map((item) => {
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
            <div className="border-t border-slate-200 px-4 py-4 space-y-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#0F294A]">
                  {currentUser.name}
                </div>
                <div className="truncate text-[11px] text-[#1D5B9B] font-medium">
                  {currentUser.role}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleManualLogout()}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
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

          <div className="flex items-center gap-3 shrink-0">
            {permissions.canEditContent ? (
              <button
                type="button"
                onClick={() => setQuickAddPostOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Post
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Read-only Access ({currentUser.role})
              </span>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1360px]">
            {activeTab === 'dashboard' && (
              <DashboardView
                data={data}
                canEditContent={permissions.canEditContent}
                onNavigateTab={handleNavigate}
                onOpenAddPost={() => {
                  if (permissions.canEditContent) setQuickAddPostOpen(true);
                }}
              />
            )}

            {activeTab === 'calendar' && (
              <ContentCalendarView
                posts={data.posts}
                customHolidays={data.customHolidays}
                settings={data.settings}
                canEditContent={permissions.canEditContent}
                canImportCsv={permissions.canImportCsv}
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
                canEditContent={permissions.canEditContent}
                canImportCsv={permissions.canImportCsv}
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

            {activeTab === 'audit' && permissions.canViewAuditTrail && <AuditTrailView />}

            {activeTab === 'settings' && (
              <SettingsView
                data={data}
                currentUser={currentUser}
                permissions={permissions}
                onCurrentUserUpdated={setCurrentUser}
                onUpdateSettings={handleUpdateSettings}
                onReplaceWorkspace={handleReplaceWorkspace}
                onResetWorkspace={handleResetWorkspace}
              />
            )}
          </div>
        </main>
      </div>

      {/* Quick Add Post Modal accessible from Top Bar & Dashboard (Admin/Editor only) */}
      {permissions.canEditContent && (
        <PostFormModal
          isOpen={quickAddPostOpen}
          settings={data.settings}
          onClose={() => setQuickAddPostOpen(false)}
          onSave={(post) => {
            handleAddPost(post);
          }}
        />
      )}

      {/* 10-Minute Idle Auto-Logout Warning Modal (appears at 9 minutes) */}
      <IdleWarningModal
        isOpen={idleLogout.showWarning}
        secondsRemaining={idleLogout.secondsRemaining}
        onStayLoggedIn={idleLogout.stayLoggedIn}
        onLogoutNow={() => void handleManualLogout()}
      />
    </div>
  );
}
