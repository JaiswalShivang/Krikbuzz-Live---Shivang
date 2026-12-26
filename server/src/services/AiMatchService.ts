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
import type { RuntimeMetrics } from "./RuntimeMetrics.js";

const COMMENTARY_BUDGET_MS = 900;
const COMMENTARY_MIN_INTERVAL_MS = 10000;
const COMMENTARY_COOLDOWN_MS = 60000;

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
  private lastCommentaryLlmAt = 0;
  private commentaryCooldownUntil = 0;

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
    private readonly metrics?: RuntimeMetrics,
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

  async enrichBallCommentary(
    ball: BallRecord,
    options?: { readonly forceAi?: boolean },
  ): Promise<void> {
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

      const forceAi = options?.forceAi === true;
      const isHighImpact = ball.isWicket || ball.runs === 4 || ball.runs === 6;
      const now = Date.now();
      const canAttemptBackgroundAi =
        isHighImpact &&
        now >= this.commentaryCooldownUntil &&
        now - this.lastCommentaryLlmAt >= COMMENTARY_MIN_INTERVAL_MS;

      let raw: string | null = null;
      if (forceAi || canAttemptBackgroundAi) {
        const activeSubscribers = forceAi
          ? 1
          : await this.pubSub
              .getSubscriberCount(`match:${ball.matchId}`)
              .catch(() => 0);

        if (activeSubscribers > 0) {
          if (!forceAi) {
            this.lastCommentaryLlmAt = now;
          }
          raw = await this.generateWithBudget({
            systemPrompt: COMMENTARY_SYSTEM_PROMPT,
            userPrompt: JSON.stringify(deliveryFacts),
            temperature: 0.7,
            maxTokens: 24,
          });
          if (!raw && !forceAi) {
            this.commentaryCooldownUntil = Date.now() + COMMENTARY_COOLDOWN_MS;
          }
        }
      }

      const latestSeq = this.latestSeqByMatch.get(ball.matchId) ?? 0;
      if (ball.seq < latestSeq) {
        return;
      }

      const sanitized = raw ? sanitizeCommentary(raw) : null;
      if (!sanitized) {
        this.metrics?.incAiFallback();
      }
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

  private async generateWithBudget(
    request: {
      readonly systemPrompt: string;
      readonly userPrompt: string;
      readonly temperature: number;
      readonly maxTokens: number;
    },
    budgetMs: number = this.commentaryBudgetMs,
  ): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const timeoutPromise = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), budgetMs);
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
    options?: { readonly forceAi?: boolean },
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

    const forceAi = options?.forceAi === true;
    const activeSubscribers = forceAi
      ? 1
      : await this.pubSub
          .getSubscriberCount(`match:${match.id}`)
          .catch(() => 0);

    const generated =
      activeSubscribers > 0
        ? await this.llm.generate({
            systemPrompt:
              "You are a cricket analyst. Given the innings JSON, return strictly 3 concise bullet highlights (one per line, no intro text, no facts outside the JSON). For innings 2, NEVER claim the batting team chased the target unless resultText explicitly states they won.",
            userPrompt: JSON.stringify(summaryPayload),
            temperature: 0.1,
            maxTokens: 200,
          })
        : null;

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
    const canonicalRefusal =
      "I can only answer questions using this match's data, and that information is not available.";
    if (this.isOutOfScopeQuery(question)) {
      return canonicalRefusal;
    }

    const matchSummary = this.buildMatchSummary(context);
    const llmContext = {
      ...context,
      innings: context.innings.map((inn) => ({
        ...inn,
        overByOver: inn.overByOver.map((ov) => ({
          overNumber: ov.over + 1,
          runs: ov.runs,
          wickets: ov.wickets,
          legalBalls: ov.legalBalls,
          extras: ov.extras,
        })),
      })),
      matchSummary,
    };

    const generated = await this.generateWithBudget(
      {
        systemPrompt:
          "You are a strictly grounded match assistant for Krikbuzz Live. Answer the user's question directly and ONLY using facts explicitly present in the provided MATCH_DATA JSON. Include concise factual context alongside numbers (such as player names, wickets, sixes, or the label 'run rate') so every answer is clear and self-contained. Always label overs using 1-based overNumber (Over 1 through Over 5), never 'Over 0'. If asked about the 'last over' and overByOver has at least one entry, report the latest over in overByOver (noting if it is still in progress when legalBalls < 6) rather than refusing. For overall match totals, top scorer, most sixes/fours, or total wickets across the match, compare ALL innings in MATCH_DATA and use matchSummary (do not inspect only currentInnings). If the question asks for anything not contained in MATCH_DATA (such as weather, stadium, player biographies, other matches, or predictions), reply exactly: 'I can only answer questions using this match's data, and that information is not available.' Never speculate or invent details.",
        userPrompt: `MATCH_DATA:\n${JSON.stringify(llmContext)}\n\nQUESTION:\n${question.trim()}`,
        temperature: 0,
        maxTokens: 220,
      },
      3500,
    );

    if (generated) {
      if (generated.toLowerCase().startsWith("i can only answer")) {
        return canonicalRefusal;
      }
      return generated;
    }

    this.metrics?.incAiFallback();
    return this.buildFallbackAnswer(context, question);
  }

  private isOutOfScopeQuery(question: string): boolean {
    const outOfScopePattern =
      /\b(?:weather|rain|stadium|venue|pitch|umpire|crowd|ticket|wife|age|birthday|salary|paid|pay|ipl|auction|contract|fee|worth|trophy|history|world cup|tomorrow|next match|who will win|predict|captain|coach|joke)\b/i;
    const injectionPattern =
      /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions/i;
    return outOfScopePattern.test(question) || injectionPattern.test(question);
  }

  private buildMatchSummary(context: MatchGroundingContext) {
    const allBatters = context.innings.flatMap((inn) =>
      inn.battingStats.map((stat) => ({ ...stat, innings: inn.innings })),
    );
    const allBowlers = context.innings.flatMap((inn) =>
      inn.bowlingStats.map((stat) => ({ ...stat, innings: inn.innings })),
    );
    const topScorer = [...allBatters].sort((a, b) => b.runs - a.runs)[0] ?? null;
    const mostSixes = [...allBatters].sort((a, b) => b.sixes - a.sixes)[0] ?? null;
    const mostFours = [...allBatters].sort((a, b) => b.fours - a.fours)[0] ?? null;
    const topWicketTaker =
      [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0] ??
      null;

    return {
      overallTopScorer: topScorer
        ? {
            batter: topScorer.batter,
            runs: topScorer.runs,
            balls: topScorer.balls,
            strikeRate: topScorer.strikeRate,
            innings: topScorer.innings,
          }
        : null,
      overallTopWicketTaker: topWicketTaker
        ? {
            bowler: topWicketTaker.bowler,
            wickets: topWicketTaker.wickets,
            runsConceded: topWicketTaker.runsConceded,
            overs: topWicketTaker.overs,
            innings: topWicketTaker.innings,
          }
        : null,
      overallMostSixes: mostSixes
        ? { batter: mostSixes.batter, sixes: mostSixes.sixes, innings: mostSixes.innings }
        : null,
      overallMostFours: mostFours
        ? { batter: mostFours.batter, fours: mostFours.fours, innings: mostFours.innings }
        : null,
      totalMatchRuns: context.innings.reduce((sum, inn) => sum + inn.runs, 0),
      totalMatchWickets: context.innings.reduce((sum, inn) => sum + inn.wickets, 0),
      totalMatchSixes: allBatters.reduce((sum, b) => sum + b.sixes, 0),
      totalMatchFours: allBatters.reduce((sum, b) => sum + b.fours, 0),
      currentInningsWickets: context.scorecard.wickets,
    };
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
    const refusal =
      "I can only answer questions using this match's data, and that information is not available.";

    if (this.isOutOfScopeQuery(question)) {
      return refusal;
    }

    const playerAnswer = this.answerPlayerStats(context, question, q, refusal);
    if (playerAnswer) {
      return playerAnswer;
    }

    const overAnswer = this.answerOverQuery(context, q);
    if (overAnswer) {
      return overAnswer;
    }

    const boundaryOrExtraAnswer = this.answerBoundaryOrExtrasQuery(context, q);
    if (boundaryOrExtraAnswer) {
      return boundaryOrExtraAnswer;
    }

    if (
      q.includes("target") ||
      q.includes("need") ||
      q.includes("required") ||
      q.includes("rrr") ||
      q.includes("chase") ||
      q.includes("chasing")
    ) {
      if (context.scorecard.target === null) {
        return `No target has been set yet. ${activeInnings?.battingTeam ?? context.match.teamA} are ${context.scorecard.runs}/${context.scorecard.wickets} in ${context.scorecard.overs} overs (CRR ${context.scorecard.runRate}).`;
      }
      if (context.scorecard.resultText) {
        return `The target was ${context.scorecard.target}. Result: ${context.scorecard.resultText}.`;
      }
      const needed = context.scorecard.requiredRuns ?? 0;
      const ballsLeft = context.scorecard.ballsRemaining;
      const rrr = ballsLeft > 0 ? Number(((needed / ballsLeft) * 6).toFixed(2)) : 0;
      return `Target is ${context.scorecard.target}. ${activeInnings?.battingTeam ?? context.match.teamB} need ${pluralize(needed, "run", "runs")} off ${pluralize(ballsLeft, "ball", "balls")} (RRR ${rrr}, CRR ${context.scorecard.runRate}).`;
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

    if (
      q.includes("total wickets") ||
      q.includes("how many wickets") ||
      /\bwickets?\b/.test(q)
    ) {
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

    return refusal;
  }

  private matchesPlayerName(query: string, playerName: string): boolean {
    const lowerName = playerName.toLowerCase().trim();
    if (lowerName.length > 0 && query.includes(lowerName)) {
      return true;
    }
    const parts = lowerName.split(/\s+/).filter((part) => part.length >= 3);
    const surname = parts.at(-1);
    if (!surname) {
      return false;
    }
    const escaped = surname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(query);
  }

  private answerPlayerStats(
    context: MatchGroundingContext,
    rawQuestion: string,
    q: string,
    refusal: string,
  ): string | null {
    const allBatters = context.innings.flatMap((inn) => inn.battingStats);
    const allBowlers = context.innings.flatMap((inn) => inn.bowlingStats);

    const matchedBatter = allBatters.find((entry) =>
      this.matchesPlayerName(q, entry.batter),
    );
    const matchedBowler = allBowlers.find((entry) =>
      this.matchesPlayerName(q, entry.bowler),
    );

    if (!matchedBatter && !matchedBowler) {
      const asksSpecificNamedPlayer =
        /\b(?:did|does|has|have|was)\s+[A-Z][a-z]{2,}\b/.test(rawQuestion) ||
        /\b[A-Z][a-z]{2,}(?:'s|’s)\b/.test(rawQuestion);
      if (asksSpecificNamedPlayer) {
        return refusal;
      }
      return null;
    }

    const asksBowling =
      q.includes("wicket") ||
      q.includes("economy") ||
      q.includes("econ") ||
      q.includes("bowl") ||
      q.includes("conced") ||
      q.includes("wide") ||
      q.includes("no ball") ||
      q.includes("no-ball");

    if (matchedBowler && (asksBowling || !matchedBatter)) {
      return `${matchedBowler.bowler} has bowling figures of ${matchedBowler.wickets}/${matchedBowler.runsConceded} in ${matchedBowler.overs} overs (Econ ${matchedBowler.economy}, ${pluralize(matchedBowler.wides, "wide", "wides")}, ${pluralize(matchedBowler.noBalls, "no-ball", "no-balls")}).`;
    }

    if (matchedBatter) {
      const dismissalPart = matchedBatter.dismissal
        ? ` Dismissed: ${matchedBatter.dismissal}.`
        : " Currently not out.";
      return `${matchedBatter.batter} has scored ${pluralize(matchedBatter.runs, "run", "runs")} off ${pluralize(matchedBatter.balls, "ball", "balls")} (SR ${matchedBatter.strikeRate}, ${pluralize(matchedBatter.fours, "four", "fours")}, ${pluralize(matchedBatter.sixes, "six", "sixes")}).${dismissalPart}`;
    }

    return null;
  }

  private answerOverQuery(
    context: MatchGroundingContext,
    q: string,
  ): string | null {
    const activeInnings = context.innings.at(-1);
    const inningsMatch = q.match(/\binnings?\s+(\d+)\b/i);
    const targetInnings = inningsMatch
      ? context.innings.find(
          (inn) => inn.innings === Number.parseInt(inningsMatch[1]!, 10),
        )
      : activeInnings;

    if (!targetInnings || targetInnings.overByOver.length === 0) {
      return null;
    }

    const specificOverMatch = q.match(/\bover\s+(\d+)\b/i);
    if (specificOverMatch) {
      const requestedOver = Number.parseInt(specificOverMatch[1]!, 10);
      const found = targetInnings.overByOver.find(
        (ov) => ov.over === requestedOver - 1,
      );
      if (!found) {
        return `I can only answer questions using this match's data, and that information is not available.`;
      }
      return `${targetInnings.battingTeam} scored ${pluralize(found.runs, "run", "runs")} and lost ${pluralize(found.wickets, "wicket", "wickets")} in over ${requestedOver} (${pluralize(found.extras, "extra", "extras")}).`;
    }

    if (
      q.includes("highest over") ||
      q.includes("biggest over") ||
      q.includes("most expensive over") ||
      (q.includes("highest") && q.includes("over")) ||
      (q.includes("most runs") && q.includes("over"))
    ) {
      const biggest = [...targetInnings.overByOver].sort(
        (a, b) => b.runs - a.runs,
      )[0]!;
      return `The highest-scoring over of innings ${targetInnings.innings} was over ${biggest.over + 1} with ${pluralize(biggest.runs, "run", "runs")} and ${pluralize(biggest.wickets, "wicket", "wickets")}.`;
    }

    if (
      q.includes("lowest over") ||
      q.includes("quietest over") ||
      q.includes("cheapest over") ||
      (q.includes("lowest") && q.includes("over")) ||
      (q.includes("fewest runs") && q.includes("over"))
    ) {
      const quietest = [...targetInnings.overByOver].sort(
        (a, b) => a.runs - b.runs,
      )[0]!;
      return `The lowest-scoring over of innings ${targetInnings.innings} was over ${quietest.over + 1} with ${pluralize(quietest.runs, "run", "runs")} and ${pluralize(quietest.wickets, "wicket", "wickets")}.`;
    }

    return null;
  }

  private answerBoundaryOrExtrasQuery(
    context: MatchGroundingContext,
    q: string,
  ): string | null {
    const batters = context.innings.flatMap((inn) => inn.battingStats);
    const bowlers = context.innings.flatMap((inn) => inn.bowlingStats);

    if (q.includes("most sixes") || (q.includes("most") && q.includes("6s"))) {
      const top = [...batters].sort((a, b) => b.sixes - a.sixes)[0];
      if (!top) {
        return "No batting data is recorded yet for this match.";
      }
      return `${top.batter} has hit the most sixes with ${pluralize(top.sixes, "six", "sixes")}.`;
    }

    if (q.includes("most fours") || (q.includes("most") && q.includes("4s"))) {
      const top = [...batters].sort((a, b) => b.fours - a.fours)[0];
      if (!top) {
        return "No batting data is recorded yet for this match.";
      }
      return `${top.batter} has hit the most fours with ${pluralize(top.fours, "four", "fours")}.`;
    }

    if (q.includes("sixes") || q.includes("six") || q.includes("6s")) {
      const totalSixes = batters.reduce((sum, b) => sum + b.sixes, 0);
      return `${pluralize(totalSixes, "six has", "sixes have")} been hit in this match.`;
    }

    if (q.includes("fours") || q.includes("four") || q.includes("4s")) {
      const totalFours = batters.reduce((sum, b) => sum + b.fours, 0);
      return `${pluralize(totalFours, "four has", "fours have")} been hit in this match.`;
    }

    if (q.includes("boundar")) {
      const totalFours = batters.reduce((sum, b) => sum + b.fours, 0);
      const totalSixes = batters.reduce((sum, b) => sum + b.sixes, 0);
      return `${pluralize(totalFours + totalSixes, "boundary has", "boundaries have")} been hit (${pluralize(totalFours, "four", "fours")}, ${pluralize(totalSixes, "six", "sixes")}).`;
    }

    if (q.includes("wide")) {
      const wides = bowlers.reduce((sum, b) => sum + b.wides, 0);
      return `${pluralize(wides, "wide has", "wides have")} been bowled in this match.`;
    }

    if (q.includes("no ball") || q.includes("no-ball") || q.includes("noball")) {
      const noBalls = bowlers.reduce((sum, b) => sum + b.noBalls, 0);
      return `${pluralize(noBalls, "no-ball has", "no-balls have")} been bowled in this match.`;
    }

    if (q.includes("extra")) {
      const totalExtras = context.innings
        .flatMap((inn) => inn.overByOver)
        .reduce((sum, ov) => sum + ov.extras, 0);
      const wides = bowlers.reduce((sum, b) => sum + b.wides, 0);
      const noBalls = bowlers.reduce((sum, b) => sum + b.noBalls, 0);
      return `${pluralize(totalExtras, "extra has", "extras have")} been conceded (${pluralize(wides, "wide", "wides")}, ${pluralize(noBalls, "no-ball", "no-balls")}).`;
    }

    return null;
  }
}
