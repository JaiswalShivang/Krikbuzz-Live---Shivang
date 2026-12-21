import type {
  IWsMessageHandler,
  WsClientMessage,
  WsConnectionContext,
} from "../core/interfaces/IWsProtocol.js";

export class WsMessageRouter {
  private readonly handlers = new Map<string, IWsMessageHandler>();

  register(handler: IWsMessageHandler): this {
    this.handlers.set(handler.messageType, handler);
    return this;
  }

  async route(
    message: WsClientMessage,
    context: WsConnectionContext,
  ): Promise<boolean> {
    const handler = this.handlers.get(message.type);
    if (!handler) {
      return false;
    }
    await handler.handle(message, context);
    return true;
  }
}
