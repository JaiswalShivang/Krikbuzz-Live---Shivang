import type {
  ILlmProvider,
  LlmRequest,
} from "../../core/interfaces/ILlmProvider.js";

export class FallbackLlmProvider implements ILlmProvider {
  readonly name: string;

  constructor(
    private readonly primary: ILlmProvider,
    private readonly fallback: ILlmProvider,
  ) {
    this.name = `${primary.name}+${fallback.name}`;
  }

  async generate(request: LlmRequest): Promise<string | null> {
    const primaryResult = await this.primary.generate(request);
    if (primaryResult !== null) {
      return primaryResult;
    }
    return this.fallback.generate(request);
  }
}
