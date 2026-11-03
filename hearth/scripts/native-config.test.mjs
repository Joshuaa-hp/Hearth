import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFile(join(root, path), 'utf8');

test('declared runtime baseline uses the matching PDF.js legacy pair', async () => {
  const source = await read('src/import/pdf.ts');
  assert.match(source, /pdfjs-dist\/legacy\/build\/pdf\.mjs/);
  assert.match(source, /pdfjs-dist\/legacy\/build\/pdf\.worker\.min\.mjs\?url/);
  const vite = await read('vite.config.ts');
  assert.ok(vite.includes('chrome110'));
  assert.ok(vite.includes('safari16.4'));
  const project = await read('ios/App/App.xcodeproj/project.pbxproj');
  const versions = [...project.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);/g)].map(
    (match) => match[1],
  );
  assert.ok(versions.length >= 4);
  assert.ok(versions.every((version) => version === '16.4'));
});

test('native runtime is bundled and permits only its local bridge origin', async () => {
  const index = await read('index.html');
  assert.match(index, /connect-src 'self';/);
  assert.doesNotMatch(index, /connect-src[^;]*\b(?:ws|wss):/);
  const config = JSON.parse(await read('capacitor.config.json'));
  assert.equal(config.webDir, 'dist');
  assert.equal(config.server.url, undefined);
  assert.deepEqual(config.server.allowNavigation, []);
  assert.equal(config.server.cleartext, false);
  assert.equal(config.android.allowMixedContent, false);
  assert.equal(config.android.minWebViewVersion, 110);
  assert.equal(config.server.errorPath, 'unsupported.html');
  assert.equal(config.android.webContentsDebuggingEnabled, false);
  assert.equal(config.ios.limitsNavigationsToAppBoundDomains, true);
  assert.equal(config.loggingBehavior, 'none');
  assert.equal(config.plugins.CapacitorHttp.enabled, false);
  assert.equal(config.plugins.Keyboard.resize, 'native');
  assert.equal(config.plugins.Keyboard.resizeOnFullScreen, undefined);
  const keyboardSetup = await read('src/platform/native-keyboard.ts');
  assert.match(keyboardSetup, /await Keyboard\.setAccessoryBarVisible\(\{ isVisible: true \}\)/);
  const info = await read('ios/App/App/Info.plist');
  assert.match(
    info,
    /<key>WKAppBoundDomains<\/key>\s*<array>\s*<string>localhost<\/string>\s*<\/array>/,
  );
});

test('Android excludes automatic data backup and exposes only temporary exports', async () => {
  const manifest = await read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:fullBackupContent="false"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:name="android.permission.INTERNET" tools:node="remove"/);
  assert.doesNotMatch(
    manifest,
    /READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE/,
  );
  const rules = await read('android/app/src/main/res/xml/data_extraction_rules.xml');
  for (const section of ['cloud-backup', 'device-transfer']) {
    const body = new RegExp(`<${section}>([\\s\\S]*?)<\/${section}>`).exec(rules)?.[1];
    assert.ok(body);
    for (const domain of ['root', 'file', 'database', 'sharedpref', 'external'])
      assert.ok(body.includes(`domain="${domain}" path="."`));
  }
  const paths = await read('android/app/src/main/res/xml/file_paths.xml');
  assert.match(paths, /<cache-path name="hearth_exports" path="hearth-exports\/"/);
  assert.doesNotMatch(paths, /external-path|root-path|path="\."/);
});

test('iOS includes the file API privacy reason and verifies backup exclusion before app load', async () => {
  const privacy = await read('ios/App/App/PrivacyInfo.xcprivacy');
  assert.match(privacy, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(privacy, /NSPrivacyAccessedAPICategoryFileTimestamp/);
  assert.match(privacy, /C617\.1/);
  const project = await read('ios/App/App.xcodeproj/project.pbxproj');
  const resources =
    /\/\* Begin PBXResourcesBuildPhase section \*\/([\s\S]*?)\/\* End PBXResourcesBuildPhase section \*\//.exec(
      project,
    )?.[1];
  assert.ok(resources?.includes('PrivacyInfo.xcprivacy in Resources'));
  const delegate = await read('ios/App/App/AppDelegate.swift');
  assert.match(delegate, /values\.isExcludedFromBackup = true/);
  assert.match(delegate, /confirmed\.isExcludedFromBackup != true/);
  const scene = await read('ios/App/App/SceneDelegate.swift');
  assert.match(scene, /localStorageFailure == true/);
});
