export type RootStackParamList = {
  Bootstrap: undefined;
  LoginDecision: { reason?: 'not-logged' | 'manual' } | undefined;
  Reader: { initialUrl: string };
};
