export const getExerciseCardDescription = (notes?: string | null): string | null => {
  const description = notes?.trim();
  return description || null;
};
