import { logger as fnLogger } from 'firebase-functions';

// Key-shaped strings are redacted from every log line (TC0.5.6, PRD §15a.1).
const SECRET_PATTERNS = [/AIza[0-9A-Za-z_-]{20,}/g, /AQ\.[0-9A-Za-z_-]{20,}/g, /sk_[0-9a-f]{20,}/g, /Bearer\s+[0-9A-Za-z._-]+/g];

export function redact(text: string): string {
  return SECRET_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, '[REDACTED]'), text);
}

function redactDeep(value: unknown): unknown {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redactDeep(v)]));
  }
  return value;
}

export interface LogContext {
  requestId: string;
  uidHash: string;
  fn: string;
  language?: string;
}

export function log(level: 'info' | 'warn' | 'error', event: string, ctx: LogContext, data: Record<string, unknown> = {}) {
  fnLogger[level](event, redactDeep({ event, ...ctx, ...data }) as Record<string, unknown>);
}
