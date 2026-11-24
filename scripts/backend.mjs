import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['.env.local', '.env']) {
  const filename = path.join(mobile, name);
  if (existsSync(filename)) process.loadEnvFile(filename);
}
const backend = path.resolve(mobile, process.env.REFIT_BACKEND_DIR || '../KingDreamTree-Backend');
const python = path.join(backend, '.venv/bin/python');
if (!existsSync(python)) {
  console.error(`Create the backend virtualenv first:\ncd ${backend}\npython3.11 -m venv .venv\n.venv/bin/pip install -r requirements.txt`);
  process.exit(1);
}
const service = process.argv.includes('--service');
if (service && !existsSync(path.join(backend, '.env'))) {
  console.error('실제 서버는 Supabase/AI 설정이 필요합니다. .env.example을 참고하거나 npm run backend:local로 키 없이 체험하세요.');
  process.exit(1);
}
console.log(service ? '실제 Supabase/AI 서버를 실행합니다.' : '로컬 SQLite 체험 서버 · 분석/코치는 샘플, 기록은 실제 저장됩니다.');
const child = spawn(python, ['-m', 'uvicorn', service ? 'app.main:app' : 'app.local.main:app', '--host', '127.0.0.1', '--port', '8000', '--reload'], { cwd: backend, stdio: 'inherit', env: process.env });
child.on('error', error => { console.error(error.message); process.exit(1); });
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', code => process.exit(code ?? 0));
