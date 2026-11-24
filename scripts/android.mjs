import { existsSync, statfsSync, readFileSync, writeFileSync, mkdirSync, openSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { connectedDevices, waitForAndroid } from './android-device.mjs';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Honor explicit .env addresses before applying the emulator default.
for (const name of ['.env.local', '.env']) {
  const filename = path.join(project, name);
  if (existsSync(filename)) process.loadEnvFile(filename);
}
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(homedir(), 'Library/Android/sdk');
const javaCandidates = [process.env.JAVA_HOME, '/Applications/Android Studio.app/Contents/jbr/Contents/Home', path.join(homedir(), 'Library/Java/JavaVirtualMachines/refit-temurin-17.jdk/Contents/Home')].filter(Boolean);
const java = javaCandidates.find(p => existsSync(path.join(p, 'bin/java')));
const adb = path.join(sdk, 'platform-tools/adb');
const emulator = path.join(sdk, 'emulator/emulator');
const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, ...(java ? { JAVA_HOME: java } : {}), PATH: `${java ? path.join(java, 'bin') : ''}:${path.join(sdk, 'platform-tools')}:${path.join(sdk, 'emulator')}:${process.env.PATH}` };
const run = (command, args) => spawnSync(command, args, { cwd: project, env, stdio: 'inherit' });
const listAvds = () => existsSync(emulator) ? spawnSync(emulator, ['-list-avds'], { env, encoding: 'utf8' }).stdout?.trim().split('\n').filter(Boolean) || [] : [];
const queryAdb = args => spawnSync(adb, args, { env, encoding: 'utf8', timeout: 5000 }).stdout || '';
function startEmulator(name) {
  mkdirSync(path.join(project, '.expo'), { recursive: true });
  const log = openSync(path.join(project, '.expo/android-emulator.log'), 'a');
  const child = spawn(emulator, ['-avd', name, '-no-snapshot-load'], { env, detached: true, stdio: ['ignore', log, log] });
  closeSync(log);
  child.on('error', error => console.error(`Emulator: ${error.message}`));
  child.unref();
  return child;
}

if (process.argv[2] === 'setup') {
  const cli = path.join(sdk, 'cmdline-tools/latest/bin/android');
  const manager = path.join(sdk, 'cmdline-tools/latest/bin/avdmanager');
  if (!java || !existsSync(cli)) { console.error('Install JDK and Android command-line tools first.'); process.exit(1); }
  const disk = statfsSync(project);
  if (disk.bavail * disk.bsize < 15 * 1024 ** 3) { console.error('SDK/AVD 설치 전 여유 공간 15 GiB 이상을 확보해주세요.'); process.exit(1); }
  const abi = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';
  const image = `system-images/android-35/google_apis/${abi}`;
  const installed = run(cli, ['--no-metrics', 'sdk', 'install', 'platform-tools', 'platforms/android-37.0', 'build-tools/37.0.0', 'ndk/27.1.12297006', 'emulator', image]);
  if (installed.status !== 0) process.exit(installed.status ?? 1);
  if (!listAvds().includes('Galaxy_S23')) {
    const created = spawnSync(manager, ['create', 'avd', '-n', 'Galaxy_S23', '-k', image.replaceAll('/', ';'), '-d', 'pixel_7'], { env, input: 'no\n', encoding: 'utf8' });
    console.log(created.stdout); console.error(created.stderr);
    if (created.status !== 0) process.exit(created.status ?? 1);
    const config = path.join(process.env.ANDROID_AVD_HOME || path.join(homedir(), '.android/avd'), 'Galaxy_S23.avd/config.ini');
    let text = readFileSync(config, 'utf8');
    for (const [key, value] of Object.entries({ 'avd.ini.displayname': 'Galaxy S23', 'hw.lcd.width': '1080', 'hw.lcd.height': '2340', 'hw.lcd.density': '480', 'hw.ramSize': '4096', 'skin.name': '1080x2340', 'skin.dynamic': 'yes' })) {
      const pattern = new RegExp(`^${key.replaceAll('.', '\\.')}=.*$`, 'm');
      text = pattern.test(text) ? text.replace(pattern, `${key}=${value}`) : text + `\n${key}=${value}\n`;
    }
    writeFileSync(config, text);
  }
  console.log('Galaxy_S23 준비 완료. npm run android:local 로 실행하세요.'); process.exit(0);
}

if (process.argv[2] === 'doctor') {
  console.log(`Android SDK: ${sdk}`);
  console.log(`Java: ${java || 'Not found — install Android Studio / JDK 17+'}`);
  console.log(`adb: ${existsSync(adb) ? 'ready' : 'missing platform-tools'}`);
  console.log(`Emulator: ${existsSync(emulator) ? 'ready' : 'missing emulator package'}`);
  const platformReady = ['android-37', 'android-37.0'].some(name => existsSync(path.join(sdk, 'platforms', name, 'android.jar')));
  const ndkReady = existsSync(path.join(sdk, 'ndk/27.1.12297006/source.properties'));
  console.log(`Compile platform 37: ${platformReady ? 'ready' : 'missing'}`);
  console.log(`NDK 27.1.12297006: ${ndkReady ? 'ready' : 'missing'}`);
  const avds = existsSync(emulator) ? spawnSync(emulator, ['-list-avds'], { env, encoding: 'utf8' }).stdout?.trim() : '';
  console.log(`Virtual devices: ${avds || 'none — create Galaxy_S23 after installing a system image'}`);
  const disk = statfsSync(project); const freeGiB = disk.bavail * disk.bsize / 1024 ** 3;
  console.log(`Free disk: ${freeGiB.toFixed(1)} GiB${freeGiB < 15 ? ' — free at least 15 GiB before SDK/AVD installation and a first native build' : ''}`);
  if (existsSync(adb)) run(adb, ['devices', '-l']);
  process.exit(java && existsSync(adb) && platformReady && ndkReady && avds ? 0 : 1);
}
if (!java || !existsSync(adb)) {
  console.error('Android build tools are missing. Run npm run android:doctor and follow README.md.'); process.exit(1);
}
// Local development uses HTTP to reach the host; production prebuilds default to HTTPS.
env.REFIT_ALLOW_HTTP = 'true';
env.EXPO_PUBLIC_API_BASE_URL ||= 'http://10.0.2.2:8000/api/v1';
// ADB forwarding remains stable when the Mac switches Wi-Fi / hotspot IPs.
env.REACT_NATIVE_PACKAGER_HOSTNAME ||= '127.0.0.1';
if (process.argv[2] === 'emulator') {
  const name = process.argv[3] || 'Galaxy_S23';
  const result = run(emulator, ['-avd', name, '-no-snapshot-load']); process.exit(result.status ?? 1);
}
if (['build', 'launch'].includes(process.argv[2])) {
  try {
    const avds = listAvds();
    const devices = connectedDevices(queryAdb(['devices']));
    const target = process.argv[3] || (avds.includes('Galaxy_S23') ? 'Galaxy_S23' : avds.length === 1 ? avds[0] : devices.length === 1 ? devices[0].serial : null);
    if (!target || process.argv.length > 4) throw new Error('가상 기기 이름 또는 연결된 기기의 serial을 지정해주세요: npm run android:local -- Galaxy_S23 (가상 기기가 없으면 npm run android:setup)');
    const isAvd = avds.includes(target);
    if (!isAvd && !devices.some(device => device.serial === target)) throw new Error(`${target}: 기기를 찾을 수 없습니다. npm run android:doctor로 확인해주세요.`);
    const apk = path.join(project, 'android/app/build/outputs/apk/debug/app-debug.apk');
    if (process.argv[2] === 'build') {
      const prebuild = run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install']);
      if (prebuild.status !== 0) process.exit(prebuild.status ?? 1);
      // Build before booting an emulator. Never keep a stale ADB serial across Gradle.
      const avdHome = process.env.ANDROID_AVD_HOME || path.join(homedir(), '.android/avd');
      const avdIni = isAvd ? readFileSync(path.join(avdHome, `${target}.ini`), 'utf8') : '';
      const avdPath = avdIni.match(/^path=(.+)$/m)?.[1]?.trim() || path.join(avdHome, `${target}.avd`);
      const abi = isAvd ? readFileSync(path.join(avdPath, 'config.ini'), 'utf8').match(/^abi.type=(.+)$/m)?.[1]?.trim()
        : queryAdb(['-s', target, 'shell', 'getprop', 'ro.product.cpu.abi']).trim();
      if (!['arm64-v8a', 'x86_64', 'armeabi-v7a', 'x86'].includes(abi)) throw new Error(`${target}: CPU ABI를 확인할 수 없습니다.`);
      console.log('APK 빌드 중… 완료 후 기기를 연결하고 설치합니다.');
      const build = spawnSync(path.join(project, 'android/gradlew'), [':app:assembleDebug', '--build-cache', '--console=plain', `-PreactNativeArchitectures=${abi}`, '-PreactNativeDevServerPort=8081'], { cwd: path.join(project, 'android'), env, stdio: 'inherit' });
      if (build.status !== 0) process.exit(build.status ?? 1);
    }
    if (!existsSync(apk)) throw new Error('설치할 APK가 없습니다. 먼저 npm run android:local을 실행해주세요.');
    for (let attempt = 0; attempt < 2; attempt++) {
      const serial = await waitForAndroid({ target, isAvd, adb: queryAdb, start: startEmulator });
      const reverse = run(adb, ['-s', serial, 'reverse', 'tcp:8081', 'tcp:8081']);
      if (reverse.status !== 0) throw new Error('개발 서버 포트 연결에 실패했습니다. ADB 연결을 확인해주세요.');
      console.log('완성된 APK 설치 및 실행 중…');
      const result = run('npx', ['expo', 'run:android', '--device', serial, '--binary', apk, '--port', '8081']);
      if (result.status === 0) process.exit(0);
      if (result.signal || !isAvd || attempt > 0 || queryAdb(['-s', serial, 'get-state']).trim() === 'device') process.exit(result.status ?? 1);
      console.log('설치 중 기기 연결이 끊겼습니다. APK를 다시 빌드하지 않고 한 번 재연결합니다.');
    }
  } catch (error) {
    console.error(error.message); process.exit(1);
  }
}
console.error('Usage: node scripts/android.mjs doctor|setup|emulator [AVD name]|build|launch [AVD name or serial]'); process.exit(1);
