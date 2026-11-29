// cmd.exe does not strip single-quoted globs; enumerate tests consistently on every OS.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const files = readdirSync('src', { recursive: true })
  .filter(name => typeof name === 'string' && name.endsWith('.test.ts'))
  .map(name => path.join('src', name)).sort();
if (!files.length) throw new Error('No test files found');
const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
