import type { WebSocket } from "ws";

export type StreamMode = "BUFFERING" | "LIVE";

export interface MatchStreamState {
  mode: StreamMode;
  buffer: string[];
  lastSentSeq: number;
}

export interface TrackedSocket {
  readonly id: string;
  readonly socket: WebSocket;
  readonly subscriptions: Set<string>;
  readonly matchStates: Map<string, MatchStreamState>;
  isAlive: boolean;
  closed: boolean;
}

export interface BeginSubscriptionResult {
  readonly isFirstLocalSubscriber: boolean;
  readonly state: MatchStreamState;
}

export class WsConnectionRegistry {
  private readonly clients = new Map<string, TrackedSocket>();
  private readonly matchRooms = new Map<string, Set<string>>();

  register(id: string, socket: WebSocket): TrackedSocket {
    const record: TrackedSocket = {
      id,
      socket,
      subscriptions: new Set<string>(),
      matchStates: new Map<string, MatchStreamState>(),
      isAlive: true,
      closed: false,
    };
    this.clients.set(id, record);
    return record;
  }

  unregister(id: string): readonly string[] {
    const record = this.clients.get(id);
    if (!record) {
      return [];
    }

    record.closed = true;
    const emptiedMatches: string[] = [];

    for (const matchId of record.subscriptions) {
      const room = this.matchRooms.get(matchId);
      if (room) {
        room.delete(id);
        if (room.size === 0) {
          this.matchRooms.delete(matchId);
          emptiedMatches.push(matchId);
        }
      }
    }

    for (const state of record.matchStates.values()) {
      state.buffer.length = 0;
    }
    record.matchStates.clear();
    record.subscriptions.clear();
    this.clients.delete(id);
    return emptiedMatches;
  }

  beginMatchBuffering(
    clientId: string,
    matchId: string,
    sinceSeq: number,
  ): BeginSubscriptionResult | null {
    const record = this.clients.get(clientId);
    if (!record || record.closed) {
      return null;
    }

    const state: MatchStreamState = {
      mode: "BUFFERING",
      buffer: [],
      lastSentSeq: sinceSeq,
    };

    record.subscriptions.add(matchId);
    record.matchStates.set(matchId, state);

    let room = this.matchRooms.get(matchId);
    const isFirstLocalSubscriber = !room;
    if (!room) {
      room = new Set<string>();
      this.matchRooms.set(matchId, room);
    }
    room.add(clientId);

    return { isFirstLocalSubscriber, state };
  }

  unsubscribeFromMatch(clientId: string, matchId: string): boolean {
    const record = this.clients.get(clientId);
    if (record) {
      record.subscriptions.delete(matchId);
      const state = record.matchStates.get(matchId);
      if (state) {
        state.buffer.length = 0;
        record.matchStates.delete(matchId);
      }
    }

    const room = this.matchRooms.get(matchId);
    if (!room) {
      return false;
    }

    room.delete(clientId);
    if (room.size === 0) {
      this.matchRooms.delete(matchId);
      return true;
    }
    return false;
  }

  getClient(id: string): TrackedSocket | undefined {
    return this.clients.get(id);
  }

  getAllClients(): IterableIterator<TrackedSocket> {
    return this.clients.values();
  }

  getMatchClients(matchId: string): readonly TrackedSocket[] {
    const room = this.matchRooms.get(matchId);
    if (!room) {
      return [];
    }

    const result: TrackedSocket[] = [];
    for (const clientId of room) {
      const record = this.clients.get(clientId);
      if (record && !record.closed) {
        result.push(record);
      }
    }
    return result;
  }

  getConnectedCount(): number {
    return this.clients.size;
  }

  clear(): void {
    for (const record of this.clients.values()) {
      record.closed = true;
      for (const state of record.matchStates.values()) {
        state.buffer.length = 0;
      }
      record.matchStates.clear();
      record.subscriptions.clear();
    }
    this.clients.clear();
    this.matchRooms.clear();
  }
}
