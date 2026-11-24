/* oxlint-disable react/only-export-components -- The provider and its context hook form one native module. */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';
import { api, ApiError, errorMessage, type LocalPhoto, type MobileConfig } from '../lib/api';
import { storage, identity } from '../lib/storage';
import { clearPhotos, removePhoto } from '../lib/photos';
import type { ActiveSession, AnalysisResult, RoutineDetail, CoachChatResponse } from '../../shared/contracts';

export type Draft = { sessionId: string; reference?: LocalPhoto; user?: LocalPhoto; mode: 'quick' | 'full'; uploaded?: boolean; inbodyId?: string; started?: boolean };
type State = {
  ready: boolean; signedIn: boolean; busy: boolean; error: string | null;
  config: MobileConfig | null; session: ActiveSession | null; draft: Draft | null;
  analysis: AnalysisResult | null; routine: RoutineDetail | null; coach: CoachChatResponse | null;
  login(): Promise<void>; logout(): Promise<void>; deleteAccount(): Promise<void>;
  loadSample(): Promise<void>;
  refresh(): Promise<void>; begin(fresh?: boolean): Promise<void>;
  updateDraft(patch: Partial<Draft>): Promise<void>; setPhoto(kind: 'reference' | 'user', photo: LocalPhoto): Promise<void>;
  saveCoach(value: CoachChatResponse | null): Promise<void>;
};
const Context = createContext<State | null>(null);
export const useApp = () => { const value = useContext(Context); if (!value) throw new Error('Missing AppProvider'); return value; };

export function AppProvider({ children }: React.PropsWithChildren) {
  const [ready, setReady] = useState(false); const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<MobileConfig | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null); const draftRef = useRef<Draft | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [routine, setRoutine] = useState<RoutineDetail | null>(null);
  const [coach, setCoach] = useState<CoachChatResponse | null>(null);
  const refreshing = useRef<Promise<void> | null>(null); const epoch = useRef(0);

  useEffect(() => { void (async () => {
    try {
      const [loggedIn, saved, history] = await Promise.all([storage.get<boolean>('signedIn'), storage.get<Draft>('draft'), storage.get<CoachChatResponse>('coach')]);
      draftRef.current = saved; setDraft(saved); setCoach(history); setSignedIn(Boolean(loggedIn));
    } catch (err) { setError(errorMessage(err)); }
    finally { setReady(true); }
  })(); }, []);

  const refresh = useCallback(async () => {
    if (refreshing.current) return refreshing.current;
    const generation = epoch.current;
    const work = (async () => {
      setBusy(true); setError(null);
      try {
        const [, capabilities] = await Promise.all([api.ensureUser(), api.config()]);
        const active = await api.active();
        if (generation !== epoch.current) return;
        setConfig(capabilities); setSession(active);
        if (!active) { setAnalysis(null); setRoutine(null); return; }
        const optional = async <T,>(fn: () => Promise<T>) => {
          try { return await fn(); } catch (err) { if (err instanceof ApiError && err.status === 404) return null; throw err; }
        };
        const [result, plan] = await Promise.all([optional(() => api.analysis(active.session_id)), optional(() => api.routine(active.session_id))]);
        if (generation !== epoch.current) return;
        setAnalysis(result?.overall?.status === 'DONE' ? result : null); setRoutine(plan);
        if (draftRef.current?.sessionId !== active.session_id) {
          draftRef.current = { sessionId: active.session_id, mode: 'full' };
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
  const login = async () => { await storage.set('signedIn', true); setSignedIn(true); };
  const loadSample = async () => {
    await api.ensureUser();
    const created = await api.sample();
    await clearPhotos(); await storage.remove('pendingCompletion'); await saveCoach(null);
    draftRef.current = null;
    await updateDraft({ sessionId: created.session_id, mode: 'quick', started: true });
    await refresh();
  };
  const logout = async () => {
    epoch.current++; await storage.set('signedIn', false); setSignedIn(false); setBusy(false);
    // Keep this device's guest ID: another demo login resumes the same account.
  };
  const deleteAccount = async () => {
    await api.deleteUser(); epoch.current++;
    await identity.clear(); await clearPhotos();
    await Promise.all(['draft', 'coach', 'pendingCompletion', 'signedIn'].map(storage.remove));
    setSession(null); setDraft(null); draftRef.current = null; setCoach(null); setAnalysis(null); setRoutine(null); setSignedIn(false);
  };
  const begin = async (fresh = false) => {
    await api.ensureUser(); const capabilities = await api.config(); setConfig(capabilities);
    const active = await api.active();
    if (active && !fresh) {
      setSession(active);
      if (draftRef.current?.sessionId !== active.session_id) await updateDraft({ sessionId: active.session_id, mode: 'full' });
      return;
    }
    if (active) await api.archive(active.session_id);
    const created = await api.createSession();
    await clearPhotos(); await storage.remove('pendingCompletion'); await saveCoach(null);
    draftRef.current = null; await updateDraft({ sessionId: created.session_id, mode: 'full' });
    setSession({ ...created, steps: {} }); setAnalysis(null); setRoutine(null);
  };
  const setPhoto = async (kind: 'reference' | 'user', photo: LocalPhoto) => {
    const previous = draftRef.current;
    await updateDraft({ [kind]: photo, uploaded: false, started: false,
      ...(kind === 'reference' ? { user: undefined } : { mode: photo.source === 'CAPTURE' ? 'quick' : 'full' }) });
    await removePhoto(previous?.[kind]?.uri);
    if (kind === 'reference') await removePhoto(previous?.user?.uri);
  };
  return <Context.Provider value={{ ready, signedIn, busy, error, config, session, draft, analysis, routine, coach, login, logout, deleteAccount, loadSample, refresh, begin, updateDraft, setPhoto, saveCoach }}>{children}</Context.Provider>;
}
