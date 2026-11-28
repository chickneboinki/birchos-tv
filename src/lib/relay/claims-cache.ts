type VerifiedClaims = { sub: string; exp: number };

/** Performance-only cache: every miss is verified, and eviction never changes access. */
export function createClaimsCache(now = Date.now) {
  const entries = new Map<string, { claims: VerifiedClaims; until: number }>();
  return async (scope: string, token: string, verify: () => Promise<VerifiedClaims | null>) => {
    // Retain only a digest, never the bearer token itself.
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${scope}\n${token}`));
    const id = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    const cached = entries.get(id);
    if (cached && cached.until > now()) return cached.claims;
    entries.delete(id);
    const claims = await verify();
    if (!claims?.sub || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now()) return null;
    for (const [key, entry] of entries) if (entry.until <= now()) entries.delete(key);
    if (entries.size >= 256) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    entries.set(id, { claims, until: Math.min(now() + 60_000, claims.exp * 1000) });
    return claims;
  };
}