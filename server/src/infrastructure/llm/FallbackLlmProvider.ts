import type {
  ILlmProvider,
  LlmRequest,
} from "../../core/interfaces/ILlmProvider.js";

export class FallbackLlmProvider implements ILlmProvider {
  readonly name: string;
  private readonly providers: readonly ILlmProvider[];

  constructor(
    primaryOrProviders: ILlmProvider | readonly ILlmProvider[],
    fallback?: ILlmProvider,
  ) {
    const chain = Array.isArray(primaryOrProviders)
      ? [...primaryOrProviders]
      : fallback
        ? [primaryOrProviders, fallback]
        : [primaryOrProviders];
    this.providers = chain;
    this.name = Array.from(new Set(chain.map((p) => p.name))).join("+");
  }

  async generate(request: LlmRequest): Promise<string | null> {
    for (const provider of this.providers) {
      const result = await provider.generate(request);
      if (result !== null) {
        return result;
      }
    }
    return null;
  }
}
