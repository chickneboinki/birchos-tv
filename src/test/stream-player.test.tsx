import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { StreamPlayer } from "@/components/fx/StreamPlayer";
import type { StreamSource } from "@/lib/stream-sources";

const streams: StreamSource[] = [
  { id: "first", name: "First", url: "https://media.example.org/first.mp4", kind: "mp4" },
  { id: "backup", name: "Backup", url: "https://media.example.org/backup.mp4", kind: "mp4" },
];
describe("player source fallback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });
  it("switches after 12 seconds, then stops rather than cycling forever", () => {
    const view = render(<StreamPlayer src={streams[0]?.url ?? ""} sources={streams} title="Film" />);
    const v = view.container.querySelector("video");
    expect(v?.getAttribute("src")).toBe("https://media.example.org/first.mp4");
    act(() => vi.advanceTimersByTime(12000));
    expect(v?.getAttribute("src")).toBe("https://media.example.org/backup.mp4");
    act(() => vi.advanceTimersByTime(12000));
    expect(view.getByRole("alert")).toBeTruthy();
    act(() => vi.advanceTimersByTime(60000));
    expect(v?.getAttribute("src")).toBe("https://media.example.org/backup.mp4");
  });
  it("does not test a healthy stream's backups or treat a pause as failure", () => {
    const view = render(<StreamPlayer src={streams[0]?.url ?? ""} sources={streams} title="Film" />);
    const v = view.container.querySelector("video");
    if (!v) throw new Error("Video missing");
    Object.defineProperty(v, "duration", { configurable: true, value: 600 });
    fireEvent.canPlay(v);
    Object.defineProperty(v, "paused", { configurable: true, value: false });
    fireEvent.waiting(v);
    Object.defineProperty(v, "paused", { configurable: true, value: true });
    fireEvent.pause(v);
    fireEvent.waiting(v);
    act(() => vi.advanceTimersByTime(60000));
    expect(v.getAttribute("src")).toBe("https://media.example.org/first.mp4");
  });
  it("emits real playback position and restores it after source failure", () => {
    const listener = vi.fn(); window.addEventListener("birchos-playback", listener);
    const view = render(<StreamPlayer src={streams[0]?.url ?? ""} sources={streams} title="Film" />);
    const v = view.container.querySelector("video");
    if (!v) throw new Error("Video missing");
    Object.defineProperty(v, "duration", { configurable: true, value: 600 });
    fireEvent.canPlay(v);
    v.currentTime = 125; fireEvent.timeUpdate(v);
    expect(listener.mock.calls.at(-1)?.[0].detail).toEqual({ time: 125, duration: 600, flush: false });
    fireEvent.error(v);
    v.currentTime = 0; fireEvent.timeUpdate(v); fireEvent.pause(v);
    fireEvent.canPlay(v);
    expect(v.currentTime).toBe(125);
    expect(v.getAttribute("src")).toBe("https://media.example.org/backup.mp4");
    window.removeEventListener("birchos-playback", listener);
  });
});