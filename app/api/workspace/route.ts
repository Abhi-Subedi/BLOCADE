import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext, requireAuth } from '@/lib/server/auth';
import {
  clearWorkspaceData,
  getDb,
  getPublicStarterSnapshot,
  getWorkspaceSnapshot,
  seedWorkspaceData,
} from '@/lib/server/db';
import { profileSettingsSchema } from '@/lib/validations';

const workspacePatchSchema = z.object({
  profile: profileSettingsSchema.partial().optional(),
  workspaceName: z.string().trim().min(1).max(80).optional(),
  workspaceSlug: z.string().trim().min(1).max(80).optional(),
  workspaceDescription: z.string().trim().max(300).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  density: z.enum(['comfortable', 'compact']).optional(),
  sidebarLayout: z.enum(['expanded', 'collapsed', 'remember']).optional(),
  accentLabel: z.enum(['Indigo', 'Cobalt', 'Emerald', 'Amber']).optional(),
  editorPrefs: z
    .object({
      fontSize: z.enum(['small', 'medium', 'large']).optional(),
      textStyle: z.enum(['sans', 'serif', 'mono']).optional(),
      pageWidth: z.enum(['standard', 'wide']).optional(),
      defaultLocation: z.string().max(80).optional(),
      spellcheck: z.boolean().optional(),
      enterCreatesBlock: z.boolean().optional(),
      showBlockHandles: z.boolean().optional(),
      enableSlashCommands: z.boolean().optional(),
      enableMarkdownShortcuts: z.boolean().optional(),
      confirmBlockDelete: z.boolean().optional(),
    })
    .optional(),
  notificationPrefs: z.record(z.string(), z.boolean()).optional(),
  integrations: z
    .object({
      googleDrive: z.boolean().optional(),
      github: z.boolean().optional(),
      slack: z.boolean().optional(),
      notionImport: z.boolean().optional(),
    })
    .optional(),
  recentSearches: z.array(z.string().trim().max(100)).max(10).optional(),
});

export async function GET(req: NextRequest) {
  const db = getDb();
  const ctx = getAuthContext(req, db);
  if (!ctx) {
    return NextResponse.json({
      authenticated: false,
      snapshot: getPublicStarterSnapshot(),
    });
  }

  const snapshot = getWorkspaceSnapshot(db, ctx.workspaceId, ctx.userRow);
  return NextResponse.json({
    authenticated: true,
    snapshot: snapshot ?? getPublicStarterSnapshot(),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = workspacePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid settings update.' },
      { status: 400 }
    );
  }

  const { db, userId, workspaceId, userRow } = auth.ctx;
  const data = parsed.data;

  if (data.profile) {
    const nextEmail = data.profile.email?.trim().toLowerCase();
    if (nextEmail && nextEmail !== String(userRow.email)) {
      const clash = db
        .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
        .get(nextEmail, userId);
      if (clash) {
        return NextResponse.json({ error: 'That email address is already in use.' }, { status: 409 });
      }
    }

    db.prepare(
      'UPDATE users SET name = COALESCE(?, name), username = COALESCE(?, username), email = COALESCE(?, email), bio = COALESCE(?, bio) WHERE id = ?'
    ).run(
      data.profile.name ?? null,
      data.profile.username ?? null,
      nextEmail ?? null,
      data.profile.bio ?? null,
      userId
    );
  }

  const ws = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(workspaceId)!;
  const currentEditorPrefs = JSON.parse(String(ws.editor_prefs_json)) as Record<string, unknown>;
  const currentNotifPrefs = JSON.parse(String(ws.notification_prefs_json)) as Record<string, unknown>;
  const currentIntegrations = JSON.parse(String(ws.integrations_json)) as Record<string, unknown>;

  db.prepare(`
    UPDATE workspaces SET
      name = COALESCE(?, name),
      slug = COALESCE(?, slug),
      description = COALESCE(?, description),
      theme = COALESCE(?, theme),
      density = COALESCE(?, density),
      sidebar_layout = COALESCE(?, sidebar_layout),
      accent_label = COALESCE(?, accent_label),
      editor_prefs_json = ?,
      notification_prefs_json = ?,
      integrations_json = ?,
      recent_searches_json = COALESCE(?, recent_searches_json),
      updated_at = ?
    WHERE id = ?
  `).run(
    data.workspaceName ?? null,
    data.workspaceSlug ?? null,
    data.workspaceDescription ?? null,
    data.theme ?? null,
    data.density ?? null,
    data.sidebarLayout ?? null,
    data.accentLabel ?? null,
    JSON.stringify(data.editorPrefs ? { ...currentEditorPrefs, ...data.editorPrefs } : currentEditorPrefs),
    JSON.stringify(data.notificationPrefs ? { ...currentNotifPrefs, ...data.notificationPrefs } : currentNotifPrefs),
    JSON.stringify(data.integrations ? { ...currentIntegrations, ...data.integrations } : currentIntegrations),
    data.recentSearches ? JSON.stringify(data.recentSearches) : null,
    new Date().toISOString(),
    workspaceId
  );

  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
  const snapshot = getWorkspaceSnapshot(db, workspaceId, updatedUser);
  return NextResponse.json({ ok: true, snapshot });
}

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: { action?: string } = {};
  try {
    body = (await req.json()) as { action?: string };
  } catch {
    body = {};
  }

  if (body.action !== 'reset-seed') {
    return NextResponse.json({ error: 'Unsupported workspace action.' }, { status: 400 });
  }

  const { db, workspaceId, userRow } = auth.ctx;
  clearWorkspaceData(db, workspaceId);
  seedWorkspaceData(db, workspaceId, String(userRow.name), String(userRow.email));

  const snapshot = getWorkspaceSnapshot(db, workspaceId, userRow);
  return NextResponse.json({ ok: true, snapshot });
}
