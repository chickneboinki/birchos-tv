import { FIRST_SERVER, LAST_SERVER, orderServers } from "@/lib/server-order";

/** Race two backups at a time; Royal Champion cannot start until all others fail. */
export async function raceBackupProviders<T>(
  providers: { id: string }[],
  attempt: (id: string, signal: AbortSignal) => Promise<T | null>,
  signal?: AbortSignal,
): Promise<T | null> {
  const ids = [...new Set(orderServers(providers).map(p => p.id).filter(id => id && id !== FIRST_SERVER))];
  const regular = ids.filter(id => !id.includes(LAST_SERVER));
  const last = ids.filter(id => id.includes(LAST_SERVER));
  const batches: string[][] = [];
  for (let i = 0; i < regular.length; i += 2) batches.push(regular.slice(i, i + 2));
  for (const id of last) batches.push([id]);
  for (const batch of batches) {
    if (signal?.aborted) return null;
    const controllers = batch.map(() => new AbortController());
    const abort = () => controllers.forEach(c => c.abort());
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const result = await Promise.any(batch.map(async (id, index) => {
        const controller = controllers[index];
        if (!controller) throw new Error("Missing backup controller");
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => { controller.abort(); reject(new Error("Backup timed out")); }, 8000);
          });
          const cancelled = new Promise<never>((_, reject) => {
            controller.signal.addEventListener("abort", () => reject(new Error("Backup cancelled")), { once: true });
          });
          const value = await Promise.race([attempt(id, controller.signal), timeout, cancelled]);
          if (value === null) throw new Error("No stream");
          return value;
        } finally { clearTimeout(timer); }
      }));
      return signal?.aborted ? null : result;
    } catch { /* both backups failed: try the next pair */ }
    finally { abort(); signal?.removeEventListener("abort", abort); }
  }
  return null;
}