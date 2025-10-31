type Logger = {
  info?: (...args: unknown[]) => void;
};

type Dependencies = {
  logger?: Logger;
};

class AnalyticsStub {
  private readonly logger: Logger;

  constructor({ logger = console }: Dependencies = {}) {
    this.logger = logger;
  }

  track(eventName: string, payload: Record<string, unknown> = {}): void {
    this.logger.info?.('[AnalyticsStub]', eventName, payload);
  }
}

export default AnalyticsStub;
