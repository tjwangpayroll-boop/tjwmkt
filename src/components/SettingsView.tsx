import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { MarketingHubData, MarketingSettings } from '../types/marketing';
import { AuthUser, RolePermissions } from '../types/auth';
import { marketingRepository } from '../lib/storage';
import { TwoFactorSetupCard } from './auth/TwoFactorSetupCard';
import { UsersSecurityPanel } from './UsersSecurityPanel';

interface SettingsViewProps {
  data: MarketingHubData;
  currentUser: AuthUser;
  permissions: RolePermissions;
  onCurrentUserUpdated: (user: AuthUser) => void;
  onUpdateSettings: (next: MarketingSettings, changeSummary: string) => void;
  onReplaceWorkspace: (nextData: MarketingHubData, summary: string) => void;
  onResetWorkspace: () => void;
}

type SettingsSubTab = 'workspace' | 'security';

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  currentUser,
  permissions,
  onCurrentUserUpdated,
  onUpdateSettings,
  onReplaceWorkspace,
  onResetWorkspace,
}) => {
  const { settings } = data;
  const [activeSubTab, setActiveSubTab] = useState<SettingsSubTab>(
    permissions.canManageWorkspaceSettings ? 'workspace' : 'security'
  );

  const [fbFollowers, setFbFollowers] = useState(String(settings.facebookFollowers));
  const [emailAudience, setEmailAudience] = useState(String(settings.emailAudience));
  const [waMembers, setWaMembers] = useState(String(settings.whatsappMembers));
  const [savedNotice, setSavedNotice] = useState(false);

  const [newPic, setNewPic] = useState('');
  const [newCriteria, setNewCriteria] = useState('');
  const [newMarket, setNewMarket] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFbFollowers(String(settings.facebookFollowers));
    setEmailAudience(String(settings.emailAudience));
    setWaMembers(String(settings.whatsappMembers));
  }, [settings.facebookFollowers, settings.emailAudience, settings.whatsappMembers]);

  useEffect(() => {
    if (!permissions.canManageWorkspaceSettings && activeSubTab === 'workspace') {
      setActiveSubTab('security');
    }
  }, [permissions.canManageWorkspaceSettings, activeSubTab]);

  const handleSaveAudience = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canManageWorkspaceSettings) return;
    const nextFb = Math.max(0, Math.round(Number(fbFollowers) || 0));
    const nextEmail = Math.max(0, Math.round(Number(emailAudience) || 0));
    const nextWa = Math.max(0, Math.round(Number(waMembers) || 0));
    onUpdateSettings(
      {
        ...settings,
        facebookFollowers: nextFb,
        emailAudience: nextEmail,
        whatsappMembers: nextWa,
      },
      `Updated baseline audience counts (FB: ${nextFb}, Email: ${nextEmail}, WA: ${nextWa}).`
    );
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const addItemToList = (
    field: 'pics' | 'criteriaTags' | 'targetMarkets',
    label: string,
    rawValue: string,
    clearInput: () => void
  ) => {
    if (!permissions.canManageWorkspaceSettings) return;
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const existing = settings[field];
    if (existing.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      clearInput();
      return;
    }
    onUpdateSettings(
      {
        ...settings,
        [field]: [...existing, trimmed],
      },
      `Added "${trimmed}" to ${label}.`
    );
    clearInput();
  };

  const removeItemFromList = (
    field: 'pics' | 'criteriaTags' | 'targetMarkets',
    label: string,
    valueToRemove: string
  ) => {
    if (!permissions.canManageWorkspaceSettings) return;
    if (settings[field].length <= 1) return;
    onUpdateSettings(
      {
        ...settings,
        [field]: settings[field].filter((item) => item !== valueToRemove),
      },
      `Removed "${valueToRemove}" from ${label}.`
    );
  };

  const handleExportBackup = () => {
    const json = marketingRepository.exportSnapshot(data);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `tjw-marketing-hub-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setBackupFeedback({ type: 'ok', text: 'Workspace JSON backup downloaded.' });
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!permissions.canWipeOrResetData) return;
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = marketingRepository.parseSnapshot(text);
      onReplaceWorkspace(restored, `Restored full workspace backup from ${file.name}.`);
      setBackupFeedback({ type: 'ok', text: `Restored workspace from ${file.name}.` });
    } catch (err) {
      setBackupFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to restore backup file.',
      });
    } finally {
      if (jsonInputRef.current) {
        jsonInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F294A]">
            Settings &amp; Security
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {permissions.canManageUsers
              ? 'Manage workspace taxonomies, audience baselines, user approvals, and 2FA security.'
              : 'Manage your account profile and two-factor authenticator security.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 border border-slate-200/70">
          {permissions.canManageWorkspaceSettings && (
            <button
              type="button"
              onClick={() => setActiveSubTab('workspace')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeSubTab === 'workspace'
                  ? 'bg-white text-[#0F294A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Workspace &amp; Branding
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveSubTab('security')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeSubTab === 'security'
                ? 'bg-white text-[#0F294A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Users &amp; Security
          </button>
        </div>
      </div>

      {activeSubTab === 'security' ? (
        <div className="space-y-6">
          <TwoFactorSetupCard
            currentUser={currentUser}
            onUserUpdated={onCurrentUserUpdated}
          />

          {permissions.canManageUsers && (
            <UsersSecurityPanel
              currentUser={currentUser}
              onCurrentUserUpdated={onCurrentUserUpdated}
            />
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Baseline Follower & Audience Counts */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-[15px] font-semibold text-[#0F294A]">
                Baseline Audience &amp; Follower Counts
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Synced automatically with Dashboard KPI cards and Digital Blueprint Tracker headers.
              </p>
            </div>

            <form onSubmit={handleSaveAudience} className="p-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Facebook Followers
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fbFollowers}
                    onChange={(e) => setFbFollowers(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Audience (MailChimp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={emailAudience}
                    onChange={(e) => setEmailAudience(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    WhatsApp Community Members
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={waMembers}
                    onChange={(e) => setWaMembers(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center gap-3">
                <button
                  type="submit"
                  className="rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
                >
                  Save Audience Counts
                </button>
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
              </div>
            </form>
          </section>

          {/* Taxonomy Management Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Team PICs */}
            <section className="rounded-lg border border-slate-200 bg-white flex flex-col">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-[#0F294A]">Team PICs</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Assignees available in Content Calendar
                </p>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <ul className="divide-y divide-slate-100">
                  {settings.pics.map((member) => (
                    <li
                      key={member}
                      className="flex items-center justify-between py-2 text-sm text-slate-800"
                    >
                      <span>{member}</span>
                      <button
                        type="button"
                        onClick={() => removeItemFromList('pics', 'Team PICs', member)}
                        disabled={settings.pics.length <= 1}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 transition-colors"
                        aria-label={`Remove PIC ${member}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addItemToList('pics', 'Team PICs', newPic, () => setNewPic(''));
                  }}
                  className="flex items-center gap-2 pt-2 border-t border-slate-100"
                >
                  <input
                    type="text"
                    value={newPic}
                    onChange={(e) => setNewPic(e.target.value)}
                    placeholder="Add team member..."
                    aria-label="New team PIC"
                    className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A66] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
              </div>
            </section>

            {/* Target Market Segments */}
            <section className="rounded-lg border border-slate-200 bg-white flex flex-col">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-[#0F294A]">Target Market Segments</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Audience segments for MailChimp campaigns
                </p>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <ul className="divide-y divide-slate-100">
                  {settings.targetMarkets.map((segment) => (
                    <li
                      key={segment}
                      className="flex items-center justify-between py-2 text-sm text-slate-800"
                    >
                      <span>{segment}</span>
                      <button
                        type="button"
                        onClick={() =>
                          removeItemFromList('targetMarkets', 'Target Market Segments', segment)
                        }
                        disabled={settings.targetMarkets.length <= 1}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 transition-colors"
                        aria-label={`Remove segment ${segment}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addItemToList('targetMarkets', 'Target Market Segments', newMarket, () =>
                      setNewMarket('')
                    );
                  }}
                  className="flex items-center gap-2 pt-2 border-t border-slate-100"
                >
                  <input
                    type="text"
                    value={newMarket}
                    onChange={(e) => setNewMarket(e.target.value)}
                    placeholder="Add segment..."
                    aria-label="New target market segment"
                    className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A66] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
              </div>
            </section>

            {/* Criteria Tags */}
            <section className="rounded-lg border border-slate-200 bg-white flex flex-col">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-[#0F294A]">Criteria Tags</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Topic categories used in Content Calendar
                </p>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <ul className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto pr-1">
                  {settings.criteriaTags.map((tag) => (
                    <li
                      key={tag}
                      className="flex items-center justify-between py-2 text-sm text-slate-800"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => removeItemFromList('criteriaTags', 'Criteria Tags', tag)}
                        disabled={settings.criteriaTags.length <= 1}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 transition-colors"
                        aria-label={`Remove criteria ${tag}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addItemToList('criteriaTags', 'Criteria Tags', newCriteria, () =>
                      setNewCriteria('')
                    );
                  }}
                  className="flex items-center gap-2 pt-2 border-t border-slate-100"
                >
                  <input
                    type="text"
                    value={newCriteria}
                    onChange={(e) => setNewCriteria(e.target.value)}
                    placeholder="Add criteria tag..."
                    aria-label="New criteria tag"
                    className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-[#0F294A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A66] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
              </div>
            </section>
          </div>

          {/* Workspace Data & Backup (Admin Only) */}
          {permissions.canWipeOrResetData && (
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-[15px] font-semibold text-[#0F294A]">
                  Workspace Data &amp; Backup
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Admin-only controls for exporting, restoring, or reloading workspace CSV data.
                </p>
              </div>

              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON Backup
                  </button>

                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Restore JSON Backup
                  </button>
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />

                  {confirmReset ? (
                    <div className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5">
                      <span className="text-xs text-red-700">Reload all 4 TJW CSV datasets?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onResetWorkspace();
                          setConfirmReset(false);
                          setBackupFeedback({
                            type: 'ok',
                            text: 'Reloaded Content Calendar, Facebook, Email, and WhatsApp from the 4 TJW CSV files.',
                          });
                        }}
                        className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reload TJW CSV Data
                    </button>
                  )}
                </div>

                {backupFeedback && (
                  <p
                    className={`text-xs ${
                      backupFeedback.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {backupFeedback.text}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
