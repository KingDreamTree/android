/* oxlint-disable react/only-export-components -- The provider and its context hook form one native module. */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';
import { api, ApiError, errorMessage, type LocalPhoto, type MobileConfig } from '../lib/api';
import { storage, removeLegacyGuest } from '../lib/storage';
import { kakaoAccessToken, kakaoLogout, kakaoUnlink } from '../lib/kakao';
import { logoutOrKeep, startSession } from '../lib/auth-flows';
import { restoreDraft } from '../lib/workflows';
import { loadSessionViews } from '../lib/session-views';
import { clearPhotos, removePhoto } from '../lib/photos';
import type { ActiveSession, AnalysisResult, RoutineDetail, TodayRoutine, CoachChatResponse, User } from '../../shared/contracts';

const NEW_SESSION_STEPS: ActiveSession['steps'] = {
  reference_photo: { uploaded: false, segmented: false, job_status: null }, user_photo: { uploaded: false, segmented: false, job_status: null },
  inbody: { count: 0, done: 0, failed: 0, pending: 0 }, analysis: { part_done: 0, part_total: 0, overall_status: null }, routine: { active_version: null, status: null },
};
export type Draft = { /** restored without a known analysis mode: ask to restart, never guess */ modeUnknown?: boolean; sessionId: string; reference?: LocalPhoto; user?: LocalPhoto; mode: 'quick' | 'full'; uploaded?: boolean; inbodyId?: string; /** an inbody was uploaded in this draft at least once (R2) */ inbodyUploaded?: boolean; started?: boolean };
type State = {
  ready: boolean; signedIn: boolean; user: User | null; busy: boolean; error: string | null; notice: string | null;
  config: MobileConfig | null; session: ActiveSession | null; draft: Draft | null;
  analysis: AnalysisResult | null; routine: RoutineDetail | null; today: TodayRoutine | null; coach: CoachChatResponse | null;
  login(): Promise<void>; logout(): Promise<void>; deleteAccount(): Promise<void>;
  refresh(): Promise<void>; begin(fresh?: boolean): Promise<Draft>;
  updateDraft(patch: Partial<Draft>): Promise<void>; setPhoto(kind: 'reference' | 'user', photo: LocalPhoto): Promise<void>;
  saveCoach(value: CoachChatResponse | null): Promise<void>;
  /** A DONE result already in hand (Analyze screen) is shown even if a later refresh read fails. */
  adoptAnalysis(result: AnalysisResult): void;
};
const Context = createContext<State | null>(null);
export const useApp = () => { const value = useContext(Context); if (!value) throw new Error('Missing AppProvider'); return value; };

export function AppProvider({ children }: React.PropsWithChildren) {
  const [ready, setReady] = useState(false); const [signedIn, setSignedIn] = useState(false);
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
    setSession(null); setDraft(null); draftRef.current = null; setCoach(null); setAnalysis(null); setRoutine(null); setToday(null); setUser(null); setBusy(false);
    await Promise.allSettled([clearPhotos(), ...['draft', 'coach', 'pendingCompletion', 'pendingCoachApply'].map(storage.remove)]);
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
        setConfig(capabilities); setSession(active);
        if (!active) { setAnalysis(null); setRoutine(null); setToday(null); setDraft(null); draftRef.current = null; setCoach(null); await storage.remove('draft'); await storage.remove('coach'); return; }
        // Each view is stored on its own: a failing today/routine must not hide a finished analysis.
        const current = () => generation === epoch.current;
        const views = await loadSessionViews({ analysis: () => api.analysis(active.session_id), routine: () => api.routine(active.session_id), today: () => api.today(active.session_id) }, {
          analysis: value => { if (current()) setAnalysis(value?.overall?.status === 'DONE' ? value : null); },
          routine: value => { if (current()) setRoutine(value); },
          today: value => { if (current()) setToday(value); },
        });
        if (!current()) return;
        if (views.error) setError(errorMessage(views.error));
        if (draftRef.current?.sessionId !== active.session_id) {
          const recovered = await restoreDraft(api, active, null);
          if (generation !== epoch.current) return;
          draftRef.current = recovered;
          setDraft(draftRef.current); setCoach(null);
          await storage.set('draft', draftRef.current); await storage.remove('coach');
        }
      } catch (err) { if (generation === epoch.current) setError(errorMessage(err)); }
      finally { if (generation === epoch.current) setBusy(false); }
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
  const begin = async (fresh = false) => {
    const capabilities = await api.config(); setConfig(capabilities);
    const active = await api.active();
    if (active && !fresh) {
      setSession(active);
      const next = await restoreDraft(api, active, draftRef.current);
      draftRef.current = null; await updateDraft(next);
      return next;
    }
    if (active) await api.archive(active.session_id);
    const created = await api.createSession().catch(async error => {
      if (error instanceof ApiError && error.status === 409) { const existing = await api.active(); if (existing) return existing; }
      throw error;
    });
    await clearPhotos(); await storage.remove('pendingCompletion'); await storage.remove('pendingCoachApply'); await saveCoach(null);
    draftRef.current = null; await updateDraft({ sessionId: created.session_id, mode: 'full' });
    setSession({ ...created, steps: NEW_SESSION_STEPS }); setAnalysis(null); setRoutine(null); setToday(null);
    return draftRef.current!;
  };
  const setPhoto = async (kind: 'reference' | 'user', photo: LocalPhoto) => {
    const previous = draftRef.current;
    await updateDraft({ [kind]: photo, uploaded: false, started: false, modeUnknown: false,
      // Photo upload only (no live capture): a new analysis is always the full pipeline.
      ...(kind === 'reference' ? { user: undefined } : { mode: 'full' }) });
    await removePhoto(previous?.[kind]?.uri);
    if (kind === 'reference') await removePhoto(previous?.user?.uri);
  };
  return <Context.Provider value={{ adoptAnalysis: setAnalysis, ready, signedIn, user, busy, error, notice, config, session, draft, analysis, routine, today, coach, login, logout, deleteAccount, refresh, begin, updateDraft, setPhoto, saveCoach }}>{children}</Context.Provider>;
}
