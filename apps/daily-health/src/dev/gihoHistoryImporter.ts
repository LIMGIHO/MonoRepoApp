import type { ProgramDay, WorkoutProgram } from '../domain/entities/program';
import type { WorkoutExerciseLog, WorkoutSessionLog, WorkoutSetLog } from '../domain/entities/workoutLog';
import { createId } from '../utils/id';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PROGRAM_HINT = '3분할 근지구력';

const normalizeName = (value: string) => value.replace(/\s+/g, '').toLowerCase();
const isNumeric = (value: string) => /^-?\d+(?:\.\d+)?$/.test(value);

const parseCsvLine = (line: string): string[] => {
  if (line.includes('\t')) {
    return line.split('\t');
  }

  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
};

type RawExercise = {
  name: string;
  weightCell: string;
  valueCells: string[];
};

type ParsedSession = {
  date: string;
  side: 'left' | 'right';
  exercises: RawExercise[];
};

type DayKind = 'upper-front' | 'upper-back' | 'lower';

type ImportBaseOptions = {
  programs: WorkoutProgram[];
  startSession: (options: {
    program: WorkoutProgram;
    day: ProgramDay;
    date?: string;
    forceNew?: boolean;
    initialStatus?: 'completed' | 'in-progress' | 'aborted';
  }) => Promise<WorkoutSessionLog>;
  updateSession: (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => Promise<void>;
};

type ImportCsvOptions = ImportBaseOptions & {
  csvText: string;
};

type ImportJsonOptions = ImportBaseOptions & {
  jsonText: string;
};

export type ImportReport = {
  imported: number;
  skipped: number;
  warnings: string[];
};

const WINDOW_SIZE = 12;

const extractExercise = (columns: string[], startIndex: number): RawExercise | null => {
  const fields = columns.slice(startIndex, startIndex + WINDOW_SIZE);
  let cutIndex = fields.length;
  for (let i = 2; i < fields.length - 2; i += 1) {
    const current = (fields[i] ?? '').trim();
    const next = (fields[i + 1] ?? '').trim();
    const nextNext = (fields[i + 2] ?? '').trim();
    if (!current && !next && nextNext) {
      cutIndex = i;
      break;
    }
  }
  const sanitizedFields = fields.slice(0, cutIndex);
  if (fields.length === 0) {
    return null;
  }
  const name = (sanitizedFields[0] ?? '').trim();
  if (!name) {
    return null;
  }
  const weightCell = (sanitizedFields[1] ?? '').trim();
  const valueCells = sanitizedFields.slice(2).map((cell) => (cell ?? '').trim());
  return {
    name,
    weightCell,
    valueCells,
  };
};

const parseSessions = (raw: string): ParsedSession[] => {
  const sessions: ParsedSession[] = [];
  let currentLeft: ParsedSession | null = null;
  let currentRight: ParsedSession | null = null;

  const flush = () => {
    if (currentLeft && currentLeft.exercises.length) {
      sessions.push(currentLeft);
    }
    if (currentRight && currentRight.exercises.length) {
      sessions.push(currentRight);
    }
    currentLeft = null;
    currentRight = null;
  };

  raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\r/g, ''))
    .forEach((line) => {
      if (!line.trim()) {
        return;
      }
      const columns = parseCsvLine(line);
      const leftCandidate = columns[1]?.trim();
      const rightCandidate = columns[10]?.trim();
      const leftDate = leftCandidate && DATE_REGEX.test(leftCandidate) ? leftCandidate : null;
      const rightDate = rightCandidate && DATE_REGEX.test(rightCandidate) ? rightCandidate : null;
      if (leftDate || rightDate) {
        flush();
        currentLeft = leftDate ? { date: leftDate, side: 'left', exercises: [] } : null;
        currentRight = rightDate ? { date: rightDate, side: 'right', exercises: [] } : null;
        return;
      }

      const leftExercise = extractExercise(columns, 1);
      if (leftExercise && currentLeft) {
        currentLeft.exercises.push(leftExercise);
      }
      const rightExercise = extractExercise(columns, 10);
      if (rightExercise && currentRight) {
        currentRight.exercises.push(rightExercise);
      }
    });

  flush();
  return sessions;
};

const sanitizeExerciseFromJson = (value: unknown): RawExercise | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const named = value as Partial<RawExercise>;
  const name = typeof named.name === 'string' ? named.name.trim() : '';
  if (!name) {
    return null;
  }
  const weightCell = typeof named.weightCell === 'string' ? named.weightCell : '';
  const valueCells = Array.isArray(named.valueCells)
    ? named.valueCells.map((cell) => (typeof cell === 'string' ? cell : '')).filter((cell) => typeof cell === 'string')
    : [];
  return {
    name,
    weightCell,
    valueCells,
  };
};

const sanitizeSessionFromJson = (value: unknown): ParsedSession | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const raw = value as Partial<ParsedSession>;
  const date = typeof raw.date === 'string' ? raw.date : '';
  if (!DATE_REGEX.test(date)) {
    return null;
  }
  const side = raw.side === 'right' ? 'right' : 'left';
  const exercises = Array.isArray(raw.exercises)
    ? raw.exercises
      .map(sanitizeExerciseFromJson)
      .filter((exercise): exercise is RawExercise => Boolean(exercise))
    : [];
  return {
    date,
    side,
    exercises,
  };
};

const determineDayKind = (session: ParsedSession): DayKind => {
  const normalizedNames = session.exercises.map((exercise) => normalizeName(exercise.name));
  if (normalizedNames.some((name) => name.includes('벤치'))) {
    return 'upper-front';
  }
  if (normalizedNames.some((name) => name.includes('바벨로우'))) {
    return 'upper-back';
  }
  if (normalizedNames.some((name) => name.includes('스쿼트'))) {
    return 'lower';
  }
  return session.side === 'right' ? 'lower' : 'upper-front';
};

const parseNumber = (value: string): number | null => {
  if (!value) {
    return null;
  }
  if (!isNumeric(value)) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const buildExerciseLogs = (rawExercises: RawExercise[], baseSession: WorkoutSessionLog): WorkoutExerciseLog[] => {
  const baseMap = new Map<string, WorkoutExerciseLog>();
  baseSession.exerciseLogs.forEach((exercise) => {
    baseMap.set(normalizeName(exercise.name), exercise);
  });

  return rawExercises.map((exercise) => {
    const normalized = normalizeName(exercise.name);
    const base = baseMap.get(normalized);
    const parsedWeight = parseNumber(exercise.weightCell);
    const fallbackWeight = base?.setLogs?.[0]?.actualWeightKg ?? 0;
    const numericSets: number[] = [];
    const noteTokens: string[] = [];

    if (exercise.weightCell && parsedWeight == null) {
      noteTokens.push(`중량: ${exercise.weightCell}`);
    }

    exercise.valueCells.forEach((rawValue, index) => {
      if (!rawValue) {
        return;
      }
      const asNumber = parseNumber(rawValue);
      if (asNumber != null) {
        numericSets.push(asNumber);
      } else {
        noteTokens.push(`세트 ${index + 1}: ${rawValue}`);
      }
    });

    const restSeconds = base?.restSeconds ?? 90;
    const baseWeight = parsedWeight ?? fallbackWeight;
    const exerciseLogs: WorkoutSetLog[] = (numericSets.length ? numericSets : [0]).map((value, index) => ({
      id: createId('set'),
      setNumber: index + 1,
      targetReps: numericSets.length ? value : 0,
      actualReps: numericSets.length ? value : 0,
      targetWeightKg: baseWeight,
      actualWeightKg: baseWeight,
      status: 'completed',
      note: null,
    }));

    if (!numericSets.length && noteTokens.length) {
      exerciseLogs[0].note = noteTokens.join(' / ');
    }

    const fallbackImageKey =
      base?.imageKey ??
      (() => {
        const n = normalizeName(exercise.name);
        if (n.includes('벤치프레스')) return 'bench-press';
        if (n.includes('바벨로우')) return 'barbell-row';
        if (n.includes('바벨프레스') || n.includes('오버헤드')) return 'overhead-press';
        if (n.includes('풀업') || n.includes('친업')) return 'pull-up';
        if (n.includes('스쿼트')) return 'squat';
        if (n.includes('데드리프트')) return 'deadlift';
        if (n.includes('행잉레그레이즈')) return 'hanging-leg-raise';
        if (n.includes('플랭크')) return 'plank';
        if (n.includes('런지')) return 'legs';
        if (n.includes('이두')) return 'pull';
        if (n.includes('삼두')) return 'push';
        return 'default';
      })();

    return {
      id: createId('exercise-log'),
      programExerciseId: base?.programExerciseId ?? `imported-${createId('exercise')}`,
      name: exercise.name,
      notes: noteTokens.length && numericSets.length ? noteTokens.join(' / ') : null,
      restSeconds,
      weightIncrementKg: null,
      imageKey: fallbackImageKey,
      metricType: 'weight',
      setLogs: exerciseLogs,
    };
  });
};

type ImportParsedSessionsOptions = ImportBaseOptions & {
  sessions: ParsedSession[];
};

const importParsedSessions = async ({
  sessions,
  programs,
  startSession,
  updateSession,
}: ImportParsedSessionsOptions): Promise<ImportReport> => {
  let targetProgram =
    programs.find((program) => program.name.includes(PROGRAM_HINT)) ??
    programs.find((program) => program.splitCount === 3 && program.days.length >= 3);

  if (!targetProgram) {
    const programList = programs.map(p => `  - "${p.name}" (${p.splitCount}분할)`).join('\n');
    throw new Error(
      `3분할 프로그램이 필요해요.\n\n` +
      `현재 프로그램:\n${programList || '  (없음)'}\n\n` +
      `해결 방법:\n` +
      `1. 프로그램 목록에서 "+" 버튼을 눌러 새 프로그램 만들기\n` +
      `2. 프로그램 이름: "3분할 근지구력"\n` +
      `3. 분할 수: 3\n` +
      `4. Day 제목:\n` +
      `   - Day 1: "상체(앞)"\n` +
      `   - Day 2: "상체(뒤)"\n` +
      `   - Day 3: "하체"`
    );
  }

  const orderedDays = [...targetProgram.days].sort((a, b) => a.order - b.order);

  // Try to match days by Korean keywords first
  let dayByKind: Partial<Record<DayKind, ProgramDay>> = {
    'upper-front': orderedDays.find((day) => day.title.includes('앞')),
    'upper-back': orderedDays.find((day) => day.title.includes('뒤') || day.title.includes('후')),
    lower: orderedDays.find((day) => day.title.includes('하체')),
  };

  // If Korean keywords don't match, try fallback matching by order for 3-split programs
  if (!dayByKind['upper-front'] || !dayByKind['upper-back'] || !dayByKind.lower) {
    if (targetProgram.splitCount === 3 && orderedDays.length >= 3) {
      // Assume standard 3-split order: upper-front, upper-back, lower
      dayByKind = {
        'upper-front': orderedDays[0],
        'upper-back': orderedDays[1],
        lower: orderedDays[2],
      };
    } else {
      const dayTitles = orderedDays.map((d, i) => `  Day ${i + 1}: "${d.title}"`).join('\n');
      throw new Error(
        `프로그램 Day 제목에 필요한 키워드가 없어요.\n\n` +
        `현재 Day 제목:\n${dayTitles}\n\n` +
        `필요한 키워드:\n` +
        `  - Day 1: "앞" 포함 (예: 상체(앞))\n` +
        `  - Day 2: "뒤" 또는 "후" 포함 (예: 상체(뒤))\n` +
        `  - Day 3: "하체" 포함`
      );
    }
  }

  const warnings: string[] = [];
  let imported = 0;
  let skipped = 0;

  for (const sessionData of sessions) {
    const dayKind = determineDayKind(sessionData);
    const targetDay = dayByKind[dayKind];
    if (!targetDay) {
      skipped += 1;
      warnings.push(`${sessionData.date} · ${dayKind} 분할을 찾을 수 없어 건너뛰었어요.`);
      continue;
    }
    if (!sessionData.exercises.length) {
      skipped += 1;
      warnings.push(`${sessionData.date} · 기록된 운동이 없어 건너뛰었어요.`);
      continue;
    }

    try {
      const startedSession = await startSession({
        program: targetProgram,
        day: targetDay,
        date: sessionData.date,
        forceNew: true,
        initialStatus: 'completed',
      });
      const startTime = new Date(`${sessionData.date}T06:00:00`).getTime();
      await updateSession(startedSession.id, (session) => {
        const exerciseLogs = buildExerciseLogs(sessionData.exercises, session);
        const estimatedMinutes = Math.max(45, exerciseLogs.length * 5);
        return {
          ...session,
          status: 'completed',
          startedAt: startTime,
          endedAt: startTime + estimatedMinutes * 60 * 1000,
          exerciseLogs,
          notes: 'CSV 기록에서 가져왔어요',
        };
      });
      imported += 1;
    } catch (error) {
      skipped += 1;
      warnings.push(`${sessionData.date} · ${(error as Error)?.message ?? '알 수 없는 오류'}`);
    }
  }

  return { imported, skipped, warnings };
};

export const importGihoWorkoutLogs = async ({ csvText, programs, startSession, updateSession }: ImportCsvOptions): Promise<ImportReport> => {
  const trimmed = csvText.trim();
  if (!trimmed) {
    throw new Error('붙여넣은 CSV 텍스트가 비어 있어요.');
  }

  const sessions = parseSessions(trimmed);
  if (sessions.length === 0) {
    throw new Error('CSV에서 불러올 기록을 찾지 못했어요.');
  }

  return importParsedSessions({ sessions, programs, startSession, updateSession });
};

export const importGihoWorkoutLogsFromJson = async ({
  jsonText,
  programs,
  startSession,
  updateSession,
}: ImportJsonOptions): Promise<ImportReport> => {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    throw new Error('JSON 텍스트가 비어 있어요.');
  }

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(trimmed);
  } catch (error) {
    throw new Error('JSON 형식이 올바르지 않아요.');
  }

  if (!Array.isArray(parsedValue)) {
    throw new Error('JSON 최상위는 배열이어야 해요.');
  }

  const sessions = parsedValue
    .map(sanitizeSessionFromJson)
    .filter((session): session is ParsedSession => Boolean(session));

  if (sessions.length === 0) {
    throw new Error('JSON에서 불러올 기록을 찾지 못했어요.');
  }

  return importParsedSessions({ sessions, programs, startSession, updateSession });
};
