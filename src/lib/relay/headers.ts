const DROP_REQUEST = new Set([
  "host", "connection", "content-length", "accept-encoding", "transfer-encoding",
  "upgrade", "keep-alive", "proxy-connection", "te", "trailer", "proxy-authorization",
]);

const DROP_RESPONSE = new Set([
  "content-encoding", "transfer-encoding", "connection", "keep-alive",
  "content-security-policy", "content-security-policy-report-only", "x-frame-options",
  "cross-origin-opener-policy", "cross-origin-embedder-policy", "cross-origin-resource-policy",
]);

/** Native Safari media loading needs the size and range of unchanged bytes. */
export function relayResponseHeaders(headers: Headers): [string, string][] {
  const encoding = headers.get("content-encoding")?.toLowerCase();
  const decoded = !!encoding && encoding !== "identity";
  const out: [string, string][] = [];
  headers.forEach((value, name) => {
    if (DROP_RESPONSE.has(name) || name === "set-cookie") return;
    // fetch decodes compressed bodies: their original length is no longer valid.
    if (name === "content-length" && decoded) return;
    out.push([name, value]);
  });
  for (const cookie of headers.getSetCookie()) out.push(["set-cookie", cookie]);
  return out;
}

/** Preserve provider credentials and browser metadata, never the app's credentials. */
export function upstreamHeaders(entries: [string, string][], appToken: string, appKey: string, target?: URL): Headers {
  const headers = new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36" });
  for (const [name, value] of entries) {
    if (DROP_REQUEST.has(name.toLowerCase())) continue;
    if ([appToken, appKey].some(secret => secret && value.includes(secret))) continue;
    try { headers.set(name, value); } catch { /* Invalid upstream header. */ }
  }
  // Embeds such as MegaPlay reject requests without a referrer (error 404/410).
  // A relayed top-level frame has none, so present the provider's own origin.
  if (target && !headers.has("referer")) headers.set("referer", `${target.origin}/`);
  return headers;
}
