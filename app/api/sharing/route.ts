import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { inviteCollaboratorSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/server/auth';
import { withTransaction } from '@/lib/server/db';
import { dispatchTransactionalEmail } from '@/lib/server/mailer';

const sharingPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    email: z.string().trim().email(),
    target: z.string().trim().min(1),
    permission: z.enum(['Admin', 'Editor', 'Commenter', 'Viewer']),
  }),
  z.object({ action: z.literal('resend'), id: z.string().min(1) }),
  z.object({ action: z.literal('cancel-sent'), id: z.string().min(1) }),
  z.object({ action: z.literal('accept-received'), id: z.string().min(1) }),
  z.object({ action: z.literal('decline-received'), id: z.string().min(1) }),
  z.object({ action: z.literal('leave-received'), id: z.string().min(1) }),
  z.object({ action: z.literal('revoke-shared'), id: z.string().min(1) }),
]);

const sharingPatchSchema = z.object({
  id: z.string().min(1),
  permission: z.enum(['Admin', 'Editor', 'Commenter', 'Viewer']).optional(),
  linkAccess: z.enum(['restricted', 'anyone']).optional(),
});

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = sharingPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid sharing action.' },
      { status: 400 }
    );
  }

  const { db, workspaceId, userRow } = auth.ctx;
  const data = parsed.data;

  if (data.action === 'invite') {
    const check = inviteCollaboratorSchema.safeParse(data);
    if (!check.success) {
      return NextResponse.json(
        { error: check.error.issues[0]?.message ?? 'Invalid invitation.' },
        { status: 400 }
      );
    }

    const invId = `inv-${crypto.randomUUID().slice(0, 10)}`;
    const shareId = `sh-${crypto.randomUUID().slice(0, 10)}`;
    const shareToken = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30-day default link expiry

    withTransaction(db, () => {
      db.prepare(
        'INSERT INTO invitations (id, workspace_id, direction, email, target, invited_by, permission, sent_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        invId,
        workspaceId,
        'sent',
        check.data.email,
        check.data.target,
        String(userRow.name),
        check.data.permission,
        'Just now'
      );

      db.prepare(
        'INSERT INTO shared_items (id, workspace_id, title, kind, shared_with, permission, shared_date, last_activity, link_access, share_token, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        shareId,
        workspaceId,
        check.data.target,
        'page',
        check.data.email,
        check.data.permission,
        'Today',
        'Invited just now',
        'restricted',
        shareToken,
        expiresAt
      );
    });

    await dispatchTransactionalEmail({
      to: check.data.email,
      subject: `${String(userRow.name)} invited you to collaborate on "${check.data.target}"`,
      text: `You have been invited as ${check.data.permission} on "${check.data.target}" in Blocera.`,
    });

    return NextResponse.json({ ok: true, invId, shareId, shareToken }, { status: 201 });
  }

  if (data.action === 'resend') {
    db.prepare(
      'UPDATE invitations SET sent_date = ? WHERE id = ? AND workspace_id = ? AND direction = ?'
    ).run('Resent just now', data.id, workspaceId, 'sent');
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'cancel-sent') {
    db.prepare('DELETE FROM invitations WHERE id = ? AND workspace_id = ? AND direction = ?').run(
      data.id,
      workspaceId,
      'sent'
    );
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'accept-received') {
    const inv = db
      .prepare('SELECT * FROM invitations WHERE id = ? AND workspace_id = ? AND direction = ?')
      .get(data.id, workspaceId, 'received');
    if (!inv) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
    }
    const firstPage = db
      .prepare('SELECT id FROM pages WHERE workspace_id = ? LIMIT 1')
      .get(workspaceId);
    withTransaction(db, () => {
      db.prepare('DELETE FROM invitations WHERE id = ? AND workspace_id = ?').run(
        data.id,
        workspaceId
      );
      db.prepare(
        'INSERT INTO received_shares (id, workspace_id, page_id, title, owner_name, permission, shared_date, last_edited) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        `rsh-${crypto.randomUUID().slice(0, 10)}`,
        workspaceId,
        firstPage ? String(firstPage.id) : 'p1',
        String(inv.target),
        String(inv.invited_by),
        String(inv.permission),
        'Today',
        'Just now'
      );
    });
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'decline-received') {
    db.prepare('DELETE FROM invitations WHERE id = ? AND workspace_id = ? AND direction = ?').run(
      data.id,
      workspaceId,
      'received'
    );
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'leave-received') {
    db.prepare('DELETE FROM received_shares WHERE id = ? AND workspace_id = ?').run(
      data.id,
      workspaceId
    );
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'revoke-shared') {
    db.prepare('DELETE FROM shared_items WHERE id = ? AND workspace_id = ?').run(
      data.id,
      workspaceId
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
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

  const parsed = sharingPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid share update.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;
  const result = db
    .prepare(
      'UPDATE shared_items SET permission = COALESCE(?, permission), link_access = COALESCE(?, link_access), last_activity = ? WHERE id = ? AND workspace_id = ?'
    )
    .run(
      parsed.data.permission ?? null,
      parsed.data.linkAccess ?? null,
      'Updated just now',
      parsed.data.id,
      workspaceId
    );

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: 'Shared record not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
