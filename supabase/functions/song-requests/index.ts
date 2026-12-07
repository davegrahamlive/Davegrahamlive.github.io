import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const PUBLISHABLE_KEY = publishableKeys.default ?? "";
const SECRET_KEY = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const ADMIN_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Dave Graham Live | Song Request Admin</title>\n<style>\n:root{color-scheme:dark;--bg:#10151e;--panel:#1a2230;--line:#344052;--text:#f4f6fa;--muted:#aab4c2;--yellow:#fff000;--blue:#73bfff;--green:#46c58a;--red:#ff7777}\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 Arial,sans-serif}main{max-width:1120px;margin:0 auto;padding:22px}h1,h2{margin:0 0 14px}h1{font-size:25px}h2{font-size:19px;color:var(--yellow)}p{color:var(--muted)}button,input,select{font:inherit;border-radius:6px;padding:10px;border:1px solid var(--line);background:#0d121a;color:var(--text)}button{cursor:pointer;background:var(--yellow);color:#111;font-weight:700;border-color:var(--yellow)}button.secondary{background:#263448;color:var(--text);border-color:#42516a}button.danger{background:#572d36;color:#fff;border-color:#75414c}button:disabled{opacity:.5;cursor:not-allowed}.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px;margin:16px 0}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.row input{flex:1;min-width:180px}.status{color:var(--muted);min-height:22px}.on{color:var(--green)}.off{color:var(--red)}.request{border-top:1px solid var(--line);padding:14px 0}.request:first-child{border-top:0}.request strong{color:#fff}.request small{color:var(--muted)}.request ul{margin:8px 0;padding-left:20px}.request select{margin:6px 0}.hidden{display:none!important}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.grid input,.grid select{width:100%}.song{display:grid;grid-template-columns:1fr auto;gap:8px;padding:9px 0;border-top:1px solid var(--line)}.toast-stack{position:fixed;right:14px;top:14px;z-index:5;display:flex;flex-direction:column;gap:8px;width:min(340px,calc(100vw - 28px))}.toast{background:#243449;border:1px solid #6680a0;border-radius:8px;padding:12px 16px;box-shadow:0 8px 30px #0008}.muted{color:var(--muted)}@media(max-width:650px){main{padding:14px}.grid{grid-template-columns:1fr}.row>*{width:100%}}\n</style>\n</head>\n<body>\n<main>\n  <h1>Dave Graham Live — Song Request Admin</h1>\n  <section id=\"login\" class=\"panel\">\n    <h2>Admin sign-in</h2>\n    <p>Enter your Dave Graham Live email address. Supabase will send a secure sign-in link.</p>\n    <div class=\"row\"><input id=\"email\" type=\"email\" autocomplete=\"email\" placeholder=\"Email address\"><button id=\"send-link\">Send sign-in link</button></div>\n    <p id=\"login-status\" class=\"status\"></p>\n  </section>\n  <section id=\"app\" class=\"hidden\">\n    <div class=\"row\"><span id=\"signed-in\" class=\"muted\"></span><button id=\"sign-out\" class=\"secondary\">Sign out</button></div>\n    <section class=\"panel\">\n      <h2>Show Mode</h2>\n      <div class=\"row\"><strong id=\"show-state\">Checking…</strong><button id=\"show-toggle\">Turn Show Mode ON</button></div>\n      <p id=\"show-note\" class=\"status\">When enabled, requests automatically close after exactly four hours.</p>\n    </section>\n    <section class=\"panel\">\n      <h2>Incoming Requests</h2>\n      <p class=\"muted\">This dashboard checks for new requests every 15 seconds while open. Each new submission gets its own alert.</p>\n      <div class=\"row\"><button id=\"sound-toggle\" class=\"secondary\" type=\"button\">Enable sound alerts</button><span class=\"muted\">Tap once on this device to allow audible alerts.</span></div>\n      <div id=\"requests\"><p class=\"muted\">Loading requests…</p></div>\n    </section>\n    <section class=\"panel\">\n      <h2>Song Catalog</h2>\n      <form id=\"song-form\">\n        <input type=\"hidden\" id=\"song-id\">\n        <div class=\"grid\">\n          <input id=\"song-title\" required maxlength=\"120\" placeholder=\"Song title\">\n          <input id=\"song-artist\" required maxlength=\"120\" placeholder=\"Artist\">\n          <input id=\"song-year\" inputmode=\"numeric\" maxlength=\"4\" placeholder=\"Original year\">\n          <input id=\"song-decade\" maxlength=\"12\" placeholder=\"Decade (e.g. 1980s)\">\n          <input id=\"song-genre\" maxlength=\"80\" placeholder=\"Genre\">\n          <input id=\"song-categories\" maxlength=\"300\" placeholder=\"Categories, separated by semicolons\">\n        </div>\n        <div class=\"row\"><button type=\"submit\">Save song</button><button type=\"button\" id=\"cancel-song\" class=\"secondary\">Clear form</button></div>\n        <p id=\"song-status\" class=\"status\"></p>\n      </form>\n      <div id=\"catalog\"><p class=\"muted\">Loading catalog…</p></div>\n    </section>\n  </section>\n  <div id=\"toast-stack\" class=\"toast-stack\" aria-live=\"polite\"></div>\n</main>\n<script type=\"module\">\nimport { createClient } from \"https://esm.sh/@supabase/supabase-js@2.95.0\";\nconst SUPABASE_URL = \"https://slmunjihfwabskjqrofn.supabase.co\";\nconst SUPABASE_KEY = \"sb_publishable_oWp5cwg8MV8ksVT1gWhFOQ_Zv9GRWB-\";\nconst API = SUPABASE_URL + \"/functions/v1/song-requests\";\nconst ADMIN_REDIRECT_URL = SUPABASE_URL + \"/functions/v1/song-requests?view=admin\";\nconst supabase = createClient(SUPABASE_URL, SUPABASE_KEY);\nconst $ = id => document.getElementById(id);\nlet session = null, pollTimer = null, knownRequestIds = new Set(), firstLoad = true, songs = [], soundEnabled = false, audioContext = null;\nconst headers = () => ({ \"Content-Type\":\"application/json\", \"apikey\":SUPABASE_KEY, ...(session?.access_token ? { \"Authorization\":\"Bearer \"+session.access_token } : {}) });\nasync function api(action, method=\"GET\", body=null, view=null) {\n  const url = API + \"?action=\" + encodeURIComponent(action) + (view ? \"&view=\"+encodeURIComponent(view) : \"\");\n  const response = await fetch(url,{method,headers:headers(),...(body ? {body:JSON.stringify(body)}:{})});\n  const result = await response.json();\n  if (!response.ok) throw new Error(result.error || \"The request failed.\");\n  return result;\n}\nfunction message(id,text){$(id).textContent=text;}\nfunction toast(text){const t=document.createElement(\"div\");t.className=\"toast\";t.setAttribute(\"role\",\"status\");t.textContent=text;$(\"toast-stack\").append(t);setTimeout(()=>t.remove(),15000);}\nfunction beep(){if(!soundEnabled||!audioContext)return;try{const o=audioContext.createOscillator(),g=audioContext.createGain();o.connect(g);g.connect(audioContext.destination);o.frequency.value=880;g.gain.value=.12;o.start();o.stop(audioContext.currentTime+.18);}catch{}}\n$(\"sound-toggle\").addEventListener(\"click\",async()=>{try{if(!soundEnabled){audioContext=audioContext||new AudioContext();await audioContext.resume();soundEnabled=true;$(\"sound-toggle\").textContent=\"Sound alerts: ON\";}else{soundEnabled=false;$(\"sound-toggle\").textContent=\"Enable sound alerts\";}}catch(e){toast(\"Sound could not be enabled in this browser.\");}});\nasync function sendLink(){\n  const email=$(\"email\").value.trim();\n  if(!email){message(\"login-status\",\"Enter your email address.\");return;}\n  $(\"send-link\").disabled=true;message(\"login-status\",\"Sending sign-in link…\");\n  const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:ADMIN_REDIRECT_URL}});\n  $(\"send-link\").disabled=false;\n  message(\"login-status\",error?error.message:\"Check your inbox for the secure sign-in link.\");\n}\n$(\"send-link\").addEventListener(\"click\",sendLink);\n$(\"email\").addEventListener(\"keydown\",e=>{if(e.key===\"Enter\")sendLink();});\nasync function start(){\n  const {data}=await supabase.auth.getSession();session=data.session;\n  if(!session){$(\"login\").classList.remove(\"hidden\");$(\"app\").classList.add(\"hidden\");return;}\n  try{\n    const test=await api(\"admin\",\"GET\",null,\"settings\");\n    $(\"login\").classList.add(\"hidden\");$(\"app\").classList.remove(\"hidden\");\n    $(\"signed-in\").textContent=\"Signed in as \"+(test.user||session.user.email);\n    updateShow(test.showMode);await loadRequests();await loadCatalog();\n    if(pollTimer)clearInterval(pollTimer);pollTimer=setInterval(()=>Promise.all([loadRequests(),loadSettings()]).catch(e=>toast(e.message)),15000);\n  }catch(e){\n    $(\"login\").classList.remove(\"hidden\");$(\"app\").classList.add(\"hidden\");\n    message(\"login-status\",e.message+\" If this is your first login, the admin account still needs to be authorized.\");\n  }\n}\nasync function loadSettings(){const r=await api(\"admin\",\"GET\",null,\"settings\");updateShow(r.showMode);}\nfunction updateShow(s){\n  const on=s?.enabled===true;\n  $(\"show-state\").textContent=on?\"SHOW MODE IS ON\":\"SHOW MODE IS OFF\";\n  $(\"show-state\").className=on?\"on\":\"off\";\n  $(\"show-toggle\").textContent=on?\"Turn Show Mode OFF\":\"Turn Show Mode ON\";\n  $(\"show-note\").textContent=on&&s.autoOffAt?\"Automatically closes at \"+new Date(s.autoOffAt).toLocaleTimeString([], {hour:\"numeric\",minute:\"2-digit\"})+\".\":\"When enabled, requests automatically close after exactly four hours.\";\n}\n$(\"show-toggle\").addEventListener(\"click\",async()=>{\n  $(\"show-toggle\").disabled=true;\n  try{const r=await api(\"admin\",\"POST\",{operation:\"show-mode\",enabled:$(\"show-state\").classList.contains(\"off\")});updateShow(r.showMode);}\n  catch(e){toast(e.message);}finally{$(\"show-toggle\").disabled=false;}\n});\nfunction alertNewRequest(r){\n  const names=(r.request_songs||[]).sort((a,b)=>a.sort_order-b.sort_order).map(s=>\"“\"+s.song_title+\"”\").join(\", \");\n  const text=\"NEW REQUEST: \"+r.first_name+\" — \"+names;\n  toast(text);beep();\n}\nasync function loadRequests(){\n  const r=await api(\"admin\",\"GET\",null,\"requests\");\n  const list=r.requests||[];\n  if(!firstLoad){for(const item of list){if(!knownRequestIds.has(item.id))alertNewRequest(item);}}\n  knownRequestIds=new Set(list.map(x=>x.id));firstLoad=false;\n  if(!list.length){$(\"requests\").innerHTML='<p class=\"muted\">No requests yet.</p>';return;}\n  $(\"requests\").replaceChildren(...list.map(r=>{\n    const wrap=document.createElement(\"article\");wrap.className=\"request\";\n    const date=new Date(r.submitted_at).toLocaleString();\n    const heading=document.createElement(\"div\");heading.innerHTML=\"<strong></strong> <small></small>\";\n    heading.querySelector(\"strong\").textContent=r.first_name;\n    heading.querySelector(\"small\").textContent=\" · \"+date;\n    const ul=document.createElement(\"ul\");\n    (r.request_songs||[]).sort((a,b)=>a.sort_order-b.sort_order).forEach(s=>{const li=document.createElement(\"li\");li.textContent=s.song_title+\" — \"+s.artist;ul.append(li);});\n    const contribution=document.createElement(\"p\");contribution.className=\"muted\";contribution.textContent=r.contribution_note||\"None\";\n    const privacy=document.createElement(\"p\");privacy.className=\"muted\";privacy.textContent=r.newsletter_consent&&r.email?\"Newsletter opt-in: \"+r.email:\"No email retained (no newsletter opt-in).\";\n    const select=document.createElement(\"select\");[\"New\",\"Accepted\",\"Played\",\"Unable\"].forEach(v=>select.add(new Option(v,v)));select.value=r.status;\n    select.addEventListener(\"change\",async()=>{try{await api(\"admin\",\"POST\",{operation:\"status\",requestId:r.id,status:select.value});}catch(e){toast(e.message);}});\n    wrap.append(heading,ul,contribution,privacy,select);return wrap;\n  }));\n}\nasync function loadCatalog(){\n  const r=await api(\"admin\",\"GET\",null,\"catalog\");songs=r.songs||[];\n  $(\"catalog\").replaceChildren(...songs.map(s=>{\n    const row=document.createElement(\"div\");row.className=\"song\";\n    const label=document.createElement(\"div\");label.textContent=s.title+\" — \"+s.artist+(s.active?\"\":\" (inactive)\");\n    const actions=document.createElement(\"div\");actions.className=\"row\";\n    const edit=document.createElement(\"button\");edit.className=\"secondary\";edit.textContent=\"Edit\";edit.addEventListener(\"click\",()=>editSong(s));\n    const toggle=document.createElement(\"button\");toggle.className=\"danger\";toggle.textContent=s.active?\"Deactivate\":\"Reactivate\";\n    toggle.addEventListener(\"click\",async()=>{try{if(s.active)await api(\"admin\",\"POST\",{operation:\"deactivate-song\",songId:s.id});else await api(\"admin\",\"POST\",{operation:\"save-song\",song:{id:s.id,title:s.title,artist:s.artist,year:s.original_year||\"\",decade:s.decade||\"\",genre:s.genre||\"\",categories:s.categories||[],active:true}});await loadCatalog();}catch(e){message(\"song-status\",e.message);}});\n    actions.append(edit,toggle);row.append(label,actions);return row;\n  }));\n}\nfunction editSong(s){\n  $(\"song-id\").value=s.id;$(\"song-title\").value=s.title;$(\"song-artist\").value=s.artist;\n  $(\"song-year\").value=s.original_year||\"\";$(\"song-decade\").value=s.decade||\"\";\n  $(\"song-genre\").value=s.genre||\"\";$(\"song-categories\").value=(s.categories||[]).join(\"; \");\n  window.scrollTo({top:document.body.scrollHeight,behavior:\"smooth\"});\n}\n$(\"cancel-song\").addEventListener(\"click\",()=>$(\"song-form\").reset());\n$(\"song-form\").addEventListener(\"submit\",async e=>{\n  e.preventDefault();message(\"song-status\",\"Saving…\");\n  const song={id:$(\"song-id\").value||undefined,title:$(\"song-title\").value,artist:$(\"song-artist\").value,year:$(\"song-year\").value,decade:$(\"song-decade\").value,genre:$(\"song-genre\").value,categories:$(\"song-categories\").value,active:true};\n  try{await api(\"admin\",\"POST\",{operation:\"save-song\",song});$(\"song-form\").reset();message(\"song-status\",\"Song saved.\");await loadCatalog();}\n  catch(err){message(\"song-status\",err.message);}\n});\n$(\"sign-out\").addEventListener(\"click\",async()=>{if(pollTimer)clearInterval(pollTimer);await supabase.auth.signOut();location.reload();});\nsupabase.auth.onAuthStateChange(()=>{start();});\nstart();\n</script>\n</body>\n</html>";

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
      const html = ADMIN_HTML;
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
