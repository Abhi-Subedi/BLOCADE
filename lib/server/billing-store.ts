import type { DatabaseSync } from 'node:sqlite';
import { getDb } from '@/lib/server/db';

/**
 * Billing-only persistence helpers. Kept separate from db.ts so the billing
 * feature owns its idempotency/customer tables without cross-agent churn.
 */

const ensuredSchemas = new WeakSet<object>();

export function ensureBillingSchema(db: DatabaseSync = getDb()): void {
  if (ensuredSchemas.has(db)) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS stripe_events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      processed_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_customers (
      workspace_id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  ensuredSchemas.add(db);
}

export function hasProcessedStripeEvent(db: DatabaseSync, eventId: string): boolean {
  ensureBillingSchema(db);
  const row = db.prepare('SELECT 1 AS found FROM stripe_events WHERE id = ?').get(eventId);
  return Boolean(row);
}

export function recordStripeEvent(db: DatabaseSync, eventId: string, type: string): void {
  ensureBillingSchema(db);
  db.prepare(
    'INSERT OR IGNORE INTO stripe_events (id, type, processed_at) VALUES (?, ?, ?)'
  ).run(eventId, type, Date.now());
}

export function getStripeCustomerId(db: DatabaseSync, workspaceId: string): string | null {
  ensureBillingSchema(db);
  const row = db
    .prepare('SELECT customer_id FROM billing_customers WHERE workspace_id = ?')
    .get(workspaceId);
  const value = row?.customer_id;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function getWorkspaceIdByStripeCustomer(
  db: DatabaseSync,
  customerId: string
): string | null {
  ensureBillingSchema(db);
  const row = db
    .prepare('SELECT workspace_id FROM billing_customers WHERE customer_id = ? LIMIT 1')
    .get(customerId);
  const value = row?.workspace_id;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function upsertStripeCustomer(
  db: DatabaseSync,
  workspaceId: string,
  customerId: string
): void {
  ensureBillingSchema(db);
  db.prepare(
    `INSERT INTO billing_customers (workspace_id, customer_id, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(workspace_id) DO UPDATE SET
       customer_id = excluded.customer_id,
       updated_at = excluded.updated_at`
  ).run(workspaceId, customerId, Date.now());
}
