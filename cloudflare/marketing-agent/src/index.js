const ALLOWED_ORIGINS = new Set([
  "https://davegrahamlive.com",
  "https://www.davegrahamlive.com",
  "https://davegrahamlive.github.io"
]);
const BUCKET = "dgl-marketing-media";
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const MIME_EXT = new Map([
  ["video/mp4", "mp4"], ["video/quicktime", "mov"], ["video/webm", "webm"],
  ["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]
]);

function json(data, status = 200, origin = "") {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
  if (origin && ALLOWED_ORIGINS.has(origin)) { headers["access-control-allow-origin"] = origin; headers.vary = "Origin"; }
  return new Response(JSON.stringify(data), { status, headers });
}
function cleanString(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function safeName(value) {
  return cleanString(value, 120).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "upload";
}
function isUuid(value) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }

async function authorized(request, env) {
  const supplied = request.headers.get("authorization") || "";
  if (env.AGENT_SECRET && supplied === `Bearer ${env.AGENT_SECRET}`) return { ok: true, userId: null, email: "agent-secret" };
  const origin = request.headers.get("origin") || "";
  const token = supplied.startsWith("Bearer ") ? supplied.slice(7) : "";
  if (!token || !ALLOWED_ORIGINS.has(origin) || !env.SUPABASE_ANON_KEY) return { ok: false };
  try {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } });
    if (!response.ok) return { ok: false };
    const user = await response.json();
    if ((user.email || "").toLowerCase() !== "davegrahamlive@gmail.com") return { ok: false };
    return { ok: true, userId: user.id, email: user.email };
  } catch { return { ok: false }; }
}
async function supabaseRequest(env, path, options = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase credentials are not configured.");
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json", accept: "application/json", ...(options.headers || {}) }
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Supabase returned ${response.status}: ${body.slice(0, 400)}`);
  return body ? JSON.parse(body) : null;
}
async function storageUpload(env, path, request, mime) {
  const response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": mime, "x-upsert": "false" },
    body: request.body
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Storage returned ${response.status}: ${body.slice(0, 400)}`);
  return body ? JSON.parse(body) : {};
}
function activity(env, queueId, event, details = {}) {
  return supabaseRequest(env, "dgl_marketing_activity", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ queue_id: queueId, event, details }) });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type, X-Filename", "access-control-max-age": "86400", vary: "Origin" } });
    }
    if (request.method === "GET" && url.pathname === "/health") {
      let connection = "not_tested", error = null, host = null;
      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try { host = new URL(env.SUPABASE_URL).host; await supabaseRequest(env, "dgl_marketing_queue?select=id&limit=1"); connection = "connected"; }
        catch (e) { connection = "failed"; error = String(e.message || "Connection check failed").slice(0, 180); }
      }
      return json({ ok: true, service: env.APP_NAME || "Dave Graham Live Marketing Agent", mode: "chat-agent-api", supabase_connection: connection, supabase_error: error, supabase_host: host, media_bucket: BUCKET, max_media_bytes: MAX_MEDIA_BYTES, publishing_enabled: false, timestamp: new Date().toISOString() }, 200, origin);
    }

    if (!url.pathname.startsWith("/api/")) return json({ service: env.APP_NAME || "Dave Graham Live Marketing Agent", mode: "chat-agent-api", endpoints: ["/health", "POST /api/media", "POST /api/posts", "GET /api/posts", "POST /api/posts/:id/approve", "POST /api/posts/:id/archive", "POST /api/posts/:id/publish"] }, 200, origin);
    const auth = await authorized(request, env);
    if (!auth.ok) return json({ error: "Unauthorized" }, 401, origin);

    // Backward-compatible routes for the existing Admin dashboard.
    if (request.method === "GET" && url.pathname === "/api/status") {
      return json({ ok: true, supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY), agent_secret_configured: Boolean(env.AGENT_SECRET), publishing_enabled: false }, 200, origin);
    }
    if (url.pathname === "/api/queue" && request.method === "GET") {
      try {
        const status = cleanString(url.searchParams.get("status"), 40);
        const allowed = new Set(["draft", "awaiting_approval", "approved", "scheduled", "published", "failed", "archived"]);
        const filter = status && allowed.has(status) ? `&status=eq.${encodeURIComponent(status)}` : "";
        const rows = await supabaseRequest(env, `dgl_marketing_queue?select=id,title,caption,platforms,content_type,media_path,media_url,scheduled_at,timezone,status,campaign,notes,created_at,updated_at&order=created_at.desc&limit=100${filter}`);
        return json({ ok: true, items: rows || [] }, 200, origin);
      } catch (e) { return json({ error: "Queue retrieval failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }
    const legacyAction = url.pathname.match(/^\\/api\\/queue\\/([0-9a-f-]{36})\\/(approve|return|archive)$/i);
    if (legacyAction && request.method === "POST") {
      const [, id, action] = legacyAction;
      try {
        const rows = await supabaseRequest(env, `dgl_marketing_queue?id=eq.${id}&select=id,title,status`);
        if (!rows?.length) return json({ error: "Queue item not found." }, 404, origin);
        if (action === "approve" && !auth.userId) return json({ error: "A signed-in administrator must approve queue items." }, 403, origin);
        const status = action === "approve" ? "approved" : action === "return" ? "draft" : "archived";
        const updated = await supabaseRequest(env, `dgl_marketing_queue?id=eq.${id}&select=id,title,status,approved_at,approved_by`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status, approved_at: action === "approve" ? new Date().toISOString() : null, approved_by: action === "approve" ? auth.userId : null, updated_at: new Date().toISOString() }) });
        await activity(env, id, action === "approve" ? "approved" : action === "return" ? "returned_to_draft" : "archived", { source: "admin_dashboard", actor: auth.email });
        return json({ ok: true, item: updated?.[0] }, 200, origin);
      } catch (e) { return json({ error: "Queue update failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }
    if (url.pathname === "/api/queue" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, origin); }
      const title = cleanString(body.title, 160), caption = cleanString(body.caption, 5000);
      if (!title || !caption) return json({ error: "Title and caption are required." }, 400, origin);
      const platforms = Array.isArray(body.platforms) ? body.platforms.filter(p => ["facebook", "instagram", "tiktok", "youtube", "x"].includes(p)).slice(0, 5) : [];
      const row = { title, caption, platforms, content_type: ["reel", "short", "image", "text", "video", "story"].includes(body.content_type) ? body.content_type : "text", campaign: cleanString(body.campaign, 120) || null, notes: cleanString(body.notes, 2000) || null, scheduled_at: typeof body.scheduled_at === "string" && !Number.isNaN(Date.parse(body.scheduled_at)) ? new Date(body.scheduled_at).toISOString() : null, timezone: "America/New_York", status: "awaiting_approval", approval_requested_at: new Date().toISOString() };
      try {
        const inserted = await supabaseRequest(env, "dgl_marketing_queue", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
        const item = inserted?.[0];
        if (item?.id) await activity(env, item.id, "submitted_for_approval", { source: "admin_dashboard" });
        return json({ ok: true, item }, 201, origin);
      } catch (e) { return json({ error: "Queue save failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }

    if (request.method === "POST" && url.pathname === "/api/media") {
      const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!MIME_EXT.has(mime)) return json({ error: "Unsupported media type.", allowed: [...MIME_EXT.keys()] }, 415, origin);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > MAX_MEDIA_BYTES) return json({ error: "Media exceeds the current 50 MiB per-file limit." }, 413, origin);
      if (!request.body) return json({ error: "No media body received." }, 400, origin);
      const filename = safeName(request.headers.get("x-filename") || "upload");
      const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${filename.replace(/\.[^.]+$/, "")}.${MIME_EXT.get(mime)}`;
      try {
        await storageUpload(env, path, request, mime);
        const publicUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
        return json({ ok: true, bucket: BUCKET, media_path: path, media_url: publicUrl, content_type: mime, bytes: length || null }, 201, origin);
      } catch (e) { return json({ error: "Media upload failed.", detail: String(e.message || e).slice(0, 500) }, 502, origin); }
    }

    if (request.method === "POST" && url.pathname === "/api/posts") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, origin); }
      const title = cleanString(body.title, 160), caption = cleanString(body.caption, 5000);
      if (!title || !caption) return json({ error: "Title and caption are required." }, 400, origin);
      const platforms = Array.isArray(body.platforms) ? [...new Set(body.platforms.filter(p => ["facebook", "instagram", "tiktok", "youtube", "x"].includes(p)))] : [];
      if (!platforms.length) return json({ error: "Select at least one platform." }, 400, origin);
      const mediaPath = cleanString(body.media_path, 500);
      const mediaUrl = cleanString(body.media_url, 2000);
      if (mediaPath && (!/^\\d{4}-\\d{2}-\\d{2}\\/[A-Za-z0-9._-]+$/.test(mediaPath) || mediaPath.includes(".."))) return json({ error: "Invalid media path." }, 400, origin);
      const row = {
        title, caption, platforms, content_type: ["reel", "short", "image", "text", "video", "story"].includes(body.content_type) ? body.content_type : "video",
        media_path: mediaPath || null, media_url: mediaUrl || null, campaign: cleanString(body.campaign, 120) || null,
        notes: cleanString(body.notes, 2000) || null, scheduled_at: typeof body.scheduled_at === "string" && !Number.isNaN(Date.parse(body.scheduled_at)) ? new Date(body.scheduled_at).toISOString() : null,
        timezone: "America/New_York", status: "awaiting_approval", approval_requested_at: new Date().toISOString()
      };
      try {
        const inserted = await supabaseRequest(env, "dgl_marketing_queue", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
        const item = inserted?.[0];
        if (item?.id) await activity(env, item.id, "submitted_for_approval", { source: "chat_agent_api" });
        return json({ ok: true, item }, 201, origin);
      } catch (e) { return json({ error: "Post creation failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }

    if (request.method === "GET" && url.pathname === "/api/posts") {
      try {
        const status = cleanString(url.searchParams.get("status"), 40);
        const allowed = new Set(["draft", "awaiting_approval", "approved", "scheduled", "published", "failed", "archived"]);
        const filter = status && allowed.has(status) ? `&status=eq.${encodeURIComponent(status)}` : "";
        const items = await supabaseRequest(env, `dgl_marketing_queue?select=id,title,caption,platforms,content_type,media_path,media_url,scheduled_at,timezone,status,approved_at,approved_by,created_at,updated_at,last_error&order=created_at.desc&limit=100${filter}`);
        return json({ ok: true, items: items || [] }, 200, origin);
      } catch (e) { return json({ error: "Post retrieval failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }

    const match = url.pathname.match(/^\/api\/posts\/([0-9a-f-]{36})\/(approve|archive|publish)$/i);
    if (match && request.method === "POST") {
      const [, id, action] = match;
      if (!isUuid(id)) return json({ error: "Invalid post id." }, 400, origin);
      try {
        const rows = await supabaseRequest(env, `dgl_marketing_queue?id=eq.${id}&select=id,title,status,media_path,media_url`);
        const item = rows?.[0];
        if (!item) return json({ error: "Post not found." }, 404, origin);
        if (action === "approve") {
          let body = {};
          try { body = await request.json(); } catch {}
          if (auth.email === "agent-secret" && body.approval_confirmed !== true) return json({ error: "Chat approval must be explicitly confirmed with approval_confirmed=true." }, 400, origin);
          if (item.status !== "awaiting_approval") return json({ error: "Only posts awaiting approval can be approved." }, 409, origin);
          const updated = await supabaseRequest(env, `dgl_marketing_queue?id=eq.${id}&select=id,title,status,approved_at,approved_by`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "approved", approved_at: new Date().toISOString(), approved_by: auth.userId, updated_at: new Date().toISOString() }) });
          await activity(env, id, "approved", { source: auth.email === "agent-secret" ? "chat" : "admin_dashboard", actor: auth.email });
          return json({ ok: true, item: updated?.[0] }, 200, origin);
        }
        if (action === "archive") {
          if (item.status === "published") return json({ error: "Published posts remain in history; media cleanup is a separate operation." }, 409, origin);
          const updated = await supabaseRequest(env, `dgl_marketing_queue?id=eq.${id}&select=id,title,status`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "archived", updated_at: new Date().toISOString() }) });
          await activity(env, id, "archived", { source: "chat_agent_api", actor: auth.email });
          return json({ ok: true, item: updated?.[0] }, 200, origin);
        }
        if (action === "publish") return json({ error: "Publishing is intentionally disabled until the destination integration and end-to-end approval tests are complete.", status: item.status, publishing_enabled: false }, 409, origin);
      } catch (e) { return json({ error: "Post action failed.", detail: String(e.message || e).slice(0, 500) }, 503, origin); }
    }
    return json({ error: "Not found." }, 404, origin);
  }
};
