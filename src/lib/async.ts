export function abortError() { return new Error('작업이 취소됐어요.'); }
export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const cancel = () => { clearTimeout(timer); reject(abortError()); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

export async function poll<T>(read: () => Promise<T>, done: (value: T) => boolean,
  options: { signal?: AbortSignal; interval?: number; timeout?: number; onValue?: (value: T) => void } = {}) {
  const deadline = Date.now() + (options.timeout ?? 300_000);
  while (Date.now() < deadline) {
    if (options.signal?.aborted) throw abortError();
    const value = await read();
    if (options.signal?.aborted) throw abortError();
    options.onValue?.(value);
    if (done(value)) return value;
    await delay(options.interval ?? 2000, options.signal);
  }
  throw new Error('아직 처리 중이에요. 잠시 후 이어서 확인해주세요.');
}
