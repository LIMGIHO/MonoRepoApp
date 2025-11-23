import { useEffect, useMemo, useState } from 'react';

import type { ProgramDifficulty, ProgramVisibility } from '../../../../domain/entities/sharedProgram';

type Option = { label: string; value: string };

export type PublishFormState = {
  programId: string;
  title: string;
  description: string;
  tagsInput: string;
  difficulty: ProgramDifficulty;
  visibility: ProgramVisibility;
  language: string;
};

export const usePublishProgramForm = (
  programOptions: Option[],
  defaults: { difficulty: ProgramDifficulty; visibility: ProgramVisibility }
) => {
  const [form, setForm] = useState<PublishFormState>({
    programId: programOptions[0]?.value ?? '',
    title: '',
    description: '',
    tagsInput: '',
    difficulty: defaults.difficulty,
    visibility: defaults.visibility,
    language: 'ko',
  });
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    setForm((prev) => {
      if (!prev.programId || !programOptions.some((option) => option.value === prev.programId)) {
        return { ...prev, programId: programOptions[0]?.value ?? '' };
      }
      return prev;
    });
  }, [programOptions]);

  const selectedProgramName = useMemo(
    () => programOptions.find((option) => option.value === form.programId)?.label ?? '선택되지 않음',
    [form.programId, programOptions]
  );

  return {
    form,
    setForm,
    publishing,
    setPublishing,
    selectedProgramName,
  } as const;
};
