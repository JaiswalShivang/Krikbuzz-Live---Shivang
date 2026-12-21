import type {
  IWsMessageHandler,
  WsClientMessage,
  WsConnectionContext,
} from "../../core/interfaces/IWsProtocol.js";

export class SubscribeMatchHandler implements IWsMessageHandler {
  readonly messageType = "subscribe";

  async handle(
    message: WsClientMessage,
    context: WsConnectionContext,
  ): Promise<void> {
    if (typeof message.matchId !== "string" || message.matchId.trim() === "") {
      context.send({
        type: "error",
        timestamp: new Date().toISOString(),
        payload: { message: "matchId is required to subscribe" },
      });
      return;
    }

    let sinceSeq = 0;
    if (message.lastSeq !== undefined) {
      if (
        typeof message.lastSeq !== "number" ||
        !Number.isInteger(message.lastSeq) ||
        message.lastSeq < 0
      ) {
        context.send({
          type: "error",
          timestamp: new Date().toISOString(),
          payload: { message: "lastSeq must be a non-negative integer" },
        });
        return;
      }
      sinceSeq = message.lastSeq;
    }

    const matchId = message.matchId.trim();
    await context.subscribe(matchId, sinceSeq);
    context.send({
      type: "subscribed",
      matchId,
      timestamp: new Date().toISOString(),
    });
  }
}
