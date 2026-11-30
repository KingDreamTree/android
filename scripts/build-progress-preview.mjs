// Build the isolated, local demo UI. Always restore the shipping entry point.
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'index.ts');
const original = await readFile(entry);
try {
  await writeFile(entry, "import './scripts/progress-preview-entry';\n");
  const result = spawnSync(process.execPath, [path.join(root, 'node_modules/expo/bin/cli'),
    'export', '--platform', 'web', '--output-dir', '.expo/progress-preview-dist'],
    { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Preview export failed (${result.status})`);
  const html = path.join(root, '.expo/progress-preview-dist/index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace('</head>',
    '<style>body{background:#151515}#root{max-width:414px;width:100%;margin:0 auto;height:100dvh;box-shadow:0 0 0 1px #444}</style></head>'));
} finally {
  await writeFile(entry, original);
}
