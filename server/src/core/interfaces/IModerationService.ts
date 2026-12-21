export interface ModerationResult {
  readonly flagged: boolean;
  readonly reason: string | null;
}

export interface IModerationService {
  check(text: string): Promise<ModerationResult>;
}
