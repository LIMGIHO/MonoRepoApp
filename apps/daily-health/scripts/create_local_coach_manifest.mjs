import { createHash, createSign } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const required = (value, name) => {
  if (!value) throw new Error(`${name} 값이 필요합니다.`);
  return value;
};

const signedPayload = (manifest) => [
  manifest.modelId,
  manifest.version,
  manifest.downloadUrl,
  String(manifest.bytesTotal),
  manifest.sha256,
  manifest.noticeUrl,
].join('|');

export const createLocalCoachManifest = async ({
  modelPath,
  privateKeyPath,
  modelId,
  version,
  downloadUrl,
  noticeUrl,
}) => {
  const model = await readFile(required(modelPath, 'modelPath'));
  const privateKey = await readFile(required(privateKeyPath, 'privateKeyPath'));
  const unsignedManifest = {
    modelId: required(modelId, 'modelId'),
    version: required(version, 'version'),
    downloadUrl: required(downloadUrl, 'downloadUrl'),
    bytesTotal: model.byteLength,
    sha256: createHash('sha256').update(model).digest('hex'),
    noticeUrl: required(noticeUrl, 'noticeUrl'),
  };
  const signer = createSign('SHA256');
  signer.update(signedPayload(unsignedManifest));
  signer.end();
  return {
    ...unsignedManifest,
    signature: signer.sign(privateKey).toString('base64'),
  };
};

const parseArguments = (argumentsList) => Object.fromEntries(argumentsList.map((argument) => {
  const [name, value] = argument.replace(/^--/, '').split('=', 2);
  return [name, value];
}));

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const args = parseArguments(process.argv.slice(2));
  const manifest = await createLocalCoachManifest({
    modelPath: args.model,
    privateKeyPath: args['private-key'],
    modelId: args['model-id'],
    version: args.version,
    downloadUrl: args['download-url'],
    noticeUrl: args['notice-url'],
  });
  const outputPath = required(args.output, '--output');
  await writeFile(path.resolve(outputPath), `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(`Created signed local coach manifest: ${path.resolve(outputPath)}\n`);
}
