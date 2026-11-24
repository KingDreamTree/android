import { setTimeout as delay } from 'node:timers/promises';

export function connectedDevices(output) {
  return output.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^(\S+)\s+(device|offline|unauthorized)\b/);
    return match ? [{ serial: match[1], state: match[2] }] : [];
  });
}

// Resolve by AVD name on every poll: emulator-5554 is a temporary transport ID.
export async function waitForAndroid({ target, isAvd, adb, start, log = console.log,
  timeout = 180_000, now = Date.now, sleep = delay }) {
  const deadline = now() + timeout;
  let started = false;
  let child;
  while (now() < deadline) {
    const devices = connectedDevices(adb(['devices']));
    const device = devices.find(item => isAvd
      ? item.serial.startsWith('emulator-') && adb(['-s', item.serial, 'emu', 'avd', 'name']).split(/\r?\n/)[0].trim() === target
      : item.serial === target);
    if (device?.state === 'unauthorized') throw new Error(`${target}: 휴대폰에서 USB 디버깅을 허용해주세요.`);
    if (device?.state === 'device'
      && adb(['-s', device.serial, 'shell', 'getprop', 'sys.boot_completed']).trim() === '1'
      && adb(['-s', device.serial, 'shell', 'pm', 'path', 'android']).includes('package:')) {
      log(`${target} 부팅 완료 · ${device.serial}`);
      return device.serial;
    }
    if (!device && isAvd && !started) {
      log(`${target} 시작 중… Android 부팅 완료까지 기다립니다.`);
      child = start(target);
      started = true;
    }
    if (child?.exitCode != null && child.exitCode !== 0) {
      throw new Error(`${target} 시작 실패. .expo/android-emulator.log를 확인해주세요.`);
    }
    await sleep(2000);
  }
  throw new Error(`${target}: 3분 안에 부팅이 완료되지 않았습니다. .expo/android-emulator.log와 npm run android:doctor를 확인해주세요.`);
}
