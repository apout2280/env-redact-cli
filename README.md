# env-redact-cli

Redact secret-looking values in `.env` files and JSON dumps before pasting them into tickets or chat.

## Quick start

```sh
node --experimental-strip-types src/cli.ts .env --keys TOKEN,SECRET
```

Given an nginx service env file:

```ini
NGINX_HOST=proxy.internal
API_TOKEN=abc123
DB_PASSWORD=hunter2
UPSTREAM_AUTH=Bearer xyz
```

Output:

```ini
NGINX_HOST=proxy.internal
API_TOKEN=[REDACTED]
DB_PASSWORD=[REDACTED]
UPSTREAM_AUTH=[REDACTED]
```

The redacted text goes to stdout; a one-line summary goes to stderr unless `--quiet` is set.

## How it works

- Reads a file argument or `-` for stdin.
- `--format auto` treats content beginning with `{` or `[` as JSON, otherwise `.env` syntax.
- Default key patterns cover `SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`, `KEY`, `AUTH`, `CREDENTIAL`, and `PRIVATE` when they appear as env-name words.
- `--keys` adds comma-separated key names or fragments, case-insensitive.
- JSON objects are walked recursively; matching keys keep their shape and become `[REDACTED]`.

## Options

| Flag | Default | Description |
| --- | --- | --- |
| `--keys <list>` | empty | Extra comma-separated key fragments. |
| `--format <mode>` | `auto` | `env`, `json`, or `auto`. |
| `--check` | off | Exit 1 when at least one value is redacted. |
| `--quiet` | off | Suppress the stderr summary. |
| `--help` | off | Print usage. |

Exit codes: `0` clean or successful redaction, `1` findings with `--check`, `2` usage or parse error.

## Examples

Redact a JSON response:

```sh
node --experimental-strip-types src/cli.ts response.json --format json
```

Check an nginx deploy config in CI:

```sh
node --experimental-strip-types src/cli.ts .env.production --keys UPSTREAM --check
```

## Project layout

```text
src/redact.ts   env and JSON redaction helpers
src/cli.ts      argument parsing and file I/O
tests/          node:test coverage
```

## Development & Tests

```sh
node --experimental-strip-types --test tests/*.test.ts
node --experimental-strip-types --check src/redact.ts
```

No runtime dependencies; Node 22 built-ins only.

## Limitations & License

Line-oriented env parsing preserves comments and blank lines but normalizes spacing around `=` for redacted entries. JSON output is pretty-printed with two spaces. Released under the MIT license.
