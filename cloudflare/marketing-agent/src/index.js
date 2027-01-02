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

    // ChatGPT MCP endpoint. Calls are authenticated with the existing AGENT_SECRET.
    if (url.pathname === "/mcp" && request.method === "POST") {
      const auth = await authorized(request, env);
      if (!auth.ok || auth.email !== "agent-secret") return json({ error: "Unauthorized" }, 401, origin);
      let rpc;
      try { rpc = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400, origin); }
      const reply = (result, status = 200) => json({ jsonrpc: "2.0", id: rpc.id ?? null, result }, status, origin);
      const fail = (code, message) => json({ jsonrpc: "2.0", id: rpc.id ?? null, error: { code, message } }, 200, origin);
      if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") return fail(-32600, "Invalid Request");
      if (rpc.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (rpc.method === "initialize") return reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "dgl-marketing-agent", version: "1.0.0" } });
      if (rpc.method === "ping") return reply({});
      if (rpc.method === "tools/list") return reply({ tools: [
        { name: "get_status", description: "Check DGL Marketing Agent and Supabase connectivity. Does not publish.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
        { name: "upload_approved_media", description: "Transfer the actual ChatGPT attachment into DGL Supabase Storage. Use only after Dave explicitly approves the complete post in ChatGPT. ChatGPT supplies the file object; the Worker downloads the temporary file and streams it into storage. Returns the verified storage path and URL.", inputSchema: { type: "object", $defs: { OpenAIFile: { type: "object", properties: { download_url: { type: "string" }, file_id: { type: "string" }, mime_type: { type: "string" }, file_name: { type: "string" } }, required: ["download_url", "file_id"], additionalProperties: false } }, properties: { user_approved: { type: "boolean" }, file: { $ref: "#/$defs/OpenAIFile" } }, required: ["user_approved", "file"], additionalProperties: false }, _meta: { "openai/fileParams": ["file"] } },
        { name: "create_media_upload_ticket", description: "After the user approves a media post in ChatGPT, create a short-lived, single-file Supabase upload authorization. The caller must upload the actual binary file to upload_url using the specified method and content type, then pass returned media_path and media_url to create_approved_post. Never call before explicit user approval.", inputSchema: { type: "object", properties: { user_approved: { type: "boolean" }, filename: { type: "string" }, content_type: { type: "string", enum: ["video/mp4", "video/quicktime", "video/webm", "image/jpeg", "image/png", "image/webp"] } }, required: ["user_approved", "filename", "content_type"], additionalProperties: false } },
        { name: "create_approved_post", description: "Create a post that has already been explicitly approved by Dave in ChatGPT. Only call after the user approves the complete caption, media, platforms and schedule in the conversation. Creates status approved; does not publish.", inputSchema: { type: "object", properties: { user_approved: { type: "boolean", description: "Must be true only after explicit user approval in ChatGPT." }, title: { type: "string" }, caption: { type: "string" }, platforms: { type: "array", items: { type: "string", enum: ["facebook", "instagram", "tiktok", "youtube", "x"] }, minItems: 1 }, content_type: { type: "string", enum: ["reel", "short", "image", "text", "video", "story"] }, media_path: { type: "string" }, media_url: { type: "string" }, scheduled_at: { type: "string" }, campaign: { type: "string" }, notes: { type: "string" } }, required: ["user_approved", "title", "caption", "platforms"], additionalProperties: false } },
        { name: "verify_media_upload", description: "Verify that an approved media file has actually arrived in DGL Supabase Storage before creating its post.", inputSchema: { type: "object", properties: { media_path: { type: "string" }, content_type: { type: "string" } }, required: ["media_path", "content_type"], additionalProperties: false } },
        { name: "list_posts", description: "List DGL marketing posts and their current statuses.", inputSchema: { type: "object", properties: { status: { type: "string" } }, additionalProperties: false } },
        { name: "archive_post", description: "Archive an unpublished DGL marketing post. Does not delete publication history or media.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } },
        { name: "list_prospects", description: "List Dave Graham Live booking prospects. Filter by status or search by business name/city. Default territory is 30-40 miles from Chichester, NH; larger opportunities may be farther away.", inputSchema: { type: "object", properties: { status: { type: "string", enum: ["new","researching","qualified","contacted","replied","follow_up","booked","not_fit","do_not_contact"] }, search: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100 } }, additionalProperties: false } },
        { name: "save_prospect", description: "Save a researched and relevant booking prospect to the DGL prospect database. Include source_url for verification and notes explaining the live-music opportunity. Do not invent contact details.", inputSchema: { type: "object", properties: { business_name: { type: "string" }, category: { type: "string" }, contact_name: { type: "string" }, contact_title: { type: "string" }, email: { type: "string" }, phone: { type: "string" }, website: { type: "string" }, address: { type: "string" }, city: { type: "string" }, state: { type: "string" }, postal_code: { type: "string" }, distance_miles: { type: "number" }, source_url: { type: "string" }, source_name: { type: "string" }, notes: { type: "string" }, tags: { type: "array", items: { type: "string" } } }, required: ["business_name","source_url","notes"], additionalProperties: false } },
        { name: "update_prospect_status", description: "Update a DGL booking prospect's status and follow-up date. Use only after a real status change or user instruction.", inputSchema: { type: "object", properties: { id: { type: "string" }, status: { type: "string", enum: ["new","researching","qualified","contacted","replied","follow_up","booked","not_fit","do_not_contact"] }, notes: { type: "string" }, follow_up_due_at: { type: "string" } }, required: ["id","status"], additionalProperties: false } }
      ] });
      if (rpc.method === "tools/call") {
        const name = rpc.params?.name;
        const args = rpc.params?.arguments || {};
        try {
          let data;
          if (name === "upload_approved_media") {
            if (args.user_approved !== true) throw new Error("Explicit ChatGPT approval is required before media transfer.");
            const file = args.file || {};
            const downloadUrl = cleanString(file.download_url, 4000);
            const fileId = cleanString(file.file_id, 200);
            const mime = cleanString(file.mime_type, 80).toLowerCase();
            if (!fileId || !downloadUrl || !MIME_EXT.has(mime)) throw new Error("A valid ChatGPT file, download URL and supported media type are required.");
            const sourceUrl = new URL(downloadUrl);
            const host = sourceUrl.hostname.toLowerCase();
            const allowedHost = host === "files.oaiusercontent.com" || host.endsWith(".oaiusercontent.com") || host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "openai.com" || host.endsWith(".openai.com");
            if (sourceUrl.protocol !== "https:" || !allowedHost) throw new Error("The supplied file URL is not an approved ChatGPT file host.");
            const source = await fetch(sourceUrl.toString(), { method: "GET", redirect: "error" });
            if (!source.ok || !source.body) throw new Error("ChatGPT could not provide the uploaded file bytes.");
            const length = Number(source.headers.get("content-length") || 0);
            if (length > MAX_MEDIA_BYTES) throw new Error("The file exceeds the 50 MiB DGL upload limit.");
            const upstreamType = (source.headers.get("content-type") || "").split(";")[0].toLowerCase();
            if (upstreamType && upstreamType !== mime && upstreamType !== "application/octet-stream") throw new Error("The file's actual content type does not match its declared type.");
            const filename = safeName(file.file_name || "chatgpt-upload");
            const base = filename.replace(/\.[^.]+$/, "") || "upload";
            const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${base}.${MIME_EXT.get(mime)}`;
            const stored = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
              method: "POST",
              headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": mime, "x-upsert": "false" },
              body: source.body
            });
            const storedText = await stored.text();
            if (!stored.ok) throw new Error(`Supabase storage upload failed (${stored.status}): ${storedText.slice(0, 300)}`);
            const publicUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
            const verify = await fetch(publicUrl, { method: "HEAD" });
            if (!verify.ok) throw new Error("The upload completed but the stored file could not be verified.");
            const bytes = Number(verify.headers.get("content-length") || length || 0);
            if (bytes <= 0 || bytes > MAX_MEDIA_BYTES) throw new Error("Stored file size is empty or exceeds the 50 MiB limit.");
            data = { uploaded: true, verified: true, bucket: BUCKET, media_path: path, media_url: publicUrl, bytes, content_type: mime, file_id: fileId };
          } else if (name === "create_media_upload_ticket") {
            if (args.user_approved !== true) throw new Error("Explicit ChatGPT approval is required before media transfer.");
            const mime = cleanString(args.content_type, 80).toLowerCase();
            if (!MIME_EXT.has(mime)) throw new Error("Unsupported media type.");
            const filename = safeName(args.filename || "upload");
            const base = filename.replace(/\.[^.]+$/, "") || "upload";
            const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${base}.${MIME_EXT.get(mime)}`;
            const signed = await fetch(`${env.SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${path}`, {
              method: "POST",
              headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json", "x-upsert": "false" },
              body: JSON.stringify({ })
            });
            const signedBody = await signed.text();
            if (!signed.ok) throw new Error(`Supabase signed upload authorization failed (${signed.status}): ${signedBody.slice(0, 300)}`);
            const ticket = JSON.parse(signedBody);
            const relative = ticket.url || ticket.signedURL || ticket.signedUrl;
            if (!relative) throw new Error("Supabase did not return a signed upload URL.");
            const uploadTarget = new URL(relative, env.SUPABASE_URL);
            if (ticket.token && !uploadTarget.searchParams.has("token")) uploadTarget.searchParams.set("token", ticket.token);
            const uploadUrl = uploadTarget.toString();
            const publicUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
            data = { bucket: BUCKET, media_path: path, media_url: publicUrl, upload_url: uploadUrl, upload_token: ticket.token || null, method: "PUT", content_type: mime, max_bytes: MAX_MEDIA_BYTES, expires_in_seconds: 7200, note: "Upload the actual file bytes to upload_url with Content-Type set to content_type. Do not create the post until upload succeeds." };
          } else if (name === "verify_media_upload") {
            const mediaPath = cleanString(args.media_path, 500);
            const postType = ["reel", "short", "image", "text", "video", "story"].includes(args.content_type) ? args.content_type : "video";
            if (postType !== "text" && !mediaPath) throw new Error("A verified uploaded media file is required for this post type.");
            let verifiedMediaUrl = null;
            if (mediaPath) {
              const checkUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${mediaPath.split("/").map(encodeURIComponent).join("/")}`;
              const check = await fetch(checkUrl, { method: "HEAD" });
              if (!check.ok) throw new Error("The approved media file has not arrived in storage. Upload and verify it before creating the post.");
              const bytes = Number(check.headers.get("content-length") || 0);
              if (bytes <= 0 || bytes > MAX_MEDIA_BYTES) throw new Error("The uploaded media is empty or exceeds the 50 MiB limit.");
              verifiedMediaUrl = checkUrl;
            }
            const mime = cleanString(args.content_type, 80).toLowerCase();
            if (!/^\d{4}-\d{2}-\d{2}\/[A-Za-z0-9._-]+$/.test(mediaPath) || mediaPath.includes("..")) throw new Error("Invalid media path.");
            if (!MIME_EXT.has(mime)) throw new Error("Unsupported media type.");
            const publicUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${mediaPath.split("/").map(encodeURIComponent).join("/")}`;
            const head = await fetch(publicUrl, { method: "HEAD" });
            if (!head.ok) throw new Error(`Media is not yet available in storage (HTTP ${head.status}).`);
            const bytes = Number(head.headers.get("content-length") || 0);
            const storedType = (head.headers.get("content-type") || "").split(";")[0].toLowerCase();
            if (bytes <= 0 || bytes > MAX_MEDIA_BYTES) throw new Error("Stored media size is empty or exceeds the 50 MiB limit.");
            if (storedType && storedType !== mime) throw new Error("Stored media type does not match the approved file type.");
            data = { uploaded: true, bucket: BUCKET, media_path: mediaPath, media_url: publicUrl, bytes, content_type: storedType || mime };
          } else if (name === "get_status") {
            const rows = await supabaseRequest(env, "dgl_marketing_queue?select=id&limit=1");
            data = { connected: true, service: env.APP_NAME || "Dave Graham Live Marketing Agent", media_bucket: BUCKET, max_media_bytes: MAX_MEDIA_BYTES, publishing_enabled: false, note: "Post creation is available after ChatGPT approval. Social publishing is not yet enabled." };
          } else if (name === "create_approved_post") {
            if (args.user_approved !== true) throw new Error("Explicit ChatGPT approval is required before transfer to the agent.");
            const title = cleanString(args.title, 160), caption = cleanString(args.caption, 5000);
            const platforms = Array.isArray(args.platforms) ? [...new Set(args.platforms.filter(p => ["facebook", "instagram", "tiktok", "youtube", "x"].includes(p)))] : [];
            if (!title || !caption || !platforms.length) throw new Error("Title, caption and at least one supported platform are required.");
            const postType = ["reel", "short", "image", "text", "video", "story"].includes(args.content_type) ? args.content_type : "video";
            const mediaPath = cleanString(args.media_path, 500);
            let verifiedMediaUrl = null;
            if (postType !== "text" && !mediaPath) throw new Error("A verified uploaded media file is required for this post type.");
            if (mediaPath) {
              if (!/^\d{4}-\d{2}-\d{2}\/[A-Za-z0-9._-]+$/.test(mediaPath) || mediaPath.includes("..")) throw new Error("Invalid media path.");
              const encodedPath = mediaPath.split("/").map(encodeURIComponent).join("/");
              const publicUrl = `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${encodedPath}`;
              const check = await fetch(publicUrl, { method: "HEAD" });
              if (!check.ok) throw new Error("The approved media file has not arrived in storage. Upload and verify it before creating the post.");
              const bytes = Number(check.headers.get("content-length") || 0);
              if (bytes <= 0 || bytes > MAX_MEDIA_BYTES) throw new Error("The uploaded media is empty or exceeds the 50 MiB limit.");
              verifiedMediaUrl = publicUrl;
            }
            const scheduledAt = typeof args.scheduled_at === "string" && !Number.isNaN(Date.parse(args.scheduled_at)) ? new Date(args.scheduled_at).toISOString() : null;
            const row = { title, caption, platforms, content_type: postType, media_path: mediaPath || null, media_url: verifiedMediaUrl, campaign: cleanString(args.campaign, 120) || null, notes: cleanString(args.notes, 2000) || null, scheduled_at: scheduledAt, timezone: "America/New_York", status: "approved", approved_at: new Date().toISOString(), approved_by: null };
            const inserted = await supabaseRequest(env, "dgl_marketing_queue", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
            const item = inserted?.[0];
            if (item?.id) await activity(env, item.id, "approved_in_chat_and_received_by_agent", { source: "chatgpt", platforms });
            data = { accepted: true, item, publishing_enabled: false, message: "Approved post received and recorded. It has not been published." };
          } else if (name === "list_posts") {
            const status = cleanString(args.status, 40);
            const allowed = new Set(["draft", "awaiting_approval", "approved", "scheduled", "published", "failed", "archived"]);
            const filter = status && allowed.has(status) ? "&status=eq." + encodeURIComponent(status) : "";
            const items = await supabaseRequest(env, "dgl_marketing_queue?select=id,title,caption,platforms,content_type,media_path,media_url,scheduled_at,timezone,status,approved_at,created_at,updated_at,last_error&order=created_at.desc&limit=100" + filter);
            data = { items: items || [] };
          } else if (name === "archive_post") {
            if (!isUuid(args.id)) throw new Error("A valid post id is required.");
            const rows = await supabaseRequest(env, "dgl_marketing_queue?id=eq." + args.id + "&select=id,title,status");
            if (!rows?.[0]) throw new Error("Post not found.");
            if (rows[0].status === "published") throw new Error("Published posts cannot be archived.");
            const updated = await supabaseRequest(env, "dgl_marketing_queue?id=eq." + args.id + "&select=id,title,status", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "archived", updated_at: new Date().toISOString() }) });
            await activity(env, args.id, "archived", { source: "chatgpt_mcp" });
            data = { item: updated?.[0] };
          } else if (name === "list_prospects") {
            const status = cleanString(args.status, 40);
            const allowed = new Set(["new","researching","qualified","contacted","replied","follow_up","booked","not_fit","do_not_contact"]);
            const limit = Math.max(1, Math.min(100, Number(args.limit) || 50));
            const filters = ["select=id,business_name,category,contact_name,contact_title,email,phone,website,address,city,state,postal_code,distance_miles,source_url,source_name,status,last_contacted_at,follow_up_due_at,notes,tags,created_at,updated_at", "order=created_at.desc", "limit=" + limit];
            if (status && allowed.has(status)) filters.push("status=eq." + encodeURIComponent(status));
            const search = cleanString(args.search, 160);
            if (search) filters.push("or=(" + ["business_name","city","category"].map(k => k + ".ilike.*" + encodeURIComponent(search) + "*").join(",") + ")");
            const items = await supabaseRequest(env, "dgl_marketing_prospects?" + filters.join("&"));
            data = { items: items || [], default_radius_miles: "30-40", expansion: "larger opportunities may be farther away" };
          } else if (name === "save_prospect") {
            const businessName = cleanString(args.business_name, 180);
            const sourceUrl = cleanString(args.source_url, 2000);
            const notes = cleanString(args.notes, 3000);
            if (!businessName || !sourceUrl || !notes) throw new Error("Business name, source URL and opportunity notes are required.");
            let parsedSource;
            try { parsedSource = new URL(sourceUrl); } catch { throw new Error("A valid source URL is required."); }
            if (parsedSource.protocol !== "https:" && parsedSource.protocol !== "http:") throw new Error("Source URL must use HTTP or HTTPS.");
            const website = cleanString(args.website, 2000) || null;
            const duplicateQuery = website
              ? "dgl_marketing_prospects?website=eq." + encodeURIComponent(website) + "&select=id,business_name,status&limit=1"
              : "dgl_marketing_prospects?business_name=ilike." + encodeURIComponent(businessName) + "&city=eq." + encodeURIComponent(cleanString(args.city, 120)) + "&select=id,business_name,status&limit=1";
            const existing = await supabaseRequest(env, duplicateQuery);
            if (existing?.[0]) { data = { saved: false, duplicate: true, existing: existing[0] }; }
            else {
              const row = {
                business_name: businessName, category: cleanString(args.category, 80) || "venue",
                contact_name: cleanString(args.contact_name, 160) || null, contact_title: cleanString(args.contact_title, 160) || null,
                email: cleanString(args.email, 254) || null, phone: cleanString(args.phone, 80) || null,
                website, address: cleanString(args.address, 300) || null, city: cleanString(args.city, 120) || null,
                state: cleanString(args.state, 80) || null, postal_code: cleanString(args.postal_code, 20) || null,
                distance_miles: Number.isFinite(Number(args.distance_miles)) ? Number(args.distance_miles) : null,
                source_url: sourceUrl, source_name: cleanString(args.source_name, 160) || null,
                notes, tags: Array.isArray(args.tags) ? args.tags.filter(x => typeof x === "string").slice(0, 20).map(x => x.slice(0, 50)) : [],
                status: "new", metadata: { default_territory: "30-40 miles from Chichester, NH", expansion_allowed_for: "larger opportunities" }
              };
              const inserted = await supabaseRequest(env, "dgl_marketing_prospects", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
              const item = inserted?.[0];
              if (item?.id) await supabaseRequest(env, "dgl_marketing_prospect_activity", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ prospect_id: item.id, event: "prospect_added", details: { source: "chatgpt_marketing_agent" } }) });
              data = { saved: true, item };
            }
          } else if (name === "update_prospect_status") {
            if (!isUuid(args.id)) throw new Error("A valid prospect id is required.");
            const allowed = new Set(["new","researching","qualified","contacted","replied","follow_up","booked","not_fit","do_not_contact"]);
            if (!allowed.has(args.status)) throw new Error("Unsupported prospect status.");
            const rows = await supabaseRequest(env, "dgl_marketing_prospects?id=eq." + args.id + "&select=id,business_name,status");
            if (!rows?.[0]) throw new Error("Prospect not found.");
            const patch = { status: args.status, updated_at: new Date().toISOString() };
            if (typeof args.notes === "string") patch.notes = cleanString(args.notes, 3000);
            if (typeof args.follow_up_due_at === "string" && !Number.isNaN(Date.parse(args.follow_up_due_at))) patch.follow_up_due_at = new Date(args.follow_up_due_at).toISOString();
            if (args.status === "contacted") patch.last_contacted_at = new Date().toISOString();
            const updated = await supabaseRequest(env, "dgl_marketing_prospects?id=eq." + args.id + "&select=id,business_name,status,follow_up_due_at,last_contacted_at,notes", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
            await supabaseRequest(env, "dgl_marketing_prospect_activity", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ prospect_id: args.id, event: "status_updated", details: { status: args.status } }) });
            data = { item: updated?.[0] };
          } else { return fail(-32601, "Unknown tool: " + String(name)); }
          return reply({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data });
        } catch (e) {
          return reply({ content: [{ type: "text", text: String(e.message || e) }], isError: true });
        }
      }
      return fail(-32601, "Method not found");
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
    const legacyAction = url.pathname.match(/^\/api\/queue\/([0-9a-f-]{36})\/(approve|return|archive)$/i);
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
      if (mediaPath && (!/^\d{4}-\d{2}-\d{2}\/[A-Za-z0-9._-]+$/.test(mediaPath) || mediaPath.includes(".."))) return json({ error: "Invalid media path." }, 400, origin);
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
