'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  CreditCard,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { BloceraLogo } from '@/components/ui/blocera-logo';
import { AvatarBadge } from '@/components/ui/avatar-badge';
import { NewPageModal } from '@/components/dialogs/new-page-modal';
import { NewNotebookModal } from '@/components/dialogs/new-notebook-modal';
import { HelpSupportModal } from '@/components/dialogs/help-support-modal';
import { CommandSearchModal } from '@/components/dialogs/command-search-modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { apiFetch } from '@/services/workspace-service';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import type { Notebook } from '@/types/blocera';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface WorkspaceShellProps {
  children: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  rightPanel?: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultNotebookId?: string;
  defaultFolderId?: string | null;
}

function NotebookIcon({ icon, className }: { icon: Notebook['icon']; className?: string }) {
  switch (icon) {
    case 'graduation-cap':
      return <GraduationCap className={className} />;
    case 'code-2':
      return <Code2 className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function WorkspaceShell({
  children,
  breadcrumbs = [{ label: 'Dashboard' }],
  rightPanel,
  headerActions,
  defaultNotebookId,
  defaultFolderId,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const user = useWorkspaceStore((state) => state.user);
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const clearLocalWorkspaceData = useWorkspaceStore((state) => state.clearLocalWorkspaceData);
  const pushToast = useWorkspaceStore((state) => state.pushToast);
  const workspaceName = useWorkspaceStore((state) => state.workspaceName);
  const currentPlan = useWorkspaceStore((state) => state.currentPlan);
  const theme = useWorkspaceStore((state) => state.theme);
  const setTheme = useWorkspaceStore((state) => state.setTheme);
  const sidebarCollapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setHelpOpen = useWorkspaceStore((state) => state.setHelpOpen);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const pages = useWorkspaceStore((state) => state.pages);
  const activity = useWorkspaceStore((state) => state.activity);
  const receivedInvitations = useWorkspaceStore((state) => state.receivedInvitations);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [expandedNotebooks, setExpandedNotebooks] = useState<Record<string, boolean>>({
    'nb-university': true,
    'nb-development': true,
  });
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newNotebookOpen, setNewNotebookOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const favoriteCount = pages.filter((p) => p.favorite).length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setWorkspaceMenuOpen(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleNotebookExpand = (id: string) => {
    setExpandedNotebooks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const navItems = [
    { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
    { href: '/pages', label: 'All Pages', icon: FileText, match: (p: string) => p.startsWith('/pages') },
    { href: '/recent', label: 'Recent', icon: Clock, match: (p: string) => p.startsWith('/recent') },
    {
      href: '/favorites',
      label: 'Favorites',
      icon: Star,
      badge: favoriteCount > 0 ? favoriteCount : undefined,
      match: (p: string) => p.startsWith('/favorites') || p.startsWith('/library'),
    },
    { href: '/shared', label: 'Shared With Me', icon: Users, match: (p: string) => p.startsWith('/shared') },
    { href: '/templates', label: 'Templates', icon: LayoutTemplate, match: (p: string) => p.startsWith('/templates') },
  ];

  const handleToggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    setTheme(isDark ? 'light' : 'dark');
  };

  const renderSidebarBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-surface border-r border-border">
      {/* Brand + Collapse */}
      <div
        className={cn(
          'flex h-14 items-center border-b border-border px-3 shrink-0',
          isCollapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <Link href="/" onClick={() => setMobileDrawerOpen(false)} className="min-w-0">
          <BloceraLogo size="sm" showWordmark={!isCollapsed} />
        </Link>
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => {
              if (mobileDrawerOpen) setMobileDrawerOpen(false);
              else toggleSidebar();
            }}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex rounded-md p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
        {mobileDrawerOpen && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation drawer"
            className="lg:hidden rounded-md p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Workspace Switcher */}
      {!isCollapsed && (
        <div className="relative px-3 pt-3 pb-2 shrink-0">
          <button
            type="button"
            onClick={() => setWorkspaceMenuOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-left hover:bg-surface-subtle transition-colors"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-on-surface">{workspaceName}</p>
              <p className="text-[11px] text-on-surface-muted">{currentPlan} Plan · {pages.length} pages</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-on-surface-muted shrink-0" />
          </button>

          {workspaceMenuOpen && (
            <div className="absolute left-3 right-3 top-full z-40 mt-1 rounded-lg border border-border bg-surface p-1.5 shadow-lg">
              <div className="px-2 py-1 text-[11px] font-semibold text-on-surface-muted">
                Workspace Actions
              </div>
              <Link
                href="/settings"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMobileDrawerOpen(false);
                }}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
              >
                <Settings className="h-3.5 w-3.5 text-on-surface-muted" />
                Workspace Settings
              </Link>
              <Link
                href="/billing"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMobileDrawerOpen(false);
                }}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
              >
                <CreditCard className="h-3.5 w-3.5 text-on-surface-muted" />
                Team & Billing
              </Link>
              <Link
                href="/onboarding"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setMobileDrawerOpen(false);
                }}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
              >
                <Plus className="h-3.5 w-3.5 text-on-surface-muted" />
                Workspace Onboarding Flow
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Primary Navigation + Notebooks Tree */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5">
        <nav aria-label="Main Navigation" className="space-y-0.5">
          {navItems.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileDrawerOpen(false)}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface',
                  isCollapsed && 'justify-center px-2'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && item.badge !== undefined && (
                  <span className="text-[11px] font-medium tabular-nums text-on-surface-muted">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Notebooks Section */}
        {!isCollapsed && (
          <div>
            <div className="flex items-center justify-between px-2.5 mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                Notebooks
              </span>
              <button
                type="button"
                onClick={() => setNewNotebookOpen(true)}
                aria-label="Add notebook"
                className="rounded p-0.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-0.5">
              {notebooks.map((nb) => {
                const nbFolders = folders.filter((f) => f.notebookId === nb.id);
                const isExpanded = !!expandedNotebooks[nb.id];
                const nbActive = pathname === `/notebooks/${nb.slug}`;

                return (
                  <div key={nb.id}>
                    <div
                      className={cn(
                        'group flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] transition-colors',
                        nbActive
                          ? 'bg-primary-container text-on-primary-container font-semibold'
                          : 'text-on-surface hover:bg-surface-subtle'
                      )}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleNotebookExpand(nb.id)}
                          aria-label={isExpanded ? `Collapse ${nb.name}` : `Expand ${nb.name}`}
                          className="rounded p-0.5 text-on-surface-muted hover:text-on-surface shrink-0"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <Link
                          href={`/notebooks/${nb.slug}`}
                          onClick={() => setMobileDrawerOpen(false)}
                          className="flex items-center gap-2 min-w-0 flex-1 font-medium"
                        >
                          <NotebookIcon icon={nb.icon} className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate">{nb.name}</span>
                        </Link>
                      </div>
                    </div>

                    {isExpanded && nbFolders.length > 0 && (
                      <div className="ml-5 mt-0.5 space-y-0.5 border-l border-border pl-2">
                        {nbFolders.map((folder) => {
                          const folderActive = pathname === `/folders/${folder.slug}`;
                          return (
                            <Link
                              key={folder.id}
                              href={`/folders/${folder.slug}`}
                              onClick={() => setMobileDrawerOpen(false)}
                              className={cn(
                                'flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors',
                                folderActive
                                  ? 'bg-primary-container text-on-primary-container font-semibold'
                                  : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                              )}
                            >
                              <FolderOpen className="h-3 w-3 shrink-0" />
                              <span className="truncate">{folder.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setNewNotebookOpen(true)}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Notebook</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Utilities + User */}
      <div className="border-t border-border p-2.5 space-y-1 shrink-0">
        <Link
          href="/settings"
          onClick={() => setMobileDrawerOpen(false)}
          title={isCollapsed ? 'Settings' : undefined}
          className={cn(
            'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors',
            pathname.startsWith('/settings')
              ? 'bg-primary-container text-on-primary-container font-semibold'
              : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface',
            isCollapsed && 'justify-center px-2'
          )}
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Settings</span>}
        </Link>

        <Link
          href="/billing"
          onClick={() => setMobileDrawerOpen(false)}
          title={isCollapsed ? 'Team & Billing' : undefined}
          className={cn(
            'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors',
            pathname.startsWith('/billing')
              ? 'bg-primary-container text-on-primary-container font-semibold'
              : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface',
            isCollapsed && 'justify-center px-2'
          )}
        >
          <CreditCard className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Team & Billing</span>}
        </Link>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          title={isCollapsed ? 'Help & Support' : undefined}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors',
            isCollapsed && 'justify-center px-2'
          )}
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Help & Support</span>}
        </button>

        {!isCollapsed && (
          <Link
            href={authStatus === 'authenticated' ? '/settings' : '/auth'}
            onClick={() => setMobileDrawerOpen(false)}
            className="mt-1 flex items-center gap-2.5 rounded-lg border border-border bg-background px-2.5 py-2 hover:bg-surface-subtle transition-colors"
          >
            <AvatarBadge name={user.name} useOwnerPhoto size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-on-surface">{user.name}</p>
              <p className="truncate text-[11px] text-on-surface-muted">
                {authStatus === 'authenticated' ? `${user.planLabel} · Synced` : 'Preview · Sign in to sync'}
              </p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-on-surface">
      {/* Desktop Persistent Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200',
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarBody(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-black/45"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="relative z-10 h-full w-72 max-w-[85vw]"
            >
              {renderSidebarBody(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 sm:px-6 backdrop-blur-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
            >
              <Menu className="h-5 w-5" />
            </button>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Expand sidebar"
                className="hidden lg:inline-flex rounded-lg p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-[13px] min-w-0 overflow-hidden">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-on-surface-muted shrink-0" />}
                    {crumb.href && !isLast ? (
                      <Link
                        href={crumb.href}
                        className="truncate text-on-surface-muted hover:text-on-surface transition-colors"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={cn(
                          'truncate',
                          isLast ? 'font-semibold text-on-surface' : 'text-on-surface-muted'
                        )}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              className="hidden md:flex items-center justify-between gap-6 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-on-surface-muted hover:border-primary/50 hover:text-on-surface transition-colors whitespace-nowrap shrink-0"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>Search workspace...</span>
              </span>
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              aria-label="Search workspace"
              className="md:hidden rounded-lg p-2 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
            >
              <Search className="h-4 w-4" />
            </button>

            {headerActions}

            <button
              type="button"
              onClick={() => setNewPageOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Page</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle light or dark theme"
              className="rounded-lg p-2 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative rounded-lg p-2 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
              >
                <Bell className="h-4 w-4" />
                {receivedInvitations.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-border bg-surface p-3 shadow-lg">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs font-semibold text-on-surface">Notifications</span>
                    <Link
                      href="/shared"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Collaboration Hub
                    </Link>
                  </div>
                  <div className="mt-2 space-y-2 max-h-64 overflow-y-auto">
                    {receivedInvitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="rounded-lg border border-border bg-background p-2.5 text-xs"
                      >
                        <p className="font-medium text-on-surface">
                          Invitation: {inv.workspaceOrItem}
                        </p>
                        <p className="mt-0.5 text-[11px] text-on-surface-muted">
                          Invited by {inv.invitedBy} · {inv.permission}
                        </p>
                      </div>
                    ))}
                    {activity.slice(0, 3).map((entry) => (
                      <div key={entry.id} className="rounded-lg px-2 py-1.5 text-xs hover:bg-surface-subtle">
                        <p className="text-on-surface">
                          {entry.actionText}{' '}
                          <span className="font-semibold">{entry.targetName}</span>
                        </p>
                        <p className="text-[11px] text-on-surface-muted">{entry.timeLabel}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                aria-label="User profile menu"
                className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <AvatarBadge name={user.name} useOwnerPhoto size="sm" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-60 rounded-xl border border-border bg-surface p-2 shadow-lg">
                  <div className="border-b border-border px-2.5 py-2 mb-1">
                    <p className="text-xs font-semibold text-on-surface">{user.name}</p>
                    <p className="text-[11px] text-on-surface-muted truncate">{user.email}</p>
                  </div>
                  <Link
                    href="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                  >
                    <Settings className="h-3.5 w-3.5 text-on-surface-muted" />
                    Account & Settings
                  </Link>
                  <Link
                    href="/billing"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-on-surface-muted" />
                    Billing & Team
                  </Link>
                  {authStatus === 'authenticated' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileMenuOpen(false);
                        // Clear local content synchronously so it never survives a failed network logout.
                        clearLocalWorkspaceData();
                        const supabase = getSupabaseBrowserClient();
                        if (supabase) {
                          await supabase.auth.signOut().catch(() => {});
                        }
                        await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
                        clearLocalWorkspaceData();
                        pushToast('Signed out');
                        router.push('/auth');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-danger hover:bg-surface-subtle"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        router.push('/auth');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-primary font-medium hover:bg-surface-subtle"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign In / Create Account
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Body + Optional Contextual Right Panel */}
        <div className="flex flex-1 min-w-0">
          <main className="min-w-0 flex-1">
            {authStatus === 'loading' ? (
              <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-4 animate-pulse">
                <div className="h-8 w-56 rounded-lg bg-surface-subtle" />
                <div className="h-4 w-80 rounded bg-surface-subtle" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
                  <div className="h-28 rounded-xl bg-surface-subtle" />
                  <div className="h-28 rounded-xl bg-surface-subtle" />
                  <div className="h-28 rounded-xl bg-surface-subtle" />
                </div>
              </div>
            ) : (
              children
            )}
          </main>
          {rightPanel && authStatus !== 'loading' && (
            <aside className="hidden xl:block w-80 shrink-0 border-l border-border bg-surface/60">
              {rightPanel}
            </aside>
          )}
        </div>
      </div>

      {/* Global Dialogs */}
      <NewPageModal
        key={`${defaultNotebookId ?? 'root'}-${defaultFolderId ?? 'none'}`}
        open={newPageOpen}
        onClose={() => setNewPageOpen(false)}
        defaultNotebookId={defaultNotebookId}
        defaultFolderId={defaultFolderId}
      />
      <NewNotebookModal
        open={newNotebookOpen}
        onClose={() => setNewNotebookOpen(false)}
      />
      <HelpSupportModal />
      <CommandSearchModal open={searchModalOpen} onClose={() => setSearchModalOpen(false)} />
    </div>
  );
}
