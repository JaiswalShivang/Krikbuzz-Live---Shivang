import type {
  IWsMessageHandler,
  WsClientMessage,
  WsConnectionContext,
} from "../../core/interfaces/IWsProtocol.js";

export class UnsubscribeMatchHandler implements IWsMessageHandler {
  readonly messageType = "unsubscribe";

  async handle(
    message: WsClientMessage,
    context: WsConnectionContext,
  ): Promise<void> {
    if (typeof message.matchId !== "string" || message.matchId.trim() === "") {
      context.send({
        type: "error",
        timestamp: new Date().toISOString(),
        payload: { message: "matchId is required to unsubscribe" },
      });
      return;
    }

    const matchId = message.matchId.trim();
    await context.unsubscribe(matchId);
    context.send({
      type: "unsubscribed",
      matchId,
      timestamp: new Date().toISOString(),
    });
  }
}
