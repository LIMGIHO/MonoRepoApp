import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceAccountPath = path.resolve(__dirname, '../../../keystores/healthdog-e88ec-984b424aa7fd.json');
const documentId = 'stronglifts_5x5';
const programId = 'program_stronglifts_5x5';
const now = Date.now();
const createdAt = new Date(now).toISOString();

const exercise = ({ id, presetId, name, sets, reps, restSeconds, imageKey, notes }) => ({
  id,
  presetId,
  name,
  sets,
  reps,
  setTargets: Array.from({ length: sets }, () => reps),
  setWeights: Array.from({ length: sets }, () => 0),
  weightKg: 0,
  restSeconds,
  imageKey,
  notes,
  offlineNotes: null,
  referenceResources: [],
  autoIncrementKg: presetId === 'deadlift' ? 5 : 2.5,
  autoIncrementSeconds: 0,
  metricType: 'weight',
});

const payload = {
  type: 'workout',
  title: 'StrongLifts 5×5 근력 2일',
  content:
    'A/B 두 분할을 번갈아 주 3회 수행하는 기본 근력 프로그램입니다. 시작 전 SBD 중 하나의 1RM을 입력해 운동별 시작 중량을 자동으로 채우고 필요하면 직접 수정하세요. 스쿼트는 매회 5×5, 데드리프트는 1×5입니다. 성공하면 상체·스쿼트는 2.5kg, 데드리프트는 5kg 증량하며 같은 중량에서 세 번 실패하면 10% 디로드합니다.',
  author: { id: 'healthdog-admin', name: 'Health Dog' },
  createdAt,
  likes: 0,
  commentCount: 0,
  downloads: 0,
  difficulty: 'beginner',
  programId,
  programName: 'StrongLifts 5x5',
  program: {
    id: programId,
    name: 'StrongLifts 5x5',
    splitCount: 2,
    origin: 'community',
    createdAt: now,
    updatedAt: now,
    settings: {
      autoProgressionEnabled: true,
      equipment: { barbellWeight: 20, availablePlates: [20, 10, 5, 2.5, 1.25], minPlateWeight: 0.5 },
      feedback: { voiceCues: true, haptics: true, hapticIntensity: 'medium' },
      oneHand: { enabled: true, primaryHand: 'right' },
      rest: { autoStart: true, defaultSeconds: 90, backgroundNotifications: true, extensionSeconds: [30, 60, 120] },
    },
    protocol: {
      kind: 'stronglifts-5x5',
      configuredAt: now,
      startingWeightsKg: { squat: 0, 'bench-press': 0, 'barbell-row': 0, 'overhead-press': 0, deadlift: 0 },
    },
    days: [
      {
        id: 'stronglifts-workout-a',
        order: 0,
        title: 'Workout A',
        exercises: [
          exercise({ id: 'stronglifts-a-squat', presetId: 'squat', name: '바벨 스쿼트', sets: 5, reps: 5, restSeconds: 180, imageKey: 'squat', notes: '매 세션 수행합니다. 성공 시 다음 해당 운동에서 2.5kg 올립니다.' }),
          exercise({ id: 'stronglifts-a-bench', presetId: 'bench-press', name: '벤치 프레스', sets: 5, reps: 5, restSeconds: 180, imageKey: 'bench-press', notes: '견갑을 고정하고 실패 직전에는 멈춥니다.' }),
          exercise({ id: 'stronglifts-a-row', presetId: 'barbell-row', name: '바벨 로우', sets: 5, reps: 5, restSeconds: 180, imageKey: 'barbell-row', notes: '허리 중립을 유지하며 바를 몸통 쪽으로 당깁니다.' }),
        ],
      },
      {
        id: 'stronglifts-workout-b',
        order: 1,
        title: 'Workout B',
        exercises: [
          exercise({ id: 'stronglifts-b-squat', presetId: 'squat', name: '바벨 스쿼트', sets: 5, reps: 5, restSeconds: 180, imageKey: 'squat', notes: '매 세션 수행합니다. 성공 시 다음 해당 운동에서 2.5kg 올립니다.' }),
          exercise({ id: 'stronglifts-b-press', presetId: 'overhead-press', name: '오버헤드 프레스', sets: 5, reps: 5, restSeconds: 180, imageKey: 'overhead-press', notes: '복압과 둔근 긴장으로 몸통을 고정합니다.' }),
          exercise({ id: 'stronglifts-b-deadlift', presetId: 'deadlift', name: '데드리프트', sets: 1, reps: 5, restSeconds: 180, imageKey: 'deadlift', notes: '1세트 5회만 수행합니다. 성공 시 다음 해당 운동에서 5kg 올립니다.' }),
        ],
      },
    ],
  },
};

const base64Url = (value) =>
  Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

const getAccessToken = async (serviceAccount) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: serviceAccount.token_uri,
    exp: nowSeconds + 3600,
    iat: nowSeconds,
  }));
  const unsignedToken = `${header}.${claimSet}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsignedToken);
  signer.end();
  const assertion = `${unsignedToken}.${base64Url(signer.sign(serviceAccount.private_key))}`;
  const response = await fetch(serviceAccount.token_uri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!response.ok) throw new Error(`액세스 토큰 발급 실패: ${response.status}`);
  const body = await response.json();
  if (!body.access_token) throw new Error('액세스 토큰이 없습니다.');
  return body.access_token;
};

const toFirestoreValue = (value) => {
  if (value === null || value === undefined) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === 'string') return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value) ? { timestampValue: value } : { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, toFirestoreValue(nested)])) } };
};

const main = async () => {
  const serviceAccount = JSON.parse(await readFile(serviceAccountPath, 'utf8'));
  const accessToken = await getAccessToken(serviceAccount);
  const url = `https://firestore.googleapis.com/v1/projects/${serviceAccount.project_id}/databases/(default)/documents/posts_workout/${documentId}`;
  const document = { fields: Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, toFirestoreValue(value)])) };
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(document),
  });
  if (!response.ok) throw new Error(`Firestore 업로드 실패: ${response.status} ${await response.text()}`);

  const verification = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!verification.ok) throw new Error(`업로드 확인 실패: ${verification.status}`);
  const saved = await verification.json();
  if (saved.fields?.title?.stringValue !== payload.title || saved.fields?.program?.mapValue?.fields?.protocol?.mapValue?.fields?.kind?.stringValue !== 'stronglifts-5x5') {
    throw new Error('업로드된 StrongLifts 5×5 프로그램 형식을 확인하지 못했습니다.');
  }
  console.log(`게시 완료: ${saved.name}`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
