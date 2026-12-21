import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  selectCommentaryVoice,
  shouldSpeakCommentary,
  type VoiceLike,
} from "../lib/commentaryAudio.ts";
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
    const first = ctrl.receive(makeBall({ seq: 5, runs: 1 }), {
      isHidden: false,
      isCollapsed: false,
      reducedMotion: false,
    });
    assert.equal(first.action, "play");

    const same = ctrl.receive(makeBall({ seq: 5, runs: 1 }), {
      isHidden: false,
      isCollapsed: false,
      reducedMotion: false,
    });
    assert.equal(same.action, "ignore");

    const older = ctrl.receive(makeBall({ seq: 3, runs: 4 }), {
      isHidden: false,
      isCollapsed: false,
      reducedMotion: false,
    });
    assert.equal(older.action, "ignore");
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
  it("prefers en-IN, then en-GB, then any en-*, else null", () => {
    const voicesAll: VoiceLike[] = [
      { lang: "fr-FR", name: "French" },
      { lang: "en-US", name: "US English" },
      { lang: "en-GB", name: "UK English" },
      { lang: "en-IN", name: "Indian English" },
    ];
    assert.equal(selectCommentaryVoice(voicesAll)?.lang, "en-IN");

    const voicesGb: VoiceLike[] = [
      { lang: "en-US", name: "US English" },
      { lang: "en-GB", name: "UK English" },
    ];
    assert.equal(selectCommentaryVoice(voicesGb)?.lang, "en-GB");

    const voicesEn: VoiceLike[] = [
      { lang: "de-DE", name: "German" },
      { lang: "en-AU", name: "Australian English" },
    ];
    assert.equal(selectCommentaryVoice(voicesEn)?.lang, "en-AU");

    const voicesNone: VoiceLike[] = [
      { lang: "ja-JP", name: "Japanese" },
      { lang: "es-ES", name: "Spanish" },
    ];
    assert.equal(selectCommentaryVoice(voicesNone), null);
    assert.equal(selectCommentaryVoice([]), null);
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
        incomingSeq: 9,
        latestBallSeq: 10,
        lastSpokenSeq: 8,
        text: "Old commentary",
      }),
      false,
    );
    assert.equal(
      shouldSpeakCommentary({
        enabled: true,
        incomingSeq: 10,
        latestBallSeq: 10,
        lastSpokenSeq: 10,
        text: "Duplicate commentary",
      }),
      false,
    );
    assert.equal(
      shouldSpeakCommentary({
        enabled: true,
        incomingSeq: 10,
        latestBallSeq: 10,
        lastSpokenSeq: 9,
        text: "   ",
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
});
