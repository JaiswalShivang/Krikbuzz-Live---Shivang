export interface WsClientMessage {
  readonly type: string;
  readonly matchId?: string;
  readonly lastSeq?: number;
  readonly payload?: unknown;
}

export interface WsServerEvent<T = unknown> {
  readonly type: string;
  readonly matchId?: string;
  readonly seq?: number;
  readonly instanceId?: string;
  readonly timestamp: string;
  readonly payload?: T;
}

export interface WsConnectionContext {
  readonly clientId: string;
  readonly send: (event: WsServerEvent) => void;
  readonly subscribe: (matchId: string, sinceSeq?: number) => Promise<void>;
  readonly unsubscribe: (matchId: string) => Promise<void>;
  readonly getSubscriptions: () => readonly string[];
}

export interface IWsMessageHandler {
  readonly messageType: string;
  handle(message: WsClientMessage, context: WsConnectionContext): Promise<void>;
}
