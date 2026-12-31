import { getPublishingCapabilities } from "./publishing.js";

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

async function supabaseRequest(env, path, options = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase credentials are not configured.");
  }
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      "apikey": env.SUPABASE_SERVICE_ROLE_KEY,
      "authorization": `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
      "accept": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase returned ${response.status}: ${text.slice(0, 500)}`);
  }
  return text ? JSON.parse(text) : null;
}

function cleanString(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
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
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "Authorization, Content-Type",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      let supabaseConnection = "not_tested";
      let supabaseConnectionError = null;
      let supabaseErrorType = null;
      let supabaseUrlHost = null;
      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const parsedSupabaseUrl = new URL(env.SUPABASE_URL);
          supabaseUrlHost = parsedSupabaseUrl.host;
          if (parsedSupabaseUrl.protocol !== "https:") throw new Error("Supabase URL must use HTTPS");
          await supabaseRequest(env, "dgl_marketing_queue?select=id&limit=1");
          supabaseConnection = "connected";
        } catch (error) {
          supabaseConnection = "failed";
          supabaseErrorType = error.name || "Error";
          const match = String(error.message || "").match(/Supabase returned ([0-9]{3})/);
          supabaseConnectionError = match ? `HTTP ${match[1]}` : "Connection check failed";
        }
      }
      return json({
        ok: true,
        service: env.APP_NAME || "Dave Graham Live Marketing Agent",
        mode: "queue-api",
        configuration: {
          supabase_url_present: Boolean(env.SUPABASE_URL),
          supabase_service_role_key_present: Boolean(env.SUPABASE_SERVICE_ROLE_KEY),
          agent_secret_present: Boolean(env.AGENT_SECRET)
        },
        supabase_connection: supabaseConnection,
        supabase_connection_error: supabaseConnectionError,
        supabase_error_type: supabaseErrorType,
        supabase_url_host: supabaseUrlHost,
        publishing_enabled: false,
        timestamp: new Date().toISOString()
      }, 200, origin);
    }

    if (url.pathname.startsWith("/api/")) {
      if (!authorized(request, env)) {
        return json({ error: "Unauthorized" }, 401, origin);
      }

      if (request.method === "GET" && url.pathname === "/api/publishing/capabilities") {
        return json({
          ok: true,
          publishing: getPublishingCapabilities(env),
          approval_required: true,
          automatic_publish_without_approval: false
        }, 200, origin);
      }

      if (request.method === "GET" && url.pathname === "/api/status") {
        return json({
          ok: true,
          supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
          agent_secret_configured: Boolean(env.AGENT_SECRET),
          publishing_enabled: false
        }, 200, origin);
      }

      if (url.pathname === "/api/queue" && request.method === "GET") {
        try {
          const status = cleanString(url.searchParams.get("status"), 40);
          const allowed = new Set(["draft", "awaiting_approval", "approved", "scheduled", "published", "failed", "archived"]);
          const filter = status && allowed.has(status) ? `&status=eq.${encodeURIComponent(status)}` : "";
          const rows = await supabaseRequest(
            env,
            `dgl_marketing_queue?select=id,title,caption,platforms,content_type,scheduled_at,timezone,status,campaign,notes,created_at,updated_at&order=created_at.desc&limit=100${filter}`
          );
          return json({ ok: true, items: rows || [] }, 200, origin);
        } catch (error) {
          return json({ error: "Queue retrieval failed", detail: error.message }, 503, origin);
        }
      }

      if (url.pathname === "/api/queue" && request.method === "POST") {
        let body;
        try {
          const raw = await request.text();
          if (raw.length > 30000) return json({ error: "Request too large" }, 413, origin);
          body = JSON.parse(raw);
        } catch {
          return json({ error: "Invalid JSON body" }, 400, origin);
        }

        const title = cleanString(body.title, 160);
        const caption = cleanString(body.caption, 5000);
        if (!title || !caption) {
          return json({ error: "Title and caption are required." }, 400, origin);
        }
        const platforms = Array.isArray(body.platforms)
          ? body.platforms.filter(p => ["facebook", "instagram", "tiktok", "youtube", "x"].includes(p)).slice(0, 5)
          : [];
        const contentType = ["reel", "short", "image", "text", "video", "story"].includes(body.content_type)
          ? body.content_type : "text";
        const row = {
          title,
          caption,
          platforms,
          content_type: contentType,
          campaign: cleanString(body.campaign, 120) || null,
          notes: cleanString(body.notes, 2000) || null,
          scheduled_at: typeof body.scheduled_at === "string" && !Number.isNaN(Date.parse(body.scheduled_at))
            ? new Date(body.scheduled_at).toISOString() : null,
          timezone: "America/New_York",
          status: "awaiting_approval",
          approval_requested_at: new Date().toISOString()
        };

        try {
          const inserted = await supabaseRequest(env, "dgl_marketing_queue", {
            method: "POST",
            headers: { "Prefer": "return=representation" },
            body: JSON.stringify(row)
          });
          const item = inserted && inserted[0];
          if (item?.id) {
            await supabaseRequest(env, "dgl_marketing_activity", {
              method: "POST",
              headers: { "Prefer": "return=minimal" },
              body: JSON.stringify({
                queue_id: item.id,
                event: "submitted_for_approval",
                details: { source: "cloudflare_marketing_agent" }
              })
            });
          }
          return json({ ok: true, item }, 201, origin);
        } catch (error) {
          return json({ error: "Queue save failed", detail: error.message }, 503, origin);
        }
      }

      return json({ error: "Not found" }, 404, origin);
    }

    return json({
      service: env.APP_NAME || "Dave Graham Live Marketing Agent",
      endpoints: ["/health", "/api/status", "/api/queue"],
      publishing_enabled: false
    }, 200, origin);
  }
};
