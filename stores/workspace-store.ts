'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { JSONContent } from '@tiptap/core';
import {
  DEFAULT_EDITOR_PREFS,
  DEFAULT_NOTIFICATION_PREFS,
  SEED_ACTIVITY,
  SEED_CUSTOM_TEMPLATES,
  SEED_FOLDERS,
  SEED_INVOICES,
  SEED_NOTEBOOKS,
  SEED_PAGES,
  SEED_PAYMENT_METHODS,
  SEED_PENDING_INVITATIONS,
  SEED_RECEIVED_INVITATIONS,
  SEED_RECEIVED_SHARES,
  SEED_SHARED_ITEMS,
  SEED_TEAM_MEMBERS,
  SEED_TEMPLATES,
  SEED_USER,
} from '@/data/seed';
import {
  apiFetch,
  setMemorySessionToken,
  type FullServerSnapshot,
  type LaunchCapabilities,
} from '@/services/workspace-service';
import type {
  ActivityEntry,
  CustomTemplate,
  EditorPreferences,
  Folder,
  InterfaceDensity,
  InvoiceRecord,
  Notebook,
  NotificationPreferences,
  PageDocument,
  PaymentMethodRecord,
  PendingInvitation,
  ReceivedInvitation,
  ReceivedShare,
  SharedItem,
  SidebarLayoutPref,
  TeamMember,
  TemplateItem,
  ThemeMode,
  ToastMessage,
  WorkspaceRole,
  WorkspaceUser,
} from '@/types/blocera';

export interface WorkspaceState {
  // Backend Session & Capabilities
  authStatus: 'loading' | 'guest' | 'authenticated';
  needsFirstAccount: boolean;
  capabilities: LaunchCapabilities;
  isSyncing: boolean;
  syncError: string | null;

  // User & Workspace
  user: WorkspaceUser & { emailVerified?: boolean; authProvider?: 'local' | 'supabase' };
  workspaceName: string;
  workspaceSlug: string;
  workspaceDescription: string;
  currentPlan: 'Free' | 'Pro' | 'Team';
  billingCycle: 'monthly' | 'yearly';

  // Appearance & Layout
  theme: ThemeMode;
  density: InterfaceDensity;
  sidebarLayout: SidebarLayoutPref;
  sidebarCollapsed: boolean;
  accentLabel: string;

  // Preferences & Integrations
  editorPrefs: EditorPreferences;
  notificationPrefs: NotificationPreferences;
  integrations: {
    googleDrive: boolean;
    github: boolean;
    slack: boolean;
    notionImport: boolean;
  };

  // Core Knowledge Collections
  notebooks: Notebook[];
  folders: Folder[];
  pages: PageDocument[];
  templates: TemplateItem[];
  customTemplates: CustomTemplate[];
  recentSearches: string[];
  activity: ActivityEntry[];

  // Collaboration & Billing
  sharedItems: SharedItem[];
  receivedShares: ReceivedShare[];
  pendingInvitations: PendingInvitation[];
  receivedInvitations: ReceivedInvitation[];
  teamMembers: TeamMember[];
  invoices: InvoiceRecord[];
  paymentMethods: PaymentMethodRecord[];

  // Ephemeral UI State
  toasts: ToastMessage[];
  activeHelpOpen: boolean;

  // Server Hydration Actions
  hydrateFromServer: (
    snapshot: FullServerSnapshot,
    meta: {
      authenticated: boolean;
      needsFirstAccount?: boolean;
      capabilities?: LaunchCapabilities;
      sessionToken?: string;
    }
  ) => void;
  setAuthMeta: (meta: {
    authStatus?: 'loading' | 'guest' | 'authenticated';
    needsFirstAccount?: boolean;
    capabilities?: LaunchCapabilities;
  }) => void;

  // Actions
  setTheme: (theme: ThemeMode) => void;
  setDensity: (density: InterfaceDensity) => void;
  setSidebarLayout: (layout: SidebarLayoutPref) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setAccentLabel: (accent: string) => void;
  setHelpOpen: (open: boolean) => void;

  pushToast: (title: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;

  updateProfile: (patch: Partial<WorkspaceUser>) => void;
  updateWorkspaceSettings: (patch: {
    workspaceName?: string;
    workspaceSlug?: string;
    workspaceDescription?: string;
  }) => void;
  updateEditorPrefs: (patch: Partial<EditorPreferences>) => void;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
  toggleIntegration: (key: keyof WorkspaceState['integrations']) => void;

  // Notebooks & Folders
  createNotebook: (input: {
    name: string;
    description?: string;
    icon: Notebook['icon'];
  }) => Notebook;
  renameNotebook: (id: string, name: string) => void;
  deleteNotebook: (id: string) => void;

  createFolder: (input: {
    name: string;
    description?: string;
    notebookId: string;
  }) => Folder;
  renameFolder: (id: string, name: string) => void;
  moveFolder: (id: string, targetNotebookId: string) => void;
  deleteFolder: (id: string) => void;

  // Pages
  createPage: (input: {
    title: string;
    notebookId: string;
    folderId: string | null;
    pageType?: PageDocument['pageType'];
    tags?: string[];
    content?: JSONContent;
    subtitle?: string;
  }) => PageDocument;
  updatePage: (
    id: string,
    patch: Partial<
      Pick<
        PageDocument,
        'title' | 'subtitle' | 'preview' | 'tags' | 'content' | 'notebookId' | 'notebookName' | 'folderId' | 'folderName' | 'pageType'
      >
    >
  ) => void;
  duplicatePage: (id: string) => PageDocument | null;
  movePage: (id: string, notebookId: string, folderId: string | null) => void;
  deletePages: (ids: string[]) => void;
  toggleFavoritePage: (id: string) => void;
  bulkFavoritePages: (ids: string[], favorite: boolean) => void;
  bulkAddTagToPages: (ids: string[], tag: string) => void;
  addCommentToPage: (pageId: string, body: string) => void;
  markPageOpened: (pageId: string) => void;

  // Search
  addRecentSearch: (term: string) => void;
  removeRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;

  // Templates
  toggleTemplateFavorite: (id: string) => void;
  createCustomTemplate: (input: {
    name: string;
    category: TemplateItem['category'];
    description: string;
    content?: JSONContent;
  }) => CustomTemplate;
  deleteCustomTemplate: (id: string) => void;
  useTemplate: (
    templateId: string,
    titleOverride?: string,
    notebookId?: string,
    folderId?: string | null
  ) => PageDocument | null;

  // Sharing & Collaboration
  inviteCollaborator: (input: {
    email: string;
    target: string;
    permission: Exclude<WorkspaceRole, 'Owner'>;
  }) => void;
  updateSharedPermission: (id: string, permission: Exclude<WorkspaceRole, 'Owner'>) => void;
  updateSharedLinkAccess: (id: string, linkAccess: 'restricted' | 'anyone') => void;
  revokeSharedItem: (id: string) => void;
  leaveReceivedShare: (id: string) => void;
  resendPendingInvitation: (id: string) => void;
  cancelPendingInvitation: (id: string) => void;
  acceptReceivedInvitation: (id: string) => void;
  declineReceivedInvitation: (id: string) => void;

  // Team & Billing
  setBillingCycle: (cycle: 'monthly' | 'yearly') => void;
  setPlan: (plan: 'Free' | 'Pro' | 'Team') => void;
  completeDemoCheckout: (input: {
    plan: 'Pro' | 'Team';
    billingCycle: 'monthly' | 'yearly';
    invoice: InvoiceRecord;
    paymentMethod?: PaymentMethodRecord;
  }) => void;
  inviteTeamMember: (email: string, role: Exclude<WorkspaceRole, 'Owner'>) => void;
  updateMemberRole: (id: string, role: WorkspaceRole) => void;
  removeTeamMember: (id: string) => void;
  addPaymentMethod: (input: { cardholder: string; last4: string; expiry: string; brand: string }) => void;
  setDefaultPaymentMethod: (id: string) => void;
  removePaymentMethod: (id: string) => void;
  resetWorkspaceDemoData: () => void;

  // Synchronously purge all locally persisted user content (logout / account deletion)
  clearLocalWorkspaceData: () => void;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

function extractPreviewText(content: JSONContent): string {
  const parts: string[] = [];
  const walk = (node: JSONContent) => {
    if (node.text) parts.push(node.text);
    if (node.content) node.content.forEach(walk);
  };
  walk(content);
  const combined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return combined.length > 110 ? `${combined.slice(0, 107)}...` : combined || 'Empty page — start writing with "/" blocks.';
}

const pageSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

const EMPTY_USER: WorkspaceState['user'] = {
  id: '',
  name: '',
  username: '',
  email: '',
  bio: '',
  planLabel: 'Free Workspace',
};

const EMPTY_LOCAL_KEYS = ['blocera-workspace-v1', 'blocera-workspace-v2'] as const;

function removeLocalWorkspaceStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        (EMPTY_LOCAL_KEYS as readonly string[]).includes(key) ||
        key.startsWith('blocera-draft-')
      ) {
        keys.push(key);
      }
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore unavailable storage (private mode / quota); state reset still applies.
  }
}

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function getSafeClientStorage(): StateStorage {
  if (typeof window === 'undefined') return noopStorage;
  try {
    // Verify localStorage access (private mode or Node/Bun environments may throw).
    const testKey = '__blocera_storage_check__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return noopStorage;
  }
}

function syncWhenAuthenticated(
  get: () => WorkspaceState,
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): void {
  if (typeof window === 'undefined') return;
  if (get().authStatus !== 'authenticated') return;
  useWorkspaceStore.setState({ isSyncing: true });
  void apiFetch(path, { method, body }).then((res) => {
    if (res.ok) {
      useWorkspaceStore.setState({ isSyncing: false, syncError: null });
      return;
    }

    useWorkspaceStore.setState({ isSyncing: false });
    if (res.status === 401 || res.status === 403) {
      // Session expired or was revoked: drop local data and send the user back to auth.
      get().clearLocalWorkspaceData();
      if (window.location.pathname !== '/auth' && window.location.pathname !== '/login') {
        window.location.assign('/auth');
      }
      return;
    }

    const message = res.error || 'Could not sync change to server';
    useWorkspaceStore.setState({ syncError: message });
    get().pushToast(message, 'warning');
  });
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      authStatus: 'loading',
      needsFirstAccount: false,
      capabilities: {
        stripeConfigured: false,
        smtpConfigured: false,
        supabaseConfigured: false,
        demoMode: false,
        demoBillingMode: false,
      },
      isSyncing: false,
      syncError: null,

      user: EMPTY_USER,
      workspaceName: 'Blocera Workspace',
      workspaceSlug: 'blocera-workspace',
      workspaceDescription: '',
      currentPlan: 'Free',
      billingCycle: 'monthly',

      theme: 'light',
      density: 'comfortable',
      sidebarLayout: 'remember',
      sidebarCollapsed: false,
      accentLabel: 'Indigo',

      editorPrefs: DEFAULT_EDITOR_PREFS,
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      integrations: {
        googleDrive: false,
        github: false,
        slack: false,
        notionImport: false,
      },

      notebooks: [],
      folders: [],
      pages: [],
      templates: [],
      customTemplates: [],
      recentSearches: [],
      activity: [],

      sharedItems: [],
      receivedShares: [],
      pendingInvitations: [],
      receivedInvitations: [],
      teamMembers: [],
      invoices: [],
      paymentMethods: [],

      toasts: [],
      activeHelpOpen: false,

      hydrateFromServer: (snapshot, meta) => {
        if (meta.sessionToken !== undefined) {
          setMemorySessionToken(meta.sessionToken || null);
        }
        set((state) => ({
          authStatus: meta.authenticated ? 'authenticated' : 'guest',
          needsFirstAccount: meta.needsFirstAccount ?? state.needsFirstAccount,
          capabilities: meta.capabilities ?? state.capabilities,
          user: snapshot.user,
          workspaceName: snapshot.workspace.name,
          workspaceSlug: snapshot.workspace.slug,
          workspaceDescription: snapshot.workspace.description,
          currentPlan: snapshot.workspace.plan,
          billingCycle: snapshot.workspace.billingCycle,
          theme: snapshot.workspace.theme,
          density: snapshot.workspace.density,
          sidebarLayout: snapshot.workspace.sidebarLayout,
          sidebarCollapsed:
            snapshot.workspace.sidebarLayout === 'collapsed'
              ? true
              : snapshot.workspace.sidebarLayout === 'expanded'
                ? false
                : state.sidebarCollapsed,
          accentLabel: snapshot.workspace.accentLabel,
          editorPrefs: snapshot.workspace.editorPrefs,
          notificationPrefs: snapshot.workspace.notificationPrefs,
          integrations: snapshot.workspace.integrations,
          recentSearches: snapshot.workspace.recentSearches,
          notebooks: snapshot.notebooks,
          folders: snapshot.folders,
          pages: snapshot.pages,
          templates: snapshot.templates,
          customTemplates: snapshot.customTemplates,
          sharedItems: snapshot.sharedItems,
          receivedShares: snapshot.receivedShares,
          pendingInvitations: snapshot.pendingInvitations,
          receivedInvitations: snapshot.receivedInvitations,
          teamMembers: snapshot.teamMembers,
          invoices: snapshot.invoices,
          paymentMethods: snapshot.paymentMethods,
          activity: snapshot.activity,
        }));
      },

      setAuthMeta: (meta) =>
        set((state) => ({
          authStatus: meta.authStatus ?? state.authStatus,
          needsFirstAccount: meta.needsFirstAccount ?? state.needsFirstAccount,
          capabilities: meta.capabilities ?? state.capabilities,
        })),

      setTheme: (theme) => {
        set({ theme });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { theme });
      },
      setDensity: (density) => {
        set({ density });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { density });
      },
      setSidebarLayout: (sidebarLayout) => {
        set((state) => ({
          sidebarLayout,
          sidebarCollapsed:
            sidebarLayout === 'collapsed'
              ? true
              : sidebarLayout === 'expanded'
                ? false
                : state.sidebarCollapsed,
        }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { sidebarLayout });
      },
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setAccentLabel: (accentLabel) => {
        set({ accentLabel });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { accentLabel });
      },
      setHelpOpen: (activeHelpOpen) => set({ activeHelpOpen }),

      pushToast: (title, variant = 'default') => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set((state) => ({ toasts: [...state.toasts.slice(-3), { id, title, variant }] }));
        if (typeof window !== 'undefined') {
          window.setTimeout(() => {
            get().dismissToast(id);
          }, 3400);
        }
      },
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

      updateProfile: (patch) => {
        set((state) => ({ user: { ...state.user, ...patch } }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { profile: patch });
      },
      updateWorkspaceSettings: (patch) => {
        set((state) => ({ ...state, ...patch }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', patch);
      },
      updateEditorPrefs: (patch) => {
        set((state) => ({ editorPrefs: { ...state.editorPrefs, ...patch } }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { editorPrefs: patch });
      },
      updateNotificationPrefs: (patch) => {
        set((state) => ({ notificationPrefs: { ...state.notificationPrefs, ...patch } }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { notificationPrefs: patch });
      },
      toggleIntegration: (key) => {
        const nextVal = !get().integrations[key];
        set((state) => ({
          integrations: { ...state.integrations, [key]: nextVal },
        }));
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', {
          integrations: { [key]: nextVal },
        });
      },

      createNotebook: ({ name, description, icon }) => {
        const baseSlug = slugify(name);
        const existingSlugs = new Set(get().notebooks.map((n) => n.slug));
        const slug = existingSlugs.has(baseSlug)
          ? `${baseSlug}-${Date.now().toString().slice(-3)}`
          : baseSlug;
        const nb: Notebook = {
          id: `nb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          slug,
          name: name.trim(),
          description: description?.trim() || 'Organized notebook for pages and folders.',
          icon,
          createdAt: 'Today',
          owner: get().user.name,
          lastActivity: 'Just now',
        };
        set((state) => ({
          notebooks: [...state.notebooks, nb],
          activity: [
            {
              id: `act-${Date.now()}`,
              actionText: 'Created notebook',
              targetName: nb.name,
              timeLabel: 'Just now',
              notebookId: nb.id,
              isRecentHighlight: true,
            },
            ...state.activity,
          ],
        }));
        syncWhenAuthenticated(get, '/api/notebooks', 'POST', {
          id: nb.id,
          name: nb.name,
          description: nb.description,
          icon: nb.icon,
        });
        return nb;
      },

      renameNotebook: (id, name) => {
        set((state) => ({
          notebooks: state.notebooks.map((nb) =>
            nb.id === id ? { ...nb, name: name.trim(), lastActivity: 'Just now' } : nb
          ),
          pages: state.pages.map((p) =>
            p.notebookId === id ? { ...p, notebookName: name.trim() } : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/notebooks/${id}`, 'PATCH', { name: name.trim() });
      },

      deleteNotebook: (id) => {
        set((state) => ({
          notebooks: state.notebooks.filter((nb) => nb.id !== id),
          folders: state.folders.filter((f) => f.notebookId !== id),
          pages: state.pages.filter((p) => p.notebookId !== id),
        }));
        syncWhenAuthenticated(get, `/api/notebooks/${id}`, 'DELETE');
      },

      createFolder: ({ name, description, notebookId }) => {
        const baseSlug = slugify(name);
        const existingSlugs = new Set(get().folders.map((f) => f.slug));
        const slug = existingSlugs.has(baseSlug)
          ? `${baseSlug}-${Date.now().toString().slice(-3)}`
          : baseSlug;
        const folder: Folder = {
          id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          slug,
          notebookId,
          name: name.trim(),
          description: description?.trim() || 'Structured folder for grouped pages.',
          icon: 'folder',
          lastEdited: 'Just now',
        };
        set((state) => ({
          folders: [...state.folders, folder],
          activity: [
            {
              id: `act-${Date.now()}`,
              actionText: 'Created folder',
              targetName: folder.name,
              timeLabel: 'Just now',
              notebookId,
              folderId: folder.id,
              isRecentHighlight: true,
            },
            ...state.activity,
          ],
        }));
        syncWhenAuthenticated(get, '/api/folders', 'POST', {
          id: folder.id,
          name: folder.name,
          description: folder.description,
          notebookId,
        });
        return folder;
      },

      renameFolder: (id, name) => {
        set((state) => ({
          folders: state.folders.map((f) =>
            f.id === id ? { ...f, name: name.trim(), lastEdited: 'Just now' } : f
          ),
          pages: state.pages.map((p) =>
            p.folderId === id ? { ...p, folderName: name.trim() } : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/folders/${id}`, 'PATCH', { name: name.trim() });
      },

      moveFolder: (id, targetNotebookId) => {
        set((state) => {
          const targetNb = state.notebooks.find((n) => n.id === targetNotebookId);
          return {
            folders: state.folders.map((f) =>
              f.id === id ? { ...f, notebookId: targetNotebookId, lastEdited: 'Just now' } : f
            ),
            pages: state.pages.map((p) =>
              p.folderId === id && targetNb
                ? { ...p, notebookId: targetNb.id, notebookName: targetNb.name }
                : p
            ),
          };
        });
        syncWhenAuthenticated(get, `/api/folders/${id}`, 'PATCH', { targetNotebookId });
      },

      deleteFolder: (id) => {
        set((state) => ({
          folders: state.folders.filter((f) => f.id !== id),
          pages: state.pages.map((p) =>
            p.folderId === id ? { ...p, folderId: null, folderName: 'General' } : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/folders/${id}`, 'DELETE');
      },

      createPage: ({
        title,
        notebookId,
        folderId,
        pageType = 'Notes',
        tags = [],
        content,
        subtitle,
      }) => {
        const nb = get().notebooks.find((n) => n.id === notebookId) ?? get().notebooks[0];
        const folder = folderId ? get().folders.find((f) => f.id === folderId) : null;
        const initialContent: JSONContent = content ?? {
          type: 'doc',
          content: [
            { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title }] },
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'Start writing here, or type "/" to insert headings, checklists, callouts, tables, equations, or code blocks.',
                },
              ],
            },
          ],
        };
        const page: PageDocument = {
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: title.trim() || 'Untitled Page',
          subtitle: subtitle?.trim() || 'Draft document in Blocera workspace.',
          preview: extractPreviewText(initialContent),
          notebookId: nb ? nb.id : notebookId,
          notebookName: nb ? nb.name : 'Workspace',
          folderId: folder ? folder.id : null,
          folderName: folder ? folder.name : 'General',
          tags: tags.length > 0 ? tags : [pageType],
          pageType,
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          author: get().user.name,
          content: initialContent,
          comments: [],
        };
        set((state) => ({
          pages: [page, ...state.pages.map((p) => ({ ...p, editedOrder: p.editedOrder + 1 }))],
          activity: [
            {
              id: `act-${Date.now()}`,
              actionText: 'Created page',
              targetName: page.title,
              timeLabel: 'Just now',
              notebookId: page.notebookId,
              folderId: page.folderId ?? undefined,
              isRecentHighlight: true,
            },
            ...state.activity,
          ],
        }));
        syncWhenAuthenticated(get, '/api/pages', 'POST', {
          id: page.id,
          action: 'create',
          title: page.title,
          subtitle: page.subtitle,
          notebookId: page.notebookId,
          folderId: page.folderId,
          pageType: page.pageType,
          tags: page.tags,
          content: page.content,
        });
        return page;
      },

      updatePage: (id, patch) => {
        set((state) => ({
          pages: state.pages.map((p) => {
            if (p.id !== id) return p;
            const nextContent = patch.content ?? p.content;
            return {
              ...p,
              ...patch,
              preview: patch.content
                ? extractPreviewText(nextContent)
                : patch.preview ?? p.preview,
              editedLabel: 'Just now',
              editedOrder: 0,
              lastOpenedLabel: 'Just now',
              recentGroup: 'Today',
            };
          }),
        }));

        if (typeof window === 'undefined' || get().authStatus !== 'authenticated') {
          return;
        }

        const existingTimer = pageSaveTimers.get(id);
        if (existingTimer) clearTimeout(existingTimer);

        const delay = patch.content ? 350 : 0;
        const timer = setTimeout(() => {
          pageSaveTimers.delete(id);
          const current = get().pages.find((p) => p.id === id);
          if (!current) return;
          syncWhenAuthenticated(get, `/api/pages/${id}`, 'PATCH', {
            title: current.title,
            subtitle: current.subtitle,
            tags: current.tags,
            pageType: current.pageType,
            notebookId: current.notebookId,
            folderId: current.folderId,
            content: current.content,
          });
        }, delay);
        pageSaveTimers.set(id, timer);
      },

      duplicatePage: (id) => {
        const source = get().pages.find((p) => p.id === id);
        if (!source) return null;
        const copy: PageDocument = {
          ...source,
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: `${source.title} (Copy)`,
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          comments: [],
        };
        set((state) => ({
          pages: [copy, ...state.pages],
        }));
        syncWhenAuthenticated(get, '/api/pages', 'POST', {
          id: copy.id,
          action: 'duplicate',
          sourceId: id,
        });
        return copy;
      },

      movePage: (id, notebookId, folderId) => {
        set((state) => {
          const nb = state.notebooks.find((n) => n.id === notebookId);
          const folder = folderId ? state.folders.find((f) => f.id === folderId) : null;
          return {
            pages: state.pages.map((p) =>
              p.id === id
                ? {
                    ...p,
                    notebookId,
                    notebookName: nb?.name ?? p.notebookName,
                    folderId,
                    folderName: folder ? folder.name : 'General',
                    editedLabel: 'Just now',
                  }
                : p
            ),
          };
        });
        syncWhenAuthenticated(get, `/api/pages/${id}`, 'PATCH', { notebookId, folderId });
      },

      deletePages: (ids) => {
        set((state) => {
          const idSet = new Set(ids);
          return {
            pages: state.pages.filter((p) => !idSet.has(p.id)),
          };
        });
        if (ids.length === 1) {
          syncWhenAuthenticated(get, `/api/pages/${ids[0]}`, 'DELETE');
        } else if (ids.length > 1) {
          syncWhenAuthenticated(get, '/api/pages/bulk', 'POST', { action: 'delete', ids });
        }
      },

      toggleFavoritePage: (id) => {
        set((state) => ({
          pages: state.pages.map((p) =>
            p.id === id ? { ...p, favorite: !p.favorite } : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/pages/${id}`, 'PATCH', { toggleFavorite: true });
      },

      bulkFavoritePages: (ids, favorite) => {
        set((state) => {
          const idSet = new Set(ids);
          return {
            pages: state.pages.map((p) => (idSet.has(p.id) ? { ...p, favorite } : p)),
          };
        });
        syncWhenAuthenticated(get, '/api/pages/bulk', 'POST', {
          action: 'favorite',
          ids,
          favorite,
        });
      },

      bulkAddTagToPages: (ids, tag) => {
        const clean = tag.trim();
        if (!clean) return;
        set((state) => {
          const idSet = new Set(ids);
          return {
            pages: state.pages.map((p) =>
              idSet.has(p.id) && !p.tags.includes(clean)
                ? { ...p, tags: [...p.tags, clean] }
                : p
            ),
          };
        });
        syncWhenAuthenticated(get, '/api/pages/bulk', 'POST', {
          action: 'add-tag',
          ids,
          tag: clean,
        });
      },

      addCommentToPage: (pageId, body) => {
        set((state) => ({
          pages: state.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  comments: [
                    ...p.comments,
                    {
                      id: `c-${Date.now()}`,
                      author: state.user.name,
                      body: body.trim(),
                      createdAt: 'Just now',
                    },
                  ],
                }
              : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/pages/${pageId}`, 'PATCH', {
          commentBody: body.trim(),
        });
      },

      markPageOpened: (pageId) => {
        set((state) => ({
          pages: state.pages.map((p) =>
            p.id === pageId
              ? { ...p, lastOpenedLabel: 'Just now', recentGroup: 'Today' }
              : p
          ),
        }));
        syncWhenAuthenticated(get, `/api/pages/${pageId}`, 'PATCH', { markOpened: true });
      },

      addRecentSearch: (term) => {
        const clean = term.trim();
        if (!clean) return;
        const next = [
          clean,
          ...get().recentSearches.filter((t) => t.toLowerCase() !== clean.toLowerCase()),
        ].slice(0, 6);
        set({ recentSearches: next });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { recentSearches: next });
      },

      removeRecentSearch: (term) => {
        const next = get().recentSearches.filter((t) => t !== term);
        set({ recentSearches: next });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { recentSearches: next });
      },

      clearRecentSearches: () => {
        set({ recentSearches: [] });
        syncWhenAuthenticated(get, '/api/workspace', 'PATCH', { recentSearches: [] });
      },

      toggleTemplateFavorite: (id) => {
        set((state) => ({
          templates: state.templates.map((t) =>
            t.id === id ? { ...t, favorite: !t.favorite } : t
          ),
        }));
        syncWhenAuthenticated(get, '/api/templates', 'PATCH', { templateId: id });
      },

      createCustomTemplate: ({ name, category, description, content }) => {
        const created: CustomTemplate = {
          id: `ctpl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: name.trim(),
          category,
          description: description.trim(),
          updatedLabel: 'Just now',
          uses: 0,
          content: content ?? {
            type: 'doc',
            content: [
              { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: name.trim() }] },
              { type: 'paragraph', content: [{ type: 'text', text: description.trim() }] },
            ],
          },
        };
        set((state) => ({ customTemplates: [created, ...state.customTemplates] }));
        syncWhenAuthenticated(get, '/api/templates', 'POST', {
          action: 'create',
          id: created.id,
          name: created.name,
          category: created.category,
          description: created.description,
          content: created.content,
        });
        return created;
      },

      deleteCustomTemplate: (id) => {
        set((state) => ({
          customTemplates: state.customTemplates.filter((t) => t.id !== id),
        }));
        syncWhenAuthenticated(get, `/api/templates/${id}`, 'DELETE');
      },

      useTemplate: (templateId, titleOverride, notebookId, folderId) => {
        const builtIn = get().templates.find((t) => t.id === templateId);
        const custom = get().customTemplates.find((t) => t.id === templateId);
        const source = builtIn ?? custom;
        if (!source) return null;

        const targetNbId = notebookId || get().notebooks[0]?.id || 'nb-university';
        const nb = get().notebooks.find((n) => n.id === targetNbId) ?? get().notebooks[0];
        const folder = folderId ? get().folders.find((f) => f.id === folderId) : null;
        const page: PageDocument = {
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: titleOverride?.trim() || source.name,
          subtitle: source.description,
          preview: extractPreviewText(source.content),
          notebookId: nb ? nb.id : targetNbId,
          notebookName: nb ? nb.name : 'Workspace',
          folderId: folder ? folder.id : null,
          folderName: folder ? folder.name : 'General',
          tags: [source.category],
          pageType: 'Notes',
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          author: get().user.name,
          content: source.content,
          comments: [],
        };

        set((state) => ({
          pages: [page, ...state.pages.map((p) => ({ ...p, editedOrder: p.editedOrder + 1 }))],
          customTemplates: custom
            ? state.customTemplates.map((ct) =>
                ct.id === custom.id ? { ...ct, uses: ct.uses + 1 } : ct
              )
            : state.customTemplates,
          activity: [
            {
              id: `act-${Date.now()}`,
              actionText: 'Created page from template',
              targetName: page.title,
              timeLabel: 'Just now',
              notebookId: page.notebookId,
              isRecentHighlight: true,
            },
            ...state.activity,
          ],
        }));

        syncWhenAuthenticated(get, '/api/templates', 'POST', {
          action: 'use',
          templateId,
          titleOverride,
          notebookId: page.notebookId,
          folderId: page.folderId,
          pageId: page.id,
        });
        return page;
      },

      inviteCollaborator: ({ email, target, permission }) => {
        set((state) => ({
          pendingInvitations: [
            {
              id: `inv-${Date.now()}`,
              email,
              target,
              permission,
              sentDate: 'Just now',
            },
            ...state.pendingInvitations,
          ],
          sharedItems: [
            {
              id: `sh-${Date.now()}`,
              title: target,
              kind: 'page',
              sharedWith: email,
              permission,
              sharedDate: 'Today',
              lastActivity: 'Invited just now',
              linkAccess: 'restricted',
            },
            ...state.sharedItems,
          ],
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', {
          action: 'invite',
          email,
          target,
          permission,
        });
      },

      updateSharedPermission: (id, permission) => {
        set((state) => ({
          sharedItems: state.sharedItems.map((item) =>
            item.id === id ? { ...item, permission } : item
          ),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'PATCH', { id, permission });
      },

      updateSharedLinkAccess: (id, linkAccess) => {
        set((state) => ({
          sharedItems: state.sharedItems.map((item) =>
            item.id === id ? { ...item, linkAccess } : item
          ),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'PATCH', { id, linkAccess });
      },

      revokeSharedItem: (id) => {
        set((state) => ({
          sharedItems: state.sharedItems.filter((item) => item.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', {
          action: 'revoke-shared',
          id,
        });
      },

      leaveReceivedShare: (id) => {
        set((state) => ({
          receivedShares: state.receivedShares.filter((item) => item.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', {
          action: 'leave-received',
          id,
        });
      },

      resendPendingInvitation: (id) => {
        set((state) => ({
          pendingInvitations: state.pendingInvitations.map((inv) =>
            inv.id === id ? { ...inv, sentDate: 'Resent just now' } : inv
          ),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', { action: 'resend', id });
      },

      cancelPendingInvitation: (id) => {
        set((state) => ({
          pendingInvitations: state.pendingInvitations.filter((inv) => inv.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', { action: 'cancel-sent', id });
      },

      acceptReceivedInvitation: (id) => {
        set((state) => {
          const inv = state.receivedInvitations.find((r) => r.id === id);
          if (!inv) return state;
          return {
            receivedInvitations: state.receivedInvitations.filter((r) => r.id !== id),
            receivedShares: [
              {
                id: `rsh-${Date.now()}`,
                pageId: state.pages[0]?.id ?? 'p1',
                title: inv.workspaceOrItem,
                ownerName: inv.invitedBy,
                permission: inv.permission,
                sharedDate: 'Today',
                lastEdited: 'Just now',
              },
              ...state.receivedShares,
            ],
          };
        });
        syncWhenAuthenticated(get, '/api/sharing', 'POST', {
          action: 'accept-received',
          id,
        });
      },

      declineReceivedInvitation: (id) => {
        set((state) => ({
          receivedInvitations: state.receivedInvitations.filter((r) => r.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/sharing', 'POST', {
          action: 'decline-received',
          id,
        });
      },

      setBillingCycle: (billingCycle) => {
        set({ billingCycle });
        syncWhenAuthenticated(get, '/api/billing', 'PATCH', {
          action: 'set-cycle',
          billingCycle,
        });
      },

      setPlan: (currentPlan) => {
        set((state) => ({
          currentPlan,
          user: { ...state.user, planLabel: `${currentPlan} Workspace` },
        }));
        syncWhenAuthenticated(get, '/api/billing', 'POST', {
          action: 'select-plan',
          plan: currentPlan,
          billingCycle: get().billingCycle,
        });
      },

      completeDemoCheckout: ({ plan, billingCycle, invoice, paymentMethod }) => {
        set((state) => ({
          currentPlan: plan,
          billingCycle,
          user: { ...state.user, planLabel: `${plan} Workspace` },
          invoices: [invoice, ...state.invoices],
          paymentMethods: paymentMethod
            ? [
                ...state.paymentMethods.map((pm) => ({ ...pm, isDefault: false })),
                paymentMethod,
              ]
            : state.paymentMethods,
          activity: [
            {
              id: `act-${Date.now()}`,
              actionText: 'Completed demo billing upgrade to',
              targetName: `${plan} Plan`,
              timeLabel: 'Just now',
              isRecentHighlight: true,
            },
            ...state.activity,
          ],
        }));
      },

      inviteTeamMember: (email, role) => {
        set((state) => ({
          teamMembers: [
            ...state.teamMembers,
            {
              id: `tm-${Date.now()}`,
              name: email.split('@')[0],
              email,
              role,
              status: 'Pending',
            },
          ],
        }));
        syncWhenAuthenticated(get, '/api/billing', 'POST', {
          action: 'invite-member',
          email,
          role,
        });
      },

      updateMemberRole: (id, role) => {
        set((state) => ({
          teamMembers: state.teamMembers.map((m) =>
            m.id === id ? { ...m, role } : m
          ),
        }));
        syncWhenAuthenticated(get, '/api/billing', 'PATCH', {
          action: 'update-member-role',
          id,
          role,
        });
      },

      removeTeamMember: (id) => {
        set((state) => ({
          teamMembers: state.teamMembers.filter((m) => m.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/billing', 'DELETE', {
          kind: 'member',
          id,
        });
      },

      addPaymentMethod: ({ cardholder, last4, expiry, brand }) =>
        set((state) => ({
          paymentMethods: [
            ...state.paymentMethods,
            {
              id: `pm-${Date.now()}`,
              cardholder,
              last4,
              expiry,
              brand,
              isDefault: state.paymentMethods.length === 0,
            },
          ],
        })),

      setDefaultPaymentMethod: (id) => {
        set((state) => ({
          paymentMethods: state.paymentMethods.map((pm) => ({
            ...pm,
            isDefault: pm.id === id,
          })),
        }));
        syncWhenAuthenticated(get, '/api/billing', 'PATCH', {
          action: 'set-default-card',
          id,
        });
      },

      removePaymentMethod: (id) => {
        set((state) => ({
          paymentMethods: state.paymentMethods.filter((pm) => pm.id !== id),
        }));
        syncWhenAuthenticated(get, '/api/billing', 'DELETE', {
          kind: 'card',
          id,
        });
      },

      resetWorkspaceDemoData: () => {
        set({
          user: SEED_USER,
          workspaceName: "Abhinandan's Workspace",
          workspaceSlug: 'abhinandan-workspace',
          workspaceDescription:
            'Personal & academic knowledge workspace for structured notes, labs, and engineering docs.',
          currentPlan: 'Pro',
          notebooks: SEED_NOTEBOOKS,
          folders: SEED_FOLDERS,
          pages: SEED_PAGES,
          templates: SEED_TEMPLATES,
          customTemplates: SEED_CUSTOM_TEMPLATES,
          sharedItems: SEED_SHARED_ITEMS,
          receivedShares: SEED_RECEIVED_SHARES,
          pendingInvitations: SEED_PENDING_INVITATIONS,
          receivedInvitations: SEED_RECEIVED_INVITATIONS,
          teamMembers: SEED_TEAM_MEMBERS,
          invoices: SEED_INVOICES,
          paymentMethods: SEED_PAYMENT_METHODS,
          activity: SEED_ACTIVITY,
          editorPrefs: DEFAULT_EDITOR_PREFS,
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        });
        syncWhenAuthenticated(get, '/api/workspace', 'POST', { action: 'reset-seed' });
      },

      clearLocalWorkspaceData: () => {
        // Purge persisted content first, then reset in-memory state to safe empty defaults.
        removeLocalWorkspaceStorage();
        setMemorySessionToken(null);
        set({
          authStatus: 'guest',
          needsFirstAccount: false,
          isSyncing: false,
          user: EMPTY_USER,
          workspaceName: '',
          workspaceSlug: '',
          workspaceDescription: '',
          currentPlan: 'Free',
          billingCycle: 'monthly',
          notebooks: [],
          folders: [],
          pages: [],
          templates: [],
          customTemplates: [],
          recentSearches: [],
          activity: [],
          sharedItems: [],
          receivedShares: [],
          pendingInvitations: [],
          receivedInvitations: [],
          teamMembers: [],
          invoices: [],
          paymentMethods: [],
          toasts: [],
          activeHelpOpen: false,
        });
      },
    }),
    {
      name: 'blocera-workspace-v2',
      storage: createJSONStorage(() => getSafeClientStorage()),
      // Persist only safe UI preferences. Account data and user content rehydrate from the server.
      partialize: (state) => ({
        theme: state.theme,
        density: state.density,
        sidebarLayout: state.sidebarLayout,
        sidebarCollapsed: state.sidebarCollapsed,
        accentLabel: state.accentLabel,
        editorPrefs: state.editorPrefs,
        notificationPrefs: state.notificationPrefs,
        integrations: state.integrations,
        recentSearches: state.recentSearches,
      }),
    }
  )
);

// Purge the legacy store immediately so an old account's content never renders on this device.
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem('blocera-workspace-v1');
  } catch {
    // Ignore unavailable storage.
  }
}
