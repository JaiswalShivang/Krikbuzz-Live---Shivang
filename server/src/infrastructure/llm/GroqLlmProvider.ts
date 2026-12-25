import type {
  ILlmProvider,
  LlmRequest,
} from "../../core/interfaces/ILlmProvider.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import { computeRateLimitCooldownMs } from "./rateLimitCooldown.js";

interface GroqResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export class GroqLlmProvider implements ILlmProvider {
  readonly name = "groq";
  private cooldownUntil = 0;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly logger: ILogger,
  ) {}

  async generate(request: LlmRequest): Promise<string | null> {
    if (Date.now() < this.cooldownUntil) {
      return null;
    }

    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: this.model,
            temperature: request.temperature,
            max_tokens: request.maxTokens ?? 300,
            messages: [
              { role: "system", content: request.systemPrompt },
              { role: "user", content: request.userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(12000),
        },
      );

      if (!response.ok) {
        const body = await response.text();
        if (response.status === 429) {
          this.cooldownUntil =
            Date.now() +
            computeRateLimitCooldownMs(
              body,
              response.headers.get("retry-after"),
            );
        }
        this.logger.warn("groq request failed", {
          model: this.model,
          status: response.status,
          body: body.slice(0, 220),
        });
        return null;
      }

      const data = (await response.json()) as GroqResponse;
      const text = data.choices?.[0]?.message?.content?.trim();
      return text && text.length > 0 ? text : null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.warn("groq request error", { error: message });
      return null;
    }
  }
}
