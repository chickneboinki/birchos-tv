/** Direct, authorized media only. Never run provider HTML or scripts in the player. */
export type StreamSource = {
  id: string;
  name: string;
  url: string;
  kind: "hls" | "mp4";
  subtitles?: { label: string; language: string; url: string }[];
};
export type SourceStatus = "Not checked" | "Connecting" | "Connected" | "Unavailable";
export const SOURCE_TIMEOUT_MS = 12000;

export const OPEN_FILM_SOURCES: StreamSource[] = [
  { id: "mux-bbb", name: "Mux · Adaptive", url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", kind: "hls" },
  { id: "mux-bbb-backup", name: "Mux · Fixed rendition", url: "https://test-streams.mux.dev/x36xhzz/url_6/193039199_mp4_h264_aac_hq_7.m3u8", kind: "hls" },
];

// Both endpoints serve the same openly licensed film, not two independent hosts.
// Keep commercial title mappings empty until an authorized provider is supplied.
const catalog: Record<string, StreamSource[]> = { "movie:10378": OPEN_FILM_SOURCES };

export function isDirectMediaUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && /\.(m3u8|mp4|m4v|webm)$/i.test(u.pathname);
  } catch { return false; }
}

/** Legacy embed URLs are identifiers only; they are never fetched or embedded. */
export function sourcesFor(src: string): StreamSource[] {
  if (isDirectMediaUrl(src)) return [{ id: "direct", name: "Direct stream", url: src, kind: new URL(src).pathname.endsWith(".m3u8") ? "hls" : "mp4" }];
  try {
    const u = new URL(src);
    if (u.hostname !== "framextv.cc") return [];
    const [, embed, id, season, episode] = u.pathname.split("/");
    if (embed !== "embed" || !id) return [];
    return catalog[season ? `tv:${id}:${season}:${episode ?? "1"}` : `movie:${id}`] ?? [];
  } catch { return []; }
}

export function nextUntriedSource(sources: StreamSource[], tried: ReadonlySet<string>): StreamSource | undefined {
  return sources.find(s => !tried.has(s.id) && isDirectMediaUrl(s.url));
}

export function resumePosition(src: string): number {
  try {
    const p = new URL(src).searchParams;
    const n = Number(p.get("progress") ?? p.get("t") ?? 0);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  } catch { return 0; }
}