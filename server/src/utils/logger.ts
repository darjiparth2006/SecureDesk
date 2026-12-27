const REDACTED_KEYS = ['password', 'secret', 'token', 'database_url', 'authorization', 'cookie'];

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const lowerKey = key.toLowerCase();
    if (REDACTED_KEYS.some((word) => lowerKey.includes(word))) {
      cleaned[key] = '[REDACTED]';
    } else if (typeof value === 'string' && value.includes('postgresql://')) {
      cleaned[key] = '[REDACTED_CONNECTION_STRING]';
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const safeMeta = sanitizeMeta(meta);
    if (safeMeta) {
      console.log(`[SecureDesk] ${message}`, JSON.stringify(safeMeta));
    } else {
      console.log(`[SecureDesk] ${message}`);
    }
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    const safeMeta = sanitizeMeta(meta);
    if (safeMeta) {
      console.warn(`[SecureDesk] ${message}`, JSON.stringify(safeMeta));
    } else {
      console.warn(`[SecureDesk] ${message}`);
    }
  },
  error(message: string, meta?: Record<string, unknown>): void {
    const safeMeta = sanitizeMeta(meta);
    if (safeMeta) {
      console.error(`[SecureDesk] ${message}`, JSON.stringify(safeMeta));
    } else {
      console.error(`[SecureDesk] ${message}`);
    }
  },
};
