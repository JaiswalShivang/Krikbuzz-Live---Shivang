export interface ISimulator {
  start(): Promise<void>;
  stop(): Promise<void>;
  isRunning(): boolean;
}
