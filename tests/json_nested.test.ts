import test from 'node:test';
import assert from 'node:assert/strict';
import { redactJsonText } from '../src/redact.ts';

test('redacts custom keys inside arrays', () => {
  const input = JSON.stringify({
    upstreams: [{ database_url: 'postgres://edge', host: 'edge' }],
  });
  const result = redactJsonText(input, ['DATABASE_URL']);
  const parsed = JSON.parse(result.text);
  assert.equal(result.redactions, 1);
  assert.equal(parsed.upstreams[0].database_url, '[REDACTED]');
  assert.equal(parsed.upstreams[0].host, 'edge');
});
