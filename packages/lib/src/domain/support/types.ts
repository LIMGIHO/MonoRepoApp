export type SupportTicketPayload = {
  email: string;
  content: string;
  appName?: string;
  appVersion?: string;
};

export type SupportTicketRepository = {
  save: (payload: SupportTicketPayload) => Promise<string>;
};
