/** Device-local nickname of the signed-in account (see lib/nickname.ts). One shared cache for all screens. */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { storage } from '../lib/storage';
import { createNicknameStore, type NicknameCheck } from '../lib/nickname';
import { useApp } from './AppState';

const store = createNicknameStore(storage);
let cache: { userId: string | null; value: string | null } = { userId: null, value: null };
const listeners = new Set<() => void>();
const emit = (next: typeof cache) => { cache = next; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useNickname() {
  const userId = useApp().user?.user_id ?? null;
  const snapshot = useSyncExternalStore(subscribe, () => cache, () => cache);
  useEffect(() => {
    let alive = true;
    if (!userId) { emit({ userId: null, value: null }); return; }
    if (cache.userId === userId) return;
    void store.get(userId).then(value => { if (alive) emit({ userId, value }); });
    return () => { alive = false; };
  }, [userId]);
  const save = useCallback(async (input: string): Promise<NicknameCheck> => {
    if (!userId) return { ok: false, error: '로그인 후 설정할 수 있어요.' };
    const check = await store.set(userId, input);
    if (check.ok) emit({ userId, value: check.value });
    return check;
  }, [userId]);
  const clear = useCallback(async () => { await store.remove(); emit({ userId, value: null }); }, [userId]);
  return { nickname: snapshot.userId === userId ? snapshot.value : null, save, clear };
}
