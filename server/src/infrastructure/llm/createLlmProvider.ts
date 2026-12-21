import type { AppConfig, LlmProviderType } from "../../config/env.js";
import type { ILlmProvider } from "../../core/interfaces/ILlmProvider.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import { FallbackLlmProvider } from "./FallbackLlmProvider.js";
import { GeminiLlmProvider } from "./GeminiLlmProvider.js";
import { GroqLlmProvider } from "./GroqLlmProvider.js";
import { NoopLlmProvider } from "./NoopLlmProvider.js";

function buildSingleProvider(
  apiKey: string,
  providerType: LlmProviderType,
  model: string | null,
  logger: ILogger,
): ILlmProvider {
  const resolved =
    providerType === "auto"
      ? apiKey.startsWith("gsk_")
        ? "groq"
        : "gemini"
      : providerType;

  if (resolved === "groq") {
    return new GroqLlmProvider(
      apiKey,
      model ?? "qwen/qwen3.8-27b",
      logger,
    );
  }

  return new GeminiLlmProvider(
    apiKey,
    model ?? "gemini-2.5-flash",
    logger,
  );
}

export function createLlmProvider(
  config: AppConfig,
  logger: ILogger,
): ILlmProvider {
  if (!config.llmApiKey) {
    if (config.llmFallbackApiKey) {
      return buildSingleProvider(
        config.llmFallbackApiKey,
        config.llmFallbackProvider,
        config.llmFallbackModel,
        logger,
      );
    }
    return new NoopLlmProvider();
  }

  const primary = buildSingleProvider(
    config.llmApiKey,
    config.llmProvider,
    config.llmModel,
    logger,
  );

  if (!config.llmFallbackApiKey) {
    return primary;
  }

  const fallback = buildSingleProvider(
    config.llmFallbackApiKey,
    config.llmFallbackProvider,
    config.llmFallbackModel,
    logger,
  );

  return new FallbackLlmProvider(primary, fallback);
}
