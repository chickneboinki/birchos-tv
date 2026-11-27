// Fullscreen for the stream player. The relay frame is same-origin, so the
// real <video> inside the player can be asked to go fullscreen directly, which
// is what the player's own fullscreen button does. Cross-origin frames fall
// back to filling the screen with the frame itself.

type Host = HTMLElement | HTMLIFrameElement;

function sameOriginDoc(iframe: HTMLIFrameElement): Document | null {
  try { return iframe.contentDocument; } catch { return null; }
}

export function pickFullscreenTarget(iframe: HTMLIFrameElement | null): Host | null {
  if (!iframe) return null;
  const doc = sameOriginDoc(iframe);
  if (!doc) return iframe;
  const videos = Array.from(doc.querySelectorAll("video"));
  const playing = videos.find(v => !v.paused && v.readyState > 0);
  const loaded = videos.find(v => !!v.currentSrc || !!v.src || !!v.querySelector("source"));
  return playing ?? loaded ?? iframe;
}

export type FullscreenResult = "entered" | "exited" | "unsupported";

export async function togglePlayerFullscreen(iframe: HTMLIFrameElement | null): Promise<FullscreenResult> {
  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch { /* already closed */ }
    return "exited";
  }
  const target = pickFullscreenTarget(iframe);
  if (!target || typeof target.requestFullscreen !== "function") return "unsupported";
  try { await target.requestFullscreen(); return "entered"; } catch { return "unsupported"; }
}

export function onFullscreenChange(handler: () => void): () => void {
  document.addEventListener("fullscreenchange", handler);
  return () => document.removeEventListener("fullscreenchange", handler);
}
