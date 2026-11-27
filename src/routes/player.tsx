import { createFileRoute, Link } from "@tanstack/react-router";
import { StreamPlayer } from "@/components/fx/StreamPlayer";
import { Shell } from "@/components/fx/Shell";
import { OPEN_FILM_SOURCES } from "@/lib/stream-sources";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/player")({
  head: () => ({ meta: [
    { title: "Open Cinema — BirchOS TV" },
    { name: "description", content: "Watch Big Buck Bunny, the openly licensed Blender Foundation film, in the independent BirchOS TV player." },
    { property: "og:title", content: "Open Cinema — BirchOS TV" },
    { property: "og:description", content: "An openly licensed film with clean, adaptive playback on BirchOS TV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: OpenCinema,
});

function OpenCinema() {
  return <Shell><div className="mx-auto max-w-6xl py-6">
    <div className="mb-4 flex items-center justify-between gap-3"><h1 className="font-display text-2xl font-extrabold">Open Cinema</h1><Button asChild variant="outline"><Link to="/movies">Movies</Link></Button></div>
    <StreamPlayer src="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8" title="Big Buck Bunny (2008)" sources={OPEN_FILM_SOURCES} />
    <div className="mt-5"><h2 className="font-display text-xl font-extrabold">Big Buck Bunny</h2><p className="mt-1 text-sm text-muted-foreground">2008 · Animated short · Blender Foundation</p><p className="mt-3 text-sm text-muted-foreground">© Blender Foundation · <a href="https://peach.blender.org/" target="_blank" rel="noopener noreferrer" className="underline">peach.blender.org</a> · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer" className="underline">CC BY 3.0</a></p><p className="mt-2 text-xs text-muted-foreground">Stream hosting: Mux public test streams.</p></div>
  </div></Shell>;
}