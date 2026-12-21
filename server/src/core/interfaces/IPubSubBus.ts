export type PubSubHandler = (channel: string, payload: string) => void;

export interface IPubSubBus {
  connect(): Promise<void>;
  publish(channel: string, payload: string): Promise<number>;
  subscribe(channel: string, handler: PubSubHandler): Promise<void>;
  unsubscribe(channel: string): Promise<void>;
  disconnect(): Promise<void>;
  isHealthy(): Promise<boolean>;
}
