import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectedDevices, waitForAndroid } from './android-device.mjs';

test('ADB headers and daemon messages are not devices', () => {
  assert.deepEqual(connectedDevices('* daemon started successfully\nList of devices attached\nemulator-5554\toffline\nphone\tunauthorized\n'), [
    { serial: 'emulator-5554', state: 'offline' }, { serial: 'phone', state: 'unauthorized' },
  ]);
});

test('cold boot waits for Android and package manager; resolves a changed serial', async () => {
  let phase = 0; let starts = 0;
  const serial = await waitForAndroid({
    target: 'Galaxy_S23', isAvd: true, log() {},
    now: () => phase * 2000, sleep: async () => { phase++; },
    start: name => { assert.equal(name, 'Galaxy_S23'); starts++; },
    adb: args => {
      if (args[0] === 'devices') return phase === 0 ? '' : `emulator-${phase === 1 ? '5554' : '5556'}\tdevice`;
      if (args.includes('avd')) return 'Galaxy_S23\nOK';
      if (args.includes('getprop')) return phase >= 2 ? '1' : '0';
      if (args.includes('pm')) return phase >= 3 ? 'package:/system/framework/framework-res.apk' : '';
      return '';
    },
  });
  assert.equal(serial, 'emulator-5556'); assert.equal(starts, 1); assert.equal(phase, 3);
});

test('an unrelated booted emulator is not used for installation', async () => {
  let elapsed = 0; let starts = 0;
  await assert.rejects(waitForAndroid({
    target: 'Galaxy_S23', isAvd: true, log() {}, timeout: 4000,
    now: () => elapsed, sleep: async () => { elapsed += 2000; },
    start: () => { starts++; },
    adb: args => args[0] === 'devices' ? 'emulator-5554\tdevice' : args.includes('avd') ? 'Other_AVD\nOK' : '1',
  }), /부팅이 완료되지/);
  assert.equal(starts, 1);
});

test('already booted target is reused without starting a duplicate emulator', async () => {
  const serial = await waitForAndroid({
    target: 'Galaxy_S23', isAvd: true, log() {},
    start: () => assert.fail('must reuse the running AVD'),
    adb: args => args[0] === 'devices' ? 'emulator-5558\tdevice' : args.includes('avd') ? 'Galaxy_S23\nOK' : args.includes('pm') ? 'package:android' : '1',
  });
  assert.equal(serial, 'emulator-5558');
});

test('unauthorized physical device fails with an actionable error', async () => {
  await assert.rejects(waitForAndroid({
    target: 'phone', isAvd: false, log() {}, adb: () => 'phone\tunauthorized',
    start: () => assert.fail('must not start an emulator for a phone'),
  }), /USB 디버깅/);
});
