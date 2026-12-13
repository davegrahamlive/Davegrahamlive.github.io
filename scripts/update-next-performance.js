const https = require("https");
const fs = require("fs");

const calendarId = "8f482579c5563034b2175a2986f82b203f374a605a962fb26a6326f83c0f7c8e@group.calendar.google.com";
const feedUrl = "https://calendar.google.com/calendar/ical/" + encodeURIComponent(calendarId) + "/public/basic.ics";
const timezone = "America/New_York";

function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, response => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        return resolve(fetchText(response.headers.location));
      }
      if (response.statusCode !== 200) return reject(new Error("Calendar feed returned HTTP " + response.statusCode));
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => body += chunk);
      response.on("end", () => resolve(body));
    }).on("error", reject);
  });
}

function unescapeIcs(value = "") {
  return value.replace(/\\n/gi, " ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();
}

function localParts(value, params) {
  const dateOnly = value.match(/^(\\d{4})(\\d{2})(\\d{2})$/);
  if (dateOnly) return { y:+dateOnly[1], m:+dateOnly[2], d:+dateOnly[3], hh:0, mm:0, allDay:true };

  const utc = value.match(/^(\\d{4})(\\d{2})(\\d{2})T(\\d{2})(\\d{2})(\\d{2})Z$/);
  if (utc) {
    const instant = new Date(Date.UTC(+utc[1], +utc[2]-1, +utc[3], +utc[4], +utc[5], +utc[6]));
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone, year:"numeric", month:"2-digit", day:"2-digit",
      hour:"2-digit", minute:"2-digit", hourCycle:"h23"
    }).formatToParts(instant);
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return { y:+p.year, m:+p.month, d:+p.day, hh:+p.hour, mm:+p.minute, allDay:false };
  }

  const local = value.match(/^(\\d{4})(\\d{2})(\\d{2})T(\\d{2})(\\d{2})(?:\\d{2})?$/);
  if (!local) return null;
  return { y:+local[1], m:+local[2], d:+local[3], hh:+local[4], mm:+local[5], allDay:false };
}

function prettyDate(p) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone:"UTC", weekday:"long", month:"long", day:"numeric"
  }).format(new Date(Date.UTC(p.y, p.m-1, p.d)));
}

function prettyTime(p) {
  if (p.allDay) return "";
  const hour = p.hh % 12 || 12;
  return hour + (p.mm ? ":" + String(p.mm).padStart(2, "0") : "") + (p.hh < 12 ? " AM" : " PM");
}

function key(p) {
  return [p.y, String(p.m).padStart(2,"0"), String(p.d).padStart(2,"0")].join("-") +
    "T" + String(p.hh).padStart(2,"0") + ":" + String(p.mm).padStart(2,"0");
}

function prop(lines, name) {
  const line = lines.find(x => x.startsWith(name + ":") || x.startsWith(name + ";"));
  if (!line) return null;
  const index = line.indexOf(":");
  return { params: line.slice(0, index), value: line.slice(index + 1) };
}

async function main() {
  const ics = await fetchText(feedUrl);
  const unfolded = ics.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1).map(x => x.split("END:VEVENT")[0]);
  const nowParts = new Intl.DateTimeFormat("en-US", {
    timeZone:timezone, year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  }).formatToParts(new Date());
  const now = Object.fromEntries(nowParts.map(x => [x.type, x.value]));
  const nowKey = [now.year, now.month, now.day].join("-") + "T" + now.hour + ":" + now.minute;

  const events = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    if (lines.some(x => x === "STATUS:CANCELLED")) continue;
    const startProp = prop(lines, "DTSTART");
    const titleProp = prop(lines, "SUMMARY");
    if (!startProp || !titleProp) continue;
    const start = localParts(startProp.value, startProp.params);
    if (!start || key(start) < nowKey) continue;

    const endProp = prop(lines, "DTEND");
    const end = endProp ? localParts(endProp.value, endProp.params) : null;
    let time = prettyTime(start);
    if (end && !start.allDay && !end.allDay && start.y === end.y && start.m === end.m && start.d === end.d) {
      const endTime = prettyTime(end);
      if (endTime) {
        const startMeridiem = start.hh < 12 ? "AM" : "PM";
        const endMeridiem = end.hh < 12 ? "AM" : "PM";
        const startHour = start.hh % 12 || 12;
        const startMinute = start.mm ? ":" + String(start.mm).padStart(2,"0") : "";
        const endHour = end.hh % 12 || 12;
        const endMinute = end.mm ? ":" + String(end.mm).padStart(2,"0") : "";
        time = startHour + startMinute + (startMeridiem === endMeridiem ? "" : " " + startMeridiem) +
          "–" + endHour + endMinute + " " + endMeridiem;
      }
    }
    const locationProp = prop(lines, "LOCATION");
    events.push({
      sortKey:key(start),
      title:unescapeIcs(titleProp.value),
      venue:locationProp ? unescapeIcs(locationProp.value) : "",
      date:prettyDate(start),
      time
    });
  }

  events.sort((a,b) => a.sortKey.localeCompare(b.sortKey));
  const next = events.length ? events[0] : null;
  const output = next ? {
    title:next.title, venue:next.venue, date:next.date, time:next.time,
    updatedAt:new Date().toISOString()
  } : null;
  fs.writeFileSync("next-performance.json", JSON.stringify(output, null, 2) + "\n");
  console.log(output ? "Next performance: " + output.date + " — " + output.title : "No upcoming public performances found.");
}

main().catch(error => { console.error(error); process.exit(1); });
