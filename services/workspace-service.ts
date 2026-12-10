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
  WorkspaceUser,
} from '@/types/blocera';
import {
  SEED_FOLDERS,
  SEED_NOTEBOOKS,
  SEED_PAGES,
  SEED_TEMPLATES,
  SEED_USER,
} from '@/data/seed';

export interface WorkspaceSnapshot {
  user: WorkspaceUser & { emailVerified?: boolean; authProvider?: 'local' | 'supabase' };
  notebooks: Notebook[];
  folders: Folder[];
  pages: PageDocument[];
  templates: TemplateItem[];
}

export interface FullServerSnapshot extends WorkspaceSnapshot {
  workspace: {
    id: string;
    name: string;
    slug: string;
    description: string;
    plan: 'Free' | 'Pro' | 'Team';
    billingCycle: 'monthly' | 'yearly';
    theme: ThemeMode;
    density: InterfaceDensity;
    sidebarLayout: SidebarLayoutPref;
    accentLabel: string;
    editorPrefs: EditorPreferences;
    notificationPrefs: NotificationPreferences;
    integrations: {
      googleDrive: boolean;
      github: boolean;
      slack: boolean;
      notionImport: boolean;
    };
    recentSearches: string[];
  };
  customTemplates: CustomTemplate[];
  sharedItems: SharedItem[];
  receivedShares: ReceivedShare[];
  pendingInvitations: PendingInvitation[];
  receivedInvitations: ReceivedInvitation[];
  teamMembers: TeamMember[];
  invoices: InvoiceRecord[];
  paymentMethods: PaymentMethodRecord[];
  activity: ActivityEntry[];
}

export interface LaunchCapabilities {
  stripeConfigured: boolean;
  stripeWebhookConfigured?: boolean;
  smtpConfigured: boolean;
  supabaseConfigured?: boolean;
  authProvider?: 'supabase' | 'local';
  demoMode?: boolean;
  demoBillingMode?: boolean;
  appUrl?: string;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  needsFirstAccount: boolean;
  capabilities: LaunchCapabilities;
  snapshot: FullServerSnapshot;
  sessionToken?: string;
}

export interface WorkspaceService {
  readonly mode: 'mock-local' | 'api';
  loadInitialSnapshot(): Promise<WorkspaceSnapshot>;
  exportSnapshotJson(snapshot: WorkspaceSnapshot): string;
}

// Held strictly in JS memory (never written to localStorage or sessionStorage)
let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, status: 500, error: 'Client fetch unavailable during SSR.' };
  }

  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (memorySessionToken) {
    headers['Authorization'] = `Bearer ${memorySessionToken}`;
  }

  try {
    const res = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json.error || `Request failed (${res.status})`,
      };
    }

    return { ok: true, status: res.status, data: json };
  } catch {
    return { ok: false, status: 0, error: 'Network error while reaching Blocera server.' };
  }
}

export class ApiWorkspaceService implements WorkspaceService {
  readonly mode = 'api' as const;

  async loadSession(): Promise<AuthSessionResponse | null> {
    const res = await apiFetch<AuthSessionResponse>('/api/auth/me');
    return res.ok && res.data ? res.data : null;
  }

  async loadInitialSnapshot(): Promise<WorkspaceSnapshot> {
    const res = await apiFetch<{ snapshot: FullServerSnapshot }>('/api/workspace');
    if (res.ok && res.data?.snapshot) {
      return res.data.snapshot;
    }
    return {
      user: SEED_USER,
      notebooks: SEED_NOTEBOOKS,
      folders: SEED_FOLDERS,
      pages: SEED_PAGES,
      templates: SEED_TEMPLATES,
    };
  }

  exportSnapshotJson(snapshot: WorkspaceSnapshot): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        sourceMode: this.mode,
        ...snapshot,
      },
      null,
      2
    );
  }
}

/**
 * Isolated test/fallback adapter kept for unit testing and offline preview.
 */
export class LocalMockWorkspaceService implements WorkspaceService {
  readonly mode = 'mock-local' as const;

  async loadInitialSnapshot(): Promise<WorkspaceSnapshot> {
    return {
      user: SEED_USER,
      notebooks: SEED_NOTEBOOKS,
      folders: SEED_FOLDERS,
      pages: SEED_PAGES,
      templates: SEED_TEMPLATES,
    };
  }

  exportSnapshotJson(snapshot: WorkspaceSnapshot): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        sourceMode: this.mode,
        ...snapshot,
      },
      null,
      2
    );
  }
}

export const apiWorkspaceService = new ApiWorkspaceService();
export const workspaceService: WorkspaceService = apiWorkspaceService;
