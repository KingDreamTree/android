import { existsSync, mkdirSync, openSync, closeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['.env.local', '.env']) {
  const filename = path.join(mobile, name);
  if (existsSync(filename)) process.loadEnvFile(filename);
}
const backend = path.resolve(mobile, process.env.REFIT_BACKEND_DIR || '../KingDreamTree-Backend');
const python = path.join(backend, '.venv/bin/python');
async function health() {
  try { const response = await fetch('http://127.0.0.1:8000/health', { signal: AbortSignal.timeout(1500) }); return await response.json(); }
  catch { return null; }
}
try {
  let state = await health();
  if (!state) {
    if (!existsSync(python)) throw new Error('백엔드 가상환경이 없습니다. README.md의 최초 설치를 따라주세요.');
    mkdirSync(path.join(mobile, '.expo'), { recursive: true });
    const log = openSync(path.join(mobile, '.expo/local-api.log'), 'a');
    const api = spawn(python, ['-m', 'uvicorn', 'app.local.main:app', '--host', '127.0.0.1', '--port', '8000'], { cwd: backend, detached: true, stdio: ['ignore', log, log], env: process.env });
    closeSync(log); api.unref();
    let spawnError; api.on('error', error => { spawnError = error; });
    for (let i = 0; i < 30 && !state; i++) {
      await delay(500); if (spawnError) throw spawnError;
      if (api.exitCode != null) throw new Error('로컬 서버 시작 실패: .expo/local-api.log를 확인해주세요.');
      state = await health();
    }
  }
  if (state?.status !== 'ok' || state?.mode !== 'local_demo') throw new Error('8000 포트에 정상 로컬 체험 서버가 없습니다. 다른 서버를 덮어쓰지 않았습니다. .expo/local-api.log를 확인해주세요.');
  console.log('로컬 체험 서버 준비 완료 · 기록은 SQLite에 저장합니다.');
  const command = existsSync(path.join(mobile, 'android/app/build/outputs/apk/debug/app-debug.apk')) ? 'launch' : 'build';
  const android = spawn(process.execPath, ['scripts/android.mjs', command], { cwd: mobile, stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_API_BASE_URL: 'http://10.0.2.2:8000/api/v1' } });
  process.on('SIGINT', () => android.kill('SIGINT'));
  process.on('SIGTERM', () => android.kill('SIGTERM'));
  android.on('error', error => { console.error(error.message); process.exit(1); });
  android.on('exit', code => process.exit(code ?? 1));
} catch (error) { console.error(error.message); process.exit(1); }
