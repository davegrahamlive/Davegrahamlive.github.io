/**
 * Dave Graham Live — Song Request + Catalog Service
 * Run setupRequestSystem() once; keep this Apps Script project private.
 * Set DASHBOARD_PASSWORD in Script Properties before deploying.
 */
const REQUEST_HEADERS = ["Request ID","Submitted At","First Name","Songs","Contribution","Status","Email"];
const SONG_HEADERS = ["Song ID","Song Title","Artist","Original Year","Decade","BPM","Genre","Categories","Active"];
const VALID_STATUSES = ["New","Accepted","Played","Unable"];

// One-time editor entry point. Block calls from the deployed web app.
function setupRequestSystem() {
  if (ScriptApp.getService().getUrl()) {
    throw new Error("Run setupRequestSystem from the Apps Script editor before deploying the web app.");
  }
  return setupRequestSystem_();
}

function setupRequestSystem_() {
  const dashboardPassword=PropertiesService.getScriptProperties().getProperty("DASHBOARD_PASSWORD")||"";
  if(dashboardPassword.length<16) throw new Error("Set DASHBOARD_PASSWORD to a unique password of at least 16 characters before running setup.");
  const props=PropertiesService.getScriptProperties();
  let id=props.getProperty("SPREADSHEET_ID"), ss;
  if(id) ss=SpreadsheetApp.openById(id);
  else {ss=SpreadsheetApp.create("Dave Graham Live — Requests and Song Catalog");id=ss.getId();props.setProperty("SPREADSHEET_ID",id);}
  let requests=ss.getSheetByName("Requests");
  if(!requests){
    const existingSongs=ss.getSheetByName("Songs"), sheets=ss.getSheets();
    if(!existingSongs&&sheets.length===1&&sheets[0].getLastRow()===0) requests=sheets[0].setName("Requests");
    else requests=ss.insertSheet("Requests");
  }
  ensureRequestEmailColumn_(requests);
  let songs=ss.getSheetByName("Songs");
  if(!songs) songs=ss.insertSheet("Songs");
  if(songs.getLastRow()===0){
    songs.appendRow(SONG_HEADERS);
    const rows=INITIAL_SONGS.map(s=>[Utilities.getUuid(),s["Song Title"]||"",s.Artist||"",s["Original Year"]||"",s.Decade||"",s.BPM||"",s.Genre||"",s.Categories||"",true]);
    if(rows.length)songs.getRange(2,1,rows.length,SONG_HEADERS.length).setValues(rows);
    songs.setFrozenRows(1);songs.getRange(1,1,1,SONG_HEADERS.length).setFontWeight("bold");songs.autoResizeColumns(1,SONG_HEADERS.length);
    songs.getRange(1,1,songs.getLastRow(),SONG_HEADERS.length).createFilter();
  }
  Logger.log("Private spreadsheet ready: "+ss.getUrl());
  return ss.getUrl();
}

function doGet(e) {
  const p=(e&&e.parameter)||{};
  if(p.callback){
    const cb=String(p.callback);
    if(!/^[A-Za-z_$][0-9A-Za-z_$]*(\.[A-Za-z_$][0-9A-Za-z_$]*)*$/.test(cb))
      return ContentService.createTextOutput("/* invalid callback */").setMimeType(ContentService.MimeType.JAVASCRIPT);
    const data=JSON.stringify({songs:getPublicCatalog_(),showMode:isShowModeOn_()}).replace(/</g,"\\u003c");
    return ContentService.createTextOutput(cb+"("+data+");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  if(p.view==="dashboard") return HtmlService.createHtmlOutputFromFile("Dashboard").setTitle("Dave Graham Live — Admin").addMetaTag("viewport","width=device-width, initial-scale=1");
  return HtmlService.createHtmlOutput("<!doctype html><html><body style='font:16px Arial;padding:24px'><h2>Dave Graham Live service</h2><p>The public catalog and request service are active. Admin access uses <code>?view=dashboard</code>.</p></body></html>");
}

function doPost(e) {
  try {
    const p=(e&&e.parameter)||{};
    if(String(p.website||"").trim()) return guestResponse_(true);
    if(!isShowModeOn_()) return guestResponse_(false,"Dave is not accepting song requests right now. Please check back during a live show.");
    const name=cleanText_(p.firstName,40);
    if(!name) return guestResponse_(false,"Please enter your first name.");
    if(/^[=+@-]/.test(name)) return guestResponse_(false,"Please enter a first name without spreadsheet formula characters.");
    const email=cleanText_(p.email,254).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/^[=+@-]/.test(email))
      return guestResponse_(false,"Please enter a valid email address.");
    // The email is required for request processing, but is retained only when
    // the guest explicitly opts in to the newsletter.
    const newsletterConsent = ["true","on","1","yes"].includes(String(p.newsletterConsent||"").trim().toLowerCase());
    const retainedEmail = newsletterConsent ? email : "";
    let selected;
    try{selected=JSON.parse(p.songs||"[]");}catch(_){selected=null;}
    if(!Array.isArray(selected)||selected.length<1||selected.length>30) return guestResponse_(false,"Please review your selected songs and try again.");
    const catalog=getPublicCatalog_(), normalized=[], seen={};
    selected.forEach(item=>{
      const title=cleanText_(item&&item.title,120), artist=cleanText_(item&&item.artist,120), key=(title+"|"+artist).toLowerCase();
      if(!title||!artist) throw new Error("A selected song is incomplete.");
      if(seen[key]) throw new Error("A song appears more than once.");
      if(!catalog.some(s=>(s.title+"|"+s.artist).toLowerCase()===key)) throw new Error("A selected song is no longer in the catalog. Refresh the page.");
      seen[key]=true;normalized.push({title:title,artist:artist});
    });
    const contribution=String(p.contribution||"none");
    if(!["none","cash"].includes(contribution)) return guestResponse_(false,"Please choose a valid contribution option.");
    if(normalized.length>=4&&contribution!=="cash") return guestResponse_(false,"Four or more songs require a $20+ cash tip already placed in the tip jar.");
    const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if(!id) return guestResponse_(false,"The request service is not configured yet. Please ask Dave for help.");
    const fingerprint=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,name.toLowerCase()+"|"+normalized.map(s=>s.title.toLowerCase()+"|"+s.artist.toLowerCase()).join("||")).map(b=>("0"+(b&255).toString(16)).slice(-2)).join("");
    const cache=CacheService.getScriptCache();
    const lock=LockService.getScriptLock();lock.waitLock(10000);
    try{
      // Check the duplicate window only after acquiring the lock so simultaneous
      // submissions with the same fingerprint cannot both pass the check.
      if(cache.get("recent:"+fingerprint)) return guestResponse_(false,"That request was just received. Please wait a moment before submitting again.");
      if(!isShowModeOn_()) return guestResponse_(false,"Dave has just closed song requests. Please try again during a live show.");
      const sheet=SpreadsheetApp.openById(id).getSheetByName("Requests");
      if(!sheet) throw new Error("Requests tab is missing. Run setupRequestSystem().");
      ensureRequestEmailColumn_(sheet);
      sheet.appendRow([Utilities.getUuid(),new Date(),name,normalized.map(s=>s.title+" — "+s.artist).join("\n"),contribution==="cash"?"Cash tip claimed — verify at venue":"None","New",retainedEmail]);
      cache.put("recent:"+fingerprint,"1",90);
    }finally{lock.releaseLock();}
    return guestResponse_(true);
  }catch(err){console.error(err);return guestResponse_(false,err.message||"Something went wrong. Please try again.");}
}

function guestResponse_(ok,message){
  const heading=ok?"Request received!":"Request not submitted";
  const detail=ok?"Thanks for sending Dave your song request. Requests are not guarantees; Dave decides whether and when to play them.":(message||"Please try again.");
  const html="<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0;padding:18px;background:#121722;color:#f5f7fa;font:15px/1.6 Arial,sans-serif'><h2 style='color:#fff000'>"+escapeHtml_(heading)+"</h2><p>"+escapeHtml_(detail)+"</p>"+(ok?"<p><a style='color:#69b7ff' href='https://davegrahamlive.com/events.html'>Upcoming events</a> · <a style='color:#69b7ff' href='https://davegrahamlive.com/'>Dave Graham Live</a></p>":"")+"</body></html>";
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getPublicCatalog_(){
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if(!id)return [];
  const sheet=SpreadsheetApp.openById(id).getSheetByName("Songs");
  if(!sheet||sheet.getLastRow()<2)return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,SONG_HEADERS.length).getValues()
    .filter(r=>r[8]===true||String(r[8]).toLowerCase()==="true")
    .map(r=>({id:String(r[0]),title:String(r[1]),artist:String(r[2]),year:String(r[3]),decade:String(r[4]),bpm:String(r[5]),genre:String(r[6]),categories:String(r[7])}));
}

function isShowModeOn_(){return PropertiesService.getScriptProperties().getProperty("SHOW_MODE")==="ON";}
function getShowMode(token){requireDashboard_(token);return {enabled:isShowModeOn_()};}
function setShowMode(token,enabled){
  requireDashboard_(token);
  PropertiesService.getScriptProperties().setProperty("SHOW_MODE",enabled===true?"ON":"OFF");
  return {enabled:isShowModeOn_()};
}

function authenticateDashboard(password){
  const expected=PropertiesService.getScriptProperties().getProperty("DASHBOARD_PASSWORD");
  if(!expected||String(password||"")!==expected)return {ok:false};
  const token=Utilities.getUuid()+Utilities.getUuid();CacheService.getScriptCache().put("dashboard:"+token,"1",21600);return {ok:true,token:token};
}
function requireDashboard_(token){if(!token||CacheService.getScriptCache().get("dashboard:"+token)!=="1")throw new Error("Session expired. Sign in again.");}

function getCatalog(token){
  requireDashboard_(token);
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID"),sheet=SpreadsheetApp.openById(id).getSheetByName("Songs");
  if(!sheet||sheet.getLastRow()<2)return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,SONG_HEADERS.length).getValues().filter(r=>r[8]===true||String(r[8]).toLowerCase()==="true").map(r=>({id:String(r[0]),title:String(r[1]),artist:String(r[2]),year:String(r[3]),decade:String(r[4]),bpm:String(r[5]),genre:String(r[6]),categories:String(r[7]),active:true})).sort((a,b)=>a.title.localeCompare(b.title));
}
function saveCatalogSong(token,song){
  requireDashboard_(token);song=song||{};
  const title=cleanText_(song.title,120),artist=cleanText_(song.artist,120),year=cleanText_(song.year,4),bpm=cleanText_(song.bpm,5);
  if(!title||!artist)throw new Error("Song title and artist are required.");
  if(year&&!/^\d{4}$/.test(year))throw new Error("Year must be four digits or blank.");
  if(bpm&&!/^\d{1,4}$/.test(bpm))throw new Error("BPM must be a whole number or blank.");
  const decade=cleanText_(song.decade,12),genre=cleanText_(song.genre,80),categories=cleanText_(song.categories,160);
  if([title,artist,decade,genre,categories].some(v=>/^[=+@-]/.test(v)))throw new Error("Song fields cannot begin with spreadsheet formula characters.");
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if(!id)throw new Error("The catalog is not configured yet. Run setupRequestSystem().");
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sheet=SpreadsheetApp.openById(id).getSheetByName("Songs");
    if(!sheet)throw new Error("Songs tab is missing. Run setupRequestSystem().");
    const last=sheet.getLastRow(),rows=last>1?sheet.getRange(2,1,last-1,SONG_HEADERS.length).getValues():[],songId=cleanText_(song.id,80)||Utilities.getUuid();
    let existingRow=0;
    for(let i=0;i<rows.length;i++){
      if(String(rows[i][0])===songId){existingRow=i+2;continue;}
      if(String(rows[i][1]).toLowerCase()===title.toLowerCase()&&String(rows[i][2]).toLowerCase()===artist.toLowerCase()&&String(rows[i][8]).toLowerCase()!=="false")throw new Error("That song and artist are already in the catalog.");
    }
    if(song.id&&!existingRow)throw new Error("This song could not be found. Refresh the catalog and try again.");
    const values=[songId,title,artist,year,decade,bpm,genre,categories,true];
    if(existingRow)sheet.getRange(existingRow,1,1,SONG_HEADERS.length).setValues([values]);else sheet.appendRow(values);
    return {ok:true,id:songId};
  }finally{lock.releaseLock();}
}
function deleteCatalogSong(token,songId){
  requireDashboard_(token);
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if(!id)throw new Error("The catalog is not configured yet. Run setupRequestSystem().");
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sheet=SpreadsheetApp.openById(id).getSheetByName("Songs");
    if(!sheet||sheet.getLastRow()<2)throw new Error("Song not found.");
    const ids=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues();
    for(let i=0;i<ids.length;i++)if(String(ids[i][0])===String(songId)){sheet.getRange(i+2,9).setValue(false);return {ok:true};}
    throw new Error("Song not found.");
  }finally{lock.releaseLock();}
}
function getDashboardRequests(token){
  requireDashboard_(token);
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID"),sheet=SpreadsheetApp.openById(id).getSheetByName("Requests");
  if(!sheet)return [];
  ensureRequestEmailColumn_(sheet);
  if(sheet.getLastRow()<2)return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,REQUEST_HEADERS.length).getValues().map(r=>({id:String(r[0]),submitted:r[1] instanceof Date?Utilities.formatDate(r[1],Session.getScriptTimeZone(),"MMM d, yyyy h:mm a"):String(r[1]),name:String(r[2]),songs:String(r[3]),contribution:String(r[4]),status:String(r[5]),email:String(r[6]||"")})).reverse();
}
function updateRequestStatus(token,requestId,status){
  requireDashboard_(token);
  if(!VALID_STATUSES.includes(status))throw new Error("Invalid request status.");
  const id=PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if(!id)throw new Error("The request service is not configured yet. Run setupRequestSystem().");
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sheet=SpreadsheetApp.openById(id).getSheetByName("Requests");
    if(!sheet||sheet.getLastRow()<2)throw new Error("Request not found.");
    const ids=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues();
    for(let i=0;i<ids.length;i++)if(String(ids[i][0])===String(requestId)){sheet.getRange(i+2,6).setValue(status);return {ok:true};}
    throw new Error("Request not found.");
  }finally{lock.releaseLock();}
}
function ensureRequestEmailColumn_(sheet){
  if(sheet.getLastRow()===0){
    sheet.appendRow(REQUEST_HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,REQUEST_HEADERS.length).setFontWeight("bold");
    return;
  }
  if(String(sheet.getRange(1,REQUEST_HEADERS.length).getValue())!=="Email"){
    sheet.getRange(1,REQUEST_HEADERS.length).setValue("Email").setFontWeight("bold");
  }
}
function cleanText_(value,max){return String(value==null?"":value).replace(/[<>\u0000-\u001F\u007F]/g,"").trim().slice(0,max);}
function escapeHtml_(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
