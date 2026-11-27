import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type Hls from "hls.js";
import { Captions, Expand, LoaderCircle, Pause, PictureInPicture2, Play, RotateCcw, Server, Settings2, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/progress";
import { isDirectMediaUrl, nextUntriedSource, resumePosition, SOURCE_TIMEOUT_MS, sourcesFor, type SourceStatus, type StreamSource } from "@/lib/stream-sources";

type Props = { src: string; title: string; poster?: string | undefined; sources?: StreamSource[]; videoRef?: { current: HTMLVideoElement | null } };

export function StreamPlayer({ src, title, poster, sources: supplied, videoRef }: Props) {
  const sources = useMemo(() => (supplied ?? sourcesFor(src)).filter(s => isDirectMediaUrl(s.url)), [src, supplied]);
  const video = useRef<HTMLVideoElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const engine = useRef<Hls | null>(null);
  const tried = useRef(new Set<string>());
  const position = useRef(resumePosition(src));
  const wantPlay = useRef(true);
  const playbackReady = useRef(false);
  const [active, setActive] = useState<StreamSource | undefined>(sources[0]);
  const [attempt, setAttempt] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, SourceStatus>>({});
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [panel, setPanel] = useState<"servers" | "settings" | null>(null);
  const [levels, setLevels] = useState<{ index: number; height: number; bitrate: number }[]>([]);
  const [quality, setQuality] = useState(-1);
  const [actualQuality, setActualQuality] = useState(0);
  const [audioTracks, setAudioTracks] = useState<{ index: number; name: string }[]>([]);
  const [audio, setAudio] = useState(-1);
  const [caption, setCaption] = useState(-1);
  const [rate, setRate] = useState(1);
  const rateRef = useRef(rate); rateRef.current = rate;

  useEffect(() => {
    tried.current.clear(); position.current = resumePosition(src); wantPlay.current = true;
    setActive(sources[0]); setStatuses({}); setPhase("loading"); setMessage(""); setTime(0); setDuration(0); setAttempt(n => n + 1);
  }, [src, sources]);

  useEffect(() => {
    const v = video.current;
    if (!v || !active) return;
    playbackReady.current = false;
    const savedPosition = position.current;
    let disposed = false, failed = false, restored = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let hls: Hls | null = null;
    tried.current.add(active.id);
    setPhase("loading"); setMessage(""); setLevels([]); setQuality(-1); setActualQuality(0); setAudioTracks([]); setAudio(-1); setCaption(-1);
    setStatuses(s => ({ ...s, [active.id]: "Connecting" }));
    const fail = () => {
      if (disposed || failed) return;
      failed = true; clearTimeout(timeout);
      setStatuses(s => ({ ...s, [active.id]: "Unavailable" }));
      const next = nextUntriedSource(sources, tried.current);
      if (next) { setActive(next); setAttempt(n => n + 1); }
      else { setPhase("error"); setPlaying(false); setMessage("No server could play this stream. Try again later."); }
    };
    const armTimeout = () => { clearTimeout(timeout); timeout = setTimeout(fail, SOURCE_TIMEOUT_MS); };
    const ready = () => {
      if (disposed || failed) return;
      clearTimeout(timeout); setPhase("ready"); setDuration(Number.isFinite(v.duration) ? v.duration : 0);
      setActualQuality(v.videoHeight);
      setStatuses(s => ({ ...s, [active.id]: "Connected" }));
      if (!restored) {
        restored = true;
        if (savedPosition > 0 && Number.isFinite(v.duration)) v.currentTime = Math.min(savedPosition, Math.max(0, v.duration - 0.1));
        playbackReady.current = true;
        v.playbackRate = rateRef.current;
        if (wantPlay.current) void v.play().catch(() => { if (!disposed) { setPlaying(false); setMessage("Press play to start."); } });
      }
    };
    const waiting = () => { if (!v.paused && !v.ended) { setPhase("loading"); armTimeout(); } };
    const paused = () => { if (restored) { clearTimeout(timeout); setPhase("ready"); } };
    const progress = () => { if (!v.paused && v.readyState >= 3) { clearTimeout(timeout); setPhase("ready"); } };
    v.addEventListener("canplay", ready); v.addEventListener("error", fail); v.addEventListener("waiting", waiting); v.addEventListener("timeupdate", progress); v.addEventListener("pause", paused);
    armTimeout();
    if (active.kind === "hls") {
      void import("hls.js").then(({ default: HlsEngine }) => {
        if (disposed) return;
        if (HlsEngine.isSupported()) {
          hls = new HlsEngine({ maxBufferLength: 20, maxMaxBufferLength: 40, capLevelToPlayerSize: false, startLevel: -1 });
          engine.current = hls;
          let networkRecovered = false, mediaRecovered = false;
          hls.on(HlsEngine.Events.MANIFEST_PARSED, () => {
            if (disposed || !hls) return;
            setLevels(hls.levels.map((l, index) => ({ index, height: l.height, bitrate: l.bitrate })).sort((a, b) => b.height - a.height || b.bitrate - a.bitrate));
          });
          hls.on(HlsEngine.Events.AUDIO_TRACKS_UPDATED, () => {
            if (!hls || disposed) return;
            setAudioTracks(hls.audioTracks.map((t, index) => ({ index, name: t.name || t.lang || `Audio ${index + 1}` })));
            setAudio(hls.audioTrack);
          });
          hls.on(HlsEngine.Events.LEVEL_SWITCHED, (_, data) => { if (hls && !disposed) setActualQuality(hls.levels[data.level]?.height ?? 0); });
          hls.on(HlsEngine.Events.ERROR, (_, data) => {
            if (!data.fatal || !hls || disposed) return;
            if (data.type === HlsEngine.ErrorTypes.NETWORK_ERROR && !networkRecovered) { networkRecovered = true; hls.startLoad(); armTimeout(); }
            else if (data.type === HlsEngine.ErrorTypes.MEDIA_ERROR && !mediaRecovered) { mediaRecovered = true; hls.recoverMediaError(); armTimeout(); }
            else fail();
          });
          hls.loadSource(active.url); hls.attachMedia(v);
        } else if (v.canPlayType("application/vnd.apple.mpegurl")) { v.src = active.url; v.load(); }
        else fail();
      }).catch(fail);
    } else { v.src = active.url; v.load(); }
    return () => {
      disposed = true; playbackReady.current = false; clearTimeout(timeout);
      v.removeEventListener("canplay", ready); v.removeEventListener("error", fail); v.removeEventListener("waiting", waiting); v.removeEventListener("timeupdate", progress); v.removeEventListener("pause", paused);
      hls?.destroy(); engine.current = null; v.pause(); v.removeAttribute("src"); v.load();
    };
  }, [active, attempt, sources]);

  const publishTime = (flush: boolean) => {
    const v = video.current; if (!v || !playbackReady.current) return;
    position.current = v.currentTime; setTime(v.currentTime); setDuration(Number.isFinite(v.duration) ? v.duration : 0);
    window.dispatchEvent(new CustomEvent("birchos-playback", { detail: { time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0, flush } }));
  };
  const toggle = () => {
    const v = video.current; if (!v || !active || phase === "error") return;
    if (v.paused) { wantPlay.current = true; void v.play().then(() => setMessage("")).catch(() => setMessage("Playback could not start. Try another server.")); }
    else { wantPlay.current = false; v.pause(); }
  };
  const seek = (value: number) => { const v = video.current; if (v && Number.isFinite(v.duration)) { v.currentTime = Math.min(Math.max(0, value), v.duration); publishTime(true); } };
  const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); else void container.current?.requestFullscreen().catch(() => setMessage("Fullscreen isn’t available on this device.")); };
  const selectSource = (s: StreamSource) => { tried.current.delete(s.id); setActive(s); setAttempt(n => n + 1); setPanel(null); };
  const retry = () => { tried.current.clear(); setStatuses({}); setActive(sources[0]); setAttempt(n => n + 1); };
  const changeCaptions = (index: number) => { const v = video.current; if (!v) return; Array.from(v.textTracks).forEach((t, i) => { t.mode = i === index ? "showing" : "disabled"; }); setCaption(index); };

  return <div ref={container} className="birch-player relative isolate w-full aspect-video min-h-64 overflow-hidden rounded-lg border border-border bg-player-background text-player-foreground focus-within:ring-1 focus-within:ring-accent" onKeyDown={e => {
    if ((e.target as HTMLElement).closest("input,select,button,a")) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
    if (e.key === "ArrowRight") { e.preventDefault(); seek(time + 10); }
    if (e.key === "ArrowLeft") { e.preventDefault(); seek(time - 10); }
    if (e.key === "Escape") setPanel(null);
  }} tabIndex={0} aria-label={`${title} player`}>
    <video ref={el => { video.current = el; if (videoRef) videoRef.current = el; }} className="absolute inset-0 size-full object-contain" poster={poster} playsInline preload="metadata" onClick={toggle} onTimeUpdate={() => publishTime(false)} onPause={() => { setPlaying(false); publishTime(true); }} onPlay={() => { setPlaying(true); setMessage(""); }} onEnded={() => { setPlaying(false); wantPlay.current = false; publishTime(true); }} onSeeked={() => publishTime(true)} onVolumeChange={() => { if (video.current) { setVolume(video.current.volume); setMuted(video.current.muted); } }}>
      {active?.subtitles?.map(t => <track key={t.url} kind="subtitles" label={t.label} srcLang={t.language} src={t.url} />)}
    </video>
    <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-player-background/90 to-transparent" />
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-4">
      <div className="min-w-0"><p className="text-[10px] font-bold text-player-muted">● YOU’RE WATCHING</p><p className="mt-1 truncate text-sm sm:text-base font-display font-extrabold">{title}</p></div>
      <Button variant="outline" size="sm" className="max-w-[48%] rounded-full bg-player-background/75 border-player-border text-player-foreground hover:bg-player-panel" onClick={() => setPanel(p => p === "servers" ? null : "servers")} aria-expanded={panel === "servers"} aria-label="Select server"><span className={`size-1.5 shrink-0 rounded-full ${phase === "ready" ? "bg-player-success" : "bg-player-muted"}`} /><span className="truncate">{active?.name ?? "No servers"}</span><Server /></Button>
    </div>
    {!sources.length ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"><Server className="size-7 text-player-muted" /><p className="font-semibold">No authorized stream available for this title.</p><Button asChild variant="outline" className="bg-player-panel text-player-foreground border-player-border"><Link to="/player">Open films</Link></Button></div>
    : phase === "error" ? <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"><p className="text-sm">{message}</p><Button variant="outline" className="bg-player-panel text-player-foreground border-player-border" onClick={retry}><RotateCcw />Retry</Button></div>
    : <>
      {phase === "loading" && <div className="pointer-events-none absolute inset-0 grid place-content-center gap-3 text-center"><LoaderCircle className="mx-auto size-8 motion-safe:animate-spin" /><p className="text-xs">Connecting to {active?.name}…</p></div>}
      {phase === "ready" && !playing && <Button variant="outline" size="icon" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-player-background/70 border-player-border text-player-foreground hover:bg-player-panel" onClick={toggle} aria-label="Play video"><Play className="size-6" /></Button>}
      {message && phase === "ready" && <p role="status" className="absolute inset-x-4 bottom-24 text-center text-xs text-player-muted">{message}</p>}
    </>}
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-player-background via-player-background/90 to-transparent px-3 pt-8 pb-2 sm:px-4">
      <input aria-label="Seek" type="range" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} disabled={!duration} onChange={e => seek(Number(e.target.value))} className="block h-3 w-full accent-accent" />
      <div className="mt-1 flex items-center gap-0.5 sm:gap-1">
        <Control label={playing ? "Pause" : "Play"} onClick={toggle} disabled={!active || phase === "error"}>{playing ? <Pause /> : <Play />}</Control>
        <Control label={muted ? "Unmute" : "Mute"} onClick={() => { if (video.current) video.current.muted = !muted; }}>{muted || volume === 0 ? <VolumeX /> : <Volume2 />}</Control>
        <input aria-label="Volume" type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={e => { if (video.current) { video.current.volume = Number(e.target.value); video.current.muted = false; } }} className="hidden sm:block w-16 h-3 accent-accent" />
        <span className="min-w-0 mr-auto px-1 text-[10px] sm:text-xs font-semibold tabular-nums whitespace-nowrap">{fmt(time)} / {fmt(duration)}</span>
        {actualQuality > 0 && <span className="hidden sm:inline text-[10px] text-player-muted">{actualQuality}p</span>}
        <Control label="Subtitles" disabled={!active?.subtitles?.length} onClick={() => changeCaptions(caption < 0 ? 0 : -1)}><Captions /></Control>
        <Control label="Playback settings" onClick={() => setPanel(p => p === "settings" ? null : "settings")}><Settings2 /></Control>
        <Control label="Picture in picture" onClick={() => { const v = video.current; if (!v || !document.pictureInPictureEnabled) { setMessage("Picture in picture isn’t available on this device."); return; } if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {}); else void v.requestPictureInPicture().catch(() => setMessage("Picture in picture isn’t available yet.")); }}><PictureInPicture2 /></Control>
        <Control label="Fullscreen" onClick={fullscreen}><Expand /></Control>
      </div>
    </div>
    {panel && <div role="dialog" aria-label={panel === "servers" ? "Servers" : "Playback settings"} className="absolute right-2 top-14 bottom-16 w-[min(310px,calc(100%-16px))] overflow-y-auto rounded-lg border border-player-border bg-player-panel p-2 text-xs shadow-lg">
      <div className="flex items-center justify-between px-2 pb-1"><p className="text-[10px] font-bold text-player-muted">{panel === "servers" ? "SELECT SERVER" : "PLAYBACK SETTINGS"}</p><Control label="Close panel" onClick={() => setPanel(null)}><X /></Control></div>
      {panel === "servers" ? <div className="space-y-1">{sources.length === 0 ? <p className="p-3 text-player-muted">No sources connected.</p> : sources.map(s => <Button key={s.id} variant="ghost" className={`h-auto min-h-10 w-full justify-between gap-2 rounded-md px-2 text-xs text-player-foreground hover:bg-player-background ${active?.id === s.id ? "border border-player-border bg-player-background" : ""}`} onClick={() => selectSource(s)}><span className="truncate">{s.name}</span><span className={`shrink-0 text-[10px] ${statuses[s.id] === "Connected" ? "text-player-success" : "text-player-muted"}`}>{statuses[s.id] ?? "Not checked"}</span></Button>)}</div>
      : <div className="space-y-4 px-2 pb-2">
        <label className="block">Quality<select aria-label="Quality" value={quality} onChange={e => { const n = Number(e.target.value); setQuality(n); if (engine.current) engine.current.currentLevel = n; }} className="mt-2 w-full rounded-md border border-player-border bg-player-background p-2"><option value={-1}>Auto · Best for your connection</option>{levels.map(l => <option key={l.index} value={l.index}>{l.height}p{l.height >= 2160 ? " · 4K" : ""}</option>)}</select></label>
        <label className="block">Playback speed<select aria-label="Playback speed" value={rate} onChange={e => { const n = Number(e.target.value); setRate(n); if (video.current) video.current.playbackRate = n; }} className="mt-2 w-full rounded-md border border-player-border bg-player-background p-2">{[0.5, 0.75, 1, 1.25, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}</select></label>
        <label className="block">Subtitles<select aria-label="Subtitle language" value={caption} onChange={e => changeCaptions(Number(e.target.value))} className="mt-2 w-full rounded-md border border-player-border bg-player-background p-2"><option value={-1}>Off</option>{active?.subtitles?.map((t, i) => <option key={t.url} value={i}>{t.label}</option>)}</select></label>
        {audioTracks.length > 1 && <label className="block">Audio<select aria-label="Audio language" value={audio} onChange={e => { const n = Number(e.target.value); setAudio(n); if (engine.current) engine.current.audioTrack = n; }} className="mt-2 w-full rounded-md border border-player-border bg-player-background p-2">{audioTracks.map(t => <option key={t.index} value={t.index}>{t.name}</option>)}</select></label>}
        {quality === -1 && <p className="text-player-muted">{actualQuality ? `Playing at ${actualQuality}p` : "Waiting for video"}</p>}
      </div>}
    </div>}
  </div>;
}

function Control({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <Button variant="ghost" size="icon" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="size-8 shrink-0 text-player-foreground hover:bg-player-panel">{children}</Button>;
}