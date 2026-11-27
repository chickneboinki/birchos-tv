import { describe, expect, it } from "vitest";
import { pickFullscreenTarget, togglePlayerFullscreen } from "@/lib/player-fullscreen";

function attachFrame(withVideo?: boolean) {
  const f = document.createElement("iframe");
  document.body.append(f);
  const doc = f.contentDocument;
  if (!doc) throw new Error("jsdom should expose a same-origin frame document");
  let video: HTMLVideoElement | null = null;
  if (withVideo !== undefined) {
    video = doc.createElement("video");
    Object.defineProperty(video, "paused", { value: !withVideo });
    Object.defineProperty(video, "readyState", { value: withVideo ? 2 : 0 });
    doc.body.append(video);
  }
  return { f, video };
}

describe("player fullscreen", () => {
  it("targets the playing video inside the relay frame", () => {
    const { f, video } = attachFrame(true);
    expect(pickFullscreenTarget(f)).toBe(video);
    f.remove();
  });

  it("falls back to the frame when there is no video", () => {
    const { f } = attachFrame();
    expect(pickFullscreenTarget(f)).toBe(f);
    expect(pickFullscreenTarget(null)).toBe(null);
    f.remove();
  });

  it("reports unsupported when the target cannot go fullscreen", async () => {
    const { f } = attachFrame(true);
    expect(await togglePlayerFullscreen(f)).toBe("unsupported");
    f.remove();
  });
});
