/* oxlint-disable react/only-export-components -- The provider and its context hook form one native module. */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';
import { api, ApiError, errorMessage, type LocalPhoto, type MobileConfig } from '../lib/api';
import { storage, removeLegacyGuest } from '../lib/storage';
// Device-local, per-account UI state: cleared with the other account caches (logout, deletion, expired login).
import { NICKNAME_KEY } from '../lib/nickname';
import { WORKOUT_PROGRESS_KEY } from '../lib/workout-progress';
import { kakaoAccessToken, kakaoLogout, kakaoUnlink } from '../lib/kakao';
import { logoutOrKeep, startSession } from '../lib/auth-flows';
import { restoreDraft } from '../lib/workflows';
import { REPLACE_DRAFT_RESET, resolveReference, startNewSession, type PhotoKindKey } from '../lib/remeasure';
import { clearLabelMapCache } from '../lib/seg-mask';
import { fetchServerReference } from './referencePhoto';
import { loadSessionViews } from '../lib/session-views';
import { clearPhotos, photoExists, removePhoto } from '../lib/photos';
import type { ActiveSession, AnalysisResult, RoutineDetail, TodayRoutine, CoachChatResponse, User } from '../../shared/contracts';

const NEW_SESSION_STEPS: ActiveSession['steps'] = {
  reference_photo: { uploaded: false, segmented: false, job_status: null }, user_photo: { uploaded: false, segmented: false, job_status: null },
  inbody: { count: 0, done: 0, failed: 0, pending: 0 }, analysis: { part_done: 0, part_total: 0, overall_status: null }, routine: { active_version: null, status: null },
};
export type Draft = { /** restored without a known analysis mode: ask to restart, never guess */ modeUnknown?: boolean; sessionId: string; reference?: LocalPhoto; user?: LocalPhoto; mode: 'quick' | 'full'; uploaded?: boolean; inbodyId?: string; /** an inbody was uploaded in this draft at least once (R2) */ inbodyUploaded?: boolean; started?: boolean; /** photos chosen again since the last upload */ changed?: PhotoKindKey[] };
type State = {
  ready: boolean; signedIn: boolean;
  /** the first refresh after sign-in has finished (success or failure): screens may now show a settled state */
  synced: boolean; user: User | null; busy: boolean; error: string | null; notice: string | null;
  config: MobileConfig | null; session: ActiveSession | null; draft: Draft | null;
  analysis: AnalysisResult | null; routine: RoutineDetail | null; today: TodayRoutine | null; coach: CoachChatResponse | null;
  login(): Promise<void>; logout(): Promise<void>; deleteAccount(): Promise<void>;
  refresh(): Promise<void>; begin(fresh?: boolean): Promise<Draft>;
  /** New measurement = new session (archive → create). keepReference reuses the previous goal photo. */
  startNewMeasurement(keepReference: boolean): Promise<{ draft: Draft; reference: 'server' | 'local' | 'pick' | 'none' }>;
  /** Same-session photo replacement: clear the old result on screen right away. */
  prepareReplace(): Promise<void>;
  updateDraft(patch: Partial<Draft>): Promise<void>; setPhoto(kind: 'reference' | 'user', photo: LocalPhoto): Promise<void>;
  saveCoach(value: CoachChatResponse | null): Promise<void>;
  /** A DONE result already in hand (Analyze screen) is shown even if a later refresh read fails. */
  adoptAnalysis(result: AnalysisResult): void;
};
const Context = createContext<State | null>(null);
export const useApp = () => { const value = useContext(Context); if (!value) throw new Error('Missing AppProvider'); return value; };

export function AppProvider({ children }: React.PropsWithChildren) {
  const [ready, setReady] = useState(false); const [signedIn, setSignedIn] = useState(false);
  const [synced, setSynced] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  // One-off success message for the login screen (e.g. after account deletion).
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<MobileConfig | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null); const draftRef = useRef<Draft | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [routine, setRoutine] = useState<RoutineDetail | null>(null);
  const [today, setToday] = useState<TodayRoutine | null>(null);
  const [coach, setCoach] = useState<CoachChatResponse | null>(null);
  const refreshing = useRef<Promise<void> | null>(null); const epoch = useRef(0);

  // Per-account caches. Cleared on logout, account deletion and an expired login.
  const clearUserData = useCallback(async () => {
    epoch.current++;
    setSynced(false);
    setSession(null); setDraft(null); draftRef.current = null; setCoach(null); setAnalysis(null); setRoutine(null); setToday(null); setUser(null); setBusy(false);
    await Promise.allSettled([clearPhotos(), ...['draft', 'coach', 'pendingCompletion', 'pendingCoachApply', NICKNAME_KEY, WORKOUT_PROGRESS_KEY].map(storage.remove)]);
  }, []);

  useEffect(() => { void (async () => {
    try {
      await removeLegacyGuest().catch(() => undefined);
      // Restore the stored token pair (refreshing if needed) and confirm it with GET /users/me.
      // A sign-out during these awaits wins: startSession then reports 'stale' and nothing is overwritten.
      const started = await startSession({
        restore: () => api.restoreSession(),
        loadCache: () => Promise.all([storage.get<Draft>('draft'), storage.get<CoachChatResponse>('coach')]),
        hasSession: () => api.auth.hasSession(),
        epoch: () => epoch.current,
      });
      if (started.kind === 'signedOut') { await clearUserData(); return; }
      if (started.kind === 'stale') return;
      // Secure storage unreadable: stay on the login screen with the error; caches and tokens are untouched.
      if (started.kind === 'unavailable') { setError(errorMessage(started.error)); return; }
      const [saved, history] = started.cache;
      draftRef.current = saved; setDraft(saved); setCoach(history);
      // Offline/429/503 at startup is not a logout: enter with the stored login and retry later.
      if (started.user) setUser(started.user); else setError(errorMessage(started.error));
      setSignedIn(true);
    } catch (err) { setError(errorMessage(err)); }
    finally { setReady(true); }
  })(); }, [clearUserData]);

  // /auth/refresh answered 401 INVALID_REFRESH_TOKEN: tokens are already gone, ask for Kakao login again.
  useEffect(() => api.auth.onSignedOut(() => {
    setSignedIn(false); setError('로그인이 만료됐어요. 카카오로 다시 로그인해주세요.');
    void clearUserData(); void kakaoLogout();
  }), [clearUserData]);

  const refresh = useCallback(async () => {
    if (refreshing.current) return refreshing.current;
    const generation = epoch.current;
    const work = (async () => {
      setBusy(true); setError(null);
      try {
        const [capabilities, active] = await Promise.all([api.config(), api.active()]);
        if (generation !== epoch.current) return;
        const current = () => generation === epoch.current;
        if (!active) {
          setConfig(capabilities); setSession(null);
          setAnalysis(null); setRoutine(null); setToday(null); setDraft(null); draftRef.current = null; setCoach(null); await storage.remove('draft'); await storage.remove('coach'); return;
        }
        // Read every view first and apply them together in one render: applying each as it arrived made Home
        // walk through wrong intermediate states (session only → "analysing", + analysis → "make a routine",
        // + routine → the real routine card). A failing view keeps its previous value, so a failing
        // today/routine never hides a finished analysis.
        const got: { analysis?: AnalysisResult | null; routine?: RoutineDetail | null; today?: TodayRoutine | null } = {};
        const views = await loadSessionViews({ analysis: () => api.analysis(active.session_id), routine: () => api.routine(active.session_id), today: () => api.today(active.session_id) }, {
          analysis: value => { got.analysis = value?.overall?.status === 'DONE' ? value : null; },
          routine: value => { got.routine = value; },
          today: value => { got.today = value; },
        });
        if (!current()) return;
        // The draft decides the in-progress card when there is no result yet: recover it before showing anything.
        // A failed recovery must not hold back the views that did load (they are still applied below).
        let recovered: Draft | null | undefined; let draftError: unknown = null;
        if (draftRef.current?.sessionId !== active.session_id) {
          recovered = await restoreDraft(api, active, null).catch((err: unknown) => { draftError = err; return undefined; });
          if (!current()) return;
        }
        setConfig(capabilities); setSession(active);
        if ('analysis' in got) setAnalysis(got.analysis ?? null);
        if ('routine' in got) setRoutine(got.routine ?? null);
        if ('today' in got) setToday(got.today ?? null);
        if (views.error || draftError) setError(errorMessage(views.error ?? draftError));
        if (recovered !== undefined) {
          draftRef.current = recovered;
          setDraft(recovered); setCoach(null);
          await storage.set('draft', recovered); await storage.remove('coach');
        }
      } catch (err) { if (generation === epoch.current) setError(errorMessage(err)); }
      finally { if (generation === epoch.current) { setBusy(false); setSynced(true); } }
    })();
    refreshing.current = work;
    try { await work; } finally { if (refreshing.current === work) refreshing.current = null; }
  }, []);

  useEffect(() => {
    if (!ready || !signedIn) return;
    void refresh();
    const listener = NativeAppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => listener.remove();
  }, [ready, signedIn, refresh]);

  const updateDraft = async (patch: Partial<Draft>) => {
    const current = draftRef.current;
    if (!current && !patch.sessionId) throw new Error('분석을 먼저 시작해주세요.');
    const next = { mode: 'full' as const, ...current, ...patch } as Draft;
    await storage.set('draft', next); draftRef.current = next; setDraft(next);
  };
  const saveCoach = async (value: CoachChatResponse | null) => { await storage.set('coach', value); setCoach(value); };
  const login = async () => {
    const kakaoToken = await kakaoAccessToken();
    const me = await api.auth.login(kakaoToken);
    await clearUserData();
    setUser(me); setError(null); setNotice(null); setSignedIn(true);
  };
  const logout = async () => {
    // POST /auth/logout, then local cleanup even if the server is unreachable (the revoke is retried later).
    // If the revoke cannot be recorded, this throws "로그아웃하지 못했어요…" and the login is kept.
    await logoutOrKeep(api.auth.logout);
    await clearUserData(); setSignedIn(false); setError(null);
    await kakaoLogout();
  };
  const deleteAccount = async () => {
    await api.deleteUser();
    await clearUserData(); setSignedIn(false); setError(null);
    setNotice('계정과 모든 데이터를 삭제했어요. 그동안 RE:FIT과 함께해주셔서 고마워요.');
    // Disconnect the Kakao account from this app; never blocks the deletion result.
    await kakaoUnlink();
  };
  const startNewMeasurement = async (keepReference: boolean) => {
    const capabilities = await api.config(); setConfig(capabilities);
    const fromSessionId = session?.session_id ?? (await api.active())?.session_id ?? null;
    const previous = draftRef.current?.sessionId === fromSessionId ? draftRef.current : null;
    // archive → create; a retry is safe (idempotent archive, reuse of a created session, 409 → detail.session_id).
    const { session: created } = await startNewSession({ fromSessionId, active: () => api.active(), archive: id => api.archive(id), create: () => api.createSession() });
    epoch.current++; // results of the archived session still in flight must not land on the new one
    let reference: LocalPhoto | undefined; let source: 'server' | 'local' | 'pick' | 'none' = 'none';
    if (keepReference && fromSessionId) {
      const found = await resolveReference<LocalPhoto>({ pipeline: capabilities.photo_pipeline, fromServer: () => fetchServerReference(fromSessionId), local: previous?.reference, localExists: photoExists });
      source = found.source; if (found.source !== 'pick') reference = found.photo;
    }
    // Draft and pending writes belong to the new session only (no completion/coach apply of the old one).
    await clearPhotos(reference ? [reference.uri] : []); await storage.remove('pendingCompletion'); await storage.remove('pendingCoachApply'); await saveCoach(null);
    clearLabelMapCache();
    draftRef.current = null; await updateDraft({ sessionId: created.session_id, mode: 'full', ...(reference ? { reference, changed: ['reference'] as PhotoKindKey[] } : {}) });
    setSession('steps' in created ? created as ActiveSession : { ...created, steps: NEW_SESSION_STEPS }); setAnalysis(null); setRoutine(null); setToday(null);
    return { draft: draftRef.current!, reference: source };
  };
  const prepareReplace = async () => {
    // The server drops the old diagnoses on re-upload; the screen must not keep showing them.
    setAnalysis(null); clearLabelMapCache();
    if (draftRef.current) await updateDraft({ ...REPLACE_DRAFT_RESET });
  };
  const begin = async (fresh = false) => {
    if (fresh) return (await startNewMeasurement(false)).draft;
    const capabilities = await api.config(); setConfig(capabilities);
    const active = await api.active();
    if (active) {
      setSession(active);
      const next = await restoreDraft(api, active, draftRef.current);
      draftRef.current = null; await updateDraft(next);
      return next;
    }
    return (await startNewMeasurement(false)).draft;
  };
  const setPhoto = async (kind: 'reference' | 'user', photo: LocalPhoto) => {
    const previous = draftRef.current;
    await updateDraft({ [kind]: photo, uploaded: false, started: false, modeUnknown: false, changed: [...new Set([...(previous?.changed ?? []), kind])],
      // Photo upload only (no live capture): a new analysis is always the full pipeline.
      ...(kind === 'reference' ? { user: undefined } : { mode: 'full' }) });
    await removePhoto(previous?.[kind]?.uri);
    if (kind === 'reference') await removePhoto(previous?.user?.uri);
  };
  return <Context.Provider value={{ startNewMeasurement, prepareReplace, adoptAnalysis: setAnalysis, ready, signedIn, synced, user, busy, error, notice, config, session, draft, analysis, routine, today, coach, login, logout, deleteAccount, refresh, begin, updateDraft, setPhoto, saveCoach }}>{children}</Context.Provider>;
}
