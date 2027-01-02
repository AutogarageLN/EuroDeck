export const FEED_SEEN_EVENT = "eurodeck:feed-seen";

export function notifyFeedSeen(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(FEED_SEEN_EVENT));
  }
}
