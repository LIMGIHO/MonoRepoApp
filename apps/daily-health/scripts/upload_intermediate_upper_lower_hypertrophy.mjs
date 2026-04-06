import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serviceAccountPath = path.resolve(__dirname, '../../../keystores/healthdog-e88ec-984b424aa7fd.json');
const docId = 'intermediate_upper_lower_hypertrophy_4day';

const now = Date.now();
const isoNow = new Date(now).toISOString();
const title = '중급자 4일 상하체 근비대 루틴';
const programId = `program_ul4hypertrophy_${now.toString(36)}`;

const createId = (prefix, suffix) => `${prefix}_${suffix}_${now.toString(36).slice(-6)}`;

const buildExercise = ({
    suffix,
    presetId,
    customId,
    name,
    sets,
    reps,
    setTargets,
    restSeconds,
    initialWeightKg = 0,
    notes = null,
    offlineNotes = null,
    autoIncrementKg = 0,
    autoIncrementSeconds = 0,
    metricType = 'weight',
    imageKey,
}) => {
    const resolvedSetWeights =
        metricType === 'weight'
            ? Array.from({ length: sets }, () => initialWeightKg)
            : Array.from({ length: sets }, () => 0);
    const resolvedWeightKg = metricType === 'weight' ? resolvedSetWeights[0] ?? initialWeightKg : 0;

    return {
        id: createId('exercise', suffix),
        ...(presetId ? { presetId } : {}),
        ...(customId ? { customId } : {}),
        name,
        sets,
        reps,
        setTargets,
        setWeights: resolvedSetWeights,
        restSeconds,
        weightKg: resolvedWeightKg,
        notes,
        offlineNotes,
        referenceResources: [],
        autoIncrementKg,
        autoIncrementSeconds,
        metricType,
        imageKey,
    };
};

const payload = {
    author: {
        id: 'healthdog-admin',
        name: 'Health Dog',
    },
    commentCount: 0,
    content:
        '벤치 80 / 스쿼트 120 / 데드 130 기준으로 맞춘 중급자 4일 근비대 루틴입니다. 1RM이 비슷한 분들이 바로 참고해서 쓰기 좋게 시작 중량도 함께 세팅했습니다.',
    createdAt: isoNow,
    difficulty: 'intermediate',
    downloads: 0,
    likes: 0,
    programId,
    programName: title,
    title,
    type: 'workout',
    program: {
        createdAt: now,
        id: programId,
        name: title,
        splitCount: 4,
        updatedAt: now,
        settings: {
            autoProgressionEnabled: true,
            equipment: {
                availablePlates: [20, 10, 5, 2.5, 1.25],
                barbellWeight: 20,
                minPlateWeight: 0.5,
            },
            feedback: {
                hapticIntensity: 'medium',
                haptics: true,
                voiceCues: true,
            },
            oneHand: {
                enabled: true,
                primaryHand: 'right',
            },
            rest: {
                autoStart: true,
                backgroundNotifications: true,
                defaultSeconds: 90,
                extensionSeconds: [30, 60, 120],
            },
        },
        days: [
            {
                id: createId('day', 'upper_a'),
                order: 0,
                title: '상체 A',
                exercises: [
                    buildExercise({
                        suffix: 'bench',
                        presetId: 'bench-press',
                        name: '벤치 프레스',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 150,
                        initialWeightKg: 55,
                        autoIncrementKg: 2.5,
                        notes: '가슴 메인. 모든 세트가 목표 반복 상단에 도달하면 2.5kg 증량.',
                        imageKey: 'bench-press',
                    }),
                    buildExercise({
                        suffix: 'row',
                        presetId: 'barbell-row',
                        name: '바벨 로우',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 150,
                        initialWeightKg: 60,
                        autoIncrementKg: 2.5,
                        notes: '상체 균형을 위해 벤치와 비슷한 비중으로 진행.',
                        imageKey: 'barbell-row',
                    }),
                    buildExercise({
                        suffix: 'incline',
                        presetId: 'incline-bench',
                        name: '인클라인 벤치 프레스',
                        sets: 3,
                        reps: 8,
                        setTargets: [8, 10, 10],
                        restSeconds: 120,
                        initialWeightKg: 45,
                        autoIncrementKg: 2.5,
                        imageKey: 'push',
                    }),
                    buildExercise({
                        suffix: 'pullup_a',
                        presetId: 'pull-up',
                        name: '풀업',
                        sets: 3,
                        reps: 6,
                        setTargets: [6, 8, 10],
                        restSeconds: 120,
                        autoIncrementKg: 1,
                        metricType: 'reps',
                        notes: '상단 반복수를 채우면 중량 추가 또는 반복수 증가.',
                        imageKey: 'pull-up',
                    }),
                    buildExercise({
                        suffix: 'cgbp_a',
                        customId: createId('custom', 'cgbp_a'),
                        name: '클로즈그립 벤치프레스',
                        sets: 2,
                        reps: 8,
                        setTargets: [8, 10],
                        restSeconds: 90,
                        initialWeightKg: 45,
                        autoIncrementKg: 2.5,
                        offlineNotes: '',
                        imageKey: 'close-grip-bench-press',
                    }),
                ],
            },
            {
                id: createId('day', 'lower_a'),
                order: 1,
                title: '하체 A',
                exercises: [
                    buildExercise({
                        suffix: 'squat',
                        presetId: 'squat',
                        name: '바벨 스쿼트',
                        sets: 4,
                        reps: 5,
                        setTargets: [5, 6, 8, 8],
                        restSeconds: 180,
                        initialWeightKg: 85,
                        autoIncrementKg: 2.5,
                        notes: '하체 메인. 깊이와 자세가 무너지지 않는 범위에서 진행.',
                        imageKey: 'squat',
                    }),
                    buildExercise({
                        suffix: 'rdl',
                        presetId: 'romanian-deadlift',
                        name: '루마니안 데드리프트',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 150,
                        initialWeightKg: 80,
                        autoIncrementKg: 2.5,
                        imageKey: 'legs',
                    }),
                    buildExercise({
                        suffix: 'front_squat_a',
                        presetId: 'front-squat',
                        name: '프론트 스쿼트',
                        sets: 3,
                        reps: 8,
                        setTargets: [8, 8, 10],
                        restSeconds: 120,
                        initialWeightKg: 60,
                        autoIncrementKg: 2.5,
                        imageKey: 'legs',
                    }),
                    buildExercise({
                        suffix: 'hlr',
                        customId: createId('custom', 'hlr'),
                        name: '행잉 레그레이즈',
                        sets: 3,
                        reps: 10,
                        setTargets: [10, 12, 15],
                        restSeconds: 60,
                        autoIncrementKg: 1,
                        metricType: 'reps',
                        offlineNotes: '',
                        imageKey: 'hanging-leg-raise',
                    }),
                ],
            },
            {
                id: createId('day', 'upper_b'),
                order: 2,
                title: '상체 B',
                exercises: [
                    buildExercise({
                        suffix: 'ohp',
                        presetId: 'overhead-press',
                        name: '오버헤드 프레스',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 150,
                        initialWeightKg: 35,
                        autoIncrementKg: 2.5,
                        imageKey: 'overhead-press',
                    }),
                    buildExercise({
                        suffix: 'pullup_b',
                        presetId: 'pull-up',
                        name: '풀업',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 120,
                        autoIncrementKg: 1,
                        metricType: 'reps',
                        imageKey: 'pull-up',
                    }),
                    buildExercise({
                        suffix: 'cgbp_b',
                        customId: createId('custom', 'cgbp_b'),
                        name: '클로즈그립 벤치프레스',
                        sets: 3,
                        reps: 8,
                        setTargets: [8, 8, 10],
                        restSeconds: 120,
                        initialWeightKg: 45,
                        autoIncrementKg: 2.5,
                        offlineNotes: '',
                        imageKey: 'close-grip-bench-press',
                    }),
                    buildExercise({
                        suffix: 'pendlay',
                        presetId: 'barbell-row',
                        name: '펜들레이 로우',
                        sets: 3,
                        reps: 8,
                        setTargets: [8, 8, 10],
                        restSeconds: 120,
                        initialWeightKg: 55,
                        autoIncrementKg: 2.5,
                        imageKey: 'barbell-row',
                    }),
                    buildExercise({
                        suffix: 'curl',
                        presetId: 'bicep-curl',
                        name: '바벨 컬',
                        sets: 2,
                        reps: 10,
                        setTargets: [10, 12],
                        restSeconds: 60,
                        initialWeightKg: 25,
                        autoIncrementKg: 1,
                        imageKey: 'barbell-curl',
                    }),
                ],
            },
            {
                id: createId('day', 'lower_b'),
                order: 3,
                title: '하체 B',
                exercises: [
                    buildExercise({
                        suffix: 'deadlift',
                        presetId: 'deadlift',
                        name: '데드리프트',
                        sets: 3,
                        reps: 4,
                        setTargets: [4, 5, 6],
                        restSeconds: 180,
                        initialWeightKg: 100,
                        autoIncrementKg: 2.5,
                        notes: '상단 반복수를 채우면 2.5kg 증량.',
                        imageKey: 'deadlift',
                    }),
                    buildExercise({
                        suffix: 'front_squat_b',
                        presetId: 'front-squat',
                        name: '프론트 스쿼트',
                        sets: 4,
                        reps: 6,
                        setTargets: [6, 6, 8, 8],
                        restSeconds: 150,
                        initialWeightKg: 70,
                        autoIncrementKg: 2.5,
                        imageKey: 'legs',
                    }),
                    buildExercise({
                        suffix: 'hip_thrust',
                        presetId: 'hip-thrust',
                        name: '힙 쓰러스트',
                        sets: 3,
                        reps: 8,
                        setTargets: [8, 8, 10],
                        restSeconds: 120,
                        initialWeightKg: 100,
                        autoIncrementKg: 2.5,
                        imageKey: 'legs',
                    }),
                    buildExercise({
                        suffix: 'plank',
                        presetId: 'plank',
                        name: '플랭크',
                        sets: 3,
                        reps: 45,
                        setTargets: [45, 50, 60],
                        restSeconds: 45,
                        autoIncrementSeconds: 5,
                        metricType: 'time',
                        imageKey: 'plank',
                    }),
                ],
            },
        ],
    },
};

const base64Url = (input) =>
    Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

const signJwt = (serviceAccount) => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
        iss: serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: serviceAccount.token_uri,
        exp: nowSeconds + 3600,
        iat: nowSeconds,
    };
    const encodedHeader = base64Url(JSON.stringify(header));
    const encodedClaimSet = base64Url(JSON.stringify(claimSet));
    const unsignedToken = `${encodedHeader}.${encodedClaimSet}`;
    const signer = createSign('RSA-SHA256');
    signer.update(unsignedToken);
    signer.end();
    const signature = signer.sign(serviceAccount.private_key);
    return `${unsignedToken}.${base64Url(signature)}`;
};

const getAccessToken = async (serviceAccount) => {
    const assertion = signJwt(serviceAccount);
    const response = await fetch(serviceAccount.token_uri, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        }),
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Failed to fetch access token: ${response.status} ${text}`);
    }

    const json = await response.json();
    if (!json.access_token) {
        throw new Error('Access token missing in OAuth response.');
    }

    return json.access_token;
};

const toFirestoreValue = (value) => {
    if (value === null || value === undefined) {
        return { nullValue: null };
    }

    if (Array.isArray(value)) {
        return {
            arrayValue: {
                values: value.map((item) => toFirestoreValue(item)),
            },
        };
    }

    if (typeof value === 'string') {
        const isIsoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value);
        return isIsoTimestamp ? { timestampValue: value } : { stringValue: value };
    }

    if (typeof value === 'boolean') {
        return { booleanValue: value };
    }

    if (typeof value === 'number') {
        if (Number.isInteger(value)) {
            return { integerValue: String(value) };
        }
        return { doubleValue: value };
    }

    if (typeof value === 'object') {
        return {
            mapValue: {
                fields: Object.fromEntries(
                    Object.entries(value).map(([key, nestedValue]) => [key, toFirestoreValue(nestedValue)])
                ),
            },
        };
    }

    throw new Error(`Unsupported Firestore value type: ${typeof value}`);
};

const toFirestoreDocument = (data) => ({
    fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)])),
});

async function uploadWorkoutPost() {
    const raw = await readFile(serviceAccountPath, 'utf8');
    const serviceAccount = JSON.parse(raw);
    const accessToken = await getAccessToken(serviceAccount);
    const document = toFirestoreDocument(payload);
    const documentUrl =
        `https://firestore.googleapis.com/v1/projects/${serviceAccount.project_id}` +
        `/databases/(default)/documents/posts_workout/${docId}`;

    const response = await fetch(documentUrl, {
        method: 'PATCH',
        headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
        },
        body: JSON.stringify(document),
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Failed to write Firestore document: ${response.status} ${text}`);
    }

    const json = await response.json();
    console.log(`Upserted workout post: ${json.name}`);
}

uploadWorkoutPost().catch((error) => {
    console.error('Failed to upload workout post:', error);
    process.exitCode = 1;
});
