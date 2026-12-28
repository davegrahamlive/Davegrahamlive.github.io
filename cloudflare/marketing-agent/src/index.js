const ALLOWED_ORIGINS = new Set([
  "https://davegrahamlive.com",
  "https://www.davegrahamlive.com",
  "https://davegrahamlive.github.io"
]);

function json(data, status = 200, origin = "") {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function authorized(request, env) {
  const expected = env.AGENT_SECRET;
  const supplied = request.headers.get("authorization") || "";
  return Boolean(expected && supplied === `Bearer ${expected}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") || "";

    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Authorization, Content-Type",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: env.APP_NAME || "Dave Graham Live Marketing Agent",
        mode: "starter",
        publishing_enabled: false,
        timestamp: new Date().toISOString()
      }, 200, origin);
    }

    if (url.pathname.startsWith("/api/")) {
      if (!authorized(request, env)) {
        return json({ error: "Unauthorized" }, 401, origin);
      }

      if (request.method === "GET" && url.pathname === "/api/status") {
        return json({
          ok: true,
          supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
          agent_secret_configured: Boolean(env.AGENT_SECRET),
          publishing_enabled: false,
          note: "This starter worker is read-only and does not publish content."
        }, 200, origin);
      }

      return json({ error: "Not found" }, 404, origin);
    }

    return json({
      service: env.APP_NAME || "Dave Graham Live Marketing Agent",
      endpoints: ["/health", "/api/status"],
      publishing_enabled: false
    }, 200, origin);
  }
};
