import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, Timestamp } from 'firebase/firestore';

const firebaseConfig = {
    apiKey: 'AIzaSyACSGlaBZ_EraVO_56Sr1_2Z8qg0PU3_QI',
    authDomain: 'healthdog-e88ec.firebaseapp.com',
    projectId: 'healthdog-e88ec',
    storageBucket: 'healthdog-e88ec.firebasestorage.app',
    messagingSenderId: '417490476268',
    appId: '1:417490476268:android:9dad18220daf4f895959c9',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const data = {
    author: {
        id: "guest-1764850947830",
        name: "게스트 사용자",
    },
    commentCount: 0,
    content: "3분할 근지구력",
    createdAt: Timestamp.fromDate(new Date("2025-12-04T21:32:04+09:00")),
    difficulty: "beginner",
    downloads: 0,
    likes: 0,
    programId: "program_l3zs3dvy26-1764765089527",
    programName: "3분할 근지구력",
    title: "3분할 근지구력",
    type: "workout",
    program: {
        createdAt: 1764848043651,
        id: "program_l3zs3dvy26-1764765089527",
        name: "3분할 근지구력 (복제 12/3/2025)",
        splitCount: 3,
        updatedAt: 1764851154880,
        settings: {
            autoProgressionEnabled: true,
            equipment: {
                availablePlates: [20, 10, 5, 2.5, 1.25],
                barbellWeight: 20,
                minPlateWeight: 0.5
            },
            feedback: {
                hapticIntensity: "medium",
                haptics: true,
                voiceCues: true
            },
            oneHand: {
                enabled: true,
                primaryHand: "right"
            },
            rest: {
                autoStart: true,
                backgroundNotifications: true,
                defaultSeconds: 90,
                extensionSeconds: [30, 60, 120]
            }
        },
        days: [
            {
                id: "day_3qvil5d9lz",
                order: 0,
                title: "상체(앞)",
                exercises: [
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_rj83mvecty",
                        imageKey: "bench-press",
                        metricType: "reps",
                        name: "벤치 프레스",
                        notes: "대흉근과 삼두, 어깨 전면을 중심으로 하는 상체 복합 운동",
                        offlineNotes: null,
                        presetId: "bench-press",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12, 12, 12, 12],
                        sets: 5,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_w1n3w1i8xe",
                        imageKey: "overhead-press",
                        metricType: "reps",
                        name: "오버헤드 프레스",
                        notes: null,
                        offlineNotes: null,
                        presetId: "overhead-press",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12],
                        sets: 2,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_xdl1eyjuo6",
                        id: "exercise_kyur8ojuo6",
                        imageKey: "dips",
                        metricType: "reps",
                        name: "딥스",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 5,
                        restSeconds: 120,
                        setTargets: [5, 5, 5],
                        sets: 3,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 2.5,
                        autoIncrementSeconds: 0,
                        customId: "custom_7ytcczlb9o",
                        id: "exercise_dc0k4blb9o",
                        imageKey: "close-grip-bench-press",
                        metricType: "weight",
                        name: "클로즈그립벤치",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 5,
                        restSeconds: 120,
                        setTargets: [5, 5, 5],
                        sets: 3,
                        weightKg: 40
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_95e0v7mqdf",
                        id: "exercise_yzxkq7mqdf",
                        imageKey: "cable-pushdown",
                        metricType: "reps",
                        name: "케이블푸쉬다운",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12, 12],
                        sets: 3,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_ju0vv4niie",
                        id: "exercise_hnufgcniie",
                        imageKey: "side-lateral-raise",
                        metricType: "reps",
                        name: "사레레",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 10,
                        restSeconds: 120,
                        setTargets: [12],
                        sets: 1,
                        weightKg: 0
                    }
                ]
            },
            {
                id: "day_9bpxfldyv4",
                order: 1,
                title: "상체(뒤)",
                exercises: [
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_mx0i2ion1p",
                        imageKey: "barbell-row",
                        metricType: "reps",
                        name: "P바벨 로우",
                        notes: null,
                        offlineNotes: null,
                        presetId: "barbell-row",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12, 12, 12, 12],
                        sets: 5,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_y3a7wips7m",
                        imageKey: "pull-up",
                        metricType: "reps",
                        name: "풀업",
                        notes: "광배근과 상완근을 강화하는 체중 운동",
                        offlineNotes: null,
                        presetId: "pull-up",
                        referenceResources: [],
                        reps: 8,
                        restSeconds: 120,
                        setTargets: [6, 5, 5, 5],
                        sets: 4,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_273czjr2bv",
                        id: "exercise_e0wj77r2bv",
                        imageKey: "pull",
                        metricType: "reps",
                        name: "바벨컬",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12, 12],
                        sets: 3,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 0,
                        autoIncrementSeconds: 1,
                        id: "exercise_c1nqt1roqs",
                        imageKey: "plank",
                        metricType: "time",
                        name: "플랭크",
                        notes: null,
                        offlineNotes: null,
                        presetId: "plank",
                        referenceResources: [],
                        reps: 60,
                        restSeconds: 60,
                        setTargets: [60, 60],
                        sets: 2,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_yks6b1srq3",
                        id: "exercise_4mfeplsrq3",
                        imageKey: "default",
                        metricType: "reps",
                        name: "행잉와이퍼",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 10,
                        restSeconds: 120,
                        setTargets: [12],
                        sets: 1,
                        weightKg: 0
                    }
                ]
            },
            {
                id: "day_i8z0uhdza0",
                order: 2,
                title: "하체",
                exercises: [
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_ye6lubtfzl",
                        imageKey: "squat",
                        metricType: "reps",
                        name: "바벨 스쿼트",
                        notes: "하체 전반과 코어를 강화하는 복합 운동",
                        offlineNotes: null,
                        presetId: "squat",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12, 12, 12, 12],
                        sets: 5,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        id: "exercise_4pc3qvujir",
                        imageKey: "deadlift",
                        metricType: "reps",
                        name: "데드리프트",
                        notes: "대둔근, 햄스트링, 등 전체를 사용하는 고강도 복합 운동",
                        offlineNotes: null,
                        presetId: "deadlift",
                        referenceResources: [],
                        reps: 12,
                        restSeconds: 120,
                        setTargets: [12, 12],
                        sets: 2,
                        weightKg: 0
                    },
                    {
                        autoIncrementKg: 1,
                        autoIncrementSeconds: 0,
                        customId: "custom_5b9pvkvf3f",
                        id: "exercise_tjpm9bvf3f",
                        imageKey: "hanging-leg-raise",
                        metricType: "reps",
                        name: "행잉레그레이즈",
                        notes: null,
                        offlineNotes: "",
                        referenceResources: [],
                        reps: 20,
                        restSeconds: 120,
                        setTargets: [20, 21],
                        sets: 2,
                        weightKg: 0
                    }
                ]
            }
        ]
    }
};

async function restoreData() {
    try {
        const docRef = await addDoc(collection(db, "posts_workout"), data);
        console.log("Document successfully written with ID: ", docRef.id);
    } catch (e) {
        console.error("Error adding document: ", e);
    }
}

restoreData();
