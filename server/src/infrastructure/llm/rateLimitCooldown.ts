const SHORT_COOLDOWN_MS = 30000;
const DAILY_QUOTA_COOLDOWN_MS = 600000;

export function computeRateLimitCooldownMs(
  body: string,
  retryAfterHeader: string | null,
): number {
  const retrySeconds = Number.parseFloat(retryAfterHeader ?? "");
  if (Number.isFinite(retrySeconds) && retrySeconds > 60) {
    return DAILY_QUOTA_COOLDOWN_MS;
  }

  const lower = body.toLowerCase();
  if (
    lower.includes("exceeded your current quota") ||
    lower.includes("requests per day") ||
    lower.includes("rpd") ||
    lower.includes("daily") ||
    lower.includes("billing")
  ) {
    return DAILY_QUOTA_COOLDOWN_MS;
  }

  return SHORT_COOLDOWN_MS;
}
