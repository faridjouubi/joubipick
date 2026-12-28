import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('v65: .gitignore bloquea llaves de firma Android y carpeta secrets/', () => {
  const gitignore = fs.readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  for (const rule of ['*.jks', '*.keystore', '*.p12', 'secrets/']) {
    assert.ok(gitignore.includes(rule), `Falta regla ${rule} en .gitignore`);
  }
});

test('v65: build.gradle configura signingConfigs release PKCS12 mediante variables de entorno', () => {
  const gradle = fs.readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
  for (const token of [
    'signingConfigs',
    'PKCS12',
    'ANDROID_KEYSTORE_PATH',
    'ANDROID_KEYSTORE_PASS',
    'ANDROID_KEY_ALIAS',
    'ANDROID_KEY_PASS',
    'signingConfig signingConfigs.release'
  ]) {
    assert.ok(gradle.includes(token), `Falta ${token} en android/app/build.gradle`);
  }
});

test('v65: workflow android-apk.yml firma assembleRelease con secreto, limpia el archivo temporal y conserva fallback debug', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/android-apk.yml', import.meta.url), 'utf8');
  assert.ok(wf.includes('ANDROID_KEYSTORE_BASE64'));
  assert.ok(wf.includes('assembleRelease'));
  assert.ok(wf.includes('assembleDebug'));
  assert.ok(wf.includes('rm -f "$ANDROID_KEYSTORE_PATH"'));
  assert.equal(/if:\s*.*secrets\./.test(wf), false, 'No usar secrets.* dentro de expresiones if:');
});
