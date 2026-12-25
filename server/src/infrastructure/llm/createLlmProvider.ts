import type { AppConfig, LlmProviderType } from "../../config/env.js";
import type { ILlmProvider } from "../../core/interfaces/ILlmProvider.js";
import type { ILogger } from "../../core/interfaces/ILogger.js";
import { FallbackLlmProvider } from "./FallbackLlmProvider.js";
import { GeminiLlmProvider } from "./GeminiLlmProvider.js";
import { GroqLlmProvider } from "./GroqLlmProvider.js";
import { NoopLlmProvider } from "./NoopLlmProvider.js";

function resolveProviderType(
  apiKey: string,
  providerType: LlmProviderType,
): "gemini" | "groq" {
  if (providerType === "auto") {
    return apiKey.startsWith("gsk_") ? "groq" : "gemini";
  }
  return providerType;
}

function buildChainForCredential(
  apiKey: string,
  providerType: LlmProviderType,
  models: readonly string[],
  logger: ILogger,
): ILlmProvider[] {
  const resolved = resolveProviderType(apiKey, providerType);
  const uniqueModels = Array.from(
    new Set(models.map((m) => m.trim()).filter((m) => m.length > 0)),
  );
  if (resolved === "groq") {
    return uniqueModels.map((model) => new GroqLlmProvider(apiKey, model, logger));
  }
  return uniqueModels.map((model) => new GeminiLlmProvider(apiKey, model, logger));
}

export function createLlmProvider(
  config: AppConfig,
  logger: ILogger,
): ILlmProvider {
  const chain: ILlmProvider[] = [];

  if (config.llmApiKey) {
    const primaryType = resolveProviderType(config.llmApiKey, config.llmProvider);
    if (primaryType === "gemini") {
      const primaryModel = config.llmModel ?? "gemini-2.5-flash";
      const secondaryModel =
        config.llmSecondaryModel ?? "gemini-2.5-flash-lite";
      chain.push(
        ...buildChainForCredential(
          config.llmApiKey,
          "gemini",
          [primaryModel, secondaryModel],
          logger,
        ),
      );
    } else {
      const groqList = config.groqModels ?? [
        config.llmModel ?? "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
        "openai/gpt-oss-120b",
      ];
      chain.push(
        ...buildChainForCredential(config.llmApiKey, "groq", groqList, logger),
      );
    }
  }

  if (config.llmFallbackApiKey) {
    const fallbackType = resolveProviderType(
      config.llmFallbackApiKey,
      config.llmFallbackProvider,
    );
    if (fallbackType === "groq") {
      const defaultGroqModels = [
        "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
        "openai/gpt-oss-120b",
      ];
      const configuredGroq = config.groqModels ?? defaultGroqModels;
      const models = config.llmFallbackModel
        ? [
            ...configuredGroq,
            config.llmFallbackModel,
          ]
        : configuredGroq;
      chain.push(
        ...buildChainForCredential(
          config.llmFallbackApiKey,
          "groq",
          models,
          logger,
        ),
      );
    } else {
      chain.push(
        ...buildChainForCredential(
          config.llmFallbackApiKey,
          "gemini",
          [config.llmFallbackModel ?? "gemini-2.5-flash-lite"],
          logger,
        ),
      );
    }
  }

  if (chain.length === 0) {
    return new NoopLlmProvider();
  }
  if (chain.length === 1) {
    return chain[0]!;
  }
  return new FallbackLlmProvider(chain);
}
