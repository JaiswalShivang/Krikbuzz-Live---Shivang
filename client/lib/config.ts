function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export const MATCH_ID = "demo";

export const API_URL = stripTrailingSlash(
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080",
);

export const WS_URL = stripTrailingSlash(
  process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080",
);
