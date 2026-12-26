import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HIGH_PRIORITY_LOCK_MS,
  createInitialSpeechGateState,
  evaluateSpeechBatch,
  getHapticPatternForBall,
  getSfxCuePlan,
  selectCommentaryVoice,
  shouldPlayBallSfx,
  shouldSpeakCommentary,
  type VoiceLike,
} from "../lib/commentaryAudio.ts";
import {
  MATCH_FORMAT_CATALOG,
  buildDemoFormatSummary,
  getStaticFixture,
} from "../lib/matchFormats.ts";
import { stripOverPrefix } from "../lib/ballFormat.ts";
import {
  PITCH_DURATION_SEC,
  PITCH_SHOT_END_SEC,
  PitchSequenceController,
  evaluatePitchPhase,
  mapBallToPitchAnimation,
} from "../lib/pitchAnimation.ts";
import type { BallRecord } from "../types/krikbuzz.ts";

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    id: `ball-${overrides.seq}`,
    matchId: "demo",
    innings: 1,
    over: 0,
    ballInOver: 1,
    isLegal: true,
    runs: 0,
    extras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    batter: "V. Kohli",
    bowler: "M. Starc",
    commentary: null,
    createdAt: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

describe("mapBallToPitchAnimation", () => {
  it("maps dot balls to block or play-and-miss", () => {
    const block = mapBallToPitchAnimation(makeBall({ seq: 2, runs: 0 }));
    assert.equal(block.outcome, "DOT_BLOCK");
    assert.equal(block.shot, "DEFENSIVE");
    assert.equal(block.batterPlaysShot, true);
    assert.equal(block.runChanges, 0);
    assert.equal(block.lowerThirdText, null);

    const miss = mapBallToPitchAnimation(makeBall({ seq: 3, runs: 0 }));
    assert.equal(miss.outcome, "DOT_MISS");
    assert.equal(miss.shot, "MISS");
    assert.equal(miss.batterPlaysShot, true);
  });

  it("maps 1, 2, and 3 runs to clean push with exact crease changes", () => {
    for (const runs of [1, 2, 3] as const) {
      const spec = mapBallToPitchAnimation(makeBall({ seq: 10 + runs, runs }));
      assert.equal(spec.outcome, `RUN_${runs}`);
      assert.equal(spec.shot, "PUSH");
      assert.equal(spec.batterPlaysShot, true);
      assert.equal(spec.runChanges, runs);
      assert.equal(spec.lowerThirdText, null);
    }
  });

  it("maps 4 to cover drive with turf amber trail and FOUR lower-third", () => {
    const spec = mapBallToPitchAnimation(makeBall({ seq: 14, runs: 4 }));
    assert.equal(spec.outcome, "FOUR");
    assert.equal(spec.shot, "COVER_DRIVE");
    assert.equal(spec.trailStyle, "turf_amber");
    assert.equal(spec.lowerThirdText, "FOUR");
    assert.equal(spec.lowerThirdAccent, "amber");
    assert.equal(spec.isBoundary, true);
  });

  it("maps 6 to lofted swing with aerial amber trail and MAXIMUM · 6", () => {
    const spec = mapBallToPitchAnimation(makeBall({ seq: 15, runs: 6 }));
    assert.equal(spec.outcome, "SIX");
    assert.equal(spec.shot, "LOFTED");
    assert.equal(spec.trailStyle, "aerial_amber");
    assert.equal(spec.lowerThirdText, "MAXIMUM · 6");
    assert.equal(spec.lowerThirdAccent, "amber");
    assert.equal(spec.isBoundary, true);
    assert.ok(spec.aerialPeakHeight > 80);
  });

  it("maps wicket to timber or edge with crimson flash and WICKET pill", () => {
    const bowled = mapBallToPitchAnimation(
      makeBall({ seq: 20, isWicket: true, wicketType: "BOWLED" }),
    );
    assert.equal(bowled.outcome, "WICKET_TIMBER");
    assert.equal(bowled.lowerThirdText, "WICKET");
    assert.equal(bowled.lowerThirdAccent, "crimson");
    assert.equal(bowled.wicketFlash, true);

    const caught = mapBallToPitchAnimation(
      makeBall({ seq: 21, isWicket: true, wicketType: "CAUGHT" }),
    );
    assert.equal(caught.outcome, "WICKET_EDGE");
    assert.equal(caught.shot, "EDGE");
    assert.equal(caught.wicketFlash, true);
  });

  it("maps WD and NB without batter playing a shot", () => {
    const wide = mapBallToPitchAnimation(
      makeBall({ seq: 22, isLegal: false, extras: 1, extraType: "WD" }),
    );
    assert.equal(wide.outcome, "WIDE");
    assert.equal(wide.batterPlaysShot, false);
    assert.equal(wide.lowerThirdText, "WIDE");

    const nb = mapBallToPitchAnimation(
      makeBall({ seq: 23, isLegal: false, extras: 1, extraType: "NB" }),
    );
    assert.equal(nb.outcome, "NO_BALL");
    assert.equal(nb.batterPlaysShot, false);
    assert.equal(nb.lowerThirdText, "NO BALL");
  });

  it("evaluates delivery, shot, and resolve phases across 2.2s", () => {
    const spec = mapBallToPitchAnimation(makeBall({ seq: 30, runs: 6 }));
    assert.equal(evaluatePitchPhase(spec, 0.2).phase, "delivery");
    assert.equal(evaluatePitchPhase(spec, 0.8).phase, "shot");
    assert.equal(evaluatePitchPhase(spec, 1.5).phase, "resolve");
    assert.equal(evaluatePitchPhase(spec, PITCH_DURATION_SEC).phase, "idle");
  });
});

describe("PitchSequenceController", () => {
  it("dedupes balls with seq less than or equal to last seen", () => {
    const ctrl = new PitchSequenceController();
    assert.equal(
      ctrl.receive(makeBall({ seq: 5, runs: 1 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "play",
    );
    assert.equal(
      ctrl.receive(makeBall({ seq: 5, runs: 1 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "ignore",
    );
    assert.equal(
      ctrl.receive(makeBall({ seq: 3, runs: 4 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "ignore",
    );
  });

  it("defers mid-animation ball until 1.1s resolve point without stacking", () => {
    const ctrl = new PitchSequenceController();
    assert.equal(
      ctrl.receive(makeBall({ seq: 1, runs: 4 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "play",
    );
    assert.equal(ctrl.advance(0.4), null);
    assert.equal(
      ctrl.receive(makeBall({ seq: 2, runs: 1 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "defer",
    );
    assert.equal(
      ctrl.receive(makeBall({ seq: 3, runs: 6 }), {
        isHidden: false,
        isCollapsed: false,
        reducedMotion: false,
      }).action,
      "defer",
    );
    assert.equal(ctrl.advance(0.9), null);
    const next = ctrl.advance(PITCH_SHOT_END_SEC);
    assert.equal(next?.seq, 3);
    assert.equal(ctrl.hasPending(), false);
  });

  it("skips to end state when hidden, collapsed, or reduced motion", () => {
    const ctrl = new PitchSequenceController();
    for (const [idx, opts] of [
      { isHidden: true, isCollapsed: false, reducedMotion: false },
      { isHidden: false, isCollapsed: true, reducedMotion: false },
      { isHidden: false, isCollapsed: false, reducedMotion: true },
    ].entries()) {
      const res = ctrl.receive(makeBall({ seq: idx + 1, runs: 2 }), opts);
      assert.equal(res.action, "skip");
      assert.equal(ctrl.hasPending(), false);
    }
  });
});

describe("commentaryAudio voice selection and speech gating", () => {
  it("ranks en-IN male/neural, then en-GB male, then en-IN/en-GB, then default", () => {
    const allVoices: VoiceLike[] = [
      { lang: "fr-FR", name: "Default French", default: true },
      { lang: "en-GB", name: "Daniel Male" },
      { lang: "en-IN", name: "Heera Female" },
      { lang: "en-IN", name: "Prabhat Neural" },
    ];
    assert.equal(selectCommentaryVoice(allVoices)?.name, "Prabhat Neural");

    const gbMaleOnly: VoiceLike[] = [
      { lang: "en-IN", name: "Heera Female" },
      { lang: "en-GB", name: "George Male" },
    ];
    assert.equal(selectCommentaryVoice(gbMaleOnly)?.name, "George Male");

    const enGeneric: VoiceLike[] = [
      { lang: "de-DE", name: "German", default: true },
      { lang: "en-GB", name: "Kate" },
    ];
    assert.equal(selectCommentaryVoice(enGeneric)?.lang, "en-GB");

    const defaultOnly: VoiceLike[] = [
      { lang: "ja-JP", name: "Japanese", default: true },
    ];
    assert.equal(selectCommentaryVoice(defaultOnly)?.lang, "ja-JP");
    assert.equal(selectCommentaryVoice([]), null);
  });

  it("suppresses stale replay batches and speaks a live ball once", () => {
    const nowMs = Date.parse("2026-12-21T10:00:10.000Z");
    let state = createInitialSpeechGateState();

    const replayBatch = [
      makeBall({ seq: 1, runs: 4, createdAt: "2026-12-21T10:00:01.000Z" }),
      makeBall({ seq: 2, runs: 6, createdAt: "2026-12-21T10:00:04.000Z" }),
    ];
    const replayDecision = evaluateSpeechBatch(state, replayBatch, nowMs, nowMs, true);
    assert.equal(replayDecision.shouldSpeak, false);
    assert.equal(replayDecision.nextState.highestSeenSeq, 2);
    state = replayDecision.nextState;

    const liveBall = makeBall({
      seq: 3,
      runs: 1,
      createdAt: "2026-12-21T10:00:09.000Z",
    });
    const firstLive = evaluateSpeechBatch(state, [liveBall], nowMs, nowMs, true);
    assert.equal(firstLive.shouldSpeak, true);
    assert.equal(firstLive.targetSeq, 3);
    assert.equal(firstLive.priority, "NORMAL");
    state = firstLive.nextState;

    const duplicateLive = evaluateSpeechBatch(state, [liveBall], nowMs, nowMs, true);
    assert.equal(duplicateLive.shouldSpeak, false);
  });

  it("enforces HIGH priority lock and lets a new HIGH ball preempt inside the lock", () => {
    const t0 = Date.parse("2026-12-21T10:00:10.000Z");
    let state = createInitialSpeechGateState();

    const fourBall = makeBall({
      seq: 10,
      runs: 4,
      createdAt: new Date(t0).toISOString(),
    });
    const d1 = evaluateSpeechBatch(state, [fourBall], t0, t0, true);
    assert.equal(d1.shouldSpeak, true);
    assert.equal(d1.priority, "HIGH");
    assert.equal(d1.nextState.highPriorityUntil, t0 + HIGH_PRIORITY_LOCK_MS);
    state = d1.nextState;

    const t1 = t0 + 1500;
    const singleBall = makeBall({
      seq: 11,
      runs: 1,
      createdAt: new Date(t1).toISOString(),
    });
    const d2 = evaluateSpeechBatch(state, [singleBall], t1, t1, true);
    assert.equal(d2.shouldSpeak, false);
    state = d2.nextState;

    const t2 = t0 + 2000;
    const wicketBall = makeBall({
      seq: 12,
      isWicket: true,
      createdAt: new Date(t2).toISOString(),
    });
    const d3 = evaluateSpeechBatch(state, [wicketBall], t2, t2, true);
    assert.equal(d3.shouldSpeak, true);
    assert.equal(d3.priority, "HIGH");
    assert.equal(d3.targetSeq, 12);
    assert.equal(d3.nextState.highPriorityUntil, t2 + HIGH_PRIORITY_LOCK_MS);
    state = d3.nextState;

    const t3 = t2 + HIGH_PRIORITY_LOCK_MS + 100;
    const afterLock = makeBall({
      seq: 13,
      runs: 2,
      createdAt: new Date(t3).toISOString(),
    });
    const d4 = evaluateSpeechBatch(state, [afterLock], t3, t3, true);
    assert.equal(d4.shouldSpeak, true);
    assert.equal(d4.priority, "NORMAL");
    assert.equal(d4.targetSeq, 13);
  });

  it("gates speech on toggle, latest seq, dedupe, and non-empty text", () => {
    assert.equal(
      shouldSpeakCommentary({
        enabled: false,
        incomingSeq: 10,
        latestBallSeq: 10,
        lastSpokenSeq: 9,
        text: "Four!",
      }),
      false,
    );
    assert.equal(
      shouldSpeakCommentary({
        enabled: true,
        incomingSeq: 10,
        latestBallSeq: 10,
        lastSpokenSeq: 9,
        text: "Crisp cover drive for four.",
      }),
      true,
    );
  });

  it("strips leading over prefixes from commentary strings", () => {
    assert.equal(
      stripOverPrefix("4.1: R. Sharma nudges it for one."),
      "R. Sharma nudges it for one.",
    );
    assert.equal(
      stripOverPrefix("0.3 - Tight line from Starc."),
      "Tight line from Starc.",
    );
    assert.equal(
      stripOverPrefix("Cracked through cover for four."),
      "Cracked through cover for four.",
    );
  });

  it("maps 4, 6, and wicket to distinct tick-tick SFX cue plans", () => {
    const four = getSfxCuePlan({ isWicket: false, runs: 4 });
    assert.equal(four.kind, "FOUR");
    assert.equal(four.tickFrequencies.length, 2);
    assert.equal(four.hasCrowdSwell, true);

    const six = getSfxCuePlan({ isWicket: false, runs: 6 });
    assert.equal(six.kind, "SIX");
    assert.equal(six.tickFrequencies.length, 3);
    assert.ok(six.tickFrequencies[2]! > six.tickFrequencies[0]!);

    const wicket = getSfxCuePlan({ isWicket: true, runs: 0 });
    assert.equal(wicket.kind, "WICKET");
    assert.equal(wicket.tickFrequencies.length, 2);
    assert.ok(wicket.tickFrequencies[0]! > wicket.tickFrequencies[1]!);

    const dot = getSfxCuePlan({ isWicket: false, runs: 0 });
    assert.equal(dot.kind, "NONE");
    assert.equal(dot.tickFrequencies.length, 0);
  });

  it("returns exact haptic vibration patterns and deduplicates live SFX by seq", () => {
    assert.deepEqual(
      getHapticPatternForBall({ isWicket: false, runs: 4 }),
      [40, 30, 40],
    );
    assert.deepEqual(
      getHapticPatternForBall({ isWicket: false, runs: 6 }),
      [70, 40, 120],
    );
    assert.deepEqual(
      getHapticPatternForBall({ isWicket: true, runs: 0 }),
      [150, 60, 150, 60, 220],
    );
    assert.equal(getHapticPatternForBall({ isWicket: false, runs: 1 }), null);

    assert.equal(
      shouldPlayBallSfx({
        seq: 12,
        lastSfxSeq: 11,
        ball: { isWicket: false, runs: 4 },
      }),
      true,
    );
    assert.equal(
      shouldPlayBallSfx({
        seq: 12,
        lastSfxSeq: 12,
        ball: { isWicket: false, runs: 6 },
      }),
      false,
    );
    assert.equal(
      shouldPlayBallSfx({
        seq: 13,
        lastSfxSeq: 12,
        ball: { isWicket: true, runs: 0 },
      }),
      true,
    );
    assert.equal(
      shouldPlayBallSfx({
        seq: 14,
        lastSfxSeq: 12,
        ball: { isWicket: false, runs: 1 },
      }),
      false,
    );
  });
});

describe("matchFormats catalog and format summaries", () => {
  it("exposes only IND vs AUS match formats with unique ids and badges", () => {
    assert.equal(MATCH_FORMAT_CATALOG.length, 4);
    const ids = new Set(MATCH_FORMAT_CATALOG.map((item) => item.id));
    assert.equal(ids.size, 4);
    assert.equal(MATCH_FORMAT_CATALOG[0]?.isLiveDemo, true);
    for (const item of MATCH_FORMAT_CATALOG) {
      assert.equal(item.teamA, "IND");
      assert.equal(item.teamB, "AUS");
    }
    for (const item of MATCH_FORMAT_CATALOG.slice(1)) {
      const fixture = getStaticFixture(
        item.id as Exclude<typeof item.id, "demo-5ov">,
      );
      assert.ok(fixture.balls.length >= 4);
      assert.ok(fixture.inningsSummaries.length >= 1);
      assert.ok(fixture.primaryStatusLabel.length > 0);
    }
  });

  it("builds chase telemetry and RRR for demo innings 2", () => {
    const summary = buildDemoFormatSummary({
      matchId: "demo",
      status: "LIVE",
      currentInnings: 2,
      totalOvers: 5,
      lastSeq: 48,
      battingTeam: "AUS",
      bowlingTeam: "IND",
      runs: 30,
      wickets: 2,
      legalBalls: 18,
      overs: "3.0",
      runRate: 10,
      target: 77,
      requiredRuns: 47,
      ballsRemaining: 12,
      lastBallLabel: "3.0",
      currentBatter: "S. Smith",
      currentBowler: "K. Yadav",
      resultText: null,
      innings: [],
    });
    assert.equal(summary.primaryStatusLabel, "NEED 47 RUNS OFF 12 BALLS");
    assert.equal(summary.secondaryMetricLabel, "RRR 23.50 · CRR 10.00");
    assert.equal(summary.progressCurrent, 30);
    assert.equal(summary.progressTotal, 77);
  });
});
