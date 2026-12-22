import type { ILlmProvider } from "../core/interfaces/ILlmProvider.js";
import type {
  IModerationService,
  ModerationResult,
} from "../core/interfaces/IModerationService.js";

const MODERATION_TIMEOUT_MS = 750;

const BLOCKED_PATTERNS: readonly RegExp[] = [
  /\bf+[^a-z0-9]*[u*]+[^a-z0-9]*c+[^a-z0-9]*k+\w*/i,
  /\bs+[^a-z0-9]*h+[^a-z0-9]*[i1!*]+[^a-z0-9]*t+\w*/i,
  /\bb+[^a-z0-9]*[i1!*]+[^a-z0-9]*t+[^a-z0-9]*c+[^a-z0-9]*h+\w*/i,
  /\ba+s+s+h+o+l+e+\w*/i,
  /\bb+a+s+t+a+r+d+\w*/i,
  /\bc+u+n+t+\w*/i,
  /\bd+i+c+k+\w*/i,
  /\bn+i+g+g+(?:a|e+r)\w*/i,
  /\bf+a+g+g?o+t+\w*/i,
  /\br+e+t+a+r+d+\w*/i,
  /\bkill\s*yourself\b/i,
  /\bgo\s*die\b/i,
  /\bi\s*hate\s*(?:you|all)\b/i,
  /\bidiot\b/i,
  /\bmoron\b/i,
  /\bstupid\b/i,
];

function compactNormalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[5$]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[^a-z]/g, "");
}

const COMPACT_BLOCKED_TERMS: readonly string[] = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "cunt",
  "idiot",
  "stupididiot",
  "moron",
  "retard",
  "killyourself",
];

export class ModerationService implements IModerationService {
  constructor(
    private readonly llm: ILlmProvider,
    private readonly timeoutMs: number = MODERATION_TIMEOUT_MS,
  ) {}

  async check(text: string): Promise<ModerationResult> {
    const normalized = text.trim();
    const compacted = compactNormalized(normalized);

    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          flagged: true,
          reason: "Contains prohibited abusive or profane language",
        };
      }
    }

    if (COMPACT_BLOCKED_TERMS.some((term) => compacted.includes(term))) {
      return {
        flagged: true,
        reason: "Contains prohibited abusive or profane language",
      };
    }

    const llmVerdict = await this.checkLlmWithBudget(normalized);

    if (llmVerdict && llmVerdict.toUpperCase().includes("BLOCK")) {
      return {
        flagged: true,
        reason: "Message flagged by AI moderation",
      };
    }

    return {
      flagged: false,
      reason: null,
    };
  }

  private async checkLlmWithBudget(text: string): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const timeoutPromise = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), this.timeoutMs);
      });
      const llmPromise = this.llm
        .generate({
          systemPrompt:
            "You are a strict chat moderator for a live cricket platform. Reply with ONLY 'ALLOW' or 'BLOCK'. Block any abuse, hate speech, harassment, threats, slurs, or profanity. Allow normal cricket banter and cheering.",
          userPrompt: `Classify this chat message:\n"${text}"`,
          temperature: 0,
          maxTokens: 10,
        })
        .catch(() => null);
      return await Promise.race([llmPromise, timeoutPromise]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}
