'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Copy,
  Globe,
  Info,
  Lock,
  Mail,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { inviteCollaboratorSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';
import type { SharedItem, WorkspaceRole } from '@/types/blocera';

export default function SharingCollaborationPage() {
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const capabilities = useWorkspaceStore((state) => state.capabilities);
  const pages = useWorkspaceStore((state) => state.pages);
  const sharedItems = useWorkspaceStore((state) => state.sharedItems);
  const receivedShares = useWorkspaceStore((state) => state.receivedShares);
  const pendingInvitations = useWorkspaceStore((state) => state.pendingInvitations);
  const receivedInvitations = useWorkspaceStore((state) => state.receivedInvitations);

  const inviteCollaborator = useWorkspaceStore((state) => state.inviteCollaborator);
  const updateSharedPermission = useWorkspaceStore((state) => state.updateSharedPermission);
  const updateSharedLinkAccess = useWorkspaceStore((state) => state.updateSharedLinkAccess);
  const revokeSharedItem = useWorkspaceStore((state) => state.revokeSharedItem);
  const leaveReceivedShare = useWorkspaceStore((state) => state.leaveReceivedShare);
  const resendPendingInvitation = useWorkspaceStore((state) => state.resendPendingInvitation);
  const cancelPendingInvitation = useWorkspaceStore((state) => state.cancelPendingInvitation);
  const acceptReceivedInvitation = useWorkspaceStore((state) => state.acceptReceivedInvitation);
  const declineReceivedInvitation = useWorkspaceStore((state) => state.declineReceivedInvitation);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [tab, setTab] = useState<'shared-with-me' | 'shared-by-me' | 'invitations'>('shared-with-me');
  const [viewStatePreview, setViewStatePreview] = useState<'active' | 'loading' | 'empty' | 'restricted'>('active');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTarget, setInviteTarget] = useState(pages[0]?.title ?? 'Electromagnetism');
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, 'Owner'>>('Editor');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [settingsTarget, setSettingsTarget] = useState<SharedItem | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<SharedItem | null>(null);

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = inviteCollaboratorSchema.safeParse({
      email: inviteEmail,
      target: inviteTarget,
      permission: inviteRole,
    });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0]?.message ?? 'Invalid invitation details');
      return;
    }
    inviteCollaborator(parsed.data);
    pushToast(`Local preview invitation queued for ${parsed.data.email}`, 'success');
    setInviteEmail('');
    setInviteError(null);
    setTab('invitations');
  };

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Sharing & Collaboration' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header + Honest Simulation Notice */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">
              Sharing & Collaboration
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Manage shared documents, link access levels, and workspace invitations.
            </p>
          </div>

          {capabilities.demoMode && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-1 text-xs">
              <span className="px-2 text-[11px] text-on-surface-muted">UI State:</span>
              {(['active', 'loading', 'empty', 'restricted'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setViewStatePreview(st)}
                  className={cn(
                    'rounded-md px-2 py-1 capitalize transition-colors',
                    viewStatePreview === st
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-muted hover:text-on-surface'
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-3 text-xs text-on-surface">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <p>
            <strong className="font-semibold">
              {authStatus === 'authenticated' ? 'Backend sharing synced:' : 'Local preview mode:'}
            </strong>{' '}
            {authStatus === 'authenticated'
              ? capabilities.smtpConfigured
                ? 'Collaborator permissions, share links, and invitation emails are persisted to your server database.'
                : 'Collaborator permissions and share links persist to your server database. Add SMTP_URL in .env to deliver invite emails automatically.'
              : 'Sign in on /auth to persist collaborator roles, share links, and invitations to your workspace database.'}
          </p>
        </div>

        {/* 3 Summary Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-on-surface-muted">Shared With Me</p>
            <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
              {receivedShares.length}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-on-surface-muted">Shared By Me</p>
            <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
              {sharedItems.length}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-on-surface-muted">Pending Invitations</p>
            <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
              {pendingInvitations.length + receivedInvitations.length}
            </p>
          </div>
        </div>

        {/* Invite Collaborator Form */}
        <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <UserPlus className="h-4 w-4 text-primary" />
            Invite Collaborator
          </h2>
          <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                if (inviteError) setInviteError(null);
              }}
              placeholder="teammate@company.com"
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
            <select
              aria-label="Target document"
              value={inviteTarget}
              onChange={(e) => setInviteTarget(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
            >
              {pages.map((p) => (
                <option key={p.id} value={p.title}>
                  {p.title}
                </option>
              ))}
            </select>
            <select
              aria-label="Permission role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<WorkspaceRole, 'Owner'>)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
            >
              <option value="Admin">Admin — Full access & share control</option>
              <option value="Editor">Editor — Can edit blocks & comment</option>
              <option value="Commenter">Commenter — Can view & leave comments</option>
              <option value="Viewer">Viewer — Read-only access</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
            >
              Send Invitation
            </button>
          </form>
          {inviteError && <p className="text-xs text-danger">{inviteError}</p>}
        </section>

        {/* UI State Previews */}
        {viewStatePreview === 'loading' && (
          <div className="space-y-3 rounded-xl border border-border bg-surface p-5">
            <div className="h-5 w-48 animate-pulse rounded bg-surface-subtle" />
            <div className="h-12 w-full animate-pulse rounded bg-surface-subtle" />
            <div className="h-12 w-full animate-pulse rounded bg-surface-subtle" />
          </div>
        )}

        {viewStatePreview === 'empty' && (
          <div className="rounded-xl border border-border bg-surface p-12 text-center">
            <Users className="mx-auto h-8 w-8 text-on-surface-muted" />
            <h2 className="mt-3 text-sm font-semibold text-on-surface">No shared documents here</h2>
            <p className="mt-1 text-xs text-on-surface-muted">
              Invite a teammate above to collaborate on notes, labs, or project roadmaps.
            </p>
          </div>
        )}

        {viewStatePreview === 'restricted' && (
          <div className="rounded-xl border border-danger/30 bg-surface p-8 text-center space-y-2">
            <ShieldAlert className="mx-auto h-8 w-8 text-danger" />
            <h2 className="text-sm font-semibold text-on-surface">Access Restricted</h2>
            <p className="text-xs text-on-surface-muted max-w-md mx-auto">
              You do not currently have server authorization to view this shared workspace resource. Contact the workspace owner to request Editor or Viewer access.
            </p>
          </div>
        )}

        {viewStatePreview === 'active' && (
          <>
            {/* Tabs */}
            <div className="flex flex-wrap items-center gap-1 border-b border-border pb-3">
              {[
                { id: 'shared-with-me', label: `Shared With Me (${receivedShares.length})` },
                { id: 'shared-by-me', label: `Shared By Me (${sharedItems.length})` },
                {
                  id: 'invitations',
                  label: `Invitations (${pendingInvitations.length + receivedInvitations.length})`,
                },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    tab === t.id
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'shared-with-me' && (
              <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
                {receivedShares.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 text-xs"
                  >
                    <div>
                      <Link
                        href={`/editor/${item.pageId}`}
                        className="text-sm font-semibold text-on-surface hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-on-surface-muted">
                        Owner: {item.ownerName} · Permission: <strong className="text-on-surface">{item.permission}</strong> · Edited {item.lastEdited}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/editor/${item.pageId}`}
                        className="rounded-lg border border-border px-3 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
                      >
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          leaveReceivedShare(item.id);
                          pushToast(`Left "${item.title}"`);
                        }}
                        className="rounded-lg border border-border px-3 py-1.5 font-medium text-danger hover:bg-surface-subtle"
                      >
                        Leave
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'shared-by-me' && (
              <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
                {sharedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-5 py-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-on-surface">{item.title}</span>
                        <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] uppercase text-on-surface-muted">
                          {item.kind}
                        </span>
                      </div>
                      <p className="mt-0.5 text-on-surface-muted">
                        Shared with: {item.sharedWith} · Link:{' '}
                        {item.linkAccess === 'anyone' ? 'Anyone with link' : 'Restricted'} · {item.lastActivity}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label={`Permission for ${item.title}`}
                        value={item.permission}
                        onChange={(e) => {
                          updateSharedPermission(
                            item.id,
                            e.target.value as Exclude<WorkspaceRole, 'Owner'>
                          );
                          pushToast(`Updated visual role to ${e.target.value}`);
                        }}
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-on-surface"
                      >
                        <option value="Admin">Admin</option>
                        <option value="Editor">Editor</option>
                        <option value="Commenter">Commenter</option>
                        <option value="Viewer">Viewer</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => setSettingsTarget(item)}
                        className="rounded-lg border border-border px-3 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
                      >
                        Link Settings
                      </button>

                      <button
                        type="button"
                        onClick={() => setRevokeTarget(item)}
                        aria-label={`Revoke ${item.title}`}
                        className="rounded-lg p-1.5 text-on-surface-muted hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'invitations' && (
              <div className="space-y-6">
                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                    Received Invitations ({receivedInvitations.length})
                  </h2>
                  {receivedInvitations.length === 0 ? (
                    <p className="rounded-xl border border-border bg-surface p-4 text-xs text-on-surface-muted">
                      No pending incoming invitations.
                    </p>
                  ) : (
                    <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
                      {receivedInvitations.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 text-xs"
                        >
                          <div>
                            <p className="text-sm font-semibold text-on-surface">
                              {inv.workspaceOrItem}
                            </p>
                            <p className="mt-0.5 text-on-surface-muted">
                              Invited by {inv.invitedBy} · Role: {inv.permission}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                acceptReceivedInvitation(inv.id);
                                pushToast(`Accepted "${inv.workspaceOrItem}"`, 'success');
                              }}
                              className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-on-primary"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                declineReceivedInvitation(inv.id);
                                pushToast('Declined invitation');
                              }}
                              className="rounded-lg border border-border px-3 py-1.5 font-medium text-on-surface"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                    Sent Invitations ({pendingInvitations.length})
                  </h2>
                  <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
                    {pendingInvitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <Mail className="h-4 w-4 text-primary shrink-0" />
                          <div>
                            <p className="font-semibold text-on-surface">{inv.email}</p>
                            <p className="text-on-surface-muted">
                              {inv.target} · {inv.permission} · Sent {inv.sentDate}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              resendPendingInvitation(inv.id);
                              pushToast(`Resent preview invite to ${inv.email}`);
                            }}
                            className="rounded-lg border border-border px-3 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
                          >
                            Resend
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              cancelPendingInvitation(inv.id);
                              pushToast(`Cancelled invite for ${inv.email}`);
                            }}
                            className="rounded-lg border border-border px-3 py-1.5 font-medium text-danger hover:bg-surface-subtle"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </div>

      {/* Link Sharing Settings Modal */}
      <Modal
        open={!!settingsTarget}
        onClose={() => setSettingsTarget(null)}
        title={`Link Settings — ${settingsTarget?.title ?? ''}`}
        description="Control link visibility and copy a shareable workspace link."
      >
        {settingsTarget && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  updateSharedLinkAccess(settingsTarget.id, 'restricted');
                  setSettingsTarget({ ...settingsTarget, linkAccess: 'restricted' });
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border p-3 text-left',
                  settingsTarget.linkAccess === 'restricted'
                    ? 'border-primary bg-primary-container/40'
                    : 'border-border'
                )}
              >
                <Lock className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">Restricted (Invited People Only)</p>
                  <p className="mt-0.5 text-on-surface-muted">
                    Only listed collaborators can open this document.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  updateSharedLinkAccess(settingsTarget.id, 'anyone');
                  setSettingsTarget({ ...settingsTarget, linkAccess: 'anyone' });
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border p-3 text-left',
                  settingsTarget.linkAccess === 'anyone'
                    ? 'border-warning bg-warning/10'
                    : 'border-border'
                )}
              >
                <Globe className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">Anyone with the Link</p>
                  <p className="mt-0.5 text-on-surface-muted">
                    Anyone holding the share link can inspect this document with {settingsTarget.permission} access.
                  </p>
                </div>
              </button>
            </div>

            {settingsTarget.linkAccess === 'anyone' && (
              <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-on-surface">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <span>
                  Heads up: external viewers with this URL will not require an explicit invite once live sharing is connected.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  pushToast('Share link copied to clipboard', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 font-medium hover:bg-surface-subtle"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </button>
              <button
                type="button"
                onClick={() => setSettingsTarget(null)}
                className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Revoke Dialog */}
      <Modal
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        title={`Revoke sharing for "${revokeTarget?.title ?? ''}"?`}
        description="Collaborators will no longer appear in your active share list."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setRevokeTarget(null)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!revokeTarget) return;
              revokeSharedItem(revokeTarget.id);
              pushToast(`Revoked sharing for "${revokeTarget.title}"`);
              setRevokeTarget(null);
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Revoke Access
          </button>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
