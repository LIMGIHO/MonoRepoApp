import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceAccountPath = path.resolve(__dirname, '../../../keystores/healthdog-e88ec-984b424aa7fd.json');
const documentId = 'five_three_one_fsl_4day';
const programId = 'program_five_three_one_fsl_4day';
const now = Date.now();
const createdAt = new Date(now).toISOString();

const exercise = ({ id, presetId, name, sets, reps, restSeconds, metricType = 'weight', imageKey, notes = null }) => ({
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
  autoIncrementKg: 0,
  autoIncrementSeconds: 0,
  metricType,
});

const mainLift = ({ id, presetId, name, imageKey }) =>
  exercise({
    id,
    presetId,
    name,
    sets: 3,
    reps: 5,
    restSeconds: 180,
    imageKey,
    notes: '운동을 시작하면 입력한 TM과 현재 주차를 기준으로 메인 세트와 첫 세트 보충 5×5가 자동 계산됩니다.',
  });

const payload = {
  type: 'workout',
  title: 'Strength Cycle 4주 · 첫 세트 보충 5×5',
  content:
    '장기적인 근력 향상을 위한 4주 파동 근력 프로그램입니다. 프로그램을 받은 뒤 스쿼트·벤치프레스·데드리프트·오버헤드프레스 TM을 설정하세요. 1~3주차는 메인 세트 뒤 첫 세트 중량으로 5회 × 5세트 보충을 진행하고, 4주차는 회복 주로 보충 세트를 생략합니다. 마지막 + 세트는 실패 전 1~2회 여유를 남기세요.',
  author: { id: 'healthdog-admin', name: 'Health Dog' },
  createdAt,
  likes: 0,
  commentCount: 0,
  downloads: 0,
  difficulty: 'intermediate',
  programId,
  programName: 'Strength Cycle 4주 · 첫 세트 보충 5×5',
  program: {
    id: programId,
    name: 'Strength Cycle 4주 · 첫 세트 보충 5×5',
    splitCount: 4,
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
      kind: 'five-three-one',
      configuredAt: now,
      trainingMaxKg: { squat: 0, 'bench-press': 0, deadlift: 0, 'overhead-press': 0 },
    },
    days: [
      {
        id: 'five-three-one-press',
        order: 0,
        title: '오버헤드 프레스',
        exercises: [
          mainLift({ id: 'five-three-one-press-main', presetId: 'overhead-press', name: '오버헤드 프레스', imageKey: 'overhead-press' }),
          exercise({ id: 'five-three-one-press-pullup', presetId: 'pull-up', name: '풀업', sets: 3, reps: 8, restSeconds: 90, metricType: 'reps', imageKey: 'pull-up' }),
          exercise({ id: 'five-three-one-press-lateral', presetId: 'shoulder-lateral-raise', name: '레터럴 레이즈', sets: 3, reps: 15, restSeconds: 60, imageKey: 'shoulder-lateral-raise' }),
        ],
      },
      {
        id: 'five-three-one-deadlift',
        order: 1,
        title: '데드리프트',
        exercises: [
          mainLift({ id: 'five-three-one-deadlift-main', presetId: 'deadlift', name: '데드리프트', imageKey: 'deadlift' }),
          exercise({ id: 'five-three-one-deadlift-front-squat', presetId: 'front-squat', name: '프론트 스쿼트', sets: 3, reps: 8, restSeconds: 120, imageKey: 'front-squat' }),
          exercise({ id: 'five-three-one-deadlift-leg-raise', presetId: 'leg-raise', name: '레그 레이즈', sets: 3, reps: 12, restSeconds: 60, metricType: 'reps', imageKey: 'leg-raise' }),
        ],
      },
      {
        id: 'five-three-one-bench',
        order: 2,
        title: '벤치 프레스',
        exercises: [
          mainLift({ id: 'five-three-one-bench-main', presetId: 'bench-press', name: '벤치 프레스', imageKey: 'bench-press' }),
          exercise({ id: 'five-three-one-bench-dumbbell', presetId: 'dumbbell-bench', name: '덤벨 벤치프레스', sets: 3, reps: 10, restSeconds: 90, imageKey: 'dumbbell-bench' }),
          exercise({ id: 'five-three-one-bench-row', presetId: 'barbell-row', name: '바벨 로우', sets: 3, reps: 10, restSeconds: 90, imageKey: 'barbell-row' }),
        ],
      },
      {
        id: 'five-three-one-squat',
        order: 3,
        title: '스쿼트',
        exercises: [
          mainLift({ id: 'five-three-one-squat-main', presetId: 'squat', name: '바벨 스쿼트', imageKey: 'squat' }),
          exercise({ id: 'five-three-one-squat-rdl', presetId: 'romanian-deadlift', name: '루마니안 데드리프트', sets: 3, reps: 8, restSeconds: 120, imageKey: 'romanian-deadlift' }),
          exercise({ id: 'five-three-one-squat-plank', presetId: 'plank', name: '플랭크', sets: 3, reps: 45, restSeconds: 60, metricType: 'time', imageKey: 'plank' }),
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
  const claimSet = base64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: serviceAccount.token_uri,
      exp: nowSeconds + 3600,
      iat: nowSeconds,
    })
  );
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
  if (typeof value === 'string') {
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value) ? { timestampValue: value } : { stringValue: value };
  }
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, toFirestoreValue(nested)])) } };
};

const document = { fields: Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, toFirestoreValue(value)])) };

const main = async () => {
  const serviceAccount = JSON.parse(await readFile(serviceAccountPath, 'utf8'));
  const accessToken = await getAccessToken(serviceAccount);
  const url = `https://firestore.googleapis.com/v1/projects/${serviceAccount.project_id}/databases/(default)/documents/posts_workout/${documentId}`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(document),
  });
  if (!response.ok) throw new Error(`Firestore 업로드 실패: ${response.status} ${await response.text()}`);

  const verification = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!verification.ok) throw new Error(`업로드 확인 실패: ${verification.status}`);
  const saved = await verification.json();
  if (saved.fields?.title?.stringValue !== payload.title || saved.fields?.program?.mapValue?.fields?.protocol?.mapValue?.fields?.kind?.stringValue !== 'five-three-one') {
    throw new Error('업로드된 Strength Cycle 프로그램 형식을 확인하지 못했습니다.');
  }
  console.log(`게시 완료: ${saved.name}`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
