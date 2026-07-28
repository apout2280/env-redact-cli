import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseKeyList, redactText, type RedactFormat } from './redact.ts';

export interface CliOptions {
  file: string;
  keys: string[];
  format: RedactFormat;
  check: boolean;
  quiet: boolean;
  help: boolean;
  version: boolean;
}

const NL = String.fromCharCode(10);
const HELP = `Usage: redact <file|-> [options]

Redact secret-looking values in .env files and JSON dumps.

Options:
  --keys <list>       Extra comma-separated key names or fragments
  --format <mode>     env, json, or auto (default: auto)
  --check             Exit 1 when at least one value is redacted
  --quiet             Suppress the stderr summary
  --help              Show this help
  --version           Show the version
`;

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: '',
    keys: [],
    format: 'auto',
    check: false,
    quiet: false,
    help: false,
    version: false,
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    if (arg === '--version' || arg === '-v') {
      options.version = true;
      continue;
    }
    if (arg === '--check') {
      options.check = true;
      continue;
    }
    if (arg === '--quiet') {
      options.quiet = true;
      continue;
    }
    if (arg === '--keys' || arg === '--format') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--keys') options.keys.push(...parseKeyList(value));
      else options.format = parseFormat(value);
      index += 1;
      continue;
    }
    if (arg.startsWith('--keys=')) {
      options.keys.push(...parseKeyList(arg.slice(7)));
      continue;
    }
    if (arg.startsWith('--format=')) {
      options.format = parseFormat(arg.slice(9));
      continue;
    }
    if (arg.startsWith('-') && arg !== '-') throw new Error(`unknown option: ${arg}`);
    positional.push(arg);
  }
  if (positional.length > 1) throw new Error('expected one file argument');
  options.file = positional[0] ?? '';
  return options;
}

function parseFormat(value: string): RedactFormat {
  if (value === 'env' || value === 'json' || value === 'auto') return value;
  throw new Error(`invalid format: ${value}`);
}

async function readInput(file: string): Promise<string> {
  if (file === '-') {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks).toString('utf8');
  }
  return readFile(file, 'utf8');
}

export async function run(
  argv: string[],
  write: (text: string) => void = (text) => process.stdout.write(text),
  writeError: (text: string) => void = (text) => process.stderr.write(text),
): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    writeError(`${message(error)}${NL}`);
    return 2;
  }
  if (options.help) {
    write(HELP);
    return 0;
  }
  if (options.version) {
    write(`0.1.0${NL}`);
    return 0;
  }
  if (!options.file) {
    writeError(`error: missing file argument${NL}`);
    return 2;
  }
  let input: string;
  try {
    input = await readInput(options.file);
  } catch (error) {
    writeError(`error: cannot read ${options.file}: ${message(error)}${NL}`);
    return 2;
  }
  try {
    const result = redactText(input, { extraKeys: options.keys, format: options.format });
    write(result.text);
    if (!options.quiet) {
      const suffix = result.redactions === 1 ? '' : 's';
      writeError(`${result.format}: ${result.redactions} redaction${suffix}${NL}`);
    }
    return options.check && result.redactions > 0 ? 1 : 0;
  } catch (error) {
    writeError(`error: ${message(error)}${NL}`);
    return 2;
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
