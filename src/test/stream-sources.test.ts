import { describe, expect, it } from "vitest";
import { isDirectMediaUrl, nextUntriedSource, sourcesFor, resumePosition, OPEN_FILM_SOURCES } from "@/lib/stream-sources";

describe("independent stream sources", () => {
  it("never treats an embed page as playable media", () => {
    expect(isDirectMediaUrl("https://framextv.cc/embed/42009")).toBe(false);
    expect(sourcesFor("https://framextv.cc/embed/42009")).toEqual([]);
  });
  it("maps the openly licensed movie without fetching its former embed", () => {
    expect(sourcesFor("https://framextv.cc/embed/10378")).toEqual(OPEN_FILM_SOURCES);
  });
  it("moves to the next untried stream and stops when exhausted", () => {
    expect(nextUntriedSource(OPEN_FILM_SOURCES, new Set(["mux-bbb"]))?.id).toBe("mux-bbb-backup");
    expect(nextUntriedSource(OPEN_FILM_SOURCES, new Set(["mux-bbb", "mux-bbb-backup"]))).toBeUndefined();
  });
  it("rejects scripts, insecure URLs and URL credentials", () => {
    expect(isDirectMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isDirectMediaUrl("http://example.org/movie.mp4")).toBe(false);
    expect(isDirectMediaUrl("https://user:password@example.org/movie.mp4")).toBe(false);
    expect(isDirectMediaUrl("https://example.org/movie.m3u8?token=abc")).toBe(true);
  });
  it("preserves episode resume position, rejecting invalid values", () => {
    expect(resumePosition("https://framextv.cc/embed/42009/4/1?progress=125")).toBe(125);
    expect(resumePosition("https://framextv.cc/embed/42009?t=Infinity")).toBe(0);
  });
});