import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  markWicketSeqNotified,
  shouldNotifyWicketSeq,
  urlBase64ToUint8Array,
} from "../lib/pushHelpers.ts";

describe("pushClient helpers", () => {
  it("decodes URL-safe base64 VAPID keys into Uint8Array", () => {
    const bytes = urlBase64ToUint8Array("AQAB");
    assert.deepEqual(Array.from(bytes), [1, 0, 1]);
  });

  it("deduplicates wicket notifications by seq", () => {
    assert.equal(shouldNotifyWicketSeq("demo", 0), false);
    assert.equal(shouldNotifyWicketSeq("demo", 42), true);
    markWicketSeqNotified("demo", 42);
    assert.equal(shouldNotifyWicketSeq("demo", 42), false);
    assert.equal(shouldNotifyWicketSeq("demo", 43), true);
  });
});
