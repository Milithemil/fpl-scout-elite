const FPL_API = "https://fantasy.premierleague.com/api/";
const ALLOWED = [
  /^bootstrap-static\/?$/,
  /^fixtures\/?$/,
  /^leagues-classic\/314\/standings\/\?page_standings=\d{1,2}$/,
  /^entry\/\d{1,10}\/event\/\d{1,2}\/picks\/?$/
];
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({ ok: true, service: "FPL Scout Elite" });
    if (url.pathname.startsWith("/api/")) {
      const path = decodeURIComponent(url.pathname.slice(5) + url.search);
      if (!ALLOWED.some((pattern) => pattern.test(path))) return new Response("API route not allowed", { status: 400 });
      const cache = caches.default;
      const cacheKey = new Request("https://fpl-api-cache.invalid/" + path);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      try {
        const upstream = await fetch(FPL_API + path, {
          headers: { "Accept": "application/json", "User-Agent": "FPL-Scout-Elite/1.0" },
          cf: { cacheTtl: path.startsWith("entry/") ? 90 : 300, cacheEverything: true }
        });
        if (!upstream.ok) return new Response("Fantasy Premier League API returned " + upstream.status, { status: upstream.status });
        const response = new Response(await upstream.text(), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=90" }
        });
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
      } catch {
        return new Response("FPL service is temporarily unavailable", { status: 502 });
      }
    }
    const publicPaths = new Set(["/", "/index.html", "/app.js", "/manifest.json", "/sw.js", "/icon.svg"]);
    if (publicPaths.has(url.pathname) && env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  }
};
