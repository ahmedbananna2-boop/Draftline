#!/usr/bin/env node
// Builds the Capacitor Android debug APK and copies it to release/draftline-debug.apk.
// Run `pnpm build && npx cap sync android` first (or use `pnpm android:apk`).
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID_DIR = join(ROOT, 'android');
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.HOME || '', 'android-sdk');
const AAPT2_OVERRIDE = process.env.AAPT2_OVERRIDE || join(SDK, 'tools', 'aapt2');

function fail(message) {
  console.error(`\nBuild cannot continue: ${message}`);
  process.exit(1);
}

if (!existsSync(join(ANDROID_DIR, 'settings.gradle'))) {
  fail('android/ project is missing. Run `pnpm build && pnpm exec cap sync android` first.');
}
if (!existsSync(SDK)) {
  fail(`Android SDK not found at ${SDK}. Set ANDROID_HOME/ANDROID_SDK_ROOT.`);
}
const platforms = existsSync(join(SDK, 'platforms')) ? readdirSync(join(SDK, 'platforms')) : [];
const compileSdk = '37';
if (!platforms.some((name) => name.startsWith(`android-${compileSdk}`))) {
  fail(`Android platform ${compileSdk} is missing from ${SDK}/platforms.`);
}
const buildTools = existsSync(join(SDK, 'build-tools')) ? readdirSync(join(SDK, 'build-tools')) : [];
if (buildTools.length === 0) {
  fail(`Android build-tools are missing from ${SDK}/build-tools.`);
}

const env = { ...process.env, ANDROID_HOME: SDK, ANDROID_SDK_ROOT: SDK };
if (!env.JAVA_HOME && existsSync(join(process.env.PREFIX || '/usr', 'lib/jvm/java-21-openjdk'))) {
  env.JAVA_HOME = join(process.env.PREFIX || '/usr', 'lib/jvm/java-21-openjdk');
}

function has(command) {
  return spawnSync(command, ['--version'], { stdio: 'ignore', env }).status === 0;
}

const gradle = has('gradle') ? 'gradle' : join(ANDROID_DIR, 'gradlew');
const args = ['--no-daemon', 'clean', 'assembleDebug', '--console=plain'];
if (existsSync(AAPT2_OVERRIDE)) {
  args.push(`-Pandroid.aapt2FromMavenOverride=${AAPT2_OVERRIDE}`);
}

console.log(`Using Android SDK: ${SDK}`);
console.log(`Using Gradle: ${gradle}`);
if (existsSync(AAPT2_OVERRIDE)) console.log(`Using native aapt2: ${AAPT2_OVERRIDE}`);

const build = spawnSync(gradle, args, { cwd: ANDROID_DIR, env, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const apkDir = join(ANDROID_DIR, 'app/build/outputs/apk/debug');
const apkName = readdirSync(apkDir).find((name) => name.endsWith('.apk'));
if (!apkName) fail(`No APK found in ${apkDir}`);

const sourceApk = join(apkDir, apkName);
const releaseDir = join(ROOT, 'release');
const targetApk = join(releaseDir, 'draftline-debug.apk');
mkdirSync(releaseDir, { recursive: true });
copyFileSync(sourceApk, targetApk);

const digest = createHash('sha256').update(readFileSync(targetApk)).digest('hex');
writeFileSync(join(releaseDir, 'draftline-debug.apk.sha256'), `${digest}  draftline-debug.apk\n`);
const size = (statSync(targetApk).size / (1024 * 1024)).toFixed(1);
console.log(`\nAPK ready: ${targetApk} (${size} MB)`);
console.log(`SHA-256: ${digest}`);
