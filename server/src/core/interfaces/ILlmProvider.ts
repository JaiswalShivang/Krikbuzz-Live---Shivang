export interface LlmRequest {
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly temperature: number;
  readonly maxTokens?: number;
}

export interface ILlmProvider {
  readonly name: string;
  generate(request: LlmRequest): Promise<string | null>;
}
