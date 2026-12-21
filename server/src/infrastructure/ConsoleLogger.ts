import type { ILogger } from "../core/interfaces/ILogger.js";

export class ConsoleLogger implements ILogger {
  constructor(private readonly instanceId: string) {}

  info(message: string, meta?: Record<string, unknown>): void {
    this.write("info", message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write("warn", message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write("error", message, meta);
  }

  private write(
    level: "info" | "warn" | "error",
    message: string,
    meta?: Record<string, unknown>,
  ): void {
    const entry = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      instanceId: this.instanceId,
      message,
      ...(meta ?? {}),
    });

    if (level === "error") {
      console.error(entry);
      return;
    }
    if (level === "warn") {
      console.warn(entry);
      return;
    }
    console.log(entry);
  }
}
