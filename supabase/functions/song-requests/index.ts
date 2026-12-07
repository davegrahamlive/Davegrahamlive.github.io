import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const PUBLISHABLE_KEY = publishableKeys.default ?? "";
const SECRET_KEY = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

const adminDb = () => createClient(SUPABASE_URL, SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function requireAdmin(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) throw new Error("Sign in is required.");
  const authClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  if (userError || !userData.user) throw new Error("Your sign-in session is invalid. Please sign in again.");
  const db = adminDb();
  // Bootstrap only Dave's verified account on first magic-link sign-in.
  // Every other authenticated account remains excluded from the admin allowlist.
  if ((userData.user.email ?? "").toLowerCase() === "davegrahamlive@gmail.com") {
    const { error: bootstrapError } = await db.from("admin_users")
      .upsert({ user_id: userData.user.id }, { onConflict: "user_id" });
    if (bootstrapError) throw bootstrapError;
  }
  const { data: membership, error } = await db
    .from("admin_users").select("user_id").eq("user_id", userData.user.id).maybeSingle();
  if (error || !membership) throw new Error("This account is not authorized for the song-request dashboard.");
  return { db, user: userData.user };
}

async function readShowMode(db: ReturnType<typeof adminDb>) {
  const { data, error } = await db.from("app_settings").select("*").eq("singleton", true).single();
  if (error || !data) throw new Error("Show settings are unavailable.");
  const expired = data.show_mode_enabled && data.auto_off_at &&
    new Date(data.auto_off_at).getTime() <= Date.now();
  if (expired) {
    await db.from("app_settings").update({
      show_mode_enabled: false, show_mode_enabled_at: null, auto_off_at: null, updated_at: new Date().toISOString(),
    }).eq("singleton", true);
    return { enabled: false, autoOffAt: null };
  }
  return { enabled: data.show_mode_enabled === true, autoOffAt: data.auto_off_at };
}

function cleanText(value: unknown, max: number) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // Serve the private dashboard shell from this Supabase function so the
  // development branch can be tested without publishing website files.
  if (req.method === "GET" && new URL(req.url).searchParams.get("view") === "admin") {
    try {
      const html = await Deno.readTextFile(new URL("./admin.html", import.meta.url));
      return new Response(html, {
        headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      });
    } catch (error) {
      console.error("admin page load failed:", error);
      return new Response("Admin interface unavailable.", { status: 500 });
    }
  }
  try {
    if (!SUPABASE_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
      throw new Error("The song-request service is not fully configured.");
    }
    if (req.headers.get("apikey") !== PUBLISHABLE_KEY) {
      return json({ error: "Invalid application key." }, 401);
    }

    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "";
    const db = adminDb();

    if (req.method === "GET" && action === "catalog") {
      const [{ data: songs, error }, showMode] = await Promise.all([
        db.from("songs").select("id,title,artist,original_year,decade,genre,categories")
          .eq("active", true).order("title", { ascending: true }),
        readShowMode(db),
      ]);
      if (error) throw error;
      return json({
        songs: (songs ?? []).map((s) => ({
          id: s.id, title: s.title, artist: s.artist, year: s.original_year ? String(s.original_year) : "",
          decade: s.decade ?? "", genre: s.genre ?? "", categories: s.categories ?? [],
        })),
        showMode: showMode.enabled,
      });
    }

    if (req.method === "POST" && action === "submit") {
      const body = await req.json();
      if (cleanText(body.website, 200)) return json({ ok: true, message: "Request received." });
      const firstName = cleanText(body.firstName, 60);
      const email = cleanText(body.email, 254).toLowerCase();
      const consent = body.newsletterConsent === true;
      const selections = Array.isArray(body.songs) ? body.songs : [];
      if (!firstName) return json({ error: "Enter your first name." }, 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
      if (selections.length < 1 || selections.length > 30) return json({ error: "Choose between 1 and 30 songs." }, 400);
      const showMode = await readShowMode(db);
      if (!showMode.enabled) return json({ error: "Dave is not accepting song requests right now." }, 409);
      const contribution = body.contribution === "cash" ? "cash" : "none";
      if (selections.length >= 4 && contribution !== "cash") {
        return json({ error: "Four or more songs require a $20+ cash tip already placed in the tip jar." }, 400);
      }
      const { data: activeSongs, error: songError } = await db.from("songs")
        .select("title,artist").eq("active", true);
      if (songError) throw songError;
      const catalog = new Map((activeSongs ?? []).map((s) => [s.title + "\u0000" + s.artist, s]));
      const normalized = [];
      const seen = new Set();
      for (const item of selections) {
        const title = cleanText(item?.title, 120);
        const artist = cleanText(item?.artist, 120);
        const key = title + "\u0000" + artist;
        if (!title || !artist || !catalog.has(key)) return json({ error: "One of the selected songs is no longer available. Refresh the list and try again." }, 400);
        if (seen.has(key)) return json({ error: "A song can only be requested once per submission." }, 400);
        seen.add(key);
        normalized.push({ song_title: title, artist, sort_order: normalized.length + 1 });
      }
      const submissionKey = String(body.submissionKey ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(submissionKey)) return json({ error: "Please retry your submission." }, 400);
      const { data: prior } = await db.from("requests").select("id").eq("submission_key", submissionKey).maybeSingle();
      if (prior) return json({ ok: true, duplicate: true, requestId: prior.id });
      const { data: request, error: insertError } = await db.from("requests").insert({
        first_name: firstName,
        contribution_type: contribution,
        contribution_note: contribution === "cash" ? "Cash tip claimed — verify at venue" : "None",
        status: "New",
        newsletter_consent: consent,
        email: consent ? email : null,
        submission_key: submissionKey,
      }).select("id").single();
      if (insertError) {
        if (insertError.code === "23505") {
          const { data: repeated } = await db.from("requests").select("id").eq("submission_key", submissionKey).maybeSingle();
          if (repeated) return json({ ok: true, duplicate: true, requestId: repeated.id });
        }
        throw insertError;
      }
      const { error: detailError } = await db.from("request_songs").insert(
        normalized.map((s) => ({ ...s, request_id: request.id })),
      );
      if (detailError) {
        await db.from("requests").delete().eq("id", request.id);
        throw detailError;
      }
      return json({
        ok: true, requestId: request.id,
        message: "Thanks for sending Dave your song request. Requests are not guarantees; Dave decides whether and when to play them.",
      });
    }

    if (action === "admin") {
      const { db: admin, user } = await requireAdmin(req);
      if (req.method === "GET") {
        const view = url.searchParams.get("view") ?? "requests";
        if (view === "catalog") {
          const { data, error } = await admin.from("songs").select("*").order("title");
          if (error) throw error;
          return json({ songs: data ?? [], user: user.email });
        }
        if (view === "settings") return json({ showMode: await readShowMode(admin), user: user.email });
        const { data, error } = await admin.from("requests")
          .select("id,submitted_at,first_name,contribution_note,status,newsletter_consent,email,request_songs(song_title,artist,sort_order)")
          .order("submitted_at", { ascending: false }).limit(250);
        if (error) throw error;
        return json({ requests: data ?? [], user: user.email });
      }

      const body = await req.json();
      if (body.operation === "show-mode") {
        if (typeof body.enabled !== "boolean") return json({ error: "Invalid Show Mode setting." }, 400);
        const now = new Date();
        const update = body.enabled
          ? { show_mode_enabled: true, show_mode_enabled_at: now.toISOString(), auto_off_at: new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(), updated_at: now.toISOString() }
          : { show_mode_enabled: false, show_mode_enabled_at: null, auto_off_at: null, updated_at: now.toISOString() };
        const { error } = await admin.from("app_settings").update(update).eq("singleton", true);
        if (error) throw error;
        return json({ ok: true, showMode: await readShowMode(admin) });
      }
      if (body.operation === "status") {
        const allowed = ["New", "Accepted", "Played", "Unable"];
        if (!allowed.includes(body.status)) return json({ error: "Invalid request status." }, 400);
        const { error } = await admin.from("requests").update({ status: body.status }).eq("id", body.requestId);
        if (error) throw error;
        return json({ ok: true });
      }
      if (body.operation === "save-song") {
        const title = cleanText(body.song?.title, 120);
        const artist = cleanText(body.song?.artist, 120);
        const yearText = cleanText(body.song?.year, 4);
        if (!title || !artist) return json({ error: "Song title and artist are required." }, 400);
        if (yearText && !/^\d{4}$/.test(yearText)) return json({ error: "Year must be four digits or blank." }, 400);
        const categories = Array.isArray(body.song?.categories)
          ? body.song.categories.map((v: unknown) => cleanText(v, 60)).filter(Boolean)
          : cleanText(body.song?.categories, 300).split(";").map((v: string) => v.trim()).filter(Boolean);
        const values = {
          title, artist, original_year: yearText ? Number(yearText) : null,
          decade: cleanText(body.song?.decade, 12) || null,
          genre: cleanText(body.song?.genre, 80), categories, active: body.song?.active !== false,
          updated_at: new Date().toISOString(),
        };
        const query = body.song?.id
          ? admin.from("songs").update(values).eq("id", body.song.id).select("id").single()
          : admin.from("songs").insert(values).select("id").single();
        const { data, error } = await query;
        if (error) throw error;
        return json({ ok: true, id: data.id });
      }
      if (body.operation === "deactivate-song") {
        const { error } = await admin.from("songs").update({ active: false, updated_at: new Date().toISOString() }).eq("id", body.songId);
        if (error) throw error;
        return json({ ok: true });
      }
      return json({ error: "Unknown admin operation." }, 400);
    }

    return json({ error: "Unknown action." }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected service error.";
    const status = message.includes("Sign in") || message.includes("authorized") || message.includes("session") ? 401 : 500;
    console.error("song-requests error:", message);
    return json({ error: message }, status);
  }
});
