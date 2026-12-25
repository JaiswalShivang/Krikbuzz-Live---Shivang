import type {
  ILlmProvider,
  LlmRequest,
} from "../../core/interfaces/ILlmProvider.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import { computeRateLimitCooldownMs } from "./rateLimitCooldown.js";

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

export class GeminiLlmProvider implements ILlmProvider {
  readonly name = "gemini";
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

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: request.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: request.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: request.temperature,
            maxOutputTokens: request.maxTokens ?? 300,
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        }),
        signal: AbortSignal.timeout(12000),
      });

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
        this.logger.warn("gemini request failed", {
          model: this.model,
          status: response.status,
          body: body.slice(0, 220),
        });
        return null;
      }

      const data = (await response.json()) as GeminiResponse;
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((part) => !(part as { thought?: boolean }).thought)
        .map((part) => part.text ?? "")
        .join("")
        .trim();
      return text.length > 0 ? text : null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.warn("gemini request error", { error: message });
      return null;
    }
  }
}
