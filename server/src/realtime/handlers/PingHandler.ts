import type {
  IWsMessageHandler,
  WsClientMessage,
  WsConnectionContext,
} from "../../core/interfaces/IWsProtocol.js";

export class PingHandler implements IWsMessageHandler {
  readonly messageType = "ping";

  async handle(
    _message: WsClientMessage,
    context: WsConnectionContext,
  ): Promise<void> {
    context.send({
      type: "pong",
      timestamp: new Date().toISOString(),
    });
  }
}
