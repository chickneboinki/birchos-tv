export const FIRST_SERVER = "super_barbarian";
export const LAST_SERVER = "royal_champion";

/** Start framextv embeds on Super Barbarian. */
export function withPreferredServer(src: string): string {
  if (!src.startsWith("https://framextv.cc/embed/")) return src;
  const url = new URL(src);
  if (!url.searchParams.has("provider") && !url.searchParams.has("server")) url.searchParams.set("provider", FIRST_SERVER);
  return url.toString();
}

/** Super Barbarian first, Royal Champion last, everything else keeps its order. */
export function orderServers<T>(items: T[]): T[] {
  const id = (item: T) => String(typeof item === "string" ? item : (item as { id?: unknown })?.id ?? "").toLowerCase();
  const rank = (item: T) => id(item).includes(FIRST_SERVER) ? 0 : id(item).includes(LAST_SERVER) ? 2 : 1;
  return items.map((item, index) => ({ item, index })).sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index).map(x => x.item);
}
