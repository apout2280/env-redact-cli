import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKeyList, isSecretKey, redactEnv, redactJsonText, redactText } from '../src/redact.ts';
import { parseArgs } from '../src/cli.ts';

test('parseKeyList trims and drops blanks', () => {
  assert.deepEqual(parseKeyList(' TOKEN, SECRET,, '), ['TOKEN', 'SECRET']);
});

test('isSecretKey matches env-name words and extra fragments', () => {
  assert.equal(isSecretKey('API_TOKEN'), true);
  assert.equal(isSecretKey('MONKEY'), false);
  assert.equal(isSecretKey('NGINX_HOST'), false);
  assert.equal(isSecretKey('UPSTREAM_AUTH'), true);
  assert.equal(isSecretKey('DATABASE_URL', ['DATABASE_URL']), true);
});

test('redactEnv keeps comments and blanks while masking values', () => {
  const input = [
    '# nginx edge config',
    'NGINX_HOST=proxy.internal',
    'API_TOKEN=abc123',
    'DB_PASSWORD="hunter2"',
    'EMPTY_TOKEN=',
    '',
  ].join(String.fromCharCode(10));
  const result = redactEnv(input);
  assert.equal(result.redactions, 2);
  assert.match(result.text, /API_TOKEN=\[REDACTED\]/);
  assert.match(result.text, /DB_PASSWORD="\[REDACTED\]"/);
  assert.match(result.text, /EMPTY_TOKEN=/);
  assert.match(result.text, /# nginx edge config/);
});

test('redactJsonText walks nested objects and arrays', () => {
  const input = JSON.stringify({
    host: 'edge',
    connection: { token: 'abc', mode: 'basic' },
    list: [{ password: 'x' }, { name: 'ok' }],
  });
  const result = redactJsonText(input);
  const parsed = JSON.parse(result.text);
  assert.equal(result.redactions, 2);
  assert.equal(parsed.connection.token, '[REDACTED]');
  assert.equal(parsed.list[0].password, '[REDACTED]');
  assert.equal(parsed.host, 'edge');
});

test('redactText auto-detects JSON', () => {
  const result = redactText('{"API_TOKEN":"abc"}');
  assert.equal(result.format, 'json');
  assert.equal(result.redactions, 1);
  assert.match(result.text, /\[REDACTED\]/);
});

test('parseArgs collects flags and file', () => {
  const options = parseArgs(['.env', '--keys', 'UPSTREAM,DB', '--format=json', '--check', '--quiet']);
  assert.equal(options.file, '.env');
  assert.deepEqual(options.keys, ['UPSTREAM', 'DB']);
  assert.equal(options.format, 'json');
  assert.equal(options.check, true);
  assert.equal(options.quiet, true);
});
