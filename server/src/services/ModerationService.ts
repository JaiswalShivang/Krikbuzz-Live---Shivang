import type { ILlmProvider } from "../core/interfaces/ILlmProvider.js";
import type {
  IModerationService,
  ModerationResult,
} from "../core/interfaces/IModerationService.js";

const BLOCKED_PATTERNS: readonly RegExp[] = [
  /\bf+u+c+k+\w*/i,
  /\bs+h+i+t+\w*/i,
  /\bb+i+t+c+h+\w*/i,
  /\ba+s+s+h+o+l+e+\w*/i,
  /\bb+a+s+t+a+r+d+\w*/i,
  /\bc+u+n+t+\w*/i,
  /\bd+i+c+k+\w*/i,
  /\bn+i+g+g+(?:a|e+r)\w*/i,
  /\bf+a+g+g?o+t+\w*/i,
  /\br+e+t+a+r+d+\w*/i,
  /\bkill\s+yourself\b/i,
  /\bgo\s+die\b/i,
  /\bi\s+hate\s+(?:you|all)\b/i,
  /\bidiot\b/i,
  /\bmoron\b/i,
];

export class ModerationService implements IModerationService {
  constructor(private readonly llm: ILlmProvider) {}

  async check(text: string): Promise<ModerationResult> {
    const normalized = text.trim();

    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          flagged: true,
          reason: "Contains prohibited abusive or profane language",
        };
      }
    }

    const llmVerdict = await this.llm.generate({
      systemPrompt:
        "You are a strict chat moderator for a live cricket platform. Reply with ONLY 'ALLOW' or 'BLOCK'. Block any abuse, hate speech, harassment, threats, slurs, or profanity. Allow normal cricket banter and cheering.",
      userPrompt: `Classify this chat message:\n"${normalized}"`,
      temperature: 0,
      maxTokens: 10,
    });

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
}
