import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createLocalCoachManifest } from './create_local_coach_manifest.mjs';

test('모델 파일의 해시와 서명된 매니페스트를 생성한다', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'healthdog-local-coach-'));
  const modelPath = path.join(directory, 'model.litertlm');
  const privateKeyPath = path.join(directory, 'signing-key.pem');
  await writeFile(modelPath, 'local-coach-model-fixture');

  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  await writeFile(privateKeyPath, keys.privateKey.export({ type: 'pkcs8', format: 'pem' }));

  const manifest = await createLocalCoachManifest({
    modelPath,
    privateKeyPath,
    modelId: 'gemma-3n-e2b',
    version: '2026-07-26',
    downloadUrl: 'https://example.test/model.litertlm',
    noticeUrl: 'https://ai.google.dev/gemma/terms',
  });

  assert.equal(manifest.modelId, 'gemma-3n-e2b');
  assert.equal(manifest.bytesTotal, Buffer.byteLength('local-coach-model-fixture'));
  assert.match(manifest.sha256, /^[a-f0-9]{64}$/);

  const publicKey = createPublicKey(await readFile(privateKeyPath));
  const payload = [manifest.modelId, manifest.version, manifest.downloadUrl, String(manifest.bytesTotal), manifest.sha256, manifest.noticeUrl].join('|');
  assert.equal(verify('SHA256', Buffer.from(payload), publicKey, Buffer.from(manifest.signature, 'base64')), true);
});
