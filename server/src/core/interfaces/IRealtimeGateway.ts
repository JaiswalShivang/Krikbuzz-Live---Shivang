import type { Server } from "node:http";
import type { WsServerEvent } from "./IWsProtocol.js";

export interface IRealtimeGateway {
  attach(server: Server): Promise<void>;
  broadcast(event: WsServerEvent): Promise<void>;
  publishToMatch(matchId: string, event: WsServerEvent): Promise<void>;
  getConnectedCount(): number;
  close(): Promise<void>;
}
