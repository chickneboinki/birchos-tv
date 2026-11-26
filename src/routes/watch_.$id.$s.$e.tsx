import { createFileRoute, redirect } from "@tanstack/react-router";

// Old-style episode links (/watch/<show>/<season>/<episode>) open the series player.
export const Route = createFileRoute("/watch_/$id/$s/$e")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/watch/tv/$id", params: { id: params.id }, search: { s: Number(params.s) || 1, e: Number(params.e) || 1 } });
  },
});
