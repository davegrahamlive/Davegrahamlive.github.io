/**
 * Dave Graham Live — Song Request Service
 *
 * Deploy as a Google Apps Script web app:
 *   Execute as: Me
 *   Access: Anyone
 *
 * Run setupRequestSystem() once from the Apps Script editor and authorize Sheets.
 * Set Script Property DASHBOARD_PASSWORD before using the private dashboard.
 * Never put the dashboard password or spreadsheet ID in the public website.
 */

const HEADERS = ["Request ID", "Submitted At", "First Name", "Songs", "Contribution", "Status"];
const VALID_STATUSES = ["New", "Accepted", "Played", "Unable"];

function setupRequestSystem() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("SPREADSHEET_ID");
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create("Dave Graham Live — Song Requests");
    id = ss.getId();
    props.setProperty("SPREADSHEET_ID", id);
  }
  let sheet = ss.getSheetByName("Requests");
  if (!sheet) sheet = ss.getSheets()[0].setName("Requests");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  Logger.log("Request spreadsheet ready: " + ss.getUrl());
  return ss.getUrl();
}

function doGet(e) {
  if (e && e.parameter && e.parameter.view === "dashboard") {
    return HtmlService.createHtmlOutputFromFile("Dashboard")
      .setTitle("Dave Graham Live — Request Dashboard")
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
  }
  return HtmlService.createHtmlOutput(
    "<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'>" +
    "<body style='font:16px Arial;padding:24px'><h2>Dave Graham Live Request Service</h2>" +
    "<p>This endpoint receives song requests. The private dashboard is available at <code>?view=dashboard</code>.</p></body></html>"
  );
}

function doPost(e) {
  try {
    const p = (e && e.parameter) || {};
    // Honeypot: silently accept automated submissions without storing them.
    if (String(p.website || "").trim()) return guestResponse(true);
    const name = cleanText(p.firstName, 40);
    if (!name) return guestResponse(false, "Please enter your first name and try again.");

    let songs;
    try { songs = JSON.parse(p.songs || "[]"); } catch (_) { songs = null; }
    if (!Array.isArray(songs) || songs.length < 1 || songs.length > 30) {
      return guestResponse(false, "The song list could not be read. Please return to the catalog and try again.");
    }
    const normalized = [];
    const seen = {};
    for (const item of songs) {
      const title = cleanText(item && item.title, 120);
      const artist = cleanText(item && item.artist, 120);
      if (!title || !artist) return guestResponse(false, "One of the selected songs was incomplete. Please try again.");
      const key = (title + "|" + artist).toLowerCase();
      if (seen[key]) return guestResponse(false, "A song appears more than once. Please review your request.");
      seen[key] = true;
      normalized.push({title: title, artist: artist});
    }

    const contribution = String(p.contribution || "none");
    if (!["none", "venmo", "cash"].includes(contribution)) {
      return guestResponse(false, "Please choose a valid contribution option.");
    }
    if (normalized.length >= 4 && contribution === "none") {
      return guestResponse(false, "Requests of four or more songs require a $20 contribution or an eligible $20+ cash tip.");
    }

    const props = PropertiesService.getScriptProperties();
    const spreadsheetId = props.getProperty("SPREADSHEET_ID");
    if (!spreadsheetId) return guestResponse(false, "The request service is not fully configured yet. Please ask Dave for help.");
    const fingerprint = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      name.toLowerCase() + "|" + normalized.map(s => s.title.toLowerCase()).join("|")
    ).map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
    const cache = CacheService.getScriptCache();
    if (cache.get("recent:" + fingerprint)) {
      return guestResponse(false, "That request was just received. Please wait a moment before submitting again.");
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName("Requests");
      if (!sheet) throw new Error("Requests sheet is missing. Run setupRequestSystem().");
      const id = Utilities.getUuid();
      sheet.appendRow([
        id,
        new Date(),
        name,
        normalized.map(s => s.title + " — " + s.artist).join("\n"),
        contribution,
        "New"
      ]);
      cache.put("recent:" + fingerprint, "1", 90);
    } finally {
      lock.releaseLock();
    }
    return guestResponse(true);
  } catch (err) {
    console.error(err);
    return guestResponse(false, "Something went wrong while saving your request. Please try again or tell Dave at the venue.");
  }
}

function guestResponse(ok, message) {
  const heading = ok ? "Request received!" : "Request not submitted";
  const detail = ok
    ? "Thanks for sending Dave your song request. Requests are not guarantees; Dave decides whether and when to play them."
    : (message || "Please try again.");
  const html = "<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'>" +
    "<body style='margin:0;padding:18px;background:#121722;color:#f5f7fa;font:15px/1.6 Arial,sans-serif'>" +
    "<h2 style='margin:0 0 8px;color:#fff000'>" + escapeHtml(heading) + "</h2>" +
    "<p>" + escapeHtml(detail) + "</p>" +
    (ok ? "<p><a style='color:#69b7ff' href='https://davegrahamlive.com/events.html' target='_blank'>See upcoming events</a> · " +
      "<a style='color:#69b7ff' href='https://davegrahamlive.com/' target='_blank'>Dave Graham Live</a></p>" : "") +
    "</body></html>";
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function cleanText(value, max) {
  return String(value == null ? "" : value).replace(/[<>\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

function authenticateDashboard(password) {
  const expected = PropertiesService.getScriptProperties().getProperty("DASHBOARD_PASSWORD");
  if (!expected || String(password || "") !== expected) return {ok: false};
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put("dashboard:" + token, "1", 21600);
  return {ok: true, token: token};
}

function requireDashboard(token) {
  if (!token || CacheService.getScriptCache().get("dashboard:" + token) !== "1") {
    throw new Error("Dashboard session expired. Sign in again.");
  }
}

function getDashboardRequests(token) {
  requireDashboard(token);
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Request spreadsheet is not configured.");
  const sheet = SpreadsheetApp.openById(id).getSheetByName("Requests");
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
  return rows.map(r => ({
    id: String(r[0]),
    submitted: r[1] instanceof Date ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), "MMM d, yyyy h:mm a") : String(r[1]),
    name: String(r[2]),
    songs: String(r[3]),
    contribution: String(r[4]),
    status: String(r[5])
  })).reverse();
}

function updateRequestStatus(token, requestId, status) {
  requireDashboard(token);
  if (!VALID_STATUSES.includes(status)) throw new Error("Invalid request status.");
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  const sheet = SpreadsheetApp.openById(id).getSheetByName("Requests");
  if (!sheet || sheet.getLastRow() < 2) throw new Error("Request not found.");
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(requestId)) {
      sheet.getRange(i + 2, 6).setValue(status);
      return {ok: true};
    }
  }
  throw new Error("Request not found.");
}
