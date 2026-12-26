const LAST_WICKET_NOTIFIED_KEY = "krikbuzz:last_wicket_notified_seq";
const notifiedSeqs = new Set<number>();

export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function shouldNotifyWicketSeq(matchId: string, seq: number): boolean {
  if (seq <= 0) {
    return false;
  }
  if (notifiedSeqs.has(seq)) {
    return false;
  }
  if (typeof window !== "undefined") {
    try {
      const saved = Number(
        window.localStorage.getItem(`${LAST_WICKET_NOTIFIED_KEY}:${matchId}`) ??
          "0",
      );
      if (Number.isFinite(saved) && saved >= seq) {
        return false;
      }
    } catch {
      return true;
    }
  }
  return true;
}

export function markWicketSeqNotified(matchId: string, seq: number): void {
  notifiedSeqs.add(seq);
  if (notifiedSeqs.size > 100) {
    const first = notifiedSeqs.values().next().value;
    if (typeof first === "number") {
      notifiedSeqs.delete(first);
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        `${LAST_WICKET_NOTIFIED_KEY}:${matchId}`,
        String(seq),
      );
    } catch {
      return;
    }
  }
}
