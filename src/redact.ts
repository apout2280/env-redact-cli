export type RedactFormat = 'env' | 'json' | 'auto';

export interface RedactOptions {
  extraKeys?: Iterable<string>;
  format?: RedactFormat;
}

export interface RedactResult {
  text: string;
  redactions: number;
  format: 'env' | 'json';
}

const REDACTED = '[REDACTED]';
const DEFAULT_KEY_PATTERN = /(?:^|_)(SECRET|TOKEN|PASSWORD|PASSWD|KEY|AUTH|CREDENTIAL|PRIVATE)(?:_|$)/i;

export function parseKeyList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function isSecretKey(key: string, extraKeys: Iterable<string> = []): boolean {
  const upper = key.toUpperCase();
  for (const extra of extraKeys) {
    if (extra && upper.includes(extra.toUpperCase())) return true;
  }
  return DEFAULT_KEY_PATTERN.test(upper);
}

function redactEnvValue(value: string): string {
  if (value.length === 0) return value;
  const quoteCode = value.charCodeAt(0);
  if ((quoteCode === 34 || quoteCode === 39) && value.charCodeAt(value.length - 1) === quoteCode) {
    return `${value[0]}${REDACTED}${value[0]}`;
  }
  return REDACTED;
}

export function redactEnv(text: string, extraKeys: Iterable<string> = []): { text: string; redactions: number } {
  let redactions = 0;
  const lines = text.split(/\r?\n/);
  const output = lines.map((line) => {
    const match = /^(\s*(?:export\s+)?)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)$/.exec(line);
    if (!match) return line;
    const [, prefix, key, separator, value] = match;
    if (!isSecretKey(key, extraKeys) || value.trim().length === 0) return line;
    redactions += 1;
    return `${prefix}${key}${separator}${redactEnvValue(value)}`;
  });
  return { text: output.join(String.fromCharCode(10)), redactions };
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export function redactJsonValue(value: JsonValue, extraKeys: Iterable<string> = []): { value: JsonValue; redactions: number } {
  if (Array.isArray(value)) {
    let redactions = 0;
    const items = value.map((item) => {
      const result = redactJsonValue(item, extraKeys);
      redactions += result.redactions;
      return result.value;
    });
    return { value: items, redactions };
  }
  if (value !== null && typeof value === 'object') {
    let redactions = 0;
    const output: { [key: string]: JsonValue } = {};
    for (const [key, child] of Object.entries(value)) {
      if (isSecretKey(key, extraKeys)) {
        output[key] = REDACTED;
        redactions += 1;
      } else {
        const result = redactJsonValue(child, extraKeys);
        output[key] = result.value;
        redactions += result.redactions;
      }
    }
    return { value: output, redactions };
  }
  return { value, redactions: 0 };
}

export function redactJsonText(text: string, extraKeys: Iterable<string> = []): { text: string; redactions: number } {
  const parsed = JSON.parse(text) as JsonValue;
  const result = redactJsonValue(parsed, extraKeys);
  return { text: `${JSON.stringify(result.value, null, 2)}${String.fromCharCode(10)}`, redactions: result.redactions };
}

export function detectFormat(text: string, requested: RedactFormat = 'auto'): 'env' | 'json' {
  if (requested !== 'auto') return requested;
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[') ? 'json' : 'env';
}

export function redactText(text: string, options: RedactOptions = {}): RedactResult {
  const format = detectFormat(text, options.format);
  const extraKeys = options.extraKeys ?? [];
  if (format === 'json') {
    const result = redactJsonText(text, extraKeys);
    return { ...result, format };
  }
  const result = redactEnv(text, extraKeys);
  return { ...result, format };
}
