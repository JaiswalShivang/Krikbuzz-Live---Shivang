import { AppError } from "../core/errors/AppError.js";
import type { IInningsSummaryRepository } from "../core/interfaces/IInningsSummaryRepository.js";
import type { ILlmProvider } from "../core/interfaces/ILlmProvider.js";
import type { ILogger } from "../core/interfaces/ILogger.js";
import type { IMatchRepository } from "../core/interfaces/IMatchRepository.js";
import type { IPubSubBus } from "../core/interfaces/IPubSubBus.js";
import type {
  BallRecord,
  InningsGroundingContext,
  MatchGroundingContext,
  MatchRecord,
} from "../core/types/domain.js";
import { sanitizeCommentary } from "./commentary/commentarySanitizer.js";
import { FallbackCommentarySelector } from "./commentary/fallbackCommentaryPool.js";
import type { MatchContextBuilder } from "./MatchContextBuilder.js";

const COMMENTARY_BUDGET_MS = 900;

const COMMENTARY_SYSTEM_PROMPT = [
  "You are a dramatic Indian TV cricket broadcaster.",
  "Output 6 to 9 words of plain text describing only the provided delivery fields.",
  "Style examples for tone only: cracked through covers, into the stands, tracer bullet, shattered the stumps, right on the money.",
  "Forbidden: over numbers such as 4.1:, quotation marks, markdown, emojis, and any fact not present in the provided fields.",
].join(" ");

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export class AiMatchService {
  private readonly latestSeqByMatch = new Map<string, number>();

  constructor(
    private readonly matches: IMatchRepository,
    private readonly summaries: IInningsSummaryRepository,
    private readonly contextBuilder: MatchContextBuilder,
    private readonly llm: ILlmProvider,
    private readonly pubSub: IPubSubBus,
    private readonly instanceId: string,
    private readonly logger: ILogger,
    private readonly fallbackSelector: FallbackCommentarySelector = new FallbackCommentarySelector(),
    private readonly commentaryBudgetMs: number = COMMENTARY_BUDGET_MS,
  ) {}

  markBallBroadcast(
    matchId: string,
    seq: number,
    wasReset = false,
  ): void {
    if (wasReset) {
      this.latestSeqByMatch.set(matchId, seq);
      this.fallbackSelector.resetMatch(matchId);
      return;
    }
    const current = this.latestSeqByMatch.get(matchId) ?? 0;
    if (seq > current) {
      this.latestSeqByMatch.set(matchId, seq);
    }
  }

  async enrichBallCommentary(ball: BallRecord): Promise<void> {
    this.markBallBroadcast(ball.matchId, ball.seq);

    try {
      const deliveryFacts = {
        batter: ball.batter,
        bowler: ball.bowler,
        runs: ball.runs,
        isWicket: ball.isWicket,
        wicketType: ball.wicketType,
        extraType: ball.extraType,
      };

      const activeSubscribers = await this.pubSub
        .getSubscriberCount(`match:${ball.matchId}`)
        .catch(() => 0);

      const raw =
        activeSubscribers > 0
          ? await this.generateWithBudget({
              systemPrompt: COMMENTARY_SYSTEM_PROMPT,
              userPrompt: JSON.stringify(deliveryFacts),
              temperature: 0.7,
              maxTokens: 24,
            })
          : null;

      const latestSeq = this.latestSeqByMatch.get(ball.matchId) ?? 0;
      if (ball.seq < latestSeq) {
        return;
      }

      const sanitized = raw ? sanitizeCommentary(raw) : null;
      const commentary =
        sanitized ?? this.fallbackSelector.pick(ball.matchId, ball);

      await this.matches.updateBallCommentary(ball.id, commentary);

      const finalLatestSeq = this.latestSeqByMatch.get(ball.matchId) ?? 0;
      if (ball.seq < finalLatestSeq) {
        return;
      }

      const event = JSON.stringify({
        type: "commentary",
        matchId: ball.matchId,
        seq: ball.seq,
        instanceId: this.instanceId,
        timestamp: new Date().toISOString(),
        payload: {
          seq: ball.seq,
          commentary,
        },
      });
      await this.pubSub.publish(`match:${ball.matchId}`, event);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      this.logger.warn("ball commentary enrichment failed", {
        matchId: ball.matchId,
        seq: ball.seq,
        error: message,
      });
    }
  }

  private async generateWithBudget(request: {
    readonly systemPrompt: string;
    readonly userPrompt: string;
    readonly temperature: number;
    readonly maxTokens: number;
  }): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const timeoutPromise = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), this.commentaryBudgetMs);
      });
      return await Promise.race([
        this.llm.generate(request).catch(() => null),
        timeoutPromise,
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async generateInningsSummary(
    match: MatchRecord,
    innings: number,
    allBalls: readonly BallRecord[],
  ): Promise<void> {
    const anchorBallId = allBalls.find((b) => b.innings === innings)?.id ?? null;
    const context = this.contextBuilder.buildSingleInnings(
      match,
      innings,
      allBalls,
    );
    const fullContext = this.contextBuilder.build(match, allBalls);

    const summaryPayload = {
      ...context,
      target: innings === 2 ? fullContext.scorecard.target : null,
      resultText: innings === 2 ? fullContext.scorecard.resultText : null,
    };

    const generated = await this.llm.generate({
      systemPrompt:
        "You are a cricket analyst. Given the innings JSON, return strictly 3 concise bullet highlights (one per line, no intro text, no facts outside the JSON). For innings 2, NEVER claim the batting team chased the target unless resultText explicitly states they won.",
      userPrompt: JSON.stringify(summaryPayload),
      temperature: 0.1,
      maxTokens: 200,
    });

    const latestBalls = await this.matches.getBallsByMatch(match.id);
    const currentAnchorId =
      latestBalls.find((b) => b.innings === innings)?.id ?? null;
    if (!anchorBallId || currentAnchorId !== anchorBallId) {
      this.logger.info("dropping stale innings summary after match reset", {
        matchId: match.id,
        innings,
      });
      return;
    }

    const parsedHighlights = generated ? this.parseThreeBullets(generated) : [];
    const highlights =
      parsedHighlights.length === 3
        ? parsedHighlights
        : this.buildFallbackHighlights(context, summaryPayload.resultText);

    await this.summaries.upsert(match.id, innings, highlights);

    const event = JSON.stringify({
      type: "innings_summary",
      matchId: match.id,
      instanceId: this.instanceId,
      timestamp: new Date().toISOString(),
      payload: {
        matchId: match.id,
        innings,
        highlights,
      },
    });
    await this.pubSub.publish(`match:${match.id}`, event);

    this.logger.info("innings summary broadcast", {
      matchId: match.id,
      innings,
    });
  }

  async askMatch(matchId: string, question: string): Promise<string> {
    const match = await this.matches.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found: ${matchId}`);
    }

    const balls = await this.matches.getBallsByMatch(matchId);
    const context = this.contextBuilder.build(match, balls);

    const generated = await this.llm.generate({
      systemPrompt:
        "You are a strictly grounded match assistant for Krikbuzz Live. Answer the user's question directly and ONLY using facts explicitly present in the provided MATCH_DATA JSON. If the question asks for anything not contained in MATCH_DATA (such as weather, stadium, player biographies, other matches, or predictions), reply exactly: 'I can only answer questions using this match's data, and that information is not available.' Never speculate or invent details.",
      userPrompt: `MATCH_DATA:\n${JSON.stringify(context)}\n\nQUESTION:\n${question.trim()}`,
      temperature: 0,
      maxTokens: 220,
    });

    if (generated) {
      return generated;
    }

    return this.buildFallbackAnswer(context, question);
  }

  private parseThreeBullets(raw: string): readonly string[] {
    return raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
      .filter((line) => line.length > 0)
      .slice(0, 3);
  }

  private buildFallbackHighlights(
    context: InningsGroundingContext,
    resultText: string | null,
  ): readonly string[] {
    const topBatter = [...context.battingStats].sort((a, b) => b.runs - a.runs)[0];
    const bestBowler = [...context.bowlingStats].sort((a, b) => {
      if (b.wickets !== a.wickets) {
        return b.wickets - a.wickets;
      }
      return a.economy - b.economy;
    })[0];
    const biggestOver = [...context.overByOver].sort((a, b) => b.runs - a.runs)[0];

    const resultSuffix = resultText ? ` ${resultText}.` : "";
    const bullet1 = `${context.battingTeam} finished innings ${context.innings} at ${context.runs}/${context.wickets} in ${context.overs} overs (RR ${context.runRate}).${resultSuffix}`;
    const bullet2 = topBatter
      ? `Top scorer: ${topBatter.batter} with ${topBatter.runs} off ${topBatter.balls} balls (${pluralize(topBatter.fours, "four", "fours")}, ${pluralize(topBatter.sixes, "six", "sixes")}).`
      : `No batting contributions recorded in innings ${context.innings}.`;
    const bullet3 = bestBowler
      ? `Best bowler: ${bestBowler.bowler} (${bestBowler.wickets}/${bestBowler.runsConceded} in ${bestBowler.overs} overs)${biggestOver ? `; biggest over was over ${biggestOver.over + 1} (${pluralize(biggestOver.runs, "run", "runs")}).` : "."}`
      : `No bowling figures recorded in innings ${context.innings}.`;

    return [bullet1, bullet2, bullet3];
  }

  private buildFallbackAnswer(
    context: MatchGroundingContext,
    question: string,
  ): string {
    const q = question.toLowerCase();
    const activeInnings = context.innings.at(-1);

    const outOfScopeKeywords = [
      "weather",
      "rain",
      "stadium",
      "venue",
      "pitch",
      "umpire",
      "crowd",
      "ticket",
      "wife",
      "age",
      "birthday",
      "salary",
      "world cup",
      "tomorrow",
      "next match",
      "who will win",
      "predict",
      "captain",
      "coach",
    ];
    if (outOfScopeKeywords.some((kw) => q.includes(kw))) {
      return "I can only answer questions using this match's data, and that information is not available.";
    }

    if (
      q.includes("top scorer") ||
      q.includes("highest scorer") ||
      q.includes("most runs") ||
      (q.includes("top") && (q.includes("batter") || q.includes("batsman")))
    ) {
      const batters = context.innings.flatMap((inn) => inn.battingStats);
      const top = [...batters].sort((a, b) => b.runs - a.runs)[0];
      if (!top) {
        return "No batting data is recorded yet for this match.";
      }
      return `${top.batter} is the top scorer with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}).`;
    }

    if (q.includes("last over") || q.includes("previous over")) {
      const lastOver = activeInnings?.overByOver.at(-1);
      if (!lastOver || !activeInnings) {
        return "No over data is recorded yet for this match.";
      }
      return `${activeInnings.battingTeam} scored ${pluralize(lastOver.runs, "run", "runs")} and lost ${pluralize(lastOver.wickets, "wicket", "wickets")} in over ${lastOver.over + 1}.`;
    }

    if (q.includes("total wickets") || q.includes("how many wickets")) {
      const total = context.innings.reduce((sum, inn) => sum + inn.wickets, 0);
      const breakdown = context.innings
        .map((inn) => `${inn.battingTeam}: ${inn.wickets}`)
        .join(", ");
      return `${pluralize(total, "wicket has", "wickets have")} fallen in this match (${breakdown}).`;
    }

    if (q.includes("fall of wickets")) {
      const wickets = context.innings.flatMap((inn) => inn.fallOfWickets);
      if (wickets.length === 0) {
        return "No wickets have fallen yet in this match.";
      }
      return `Fall of wickets: ${wickets.map((w) => `${w.score} (${w.batter}, ${w.overs})`).join(", ")}.`;
    }

    if (
      q.includes("best bowler") ||
      q.includes("leading bowler") ||
      /\bbowler\b/.test(q)
    ) {
      const bowlers = context.innings.flatMap((inn) => inn.bowlingStats);
      const best = [...bowlers].sort(
        (a, b) => b.wickets - a.wickets || a.economy - b.economy,
      )[0];
      if (!best) {
        return "No bowling data is recorded yet for this match.";
      }
      return `${best.bowler} leads the bowling with ${best.wickets}/${best.runsConceded} in ${best.overs} overs (Econ ${best.economy}).`;
    }

    if (
      /\bscore\b/.test(q) ||
      /\bruns\b/.test(q) ||
      /\bovers?\b/.test(q) ||
      /\brate\b/.test(q) ||
      /\bstatus\b/.test(q)
    ) {
      const targetPart =
        context.scorecard.target !== null && !context.scorecard.resultText
          ? ` Target is ${context.scorecard.target} (${context.scorecard.requiredRuns} needed from ${context.scorecard.ballsRemaining} balls).`
          : "";
      const resultPart = context.scorecard.resultText
        ? ` Result: ${context.scorecard.resultText}.`
        : "";
      return `${activeInnings?.battingTeam ?? context.match.teamA} are ${context.scorecard.runs}/${context.scorecard.wickets} in ${context.scorecard.overs} overs (RR ${context.scorecard.runRate}).${targetPart}${resultPart}`;
    }

    return "I can only answer questions using this match's data, and that information is not available.";
  }
}
