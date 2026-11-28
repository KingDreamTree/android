// Uses the existing backend in a temporary SQLite database; never touches user data.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createApi } from '../src/lib/api-client.ts';
import { completionState, loadRoutineVersions } from '../src/lib/workflows.ts';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(root, process.env.REFIT_BACKEND_DIR || '../KingDreamTree-Backend');
const python = path.join(backend, '.venv/bin/python');
if (!existsSync(python)) throw new Error('기존 백엔드의 .venv가 필요합니다. REFIT_BACKEND_DIR로 경로를 지정할 수 있습니다.');
const dir = await mkdtemp(path.join(tmpdir(), 'refit-api-test-'));
const listener = createServer();
await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port;
await new Promise(resolve => listener.close(resolve));
const server = spawn(python, ['-c', 'import sys,uvicorn; from pathlib import Path; from app.local.main import create_app; uvicorn.run(create_app(Path(sys.argv[1])),host="127.0.0.1",port=int(sys.argv[2]),log_level="error")', path.join(dir, 'test.sqlite3'), String(port)], { cwd: backend, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
let logs = ''; server.stderr.on('data', data => { logs += data; });
let userId = null;
const api = createApi({ baseUrl: `http://127.0.0.1:${port}/api/v1`, identity: { get: async () => userId, set: async id => { userId = id; }, clear: async () => { userId = null; } } });
try {
  let healthy = false;
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error(logs);
    try { healthy = (await api.health()).status === 'ok'; } catch { /* startup */ }
    if (healthy) break;
    await delay(100);
  }
  assert(healthy, 'Existing local backend did not start');
  assert.equal((await api.config()).local_demo, true);
  await api.ensureUser(); assert.equal(await api.active(), null);
  const session = await api.sample(); const id = session.session_id;
  assert.equal((await api.active()).session_id, id);
  assert.equal((await api.analysis(id)).overall.status, 'DONE');
  assert((await api.photo(id, 'reference')).signed_url);
  assert((await api.photo(id, 'user')).signed_url);
  await api.segmentation(id); await api.jobs(id); await api.inbodies(id);
  const job = await api.createRoutine(id, 3); await api.waitJob(job.job_id);
  const routine = await api.routine(id); const today = await api.today(id);
  assert.deepEqual(await loadRoutineVersions(api, id, true), []);
  assert.equal(routine.days.length, 3); assert.equal(today.day.day_order, 1);
  const pending = { sessionId: id, body: { month_routine_id: routine.month_routine_id, cycle_no: today.cycle_no, day_order: today.day.day_order }, logIds: [] };
  assert.equal(await completionState(api, pending), 'retry');
  await api.complete(id, pending.body);
  assert.equal(await completionState(api, pending), 'recorded');
  await api.complete(id, pending.body);
  assert.equal((await api.logs(id)).length, 1);
  assert.equal((await api.today(id)).day.day_order, 2);
  const chat = await api.coach(id, [{ role: 'user', content: '운동 강도를 낮추고 싶어요' }]);
  assert(chat.finalized);
  await api.applyCoach(id, chat.messages);
  assert.equal((await api.revisions(id)).length, 1);
  assert.equal((await api.routine(id)).version, 2);
  const next = await api.createRoutine(id, 5); await api.waitJob(next.job_id);
  assert.equal((await api.routine(id)).days.length, 5);
  await api.archive(id); assert.equal(await api.active(), null);
  assert((await api.createSession()).session_id);
  await api.deleteUser();
  console.log('PASS: Android API client → existing FastAPI over HTTP (guest, session, photos, analysis, jobs, routine, today, completion/retry, coach, revisions, archive, deletion)');
} finally {
  if (server.exitCode === null) { server.kill('SIGTERM'); await new Promise(resolve => server.once('exit', resolve)); }
  await rm(dir, { recursive: true, force: true });
}
