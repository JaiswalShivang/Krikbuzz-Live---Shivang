import type {
  ILlmProvider,
  LlmRequest,
} from "../../core/interfaces/ILlmProvider.js";

export class NoopLlmProvider implements ILlmProvider {
  readonly name = "noop";

  async generate(_request: LlmRequest): Promise<string | null> {
    return null;
  }
}
