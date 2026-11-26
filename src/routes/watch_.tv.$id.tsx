import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { tmdb } from "@/lib/tmdb.functions";
import { WatchView } from "@/components/fx/WatchView";

export const Route = createFileRoute("/watch_/tv/$id")({
  validateSearch: (s: Record<string, unknown>) => ({ s: Number(s["s"]) || 1, e: Number(s["e"]) || 1 }),
  head: () => ({ meta: [{ title: "Watch Series — BirchOS TV" }, { name: "description", content: "Stream TV episodes in HD on BirchOS TV." }, { property: "og:title", content: "Watch Series — BirchOS TV" }, { property: "og:description", content: "Stream TV episodes in HD on BirchOS TV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: WatchTv,
});

function WatchTv() {
  const { id } = Route.useParams();
  const { s, e } = Route.useSearch();
  const show = useQuery({ queryKey: ["detail", "tv", id], queryFn: () => tmdb({ data: { path: `/tv/${id}`, params: { append_to_response: "credits,videos,recommendations" } } }) });
  const season = useQuery({ queryKey: ["season", id, s], queryFn: () => tmdb({ data: { path: `/tv/${id}/season/${s}` } }) });
  const seasons = (show.data?.seasons ?? []).filter((x: any) => x.season_number > 0);
  return (
    <WatchView id={id} type="tv" s={s} e={e} sub={`S${s} · E${e}`} src={`https://framextv.cc/embed/${id}/${s}/${e}?autoplay=1`}>
        <div className="flex gap-2 overflow-x-auto mt-8">
          {seasons.map((x: any) => <Link key={x.id} to="/watch/tv/$id" params={{ id }} search={{ s: x.season_number, e: 1 }} className={`h-9 px-4 shrink-0 inline-flex items-center rounded-full text-sm font-semibold ${x.season_number === s ? "bg-foreground text-background" : "bg-secondary"}`}>Season {x.season_number}</Link>)}
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-6">
          {(season.data?.episodes ?? []).map((ep: any) => (
            <Link key={ep.id} to="/watch/tv/$id" params={{ id }} search={{ s, e: ep.episode_number }} className={`flex gap-3 p-2 rounded-2xl ${ep.episode_number === e ? "bg-secondary" : "hover:bg-secondary/60"}`}>
              <div className="w-32 aspect-video rounded-xl overflow-hidden bg-muted shrink-0">{ep.still_path && <img src={`https://image.tmdb.org/t/p/w300${ep.still_path}`} alt="" className="w-full h-full object-cover" loading="lazy" />}</div>
              <div className="min-w-0"><p className="text-sm font-semibold truncate">{ep.episode_number}. {ep.name}</p><p className="text-xs text-muted-foreground line-clamp-2">{ep.overview}</p></div>
            </Link>
          ))}
        </div>
    </WatchView>
  );
}
