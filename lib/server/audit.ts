import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface AuditEventInput {
  userId?: string;
  workspaceId?: string;
  event: string;
  detail?: Record<string, unknown>;
}

/**
 * Appends a security-relevant event to the audit trail.
 *
 * Detail payloads must never contain passwords, raw tokens, or full emails.
 * Audit writes are best-effort and must never break the request path.
 */
export function auditEvent(db: DatabaseSync, input: AuditEventInput): void {
  try {
    db.prepare(
      'INSERT INTO audit_log (id, user_id, workspace_id, event, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      `aud-${crypto.randomUUID()}`,
      input.userId ?? null,
      input.workspaceId ?? null,
      input.event,
      JSON.stringify(input.detail ?? {}),
      Date.now()
    );
  } catch {
    // Never let an audit failure take down the caller.
  }
}
