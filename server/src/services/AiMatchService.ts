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
  MatchScorecard,
} from "../core/types/domain.js";
import type { MatchContextBuilder } from "./MatchContextBuilder.js";

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export class AiMatchService {
  constructor(
    private readonly matches: IMatchRepository,
    private readonly summaries: IInningsSummaryRepository,
    private readonly contextBuilder: MatchContextBuilder,
    private readonly llm: ILlmProvider,
    private readonly pubSub: IPubSubBus,
    private readonly instanceId: string,
    private readonly logger: ILogger,
  ) {}

  async enrichBallCommentary(
    ball: BallRecord,
    scorecard: MatchScorecard,
  ): Promise<void> {
    const ballData = {
      seq: ball.seq,
      innings: ball.innings,
      overNumber: ball.over + 1,
      ballInOver: ball.ballInOver,
      label: `${ball.over}.${ball.ballInOver}`,
      isLegal: ball.isLegal,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      batter: ball.batter,
      bowler: ball.bowler,
      score: `${scorecard.runs}/${scorecard.wickets}`,
      overs: scorecard.overs,
      battingTeam: scorecard.battingTeam,
    };

    const generated = await this.llm.generate({
      systemPrompt:
        "You are a crisp cricket commentator. Write exactly ONE punchy sentence (max 20 words) strictly describing the provided ball JSON. Use label as the exact over.ball notation and never invent facts or alter numbers.",
      userPrompt: JSON.stringify(ballData),
      temperature: 0.3,
      maxTokens: 60,
    });

    const commentary =
      generated?.replace(/^["']|["']$/g, "").trim() ||
      this.buildFallbackCommentary(ball, scorecard);

    await this.matches.updateBallCommentary(ball.id, commentary);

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

  private buildFallbackCommentary(
    ball: BallRecord,
    scorecard: MatchScorecard,
  ): string {
    const score = `${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets}`;
    const pick = (lines: readonly string[]): string => {
      const index = Math.floor(Math.random() * lines.length);
      return lines[index] ?? lines[0]!;
    };

    if (ball.isWicket) {
      const mode = (ball.wicketType ?? "OUT").toLowerCase();
      return pick([
        `${ball.bowler} breaks through! ${ball.batter} is ${mode} and ${score}.`,
        `Big moment — ${ball.batter} walks back (${mode}) as ${ball.bowler} strikes.`,
        `Timber shaken! ${ball.bowler} gets the key scalp of ${ball.batter} (${mode}).`,
        `Out! ${ball.batter} departs (${mode}) and the fielding side erupts.`,
        `Massive breakthrough for ${ball.bowler} as ${ball.batter} goes (${mode}).`,
        `Sharp bowling from ${ball.bowler}, removing ${ball.batter} (${mode}) with the score ${score}.`,
        `Wicket falls! ${ball.batter} couldn't survive ${ball.bowler} (${mode}).`,
      ]);
    }

    if (ball.extraType === "WD") {
      return pick([
        `${ball.bowler} drifts too wide outside off, gifting ${ball.extras} extra.`,
        `Loose line from ${ball.bowler} and the umpire signals a wide.`,
        `Dragged down leg by ${ball.bowler}, extra run added (${score}).`,
        `Too far outside off stump from ${ball.bowler}, wide called immediately.`,
        `Strays off the tramlines — bonus run from ${ball.bowler}.`,
        `Costly extra from ${ball.bowler}, pushing the total to ${score}.`,
      ]);
    }

    if (ball.extraType === "NB") {
      return pick([
        `Overstepped by ${ball.bowler}! No ball plus ${ball.runs} off the bat.`,
        `Costly front-foot mistake from ${ball.bowler}, ${ball.runs} scored off it.`,
        `No ball called against ${ball.bowler}; ${ball.batter} adds ${ball.runs} to the tally.`,
        `Siren sounds for a no ball from ${ball.bowler}, pushing ${score}.`,
        `Extra delivery coming up after ${ball.bowler} oversteps with ${ball.runs} taken.`,
        `Free run and another ball after ${ball.bowler} misses the popping crease.`,
      ]);
    }

    if (ball.runs === 6) {
      return pick([
        `${ball.batter} clears the ropes cleanly off ${ball.bowler} for six.`,
        `High, handsome, and gone — ${ball.batter} sends ${ball.bowler} into the stands.`,
        `Full swing of the arc from ${ball.batter}, sailing over long-on for six.`,
        `Picked up effortlessly by ${ball.batter} and deposited beyond the boundary.`,
        `Launched deep into the night sky by ${ball.batter} off ${ball.bowler}.`,
        `Pure timing from ${ball.batter}, maximum added as ${score}.`,
        `Right out of the screws — ${ball.batter} punishes ${ball.bowler} for six.`,
      ]);
    }

    if (ball.runs === 4) {
      return pick([
        `Cracked through extra cover by ${ball.batter} for a crisp boundary.`,
        `${ball.batter} leans into the drive and finds the gap off ${ball.bowler} for four.`,
        `Races across the outfield — effortless timing from ${ball.batter} for four.`,
        `Too full from ${ball.bowler}, pierced straight past mid-off for four.`,
        `Pure placement by ${ball.batter}, beating the diving ring fielder to the rope.`,
        `Slashed behind square by ${ball.batter} and it rattles the boards for four.`,
        `Glorious stroke from ${ball.batter}, moving ${score} along nicely.`,
      ]);
    }

    if (ball.runs === 3) {
      return pick([
        `Driven deep into the pocket by ${ball.batter} — brilliant running for three.`,
        `Threaded past cover by ${ball.batter}, chased down at the rope for three.`,
        `Punched in front of square and they sprint back for a hard-earned three.`,
        `Great awareness between the wickets as ${ball.batter} collects three off ${ball.bowler}.`,
        `Timed cleanly into the outfield, cut off just inside the cushion for three.`,
        `Three crucial runs pushed through the gap by ${ball.batter} (${score}).`,
      ]);
    }

    if (ball.runs === 2) {
      return pick([
        `Tucked neatly into mid-wicket by ${ball.batter}, coming back cleanly for two.`,
        `Soft hands into the gap allow ${ball.batter} to turn one into two.`,
        `Placed wide of long-on off ${ball.bowler}, an easy brace taken.`,
        `Quick calling from ${ball.batter} secures a brisk pair of runs.`,
        `Worked behind square with nimble footwork for two more (${score}).`,
        `Comfortable couple into deep cover as ${ball.batter} keeps the tempo up.`,
        `Alert running from ${ball.batter} turns a tidy drive off ${ball.bowler} into two.`,
      ]);
    }

    if (ball.runs === 1) {
      return pick([
        `${ball.batter} nudges it off the hips to rotate strike.`,
        `Tapped gently to mid-on for a sharp single off ${ball.bowler}.`,
        `Angled into the off-side pocket, easy one taken by ${ball.batter}.`,
        `Smart strike rotation from ${ball.batter} as ${score}.`,
        `Worked through square leg, keeping the scoreboard ticking with a single.`,
        `Guided softly toward third man for one quick run.`,
        `Dropped at the feet and dashed through for a brisk single.`,
        `Clean push into cover off ${ball.bowler}, one added to the total.`,
      ]);
    }

    return pick([
      `Tight line from ${ball.bowler}, defended solidly back down the pitch.`,
      `${ball.batter} plays and misses past a sharp delivery from ${ball.bowler}.`,
      `No run there — crisp fielding cuts off ${ball.batter}'s punch.`,
      `Good length and straight, forcing a watchful block from ${ball.batter}.`,
      `Beaten for pace outside off by ${ball.bowler}, dot ball builds pressure.`,
      `Pushed straight to point, no single on offer for ${ball.batter}.`,
      `Tidy channel bowling from ${ball.bowler}, keeping ${score} right where it is.`,
      `Leaves it calmly outside off as ${ball.bowler} completes another dot.`,
    ]);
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

    if (q.includes("best bowler") || q.includes("leading bowler") || /\bbowler\b/.test(q)) {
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
