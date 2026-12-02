const REDACTED = '[REDACTED]';
const CIRCULAR = '[Circular]';
const SENSITIVE_KEYS = new Set([
  'password',
  'pin',
  'token',
  'nwtoken',
  'qrtoken',
  'code',
  'carduid',
  'payload',
  'cookie',
  'setcookie',
  'authorization',
  'secret',
  'privatekey',
]);

function normalizedKey(value: string): string {
  return value.toLowerCase().replace(/[-_]/g, '');
}

export function isSensitiveLogKey(key: string): boolean {
  return SENSITIVE_KEYS.has(normalizedKey(key));
}

export function redactLogValue(
  value: unknown,
  key = '',
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (key && isSensitiveLogKey(key)) return REDACTED;
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
  if (seen.has(value)) return CIRCULAR;

  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((item) => redactLogValue(item, '', seen));
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }
  const output: Record<string, unknown> = {};
  for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
    output[childKey] = redactLogValue(childValue, childKey, seen);
  }
  return output;
}
