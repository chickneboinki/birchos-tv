export type PlaybackAutoPrefs = {
  autoSkipIntro: boolean;
  autoSkipOutro: boolean;
  autoNextEpisode: boolean;
};

const STORAGE_KEY = "birchos_playback_auto";
const DEFAULT_PREFS: PlaybackAutoPrefs = {
  autoSkipIntro: false,
  autoSkipOutro: false,
  autoNextEpisode: false,
};

export function getPlaybackAutoPrefs(): PlaybackAutoPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlaybackAutoPrefs>;
    return {
      autoSkipIntro: Boolean(parsed.autoSkipIntro),
      autoSkipOutro: Boolean(parsed.autoSkipOutro),
      autoNextEpisode: Boolean(parsed.autoNextEpisode),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setPlaybackAutoPrefs(patch: Partial<PlaybackAutoPrefs>): PlaybackAutoPrefs {
  const next = { ...getPlaybackAutoPrefs(), ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
  return next;
}

const INTRO_RE = /\bskip\s*(intro|opening|op|recap)\b/i;
const OUTRO_RE = /\bskip\s*(outro|ending|ed|credits)\b/i;

export function matchSkipButton(label: string): "intro" | "outro" | null {
  const text = label.trim();
  if (!text || text.length > 48) return null;
  if (INTRO_RE.test(text)) return "intro";
  if (OUTRO_RE.test(text)) return "outro";
  return null;
}

const clickedAt = new WeakMap<Element, number>();

export function tryAutoSkipInDocument(doc: Document | null, prefs: PlaybackAutoPrefs): "intro" | "outro" | null {
  if (!doc || (!prefs.autoSkipIntro && !prefs.autoSkipOutro)) return null;
  const now = Date.now();
  const candidates = doc.querySelectorAll<HTMLElement>(
    'button, [role="button"], a, div[class*="skip" i], span[class*="skip" i]'
  );
  for (const el of candidates) {
    const last = clickedAt.get(el) ?? 0;
    if (now - last < 4000) continue;
    const label = el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || "";
    const kind = matchSkipButton(label);
    if (!kind) continue;
    if (kind === "intro" && !prefs.autoSkipIntro) continue;
    if (kind === "outro" && !prefs.autoSkipOutro) continue;
    const style = doc.defaultView?.getComputedStyle?.(el);
    if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) continue;
    clickedAt.set(el, now);
    el.click();
    return kind;
  }
  return null;
}

export type SkipInterval = { startTime: number; endTime: number };
export type SkipTimes = { intro?: SkipInterval; outro?: SkipInterval };

export async function fetchAnimeSkipTimes(malId: number, episode: number): Promise<SkipTimes> {
  try {
    const res = await fetch(
      `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?types[]=op&types[]=ed&episodeLength=0`
    );
    if (!res.ok) return {};
    const data = (await res.json()) as {
      found?: boolean;
      results?: Array<{ skipType?: string; interval?: { startTime?: number; endTime?: number } }>;
    };
    if (!data.found || !Array.isArray(data.results)) return {};
    const out: SkipTimes = {};
    for (const r of data.results) {
      const start = r.interval?.startTime;
      const end = r.interval?.endTime;
      if (typeof start !== "number" || typeof end !== "number" || end <= start) continue;
      if (r.skipType === "op" && !out.intro) out.intro = { startTime: start, endTime: end };
      if (r.skipType === "ed" && !out.outro) out.outro = { startTime: start, endTime: end };
    }
    return out;
  } catch {
    return {};
  }
}

export function seekRelayVideo(iframe: HTMLIFrameElement | null, targetTime: number): boolean {
  if (!iframe || !Number.isFinite(targetTime) || targetTime < 0) return false;
  try {
    const doc = iframe.contentDocument;
    if (!doc) return false;
    const videos = Array.from(doc.querySelectorAll("video"));
    const video = videos.find(v => !v.paused && v.readyState > 0) ?? videos.find(v => v.readyState > 0) ?? videos[0];
    if (!video) return false;
    video.currentTime = targetTime;
    return true;
  } catch {
    return false;
  }
}

export function computeNextEpisode(
  seasons: Array<{ season_number: number; episode_count?: number }>,
  currentSeason: number,
  currentEpisode: number,
  currentSeasonEpisodeCount?: number,
): { s: number; e: number } | null {
  const seasonInfo = seasons.find(x => x.season_number === currentSeason);
  const loadedCount = currentSeasonEpisodeCount && currentSeasonEpisodeCount > 0 ? currentSeasonEpisodeCount : 0;
  const total = loadedCount || (seasonInfo?.episode_count ?? 0);
  if (total === 0) return { s: currentSeason, e: currentEpisode + 1 };
  if (currentEpisode < total) return { s: currentSeason, e: currentEpisode + 1 };
  const nextSeason = seasons
    .filter(x => x.season_number > currentSeason)
    .sort((a, b) => a.season_number - b.season_number)[0];
  if (nextSeason) {
    return { s: nextSeason.season_number, e: 1 };
  }
  return null;
}