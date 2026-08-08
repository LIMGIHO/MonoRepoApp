import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ProgramDay, WorkoutProgram } from '../../../../domain/entities/program';
import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';
import { getTodayKey } from '../utils/helpers';

type Params = {
  programs: WorkoutProgram[];
  sessions: WorkoutSessionLog[];
  routeProgramId?: string | null;
  routeDayId?: string | null;
  routeDate?: string | null;
};

type ManualOverride = { date: string; dayId: string } | null;

export const getSuggestedDayIdForNewDate = (input: {
  date: string;
  program: Pick<WorkoutProgram, 'id'> & { days: Array<Pick<ProgramDay, 'id' | 'order'>> };
  sessions: Array<Pick<WorkoutSessionLog, 'programId' | 'dayId' | 'date' | 'status' | 'startedAt' | 'endedAt' | 'protocolSession'>>;
}): string | null => {
  const orderedDays = [...input.program.days].sort((a, b) => a.order - b.order);
  if (orderedDays.length === 0) {
    return null;
  }
  const latestPriorSession = input.sessions
    .filter(
      (session) =>
        session.programId === input.program.id &&
        session.date < input.date &&
        (session.status === 'completed' || session.status === 'in-progress')
    )
    .sort((a, b) => {
      if (a.date !== b.date) {
        return a.date < b.date ? 1 : -1;
      }
      return (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0);
    })[0];
  if (!latestPriorSession) {
    return orderedDays[0]?.id ?? null;
  }
  if (latestPriorSession.protocolSession?.kind === 'five-three-one' && latestPriorSession.protocolSession.minimumRepFailure) {
    return latestPriorSession.dayId;
  }
  const currentIndex = orderedDays.findIndex((day) => day.id === latestPriorSession.dayId);
  return orderedDays[(currentIndex + 1 + orderedDays.length) % orderedDays.length]?.id ?? orderedDays[0]?.id ?? null;
};

export const useSessionPlanner = ({ programs, sessions, routeProgramId, routeDayId, routeDate }: Params) => {
  const todayKey = useMemo(() => getTodayKey(), []);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(() => routeProgramId ?? programs[0]?.id ?? null);
  const [selectedDayIdState, setSelectedDayIdState] = useState<string | null>(() => routeDayId ?? null);
  const [selectedDateState, setSelectedDateState] = useState<string>(() => routeDate ?? todayKey);
  const [prevRouteDate, setPrevRouteDate] = useState<string | null>(routeDate ?? null);
  const [prevRouteDayId, setPrevRouteDayId] = useState<string | null>(routeDayId ?? null);
  const [prevRouteProgramId, setPrevRouteProgramId] = useState<string | null>(routeProgramId ?? null);

  const manualOverrideRef = useRef<ManualOverride>(routeDayId ? { date: routeDate ?? todayKey, dayId: routeDayId } : null);
  const dateLockedRef = useRef<boolean>(Boolean(routeDate));
  const lastAppliedSessionRef = useRef<string | null>(null);

  // Sync route params during render to ensure refs are updated before effects run
  if (routeDate !== prevRouteDate || routeDayId !== prevRouteDayId || routeProgramId !== prevRouteProgramId) {
    setPrevRouteDate(routeDate ?? null);
    setPrevRouteDayId(routeDayId ?? null);
    setPrevRouteProgramId(routeProgramId ?? null);

    if (routeDate) {
      dateLockedRef.current = true;
      if (selectedDateState !== routeDate) setSelectedDateState(routeDate);
    } else {
      dateLockedRef.current = false;
    }

    if (routeProgramId && selectedProgramId !== routeProgramId) {
      setSelectedProgramId(routeProgramId);
    }

    if (routeDayId) {
      manualOverrideRef.current = { date: routeDate ?? selectedDateState, dayId: routeDayId };
      if (selectedDayIdState !== routeDayId) setSelectedDayIdState(routeDayId);
    }
  }

  useEffect(() => {
    if (programs.length === 0) {
      setSelectedProgramId(null);
      return;
    }
    if (!selectedProgramId || !programs.some((program) => program.id === selectedProgramId)) {
      setSelectedProgramId(programs[0].id);
    }
  }, [programs, selectedProgramId]);

  const selectedProgram = useMemo(
    () => (selectedProgramId ? programs.find((program) => program.id === selectedProgramId) ?? null : null),
    [programs, selectedProgramId]
  );

  const orderedDays = useMemo<ProgramDay[]>(
    () => (selectedProgram ? [...selectedProgram.days].sort((a, b) => a.order - b.order) : []),
    [selectedProgram]
  );

  const selectedDay = useMemo(() => {
    if (!selectedDayIdState) {
      return null;
    }
    return orderedDays.find((day) => day.id === selectedDayIdState) ?? null;
  }, [orderedDays, selectedDayIdState]);

  const sessionsForProgram = useMemo(() => {
    if (!selectedProgram) {
      return [] as WorkoutSessionLog[];
    }
    return [...sessions.filter((session) => session.programId === selectedProgram.id)].sort(
      (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)
    );
  }, [selectedProgram, sessions]);

  const resolveBestSessionForDate = useCallback(
    (dateKey: string): WorkoutSessionLog | null => {
      const sameDate = sessions.filter((session) => session.date === dateKey);
      if (sameDate.length === 0) {
        return null;
      }

      const statusRank = (status: WorkoutSessionLog['status']): number => {
        if (status === 'completed') return 3;
        if (status === 'aborted') return 2;
        if (status === 'in-progress') return 1;
        return 0;
      };

      const findExact = (programId?: string | null, dayId?: string | null) => {
        if (!programId || !dayId) return null;
        return sameDate.find((session) => session.programId === programId && session.dayId === dayId) ?? null;
      };

      const byRoute = findExact(routeProgramId ?? null, routeDayId ?? null);
      if (byRoute) return byRoute;

      const bySelected = findExact(selectedProgramId ?? null, selectedDayIdState ?? null);
      if (bySelected) return bySelected;

      return (
        [...sameDate].sort((a, b) => {
          const rankDiff = statusRank(b.status) - statusRank(a.status);
          if (rankDiff !== 0) return rankDiff;
          const timeA = a.endedAt ?? a.startedAt ?? 0;
          const timeB = b.endedAt ?? b.startedAt ?? 0;
          return timeB - timeA;
        })[0] ?? null
      );
    },
    [routeDayId, routeProgramId, selectedDayIdState, selectedProgramId, sessions]
  );

  const sessionForSelectedDate = useMemo(() => {
    return resolveBestSessionForDate(selectedDateState);
  }, [resolveBestSessionForDate, selectedDateState]);

  // If 선택한 날짜에 존재하는 세션의 프로그램이 현재 선택과 다르면 프로그램을 맞춰준다.
  useEffect(() => {
    if (!sessionForSelectedDate) {
      lastAppliedSessionRef.current = null;
      return;
    }
    if (sessionForSelectedDate.id === lastAppliedSessionRef.current) {
      return;
    }
    if (
      sessionForSelectedDate.programId !== selectedProgramId ||
      sessionForSelectedDate.dayId !== selectedDayIdState
    ) {
      lastAppliedSessionRef.current = sessionForSelectedDate.id;
      setSelectedProgramId(sessionForSelectedDate.programId);
      setSelectedDayIdState(sessionForSelectedDate.dayId);
    }
  }, [selectedDayIdState, selectedProgramId, sessionForSelectedDate]);

  const todaySessions = useMemo(
    () => sessionsForProgram.filter((session) => session.date === todayKey),
    [sessionsForProgram, todayKey]
  );
  const todayInProgressSession = useMemo(
    () => todaySessions.find((session) => session.status === 'in-progress') ?? null,
    [todaySessions]
  );
  const todayCompletedSession = useMemo(
    () => todaySessions.find((session) => session.status === 'completed') ?? null,
    [todaySessions]
  );
  const latestCompletedSession = useMemo(
    () => sessionsForProgram.find((session) => session.status === 'completed') ?? null,
    [sessionsForProgram]
  );
  const pendingPastSession = useMemo(() => {
    // Find an in-progress session before the currently selected date.
    // Previously this compared with todayKey, which caused a prompt even when starting a past-dated session.
    const cutoffDate = selectedDateState ?? todayKey;
    const candidate =
      sessionsForProgram.find(
        (session) => session.status === 'in-progress' && session.date !== cutoffDate && session.date < cutoffDate
      ) ?? null;
    if (!candidate) {
      return null;
    }
    if (latestCompletedSession && candidate.date < latestCompletedSession.date) {
      return null;
    }
    if (
      latestCompletedSession &&
      candidate.date === latestCompletedSession.date &&
      (candidate.startedAt ?? 0) < (latestCompletedSession.endedAt ?? latestCompletedSession.startedAt ?? 0)
    ) {
      return null;
    }
    return candidate;
  }, [latestCompletedSession, selectedDateState, sessionsForProgram, todayKey]);

  const latestSessionOnOrBeforeDate = useMemo(() => {
    const candidates = sessionsForProgram
      .filter((session) => session.date <= selectedDateState)
      .sort((a, b) => {
        if (a.date === b.date) {
          return (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0);
        }
        return a.date < b.date ? 1 : -1;
      });
    return candidates[0] ?? null;
  }, [selectedDateState, sessionsForProgram]);

  const resolveNextDayId = useCallback((program: WorkoutProgram, currentDayId?: string) => {
    const ordered = [...program.days].sort((a, b) => a.order - b.order);
    if (!currentDayId) {
      return ordered[0]?.id ?? null;
    }
    const index = ordered.findIndex((day) => day.id === currentDayId);
    if (index === -1) {
      return ordered[0]?.id ?? null;
    }
    return ordered[(index + 1) % ordered.length]?.id ?? null;
  }, []);

  useEffect(() => {
    if (!selectedProgram) {
      if (selectedDayIdState !== null) {
        setSelectedDayIdState(null);
      }
      manualOverrideRef.current = null;
      return;
    }
    if (!orderedDays.length) {
      setSelectedDayIdState(null);
      manualOverrideRef.current = null;
      return;
    }

    if (manualOverrideRef.current && manualOverrideRef.current.date !== selectedDateState) {
      manualOverrideRef.current = null;
    }

    const manualOverride = manualOverrideRef.current;
    if (manualOverride) {
      const exists = orderedDays.some((day) => day.id === manualOverride.dayId);
      if (exists && manualOverride.dayId !== selectedDayIdState) {
        setSelectedDayIdState(manualOverride.dayId);
      }
      return;
    }

    if (sessionForSelectedDate) {
      if (sessionForSelectedDate.dayId !== selectedDayIdState) {
        setSelectedDayIdState(sessionForSelectedDate.dayId);
      }
      return;
    }

    const nextDayId = getSuggestedDayIdForNewDate({
      date: selectedDateState,
      program: selectedProgram,
      sessions,
    });

    if (nextDayId && nextDayId !== selectedDayIdState) {
      setSelectedDayIdState(nextDayId);
    }
  }, [
    orderedDays,
    selectedDateState,
    selectedDayIdState,
    selectedProgram,
    sessionForSelectedDate,
    sessions,
  ]);

  useEffect(() => {
    if (dateLockedRef.current) {
      return;
    }
    const todayActive = todayInProgressSession ?? todayCompletedSession;
    if (todayActive && todayActive.programId === selectedProgram?.id) {
      if (selectedDateState !== todayKey) {
        setSelectedDateState(todayKey);
      }
    } else if (!selectedDateState) {
      setSelectedDateState(todayKey);
    }
  }, [selectedDateState, selectedProgram?.id, todayCompletedSession, todayInProgressSession, todayKey]);

  const selectDay = useCallback(
    (dayId: string | null) => {
      if (dayId) {
        manualOverrideRef.current = { date: selectedDateState, dayId };
      } else {
        manualOverrideRef.current = null;
      }
      setSelectedDayIdState(dayId);
    },
    [selectedDateState]
  );

  const setDate = useCallback((date: string) => {
    dateLockedRef.current = true;
    if (manualOverrideRef.current && manualOverrideRef.current.date !== date) {
      manualOverrideRef.current = null;
    }
    setSelectedDateState(date);
  }, []);

  const selectProgram = useCallback((programId: string | null) => {
    manualOverrideRef.current = null;
    setSelectedProgramId(programId);
  }, []);

  return {
    todayKey,
    selectedProgramId,
    setSelectedProgramId: selectProgram,
    selectedProgram,
    orderedDays,
    selectedDayId: selectedDayIdState,
    setSelectedDayId: selectDay,
    selectedDate: selectedDateState,
    setSelectedDate: setDate,
    todayInProgressSession,
    todayCompletedSession,
    pendingPastSession,
    latestCompletedSession,
    sessionForSelectedDate,
    selectedDay,
    resolveNextDayId,
  } as const;
};

export type UseSessionPlannerReturn = ReturnType<typeof useSessionPlanner>;
