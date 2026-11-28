<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Keep the native launcher adapter in `src/lib/launcher.ts`; send media rows only, never auth tokens, to the APK bridge.
- Relay video events supply playback position; do not estimate progress from time spent on the watch page, which includes paused and failed playback.
- Keep launcher compatibility patches under `launcher-update/` and apply them in the external launcher's build; this web project remains TanStack Start.
- Keep imported header breakpoint overrides in global CSS so all imported content pages retain the same navigation behavior without duplicating changes.
- Route framextv playback through Birch Relay so provider ordering and popup protection apply before external player scripts run.
- Warm Relay during signed-in idle time without fetching titles, and pass media bodies through without full buffering so startup avoids extra work and memory.
- Race at most two backup providers per batch with cancellation and timeouts; reserve the last-ranked provider for its own final batch to preserve backup priority.
- Cache only verified relay claims by token digest for at most 60 seconds and never past JWT expiry, capped at 256 entries per worker; this is disposable acceleration, not durable auth state.
