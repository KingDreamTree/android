import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Load the real wrapper in Node without loading the Expo native runtime.
const nativeError = "Call to function 'RefitPose.detect' has been rejected. Field platform_ for vs2 not found.";
const expoStub = `
  export function requireOptionalNativeModule() {
    return {
      async detect() { throw new Error(${JSON.stringify(nativeError)}); },
    };
  }
`;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo') {
      return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(expoStub)}` };
    }
    return nextResolve(specifier, context);
  },
});
const { detectPose } = await import('../../modules/refit-pose/index.ts').finally(() => hooks.deregister());

for (const dev of [false, true]) {
  test(`pose detection keeps its native error out of the user message (__DEV__=${dev})`, async t => {
    globalThis.__DEV__ = dev;
    t.after(() => { delete globalThis.__DEV__; });
    const warn = t.mock.method(console, 'warn', () => {});

    await assert.rejects(detectPose('file:///photo.jpg'), {
      message: '사진을 확인하지 못했어요. 다른 사진으로 다시 시도해주세요.',
    });
    assert.equal(warn.mock.callCount(), dev ? 1 : 0);
    if (dev) assert.equal(warn.mock.calls[0].arguments[1].message, nativeError);
  });
}
