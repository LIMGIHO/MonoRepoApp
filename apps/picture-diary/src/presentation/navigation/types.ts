export type RootStackParamList = {
  Login: undefined;
  Timeline: undefined;
  EntryEditor: { entryId?: string } | undefined;
  EntryDetail: { entryId: string };
  Subscription: undefined;
};
