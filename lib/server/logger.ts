import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'confirmpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'sessiontoken',
  'previewtoken',
  'secret',
  'authorization',
  'cookie',
  'set-cookie',
  'apikey',
  'servicerolekey',
  'cardnumber',
  'cvc',
]);

function resolveLogLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL?.trim().toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') {
    return raw;
  }
  if (process.env.NODE_ENV === 'test') {
    return 'error';
  }
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = scrubValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function getRequestId(req?: NextRequest | Request): string {
  const headerId = req?.headers.get('x-request-id')?.trim();
  if (headerId && headerId.length <= 128) return headerId;
  return crypto.randomUUID();
}

export function logEvent(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>
): void {
  const threshold = resolveLogLevel();
  if (LEVEL_RANK[level] < LEVEL_RANK[threshold]) {
    return;
  }

  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta ? (scrubValue(meta) as Record<string, unknown>) : {}),
  };

  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

interface ParsedSentryDsn {
  endpoint: string;
  key: string;
}

function parseSentryDsn(rawDsn: string): ParsedSentryDsn | null {
  try {
    const url = new URL(rawDsn);
    if (url.protocol !== 'https:' || !url.username) return null;
    const projectId = url.pathname.replace(/^\/+|\/+$/g, '');
    if (!projectId) return null;
    const endpoint = `${url.protocol}//${url.host}/api/${projectId}/store/`;
    return { endpoint, key: url.username };
  } catch {
    return null;
  }
}

/**
 * Logs an unexpected server error and forwards it to Sentry when `SENTRY_DSN`
 * is configured. Never throws and never awaits external network latency on the
 * hot response path.
 */
export function reportServerError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  const errObj = error instanceof Error ? error : new Error(String(error));
  logEvent('error', errObj.message, {
    errorName: errObj.name,
    ...context,
  });

  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || dsn.includes('MY_')) return;

  const parsed = parseSentryDsn(dsn);
  if (!parsed) return;

  const eventPayload = {
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    level: 'error',
    environment: process.env.NODE_ENV ?? 'development',
    exception: {
      values: [
        {
          type: errObj.name,
          value: errObj.message,
        },
      ],
    },
    extra: context ? (scrubValue(context) as Record<string, unknown>) : undefined,
  };

  void fetch(parsed.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.key}, sentry_client=blocera/0.1`,
    },
    body: JSON.stringify(eventPayload),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {
    // Error reporting must never fail the caller.
  });
}
