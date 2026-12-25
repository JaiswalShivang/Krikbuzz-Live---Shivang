function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function deriveWsUrl(httpUrl: string): string {
  if (!httpUrl) {
    return "";
  }
  if (httpUrl.startsWith("https://")) {
    return `wss://${httpUrl.slice("https://".length)}`;
  }
  if (httpUrl.startsWith("http://")) {
    return `ws://${httpUrl.slice("http://".length)}`;
  }
  return httpUrl;
}

function resolveApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return stripTrailingSlash(configured);
  }
  if (typeof window !== "undefined") {
    const { protocol, hostname, origin } = window.location;
    if (hostname !== "localhost" && hostname !== "127.0.0.1") {
      return stripTrailingSlash(origin);
    }
    return `${protocol}//${hostname}:8080`;
  }
  return process.env.NODE_ENV !== "production" ? "http://localhost:8080" : "";
}

function resolveWsUrl(apiUrl: string): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (configured) {
    const normalized = stripTrailingSlash(configured);
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      normalized.startsWith("ws://")
    ) {
      return `wss://${normalized.slice("ws://".length)}`;
    }
    return normalized;
  }
  return deriveWsUrl(apiUrl);
}

export const MATCH_ID = "demo";

export const API_URL = resolveApiUrl();

export const WS_URL = resolveWsUrl(API_URL);
