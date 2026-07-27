import type { WorkoutProgram } from '../entities/program';
import type { TrainingProfile } from '../entities/trainingProfile';
import type { WorkoutSessionLog } from '../entities/workoutLog';

export type CoachConversationTurn = {
  role: 'user' | 'coach';
  text: string;
};

type CoachProgramExercise = {
  presetId: string | null;
  name: string;
  sets: number;
  reps: number;
  setTargets: number[];
  setWeights: number[];
  restSeconds: number;
  autoIncrementKg: number | null;
  metricType: string;
};

type CoachProgramContext = {
  name: string;
  splitCount: number;
  days: Array<{
    title: string;
    exercises: CoachProgramExercise[];
  }>;
};

type CoachTrainingProfile = Pick<
  TrainingProfile,
  'equipment' | 'goal' | 'sessionsPerWeek' | 'sessionMinutes' | 'experience' | 'excludedPresetIds'
>;

type CoachSetContext = {
  targetReps: number;
  targetWeightKg: number;
  actualReps: number;
  actualWeightKg: number;
  status: string;
};

type CoachSessionContext = {
  id: string;
  date: string;
  dayTitle: string;
  status: 'completed';
  perceivedIntensity: string | null;
  exercises: Array<{
    programExerciseId: string;
    name: string;
    metricType: string;
    sets: CoachSetContext[];
  }>;
};

export type CoachContext = {
  program: CoachProgramContext;
  trainingProfile: CoachTrainingProfile;
  recentSessions: CoachSessionContext[];
  conversation: CoachConversationTurn[];
};

export type CoachContextInput = {
  program: WorkoutProgram;
  trainingProfile: TrainingProfile;
  sessions: WorkoutSessionLog[];
  conversation: CoachConversationTurn[];
};

const serializeProgram = (program: WorkoutProgram): CoachProgramContext => ({
  name: program.name,
  splitCount: program.splitCount,
  days: program.days.map((day) => ({
    title: day.title,
    exercises: day.exercises.map((exercise) => ({
      presetId: exercise.presetId ?? null,
      name: exercise.name,
      sets: exercise.sets,
      reps: exercise.reps,
      setTargets: [...(exercise.setTargets ?? [])],
      setWeights: [...(exercise.setWeights ?? [])],
      restSeconds: exercise.restSeconds,
      autoIncrementKg: exercise.autoIncrementKg ?? null,
      metricType: exercise.metricType ?? 'weight',
    })),
  })),
});

const serializeTrainingProfile = (profile: TrainingProfile): CoachTrainingProfile => ({
  equipment: [...profile.equipment],
  goal: profile.goal,
  sessionsPerWeek: profile.sessionsPerWeek,
  sessionMinutes: profile.sessionMinutes,
  experience: profile.experience,
  excludedPresetIds: [...profile.excludedPresetIds],
});

const serializeSession = (session: WorkoutSessionLog): CoachSessionContext => ({
  id: session.id,
  date: session.date,
  dayTitle: session.dayTitle,
  status: 'completed',
  perceivedIntensity: session.perceivedIntensity ?? null,
  exercises: session.exerciseLogs.map((exercise) => ({
    programExerciseId: exercise.programExerciseId,
    name: exercise.name,
    metricType: exercise.metricType,
    sets: exercise.setLogs.map((set) => ({
      targetReps: set.targetReps,
      targetWeightKg: set.targetWeightKg,
      actualReps: set.actualReps,
      actualWeightKg: set.actualWeightKg,
      status: set.status,
    })),
  })),
});

export const buildCoachContext = ({
  program,
  trainingProfile,
  sessions,
  conversation,
}: CoachContextInput): CoachContext => ({
  program: serializeProgram(program),
  trainingProfile: serializeTrainingProfile(trainingProfile),
  recentSessions: sessions
    .filter((session) => session.programId === program.id && session.status === 'completed')
    .sort((left, right) => right.startedAt - left.startedAt)
    .slice(0, 6)
    .map(serializeSession),
  conversation: conversation.slice(-8).map((turn) => ({ ...turn })),
});
