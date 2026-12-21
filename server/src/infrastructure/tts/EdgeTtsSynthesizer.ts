import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { ILogger } from "../../core/interfaces/ILogger.js";

export type TtsExcitement = "normal" | "high";

export interface ITtsSynthesizer {
  synthesize(text: string, excitement: TtsExcitement): Promise<Buffer | null>;
}

const VOICE_NAME = "en-IN-PrabhatNeural";
const SYNTHESIS_TIMEOUT_MS = 1500;

const PROSODY_BY_EXCITEMENT: Record<
  TtsExcitement,
  { readonly rate: string; readonly pitch: string }
> = {
  normal: { rate: "+16%", pitch: "+0Hz" },
  high: { rate: "+22%", pitch: "+4Hz" },
};

export class EdgeTtsSynthesizer implements ITtsSynthesizer {
  constructor(private readonly logger: ILogger) {}

  async synthesize(
    text: string,
    excitement: TtsExcitement,
  ): Promise<Buffer | null> {
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: SYNTHESIS_TIMEOUT_MS,
      synthesisTimeoutMs: SYNTHESIS_TIMEOUT_MS,
    });

    const prosody = PROSODY_BY_EXCITEMENT[excitement];
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try {
        tts.close();
      } catch {
        return;
      }
    };

    try {
      return await new Promise<Buffer | null>((resolve) => {
        const finish = (result: Buffer | null): void => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          resolve(result);
        };

        timer = setTimeout(() => {
          if (settled) {
            return;
          }
          this.logger.warn("tts synthesis timed out", {
            excitement,
            timeoutMs: SYNTHESIS_TIMEOUT_MS,
          });
          finish(null);
        }, SYNTHESIS_TIMEOUT_MS);

        void (async () => {
          try {
            await tts.setMetadata(
              VOICE_NAME,
              OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
            );
            if (settled) {
              return;
            }
            const { audioStream } = tts.toStream(text, prosody);
            const chunks: Buffer[] = [];

            audioStream.on("data", (chunk: Buffer | Uint8Array) => {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            });

            audioStream.on("end", () => {
              if (chunks.length === 0) {
                finish(null);
                return;
              }
              finish(Buffer.concat(chunks));
            });

            audioStream.on("error", (err: Error) => {
              if (settled) {
                return;
              }
              this.logger.warn("tts stream error", {
                excitement,
                error: err.message,
              });
              finish(null);
            });
          } catch (err) {
            if (settled) {
              return;
            }
            const message =
              err instanceof Error ? err.message : "Unknown TTS error";
            this.logger.warn("tts synthesis failed", {
              excitement,
              error: message,
            });
            finish(null);
          }
        })();
      });
    } catch {
      cleanup();
      return null;
    }
  }
}
