import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { JSONContent } from '@tiptap/core';
import type { VerifiedSupabaseUser } from '@/lib/supabase/server';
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
import { sanitizeSafeUrl } from '@/lib/url-safety';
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
  WorkspaceRole,
  WorkspaceUser,
} from '@/types/blocera';

export interface ServerWorkspacePayload {
  user: WorkspaceUser & { emailVerified?: boolean; authProvider?: 'local' | 'supabase' };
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
  notebooks: Notebook[];
  folders: Folder[];
  pages: PageDocument[];
  templates: TemplateItem[];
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

declare global {
  var __bloceraDb: DatabaseSync | undefined;
  var __bloceraDbPath: string | undefined;
}

export function resolveDatabasePath(): string {
  const raw = process.env.DATABASE_PATH?.trim();
  if (!raw) {
    return path.resolve(process.cwd(), '.data', 'blocera.sqlite');
  }
  if (raw === ':memory:') {
    return ':memory:';
  }
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      supabase_user_id TEXT,
      auth_provider TEXT NOT NULL DEFAULT 'local',
      bio TEXT NOT NULL DEFAULT '',
      plan_label TEXT NOT NULL DEFAULT 'Pro Workspace',
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      kind TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      plan TEXT NOT NULL DEFAULT 'Pro',
      billing_cycle TEXT NOT NULL DEFAULT 'monthly',
      theme TEXT NOT NULL DEFAULT 'light',
      density TEXT NOT NULL DEFAULT 'comfortable',
      sidebar_layout TEXT NOT NULL DEFAULT 'remember',
      accent_label TEXT NOT NULL DEFAULT 'Indigo',
      editor_prefs_json TEXT NOT NULL,
      notification_prefs_json TEXT NOT NULL,
      integrations_json TEXT NOT NULL,
      recent_searches_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notebooks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'book-open',
      created_at TEXT NOT NULL,
      owner TEXT NOT NULL,
      last_activity TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      notebook_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'folder',
      last_edited TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      notebook_id TEXT NOT NULL,
      folder_id TEXT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      preview TEXT NOT NULL DEFAULT '',
      notebook_name TEXT NOT NULL,
      folder_name TEXT NOT NULL DEFAULT 'General',
      tags_json TEXT NOT NULL DEFAULT '[]',
      page_type TEXT NOT NULL DEFAULT 'Notes',
      favorite INTEGER NOT NULL DEFAULT 0,
      edited_label TEXT NOT NULL DEFAULT 'Just now',
      edited_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      created_order INTEGER NOT NULL DEFAULT 0,
      last_opened_label TEXT NOT NULL DEFAULT 'Just now',
      recent_group TEXT NOT NULL DEFAULT 'Today',
      author TEXT NOT NULL,
      content_json TEXT NOT NULL,
      comments_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS custom_templates (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      updated_label TEXT NOT NULL,
      uses INTEGER NOT NULL DEFAULT 0,
      content_json TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS template_favorites (
      workspace_id TEXT NOT NULL,
      template_id TEXT NOT NULL,
      PRIMARY KEY (workspace_id, template_id),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shared_items (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      shared_with TEXT NOT NULL,
      permission TEXT NOT NULL,
      shared_date TEXT NOT NULL,
      last_activity TEXT NOT NULL,
      link_access TEXT NOT NULL DEFAULT 'restricted',
      share_token TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS received_shares (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      page_id TEXT NOT NULL,
      title TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      permission TEXT NOT NULL,
      shared_date TEXT NOT NULL,
      last_edited TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      direction TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      target TEXT NOT NULL DEFAULT '',
      invited_by TEXT NOT NULL DEFAULT '',
      permission TEXT NOT NULL,
      sent_date TEXT NOT NULL DEFAULT 'Just now',
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      brand TEXT NOT NULL,
      last4 TEXT NOT NULL,
      expiry TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      cardholder TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      amount TEXT NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      action_text TEXT NOT NULL,
      target_name TEXT NOT NULL,
      time_label TEXT NOT NULL,
      notebook_id TEXT,
      folder_id TEXT,
      is_recent_highlight INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
    );
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => String(c.name)));
  if (!colNames.has('supabase_user_id')) {
    db.exec('ALTER TABLE users ADD COLUMN supabase_user_id TEXT');
  }
  if (!colNames.has('auth_provider')) {
    db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'local'");
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_supabase_uid ON users(supabase_user_id)');
}

export function getDb(customPath?: string): DatabaseSync {
  const targetPath = customPath ?? resolveDatabasePath();
  if (!customPath && globalThis.__bloceraDb && globalThis.__bloceraDbPath === targetPath) {
    return globalThis.__bloceraDb;
  }

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  initSchema(db);

  if (!customPath) {
    globalThis.__bloceraDb = db;
    globalThis.__bloceraDbPath = targetPath;
  }

  return db;
}

export function sanitizeTipTapContent(node: JSONContent): JSONContent {
  const cleanNode: JSONContent = { ...node };

  if (cleanNode.type === 'image' && cleanNode.attrs && typeof cleanNode.attrs.src === 'string') {
    const checked = sanitizeSafeUrl(cleanNode.attrs.src, { allowRelativeImage: true });
    cleanNode.attrs = {
      ...cleanNode.attrs,
      src: checked.valid ? checked.normalized : '/images/electromagnetism-diagram.jpg',
    };
  }

  if (Array.isArray(cleanNode.marks)) {
    cleanNode.marks = cleanNode.marks.map((mark) => {
      if (mark.type === 'link' && mark.attrs && typeof mark.attrs.href === 'string') {
        const checked = sanitizeSafeUrl(mark.attrs.href, { allowMailto: true });
        return {
          ...mark,
          attrs: {
            ...mark.attrs,
            href: checked.valid ? checked.normalized : 'https://blocera.app',
            rel: 'noopener noreferrer nofollow',
          },
        };
      }
      return mark;
    });
  }

  if (Array.isArray(cleanNode.content)) {
    cleanNode.content = cleanNode.content.map(sanitizeTipTapContent);
  }

  return cleanNode;
}

export function extractPreviewText(content: JSONContent): string {
  const parts: string[] = [];
  const walk = (node: JSONContent) => {
    if (node.text) parts.push(node.text);
    if (node.content) node.content.forEach(walk);
  };
  walk(content);
  const combined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return combined.length > 110
    ? `${combined.slice(0, 107)}...`
    : combined || 'Empty page — start writing with "/" blocks.';
}

export function slugifyText(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

export function getUserCount(db: DatabaseSync): number {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  return Number(row?.count ?? 0);
}

export function seedWorkspaceData(
  db: DatabaseSync,
  workspaceId: string,
  ownerName: string,
  ownerEmail: string
): void {
  const nbIdMap = new Map<string, string>();
  const folderIdMap = new Map<string, string>();
  const pageIdMap = new Map<string, string>();

  const insertNb = db.prepare(
    'INSERT INTO notebooks (id, workspace_id, slug, name, description, icon, created_at, owner, last_activity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const nb of SEED_NOTEBOOKS) {
    const newId = `${workspaceId}-${nb.id}`;
    nbIdMap.set(nb.id, newId);
    insertNb.run(
      newId,
      workspaceId,
      nb.slug,
      nb.name,
      nb.description,
      nb.icon,
      nb.createdAt,
      ownerName,
      nb.lastActivity
    );
  }

  const insertFolder = db.prepare(
    'INSERT INTO folders (id, workspace_id, notebook_id, slug, name, description, icon, last_edited) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const f of SEED_FOLDERS) {
    const newId = `${workspaceId}-${f.id}`;
    folderIdMap.set(f.id, newId);
    insertFolder.run(
      newId,
      workspaceId,
      nbIdMap.get(f.notebookId) ?? `${workspaceId}-${f.notebookId}`,
      f.slug,
      f.name,
      f.description,
      f.icon,
      f.lastEdited
    );
  }

  const insertPage = db.prepare(`
    INSERT INTO pages (
      id, workspace_id, notebook_id, folder_id, title, subtitle, preview,
      notebook_name, folder_name, tags_json, page_type, favorite,
      edited_label, edited_order, created_at, created_order,
      last_opened_label, recent_group, author, content_json, comments_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = Date.now();
  for (const p of SEED_PAGES) {
    const newId = `${workspaceId}-${p.id}`;
    pageIdMap.set(p.id, newId);
    insertPage.run(
      newId,
      workspaceId,
      nbIdMap.get(p.notebookId) ?? `${workspaceId}-${p.notebookId}`,
      p.folderId ? (folderIdMap.get(p.folderId) ?? null) : null,
      p.title,
      p.subtitle,
      p.preview,
      p.notebookName,
      p.folderName,
      JSON.stringify(p.tags),
      p.pageType,
      p.favorite ? 1 : 0,
      p.editedLabel,
      p.editedOrder,
      p.createdAt,
      p.createdOrder,
      p.lastOpenedLabel,
      p.recentGroup,
      ownerName,
      JSON.stringify(p.content),
      JSON.stringify(p.comments),
      now - p.editedOrder * 60_000
    );
  }

  const insertCustomTpl = db.prepare(
    'INSERT INTO custom_templates (id, workspace_id, name, category, description, updated_label, uses, content_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const ct of SEED_CUSTOM_TEMPLATES) {
    insertCustomTpl.run(
      `${workspaceId}-${ct.id}`,
      workspaceId,
      ct.name,
      ct.category,
      ct.description,
      ct.updatedLabel,
      ct.uses,
      JSON.stringify(ct.content)
    );
  }

  const insertTplFav = db.prepare(
    'INSERT OR IGNORE INTO template_favorites (workspace_id, template_id) VALUES (?, ?)'
  );
  for (const tpl of SEED_TEMPLATES) {
    if (tpl.favorite) {
      insertTplFav.run(workspaceId, tpl.id);
    }
  }

  const insertShared = db.prepare(
    'INSERT INTO shared_items (id, workspace_id, title, kind, shared_with, permission, shared_date, last_activity, link_access, share_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const sh of SEED_SHARED_ITEMS) {
    insertShared.run(
      `${workspaceId}-${sh.id}`,
      workspaceId,
      sh.title,
      sh.kind,
      sh.sharedWith,
      sh.permission,
      sh.sharedDate,
      sh.lastActivity,
      sh.linkAccess,
      `shr-${workspaceId.slice(-6)}-${sh.id}`
    );
  }

  const insertRecShare = db.prepare(
    'INSERT INTO received_shares (id, workspace_id, page_id, title, owner_name, permission, shared_date, last_edited) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const rs of SEED_RECEIVED_SHARES) {
    insertRecShare.run(
      `${workspaceId}-${rs.id}`,
      workspaceId,
      pageIdMap.get(rs.pageId) ?? `${workspaceId}-${rs.pageId}`,
      rs.title,
      rs.ownerName,
      rs.permission,
      rs.sharedDate,
      rs.lastEdited
    );
  }

  const insertInv = db.prepare(
    'INSERT INTO invitations (id, workspace_id, direction, email, target, invited_by, permission, sent_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const pi of SEED_PENDING_INVITATIONS) {
    insertInv.run(
      `${workspaceId}-${pi.id}`,
      workspaceId,
      'sent',
      pi.email,
      pi.target,
      ownerName,
      pi.permission,
      pi.sentDate
    );
  }
  for (const ri of SEED_RECEIVED_INVITATIONS) {
    insertInv.run(
      `${workspaceId}-${ri.id}`,
      workspaceId,
      'received',
      ownerEmail,
      ri.workspaceOrItem,
      ri.invitedBy,
      ri.permission,
      'Today'
    );
  }

  const insertMember = db.prepare(
    'INSERT INTO team_members (id, workspace_id, name, email, role, status) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const tm of SEED_TEAM_MEMBERS) {
    const isOwner = tm.role === 'Owner';
    insertMember.run(
      `${workspaceId}-${tm.id}`,
      workspaceId,
      isOwner ? ownerName : tm.name,
      isOwner ? ownerEmail : tm.email,
      tm.role,
      tm.status
    );
  }

  const insertPm = db.prepare(
    'INSERT INTO payment_methods (id, workspace_id, brand, last4, expiry, is_default, cardholder) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const pm of SEED_PAYMENT_METHODS) {
    insertPm.run(
      `${workspaceId}-${pm.id}`,
      workspaceId,
      pm.brand,
      pm.last4,
      pm.expiry,
      pm.isDefault ? 1 : 0,
      ownerName
    );
  }

  const insertInvRec = db.prepare(
    'INSERT INTO invoices (id, workspace_id, date, description, amount, status) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const inv of SEED_INVOICES) {
    insertInvRec.run(
      `${workspaceId}-${inv.id}`,
      workspaceId,
      inv.date,
      inv.description,
      inv.amount,
      inv.status
    );
  }

  const insertAct = db.prepare(
    'INSERT INTO activity_log (id, workspace_id, action_text, target_name, time_label, notebook_id, folder_id, is_recent_highlight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  SEED_ACTIVITY.forEach((act, idx) => {
    insertAct.run(
      `${workspaceId}-${act.id}`,
      workspaceId,
      act.actionText,
      act.targetName,
      act.timeLabel,
      act.notebookId ? (nbIdMap.get(act.notebookId) ?? null) : null,
      act.folderId ? (folderIdMap.get(act.folderId) ?? null) : null,
      act.isRecentHighlight ? 1 : 0,
      now - idx * 60_000
    );
  });
}

export function clearWorkspaceData(db: DatabaseSync, workspaceId: string): void {
  db.prepare('DELETE FROM activity_log WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM invoices WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM payment_methods WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM team_members WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM invitations WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM received_shares WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM shared_items WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM template_favorites WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM custom_templates WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM pages WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM folders WHERE workspace_id = ?').run(workspaceId);
  db.prepare('DELETE FROM notebooks WHERE workspace_id = ?').run(workspaceId);
}

export function ensureSupabaseUserWorkspace(
  db: DatabaseSync,
  supaUser: VerifiedSupabaseUser
): {
  userRow: Record<string, unknown>;
  workspaceId: string;
  isNewAccount: boolean;
} {
  const email = supaUser.email.trim().toLowerCase();
  let userRow = db
    .prepare('SELECT * FROM users WHERE supabase_user_id = ? LIMIT 1')
    .get(supaUser.id) as Record<string, unknown> | undefined;

  if (!userRow) {
    userRow = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
      .get(email) as Record<string, unknown> | undefined;
  }

  const nowIso = new Date().toISOString();

  if (userRow) {
    const userId = String(userRow.id);
    db.prepare(
      `UPDATE users SET supabase_user_id = ?, auth_provider = 'supabase', email_verified = CASE WHEN ? = 1 THEN 1 ELSE email_verified END WHERE id = ?`
    ).run(supaUser.id, supaUser.emailVerified ? 1 : 0, userId);

    const refreshedUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as Record<string, unknown>;

    let wsRow = db
      .prepare('SELECT id FROM workspaces WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(userId) as { id: string } | undefined;

    if (!wsRow) {
      const workspaceId = `ws-${crypto.randomUUID().slice(0, 12)}`;
      const displayName = String(refreshedUser.name || supaUser.name);
      const wsName = `${displayName.split(' ')[0]}'s Workspace`;
      db.prepare(`
        INSERT INTO workspaces (
          id, owner_id, name, slug, description, plan, billing_cycle, theme, density,
          sidebar_layout, accent_label, editor_prefs_json, notification_prefs_json,
          integrations_json, recent_searches_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        workspaceId,
        userId,
        wsName,
        slugifyText(wsName),
        'Personal & academic knowledge workspace for structured notes, labs, and engineering docs.',
        'Pro',
        'monthly',
        'light',
        'comfortable',
        'remember',
        'Indigo',
        JSON.stringify(DEFAULT_EDITOR_PREFS),
        JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
        JSON.stringify({ googleDrive: true, github: true, slack: false, notionImport: false }),
        JSON.stringify(['Electromagnetism', 'Kirchhoff', 'JavaScript', 'AI Research']),
        nowIso,
        nowIso
      );
      seedWorkspaceData(db, workspaceId, displayName, email);
      wsRow = { id: workspaceId };
    }

    return {
      userRow: refreshedUser,
      workspaceId: String(wsRow.id),
      isNewAccount: false,
    };
  }

  const userId = `usr-${crypto.randomUUID().slice(0, 12)}`;
  const workspaceId = `ws-${crypto.randomUUID().slice(0, 12)}`;
  const username = slugifyText(supaUser.name || email.split('@')[0] || 'member');
  const wsName = `${supaUser.name.split(' ')[0] || 'My'}'s Workspace`;

  db.prepare(`
    INSERT INTO users (
      id, name, username, email, password_hash, supabase_user_id, auth_provider,
      bio, plan_label, email_verified, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'supabase', ?, ?, ?, ?)
  `).run(
    userId,
    supaUser.name,
    username,
    email,
    'supabase-managed',
    supaUser.id,
    'Blocera workspace member.',
    'Pro Workspace',
    supaUser.emailVerified ? 1 : 0,
    nowIso
  );

  db.prepare(`
    INSERT INTO workspaces (
      id, owner_id, name, slug, description, plan, billing_cycle, theme, density,
      sidebar_layout, accent_label, editor_prefs_json, notification_prefs_json,
      integrations_json, recent_searches_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    workspaceId,
    userId,
    wsName,
    slugifyText(wsName),
    'Personal & academic knowledge workspace for structured notes, labs, and engineering docs.',
    'Pro',
    'monthly',
    'light',
    'comfortable',
    'remember',
    'Indigo',
    JSON.stringify(DEFAULT_EDITOR_PREFS),
    JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
    JSON.stringify({ googleDrive: true, github: true, slack: false, notionImport: false }),
    JSON.stringify(['Electromagnetism', 'Kirchhoff', 'JavaScript', 'AI Research']),
    nowIso,
    nowIso
  );

  seedWorkspaceData(db, workspaceId, supaUser.name, email);

  const createdUser = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown>;

  return {
    userRow: createdUser,
    workspaceId,
    isNewAccount: true,
  };
}

export function getWorkspaceSnapshot(
  db: DatabaseSync,
  workspaceId: string,
  userRow: Record<string, unknown>
): ServerWorkspacePayload | null {
  const ws = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(workspaceId);
  if (!ws) return null;

  const favRows = db
    .prepare('SELECT template_id FROM template_favorites WHERE workspace_id = ?')
    .all(workspaceId);
  const favSet = new Set(favRows.map((r) => String(r.template_id)));

  const notebooks = db
    .prepare('SELECT * FROM notebooks WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: String(r.description),
      icon: String(r.icon) as Notebook['icon'],
      createdAt: String(r.created_at),
      owner: String(r.owner),
      lastActivity: String(r.last_activity),
    }));

  const folders = db
    .prepare('SELECT * FROM folders WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      notebookId: String(r.notebook_id),
      name: String(r.name),
      description: String(r.description),
      icon: String(r.icon) as Folder['icon'],
      lastEdited: String(r.last_edited),
    }));

  const pages = db
    .prepare('SELECT * FROM pages WHERE workspace_id = ? ORDER BY edited_order ASC, updated_at DESC')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      title: String(r.title),
      subtitle: String(r.subtitle),
      preview: String(r.preview),
      notebookId: String(r.notebook_id),
      notebookName: String(r.notebook_name),
      folderId: r.folder_id ? String(r.folder_id) : null,
      folderName: String(r.folder_name),
      tags: JSON.parse(String(r.tags_json)) as string[],
      pageType: String(r.page_type) as PageDocument['pageType'],
      favorite: Number(r.favorite) === 1,
      editedLabel: String(r.edited_label),
      editedOrder: Number(r.edited_order),
      createdAt: String(r.created_at),
      createdOrder: Number(r.created_order),
      lastOpenedLabel: String(r.last_opened_label),
      recentGroup: String(r.recent_group) as PageDocument['recentGroup'],
      author: String(r.author),
      content: JSON.parse(String(r.content_json)) as JSONContent,
      comments: JSON.parse(String(r.comments_json)) as PageDocument['comments'],
    }));

  const customTemplates = db
    .prepare('SELECT * FROM custom_templates WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: String(r.category) as CustomTemplate['category'],
      description: String(r.description),
      updatedLabel: String(r.updated_label),
      uses: Number(r.uses),
      content: JSON.parse(String(r.content_json)) as JSONContent,
    }));

  const sharedItems = db
    .prepare('SELECT * FROM shared_items WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      title: String(r.title),
      kind: String(r.kind) as SharedItem['kind'],
      sharedWith: String(r.shared_with),
      permission: String(r.permission) as SharedItem['permission'],
      sharedDate: String(r.shared_date),
      lastActivity: String(r.last_activity),
      linkAccess: String(r.link_access) as SharedItem['linkAccess'],
    }));

  const receivedShares = db
    .prepare('SELECT * FROM received_shares WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      pageId: String(r.page_id),
      title: String(r.title),
      ownerName: String(r.owner_name),
      permission: String(r.permission) as ReceivedShare['permission'],
      sharedDate: String(r.shared_date),
      lastEdited: String(r.last_edited),
    }));

  const invRows = db
    .prepare('SELECT * FROM invitations WHERE workspace_id = ?')
    .all(workspaceId);

  const pendingInvitations: PendingInvitation[] = invRows
    .filter((r) => String(r.direction) === 'sent')
    .map((r) => ({
      id: String(r.id),
      email: String(r.email),
      target: String(r.target),
      permission: String(r.permission) as PendingInvitation['permission'],
      sentDate: String(r.sent_date),
    }));

  const receivedInvitations: ReceivedInvitation[] = invRows
    .filter((r) => String(r.direction) === 'received')
    .map((r) => ({
      id: String(r.id),
      workspaceOrItem: String(r.target),
      invitedBy: String(r.invited_by),
      permission: String(r.permission) as ReceivedInvitation['permission'],
    }));

  const teamMembers = db
    .prepare('SELECT * FROM team_members WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      name: String(r.name),
      email: String(r.email),
      role: String(r.role) as WorkspaceRole,
      status: String(r.status) as TeamMember['status'],
    }));

  const paymentMethods = db
    .prepare('SELECT * FROM payment_methods WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      brand: String(r.brand),
      last4: String(r.last4),
      expiry: String(r.expiry),
      isDefault: Number(r.is_default) === 1,
      cardholder: String(r.cardholder),
    }));

  const invoices = db
    .prepare('SELECT * FROM invoices WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      date: String(r.date),
      description: String(r.description),
      amount: String(r.amount),
      status: String(r.status) as InvoiceRecord['status'],
    }));

  const activity = db
    .prepare('SELECT * FROM activity_log WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(workspaceId)
    .map((r) => ({
      id: String(r.id),
      actionText: String(r.action_text),
      targetName: String(r.target_name),
      timeLabel: String(r.time_label),
      notebookId: r.notebook_id ? String(r.notebook_id) : undefined,
      folderId: r.folder_id ? String(r.folder_id) : undefined,
      isRecentHighlight: Number(r.is_recent_highlight) === 1,
    }));

  return {
    user: {
      id: String(userRow.id),
      name: String(userRow.name),
      username: String(userRow.username),
      email: String(userRow.email),
      bio: String(userRow.bio),
      planLabel: String(userRow.plan_label),
      emailVerified: Number(userRow.email_verified) === 1,
      authProvider: String(userRow.auth_provider || 'local') === 'supabase' ? 'supabase' : 'local',
    },
    workspace: {
      id: String(ws.id),
      name: String(ws.name),
      slug: String(ws.slug),
      description: String(ws.description),
      plan: String(ws.plan) as 'Free' | 'Pro' | 'Team',
      billingCycle: String(ws.billing_cycle) as 'monthly' | 'yearly',
      theme: String(ws.theme) as ThemeMode,
      density: String(ws.density) as InterfaceDensity,
      sidebarLayout: String(ws.sidebar_layout) as SidebarLayoutPref,
      accentLabel: String(ws.accent_label),
      editorPrefs: {
        ...DEFAULT_EDITOR_PREFS,
        ...(JSON.parse(String(ws.editor_prefs_json)) as Partial<EditorPreferences>),
      },
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(JSON.parse(String(ws.notification_prefs_json)) as Partial<NotificationPreferences>),
      },
      integrations: JSON.parse(String(ws.integrations_json)) as ServerWorkspacePayload['workspace']['integrations'],
      recentSearches: JSON.parse(String(ws.recent_searches_json)) as string[],
    },
    notebooks,
    folders,
    pages,
    templates: SEED_TEMPLATES.map((t) => ({
      ...t,
      favorite: favSet.has(t.id),
    })),
    customTemplates,
    sharedItems,
    receivedShares,
    pendingInvitations,
    receivedInvitations,
    teamMembers,
    invoices,
    paymentMethods,
    activity,
  };
}

export function getPublicStarterSnapshot(): ServerWorkspacePayload {
  return {
    user: {
      ...SEED_USER,
      emailVerified: false,
      authProvider: 'local',
    },
    workspace: {
      id: 'ws-starter-preview',
      name: "Abhinandan's Workspace",
      slug: 'abhinandan-workspace',
      description:
        'Personal & academic knowledge workspace for structured notes, labs, and engineering docs.',
      plan: 'Pro',
      billingCycle: 'monthly',
      theme: 'light',
      density: 'comfortable',
      sidebarLayout: 'remember',
      accentLabel: 'Indigo',
      editorPrefs: DEFAULT_EDITOR_PREFS,
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      integrations: {
        googleDrive: true,
        github: true,
        slack: false,
        notionImport: false,
      },
      recentSearches: ['Electromagnetism', 'Kirchhoff', 'JavaScript', 'AI Research'],
    },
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
  };
}

export function appendActivity(
  db: DatabaseSync,
  workspaceId: string,
  actionText: string,
  targetName: string,
  notebookId?: string,
  folderId?: string
): void {
  db.prepare(
    'INSERT INTO activity_log (id, workspace_id, action_text, target_name, time_label, notebook_id, folder_id, is_recent_highlight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    actionText,
    targetName,
    'Just now',
    notebookId ?? null,
    folderId ?? null,
    1,
    Date.now()
  );
}
