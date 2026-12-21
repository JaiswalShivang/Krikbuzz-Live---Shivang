import cors, { type CorsOptions } from "cors";
import type { RequestHandler } from "express";

export function createCorsMiddleware(
  allowedOrigins: readonly string[],
): RequestHandler {
  const originSet = new Set(
    allowedOrigins.map((origin) => origin.replace(/\/+$/, "")),
  );

  const options: CorsOptions = {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (originSet.has(normalized)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  };

  return cors(options);
}
