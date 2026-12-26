import { apiClient } from "@/lib/apiClient";
import {
  markWicketSeqNotified,
  shouldNotifyWicketSeq,
  urlBase64ToUint8Array,
} from "@/lib/pushHelpers";

export { markWicketSeqNotified, shouldNotifyWicketSeq, urlBase64ToUint8Array };

const PUSH_MODE_KEY = "krikbuzz:push_mode";

export function isWebPushActive(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(PUSH_MODE_KEY) === "webpush";
  } catch {
    return false;
  }
}

function setPushMode(mode: "webpush" | "local" | null): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (!mode) {
      window.localStorage.removeItem(PUSH_MODE_KEY);
      return;
    }
    window.localStorage.setItem(PUSH_MODE_KEY, mode);
  } catch {
    return;
  }
}

export async function subscribeWicketPush(
  matchId: string,
): Promise<"webpush" | "local"> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    setPushMode("local");
    return "local";
  }

  try {
    const keyInfo = await apiClient.getVapidPublicKey();
    if (!keyInfo.enabled || !keyInfo.publicKey) {
      setPushMode("local");
      return "local";
    }

    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyInfo.publicKey),
      }));

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      setPushMode("local");
      return "local";
    }

    await apiClient.subscribePush({
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
      matchId,
    });
    setPushMode("webpush");
    return "webpush";
  } catch {
    setPushMode("local");
    return "local";
  }
}

export async function unsubscribeWicketPush(): Promise<void> {
  setPushMode(null);
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return;
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    if (!existing) {
      return;
    }
    const endpoint = existing.endpoint;
    await existing.unsubscribe().catch(() => false);
    await apiClient.unsubscribePush(endpoint).catch(() => undefined);
  } catch {
    return;
  }
}
