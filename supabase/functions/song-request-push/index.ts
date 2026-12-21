import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import webpush from "npm:web-push@3.6.7";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const pubs = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const secs = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const PUB = pubs.default ?? "";
const SECRET = secs.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:Davegrahamlive@gmail.com";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};
const json = (v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const dbAdmin=()=>createClient(SUPABASE_URL,SECRET,{auth:{autoRefreshToken:false,persistSession:false}});
async function adminAuth(req:Request){
 const h=req.headers.get("Authorization")??"", token=h.startsWith("Bearer ")?h.slice(7):"";
 if(!token)throw new Error("Sign in is required.");
 const auth=createClient(SUPABASE_URL,PUB,{global:{headers:{Authorization:h}},auth:{autoRefreshToken:false,persistSession:false}});
 const {data,error}=await auth.auth.getUser(token);
 if(error||!data.user)throw new Error("Your sign-in session is invalid.");
 const db=dbAdmin();
 if((data.user.email??"").toLowerCase()==="davegrahamlive@gmail.com"){
  const {error:e}=await db.from("admin_users").upsert({user_id:data.user.id},{onConflict:"user_id"});if(e)throw e;
 }
 const {data:member,error:e}=await db.from("admin_users").select("user_id").eq("user_id",data.user.id).maybeSingle();
 if(e||!member)throw new Error("This account is not authorized for notifications.");
 return {db,user:data.user};
}
async function deliver(db:ReturnType<typeof dbAdmin>,userId:string,payload:Record<string,unknown>){
 if(!VAPID_PUBLIC_KEY||!VAPID_PRIVATE_KEY)throw new Error("Push is not configured: protected VAPID secrets are missing in Supabase.");
 webpush.setVapidDetails(SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
 const {data:subs,error}=await db.from("admin_push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id",userId);
 if(error)throw error;let sent=0;
 for(const s of subs??[]){
  try{await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},JSON.stringify(payload),{TTL:60,urgency:"high"});sent++;}
  catch(e){const code=(e as {statusCode?:number}).statusCode;if(code===404||code===410)await db.from("admin_push_subscriptions").delete().eq("id",s.id);else console.error("Push delivery error",code,String(e));}
 }
 return sent;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  if(!SUPABASE_URL||!PUB||!SECRET)throw new Error("Notification service is not configured.");
  if(req.headers.get("apikey")!==PUB)return json({error:"Invalid application key."},401);
  const action=new URL(req.url).searchParams.get("action")??"";
  if(req.method==="GET"&&action==="config")return json({configured:!!(VAPID_PUBLIC_KEY&&VAPID_PRIVATE_KEY),publicKey:VAPID_PUBLIC_KEY||null});
  if(req.method!=="POST")return json({error:"Unsupported method."},405);
  const body=await req.json();
  if(action==="send"){
   const authorization=req.headers.get("Authorization")??"";
   const internalSecret=req.headers.get("x-internal-secret")??(authorization.startsWith("Bearer ")?authorization.slice(7):"");
   if(internalSecret!==SECRET)return json({error:"Not authorized."},401);
   if(!VAPID_PUBLIC_KEY||!VAPID_PRIVATE_KEY)return json({ok:false,configured:false,sent:0});
   const db=dbAdmin(),{data:admins,error}=await db.from("admin_users").select("user_id");if(error)throw error;
   let sent=0;for(const a of admins??[])sent+=await deliver(db,a.user_id,{title:String(body.title??"New song request"),body:String(body.body??"A new song request has arrived."),requestId:String(body.requestId??""),url:"https://davegrahamlive.com/song-request-backend/admin.html"});
   return json({ok:true,sent});
  }
  const {db,user}=await adminAuth(req);
  if(action==="register"){
   const endpoint=String(body.endpoint??""),p256dh=String(body.keys?.p256dh??""),auth=String(body.keys?.auth??"");
   if(!endpoint.startsWith("https://")||!p256dh||!auth)return json({error:"Incomplete push subscription."},400);
   const {error}=await db.from("admin_push_subscriptions").upsert({user_id:user.id,endpoint,p256dh,auth,user_agent:String(req.headers.get("user-agent")??"").slice(0,500),updated_at:new Date().toISOString()},{onConflict:"endpoint"});
   if(error)throw error;return json({ok:true});
  }
  if(action==="test"){
   const sent=await deliver(db,user.id,{title:"Dave Graham Live — Test",body:"Notifications are connected. This alert is silent.",url:"https://davegrahamlive.com/song-request-backend/admin.html",test:true});
   return json({ok:true,sent});
  }
  return json({error:"Unknown action."},404);
 }catch(e){const m=e instanceof Error?e.message:"Unexpected notification error.";console.error("song-request-push:",m);return json({error:m},m.includes("Sign in")||m.includes("authorized")||m.includes("session")?401:500);}
});