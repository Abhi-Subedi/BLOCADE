'use client';

import { useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  Database,
  Download,
  FileEdit,
  HardDrive,
  Link2,
  Palette,
  RefreshCw,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { AvatarBadge } from '@/components/ui/avatar-badge';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { apiFetch, type FullServerSnapshot } from '@/services/workspace-service';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { profileSettingsSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';

type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'editor'
  | 'notifications'
  | 'security'
  | 'workspace'
  | 'storage'
  | 'integrations';

const NAV_ITEMS: {
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'editor', label: 'Editor Preferences', icon: FileEdit },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Privacy & Security', icon: Shield },
  { id: 'workspace', label: 'Workspace General', icon: Briefcase },
  { id: 'storage', label: 'Data & Storage', icon: HardDrive },
  { id: 'integrations', label: 'Integrations', icon: Link2 },
];

export default function SettingsPage() {
  const user = useWorkspaceStore((state) => state.user);
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const hydrateFromServer = useWorkspaceStore((state) => state.hydrateFromServer);
  const workspaceName = useWorkspaceStore((state) => state.workspaceName);
  const workspaceSlug = useWorkspaceStore((state) => state.workspaceSlug);
  const workspaceDescription = useWorkspaceStore((state) => state.workspaceDescription);
  const theme = useWorkspaceStore((state) => state.theme);
  const density = useWorkspaceStore((state) => state.density);
  const sidebarLayout = useWorkspaceStore((state) => state.sidebarLayout);
  const accentLabel = useWorkspaceStore((state) => state.accentLabel);
  const editorPrefs = useWorkspaceStore((state) => state.editorPrefs);
  const notificationPrefs = useWorkspaceStore((state) => state.notificationPrefs);
  const integrations = useWorkspaceStore((state) => state.integrations);
  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);

  const updateProfile = useWorkspaceStore((state) => state.updateProfile);
  const updateWorkspaceSettings = useWorkspaceStore((state) => state.updateWorkspaceSettings);
  const setTheme = useWorkspaceStore((state) => state.setTheme);
  const setDensity = useWorkspaceStore((state) => state.setDensity);
  const setSidebarLayout = useWorkspaceStore((state) => state.setSidebarLayout);
  const setAccentLabel = useWorkspaceStore((state) => state.setAccentLabel);
  const updateEditorPrefs = useWorkspaceStore((state) => state.updateEditorPrefs);
  const updateNotificationPrefs = useWorkspaceStore((state) => state.updateNotificationPrefs);
  const toggleIntegration = useWorkspaceStore((state) => state.toggleIntegration);
  const resetWorkspaceDemoData = useWorkspaceStore((state) => state.resetWorkspaceDemoData);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [section, setSection] = useState<SettingsSection>('profile');

  // Local profile form state
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [bio, setBio] = useState(user.bio);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileDirty, setProfileDirty] = useState(false);

  // Local workspace form state
  const [wsName, setWsName] = useState(workspaceName);
  const [wsSlug, setWsSlug] = useState(workspaceSlug);
  const [wsDesc, setWsDesc] = useState(workspaceDescription);
  const [wsDirty, setWsDirty] = useState(false);

  const hydrationKey = `${authStatus}:${user.id}:${workspaceName}:${workspaceSlug}`;
  const [lastHydrationKey, setLastHydrationKey] = useState(hydrationKey);
  if (lastHydrationKey !== hydrationKey) {
    setLastHydrationKey(hydrationKey);
    if (!profileDirty) {
      setName(user.name);
      setUsername(user.username);
      setEmail(user.email);
      setBio(user.bio);
    }
    if (!wsDirty) {
      setWsName(workspaceName);
      setWsSlug(workspaceSlug);
      setWsDesc(workspaceDescription);
    }
  }

  // Security modals
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNext, setPwdNext] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileSettingsSchema.safeParse({ name, username, email, bio });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? 'Invalid profile data');
      return;
    }
    updateProfile(parsed.data);
    setProfileDirty(false);
    setProfileError(null);
    pushToast('Profile settings saved', 'success');
  };

  const handleSaveWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    updateWorkspaceSettings({
      workspaceName: wsName.trim() || workspaceName,
      workspaceSlug: wsSlug.trim() || workspaceSlug,
      workspaceDescription: wsDesc.trim(),
    });
    setWsDirty(false);
    pushToast('Workspace settings saved', 'success');
  };

  const handleExportWorkspaceJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      workspaceName,
      notebooks,
      folders,
      pages,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspaceSlug || 'blocera'}-export.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported full workspace JSON backup', 'success');
  };

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Settings' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">Settings</h1>
          <p className="mt-1 text-sm text-on-surface-muted">
            Customize your profile, workspace appearance, block editor defaults, and security controls.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Settings Nav */}
          <nav
            aria-label="Settings sections"
            className="flex lg:flex-col gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-2 h-fit"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                    section === item.id
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Settings Panel */}
          <div className="lg:col-span-3 rounded-xl border border-border bg-surface p-5 sm:p-6">
            {section === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div className="flex items-center gap-3.5">
                    <AvatarBadge name={name || user.name} useOwnerPhoto size="lg" />
                    <div>
                      <h2 className="text-base font-semibold text-on-surface">{name || user.name}</h2>
                      <p className="text-xs text-on-surface-muted">@{username} · {user.planLabel}</p>
                    </div>
                  </div>
                  {profileDirty && (
                    <span className="rounded-md bg-warning/15 px-2.5 py-1 text-[11px] font-medium text-warning">
                      Unsaved changes
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="set-name" className="block text-xs font-medium text-on-surface mb-1">
                      Display Name
                    </label>
                    <input
                      id="set-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setProfileDirty(true);
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="set-username" className="block text-xs font-medium text-on-surface mb-1">
                      Username
                    </label>
                    <input
                      id="set-username"
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setProfileDirty(true);
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="set-email" className="block text-xs font-medium text-on-surface mb-1">
                    Email Address
                  </label>
                  <input
                    id="set-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setProfileDirty(true);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="set-bio" className="block text-xs font-medium text-on-surface mb-1">
                    Bio
                  </label>
                  <textarea
                    id="set-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => {
                      setBio(e.target.value);
                      setProfileDirty(true);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none resize-none"
                  />
                </div>

                {profileError && <p className="text-xs text-danger">{profileError}</p>}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save Profile
                  </button>
                </div>
              </form>
            )}

            {section === 'appearance' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Appearance</h2>
                  <p className="text-xs text-on-surface-muted">
                    Theme switches apply immediately across all workspace pages.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-on-surface">Color Theme</p>
                  <div className="grid grid-cols-3 gap-3">
                    {(['light', 'dark', 'system'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setTheme(mode);
                          pushToast(`Switched theme to ${mode}`);
                        }}
                        className={cn(
                          'rounded-xl border p-3 text-left capitalize text-xs font-semibold transition-colors',
                          theme === mode
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-border bg-background text-on-surface hover:bg-surface-subtle'
                        )}
                      >
                        {mode} Mode
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-on-surface">Accent Palette</p>
                  <div className="flex flex-wrap gap-2">
                    {['Indigo', 'Cobalt', 'Emerald', 'Amber'].map((accent) => (
                      <button
                        key={accent}
                        type="button"
                        onClick={() => {
                          setAccentLabel(accent);
                          pushToast(`Accent preference set to ${accent}`);
                        }}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 text-xs font-medium',
                          accentLabel === accent
                            ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                            : 'border-border bg-background text-on-surface'
                        )}
                      >
                        {accent}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="set-density" className="block text-xs font-semibold text-on-surface mb-1.5">
                      Interface Density
                    </label>
                    <select
                      id="set-density"
                      value={density}
                      onChange={(e) => {
                        setDensity(e.target.value as 'comfortable' | 'compact');
                        pushToast('Updated layout density');
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
                    >
                      <option value="comfortable">Comfortable (Default)</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="set-sidebar" className="block text-xs font-semibold text-on-surface mb-1.5">
                      Default Sidebar Layout
                    </label>
                    <select
                      id="set-sidebar"
                      value={sidebarLayout}
                      onChange={(e) =>
                        setSidebarLayout(e.target.value as 'expanded' | 'collapsed' | 'remember')
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
                    >
                      <option value="remember">Remember last state</option>
                      <option value="expanded">Always expanded</option>
                      <option value="collapsed">Always collapsed</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {section === 'editor' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Editor Preferences</h2>
                  <p className="text-xs text-on-surface-muted">
                    These settings directly control the TipTap block editor typography and controls.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="ed-font" className="block text-xs font-medium text-on-surface mb-1">
                      Font Size
                    </label>
                    <select
                      id="ed-font"
                      value={editorPrefs.fontSize}
                      onChange={(e) =>
                        updateEditorPrefs({
                          fontSize: e.target.value as 'small' | 'medium' | 'large',
                        })
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
                    >
                      <option value="small">Small (14px)</option>
                      <option value="medium">Medium (15px)</option>
                      <option value="large">Large (17px)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ed-style" className="block text-xs font-medium text-on-surface mb-1">
                      Text Style
                    </label>
                    <select
                      id="ed-style"
                      value={editorPrefs.textStyle}
                      onChange={(e) =>
                        updateEditorPrefs({
                          textStyle: e.target.value as 'sans' | 'serif' | 'mono',
                        })
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
                    >
                      <option value="sans">Sans-serif</option>
                      <option value="serif">Editorial Serif</option>
                      <option value="mono">Monospace</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ed-width" className="block text-xs font-medium text-on-surface mb-1">
                      Page Width
                    </label>
                    <select
                      id="ed-width"
                      value={editorPrefs.pageWidth}
                      onChange={(e) =>
                        updateEditorPrefs({ pageWidth: e.target.value as 'standard' | 'wide' })
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
                    >
                      <option value="standard">Standard Reading Width</option>
                      <option value="wide">Full Wide Canvas</option>
                    </select>
                  </div>
                </div>

                <div className="divide-y divide-border-subtle border-t border-border">
                  {(
                    [
                      ['spellcheck', 'Spellcheck in block editor', 'Highlight spelling issues while writing'],
                      ['showBlockHandles', 'Show block move & duplicate toolbar controls', 'Display up/down/duplicate/delete block buttons'],
                      ['enableSlashCommands', 'Enable slash (/) block menu', 'Type "/" to search and insert structured blocks'],
                      ['enableMarkdownShortcuts', 'Markdown shortcuts (#, -, [ ])', 'Auto-format headings, lists, and quotes'],
                      ['confirmBlockDelete', 'Confirm before deleting large blocks', 'Show safety check before removing blocks'],
                    ] as const
                  ).map(([key, label, desc]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-4 py-3 cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-on-surface">{label}</p>
                        <p className="text-[11px] text-on-surface-muted">{desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={editorPrefs[key]}
                        onChange={(e) => {
                          updateEditorPrefs({ [key]: e.target.checked });
                          pushToast('Editor preference updated');
                        }}
                        className="h-4 w-4 rounded accent-primary"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {section === 'notifications' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Notifications</h2>
                  <p className="text-xs text-on-surface-muted">
                    Choose which workspace mentions, invitations, and digest emails you receive.
                  </p>
                </div>

                <div className="space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                    In-App Alerts
                  </p>
                  <div className="divide-y divide-border-subtle rounded-xl border border-border px-4">
                    {(
                      [
                        ['inAppMentions', 'Direct @mentions in blocks and comments'],
                        ['inAppComments', 'New replies on pages you authored'],
                        ['inAppInvitations', 'Workspace and document share invitations'],
                        ['inAppWorkspaceUpdates', 'Product release notes & keyboard tips'],
                        ['inAppCollabActivity', 'Collaborator edits in shared notebooks'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between py-3 text-xs cursor-pointer">
                        <span className="font-medium text-on-surface">{label}</span>
                        <input
                          type="checkbox"
                          checked={notificationPrefs[key]}
                          onChange={(e) => updateNotificationPrefs({ [key]: e.target.checked })}
                          className="h-4 w-4 rounded accent-primary"
                        />
                      </label>
                    ))}
                  </div>

                  <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted pt-2">
                    Email Notifications
                  </p>
                  <div className="divide-y divide-border-subtle rounded-xl border border-border px-4">
                    {(
                      [
                        ['emailImportant', 'Immediate email for direct share invites'],
                        ['emailWeeklySummary', 'Weekly digest of edited notebooks'],
                        ['emailAnnouncements', 'Occasional Blocera feature announcements'],
                        ['emailSecurity', 'Sign-in & password security alerts'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between py-3 text-xs cursor-pointer">
                        <span className="font-medium text-on-surface">{label}</span>
                        <input
                          type="checkbox"
                          checked={notificationPrefs[key]}
                          onChange={(e) => updateNotificationPrefs({ [key]: e.target.checked })}
                          className="h-4 w-4 rounded accent-primary"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {section === 'security' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Privacy & Security</h2>
                  <p className="text-xs text-on-surface-muted">
                    {authStatus === 'authenticated'
                      ? user.authProvider === 'supabase'
                        ? 'Your account is authenticated via Supabase Auth with HTTP-only Blocera server sessions.'
                        : 'Your account is signed in with server-verified credentials and scrypt password hashing.'
                      : 'Sign in on /auth to manage server-side credentials and account deletion.'}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-background p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-on-surface">Password</p>
                    <p className="text-[11px] text-on-surface-muted">
                      {user.authProvider === 'supabase'
                        ? 'Update your Supabase Auth account password.'
                        : 'Update your account password securely on the server.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPwdModalOpen(true)}
                    className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-subtle"
                  >
                    Change Password
                  </button>
                </div>

                <div className="rounded-xl border border-danger/35 bg-danger/5 p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-danger">Delete Workspace Account</p>
                    <p className="text-[11px] text-on-surface-muted">
                      {authStatus === 'authenticated'
                        ? 'Permanently delete your server account and all owned workspace data.'
                        : 'Reset local preview workspace data.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-on-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Account
                  </button>
                </div>
              </div>
            )}

            {section === 'workspace' && (
              <form onSubmit={handleSaveWorkspace} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-on-surface">Workspace General</h2>
                  {wsDirty && (
                    <span className="rounded-md bg-warning/15 px-2.5 py-1 text-[11px] font-medium text-warning">
                      Unsaved changes
                    </span>
                  )}
                </div>
                <div>
                  <label htmlFor="ws-name" className="block text-xs font-medium text-on-surface mb-1">
                    Workspace Name
                  </label>
                  <input
                    id="ws-name"
                    type="text"
                    value={wsName}
                    onChange={(e) => {
                      setWsName(e.target.value);
                      setWsDirty(true);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label htmlFor="ws-slug" className="block text-xs font-medium text-on-surface mb-1">
                    Workspace URL Slug
                  </label>
                  <input
                    id="ws-slug"
                    type="text"
                    value={wsSlug}
                    onChange={(e) => {
                      setWsSlug(e.target.value);
                      setWsDirty(true);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-on-surface"
                  />
                </div>
                <div>
                  <label htmlFor="ws-desc" className="block text-xs font-medium text-on-surface mb-1">
                    Description
                  </label>
                  <textarea
                    id="ws-desc"
                    rows={3}
                    value={wsDesc}
                    onChange={(e) => {
                      setWsDesc(e.target.value);
                      setWsDirty(true);
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface resize-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
                  >
                    Save Workspace
                  </button>
                </div>
              </form>
            )}

            {section === 'storage' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Data & Storage</h2>
                  <p className="text-xs text-on-surface-muted">
                    Export all notebooks, folders, and TipTap JSON documents as portable JSON.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-border bg-background p-3.5">
                    <p className="text-[11px] text-on-surface-muted">Notebooks</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{notebooks.length}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-3.5">
                    <p className="text-[11px] text-on-surface-muted">Folders</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{folders.length}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-3.5">
                    <p className="text-[11px] text-on-surface-muted">Pages</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{pages.length}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleExportWorkspaceJson}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Workspace JSON
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      resetWorkspaceDemoData();
                      pushToast('Restored default Blocera seed workspace', 'success');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Restore Sample Seed Data
                  </button>
                </div>
              </div>
            )}

            {section === 'integrations' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">Connected Integrations</h2>
                  <p className="text-xs text-on-surface-muted">
                    Toggle preview integration connections for external knowledge sources.
                  </p>
                </div>

                <div className="divide-y divide-border-subtle rounded-xl border border-border">
                  {(
                    [
                      ['googleDrive', 'Google Drive', 'Attach slides and lab PDFs directly inside blocks'],
                      ['github', 'GitHub', 'Embed repository issues and pull request specs'],
                      ['slack', 'Slack', 'Send page comment notifications to team channels'],
                      ['notionImport', 'Notion Importer', 'Bulk convert Markdown & CSV exports into Blocera'],
                    ] as const
                  ).map(([key, title, desc]) => {
                    const connected = integrations[key];
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 px-4 py-3.5 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <Database className="h-4 w-4 text-primary shrink-0" />
                          <div>
                            <p className="font-semibold text-on-surface">{title}</p>
                            <p className="text-[11px] text-on-surface-muted">{desc}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            toggleIntegration(key);
                            pushToast(
                              connected ? `Disconnected ${title} preview` : `Connected ${title} preview`
                            );
                          }}
                          className={cn(
                            'rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap',
                            connected
                              ? 'border border-border bg-background text-on-surface hover:bg-surface-subtle'
                              : 'bg-primary text-on-primary'
                          )}
                        >
                          {connected ? 'Connected' : 'Connect'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        title="Change Password"
        description={
          user.authProvider === 'supabase'
            ? 'New password is updated directly through your active Supabase Auth session.'
            : 'Current password is verified on the server using scrypt hashing.'
        }
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (authStatus !== 'authenticated') {
              setPwdError('Sign in first on /auth to change your account password.');
              return;
            }

            const supabase = getSupabaseBrowserClient();
            if (user.authProvider === 'supabase' && supabase) {
              if (pwdNext.length < 8 || !/[0-9]/.test(pwdNext)) {
                setPwdError('New password must be at least 8 characters and include a number.');
                return;
              }
              const { error } = await supabase.auth.updateUser({ password: pwdNext });
              if (error) {
                setPwdError(error.message || 'Could not update Supabase password.');
                return;
              }
              setPwdCurrent('');
              setPwdNext('');
              setPwdError(null);
              setPwdModalOpen(false);
              pushToast('Password updated via Supabase Auth', 'success');
              return;
            }

            if (pwdCurrent.length < 6 || pwdNext.length < 8) {
              setPwdError('Current password (6+ chars) and new password (8+ chars) are required.');
              return;
            }
            const res = await apiFetch<{ ok: boolean }>('/api/auth/change-password', {
              method: 'POST',
              body: { currentPassword: pwdCurrent, newPassword: pwdNext },
            });
            if (!res.ok) {
              setPwdError(res.error || 'Could not update password.');
              return;
            }
            setPwdCurrent('');
            setPwdNext('');
            setPwdError(null);
            setPwdModalOpen(false);
            pushToast('Password updated securely', 'success');
          }}
          className="space-y-3"
        >
          {user.authProvider !== 'supabase' && (
            <input
              type="password"
              value={pwdCurrent}
              onChange={(e) => setPwdCurrent(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
            />
          )}
          <input
            type="password"
            value={pwdNext}
            onChange={(e) => setPwdNext(e.target.value)}
            placeholder="New password (8+ chars, 1 number)"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
          />
          {pwdError && <p role="alert" className="text-xs text-danger">{pwdError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPwdModalOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Update Password
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        description='Type "DELETE" below to permanently remove your workspace data.'
      >
        <div className="space-y-4">
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteConfirmText !== 'DELETE'}
              onClick={async () => {
                if (authStatus === 'authenticated') {
                  const supabase = getSupabaseBrowserClient();
                  if (supabase) {
                    await supabase.auth.signOut().catch(() => {});
                  }
                  const res = await apiFetch<{
                    ok: boolean;
                    snapshot: FullServerSnapshot;
                  }>('/api/auth/delete-account', {
                    method: 'POST',
                    body: { confirmation: 'DELETE' },
                  });
                  if (res.ok && res.data?.snapshot) {
                    hydrateFromServer(res.data.snapshot, {
                      authenticated: false,
                      needsFirstAccount: false,
                      sessionToken: '',
                    });
                  }
                } else {
                  resetWorkspaceDemoData();
                }
                setDeleteConfirmText('');
                setDeleteModalOpen(false);
                pushToast('Account and workspace data removed');
              }}
              className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger disabled:opacity-40"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
