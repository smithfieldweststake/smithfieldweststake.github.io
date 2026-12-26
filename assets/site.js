/* ==================================================================
   Smithfield West Stake — shared page script
   Used by index.html (weekly announcements), service.html (all service
   opportunities) and dashboard.html (ward totals). Each page sets
   <body data-page="main|service|dashboard">.
   ================================================================== */
(function () {
"use strict";

/* ---------- settings ---------- */
const CONFIG = {
  /* Public tab of the response sheet, published to the web as CSV */
  CSV_URL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vSMFoLv44FnIFK2nZa6BrkokM3wO2l9mTYGfOUkY278PNQRV_RM5synTR6oIZ_yE2GjLaX1QMGgZN68/pub?gid=1466751929&single=true&output=csv",
  /* Apps Script web app URL (ends in /exec). Leave "" until deployed. */
  API_URL: "https://script.google.com/macros/s/AKfycbx8K3yxWX9vQsaDhJhqS4D5B1YaAtpNTXBlzmhvJ2htx5NiwBSvZe7BXwjxQtLqralSfQ/exec",
  SITE_URL: "https://smithfieldweststake.github.io/",
  SERVICE_DAYS: 30,          // a service item shows on the main page this many days ahead
  MAX_PEOPLE: 20
};

/* Page order. `name` must match the form's Section answer (case-insensitive). */
const SECTIONS = [
  { name:"Service",                     key:"service", label:"Service Opportunities",          short:"Service",        button:"Volunteer opportunities", primary:true },
  { name:"General Stake Announcements", key:"general", label:"General Stake Announcements",    short:"General",        button:"General" },
  { name:"Relief Society",              key:"relief",  label:"Relief Society Announcements",   short:"Relief Society", button:"Relief Society" },
  { name:"Elders Quorum",               key:"eq",      label:"Elders Quorum Announcements",    short:"Elders Quorum",  button:"Elders Quorum" },
  { name:"Youth and Parents",           key:"youth",   label:"Youth and Parent Announcements", short:"Youth",          button:"Youth and Parents" }
];
const BY_NAME = Object.fromEntries(SECTIONS.map(s => [s.name.toLowerCase(), s]));
const sectionOf = r => BY_NAME[(r.section || "").toLowerCase()] || BY_NAME["general stake announcements"];
const isService = r => (r.section || "").toLowerCase() === "service";   // a "Yes" sign-up is always filed under Service
const PAGE = document.body.dataset.page || "main";
const $ = id => document.getElementById(id);

/* ---------- dates ---------- */
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
/* accepts 2026-11-05 or 11/5/2026; anything else counts as no date */
const parseISO = s => {
  s = (s || "").trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return new Date(+m[1], +m[2]-1, +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  return m ? new Date(+m[3], +m[1]-1, +m[2]) : null;
};
const addDays = (x, n) => { const c = new Date(x); c.setDate(c.getDate() + n); return c; };
const midnight = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
const fmtShort = x => `${MON[x.getMonth()]} ${x.getDate()}`;
const fmtLong  = x => `${DOW[x.getDay()]}, ${MON[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}`;
const fmtWeek  = x => `${MONL[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}`;
const sundayOf = x => addDays(midnight(x), -x.getDay());          // announcement week: Sunday–Saturday
function timeRank(t) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec((t || "").trim());
  if (!m) return 9999;
  let h = +m[1] % 12;
  if (/pm/i.test(m[3])) h += 12;
  return h * 60 + +m[2];
}
const TODAY = midnight(new Date());

/* ---------- text and links ---------- */
const esc = s => String(s == null ? "" : s)
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
/* Web addresses with https://, starting www., or a bare domain with a common
   suffix. The character before must not be @ or part of a word, so email
   addresses are left alone. (No lookbehind: older iPhones can't parse it.) */
const URL_RE = /(^|[^@\w.\/-])((?:https?:\/\/|www\.)[^\s<>()]+|[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:org|com|net|edu|gov|us|io)(?![a-z0-9-])(?:\/[^\s<>()]*)?)/gi;
const TRAIL_RE = /(?:[.,;:!?'"]|&quot;|&#39;)+$/;
const hrefOf = u => /^https?:\/\//i.test(u) ? u : "https://" + u;
function richText(s) {
  return esc(s).replace(URL_RE, (all, pre, u) => {
    const tail = (TRAIL_RE.exec(u) || [""])[0];
    if (tail) u = u.slice(0, -tail.length);
    return `${pre}<a href="${hrefOf(u)}" target="_blank" rel="noopener noreferrer">${u}</a>${tail}`;
  });
}
const firstUrl = s => {
  URL_RE.lastIndex = 0;
  const m = URL_RE.exec(s || "");
  URL_RE.lastIndex = 0;
  return m ? hrefOf(m[2].replace(/[.,;:!?'"]+$/, "")) : "";
};
const shareUrl = id => CONFIG.SITE_URL + "service.html#opp-" + encodeURIComponent(id);

/* ---------- Drive flyers ---------- */
const driveId = u => {
  const m = /[?&]id=([A-Za-z0-9_-]+)/.exec(u) || /\/d\/([A-Za-z0-9_-]+)/.exec(u);
  return m ? m[1] : null;
};
const thumb = (id, w) => (window.FLYER_OVERRIDE && window.FLYER_OVERRIDE[id]) || `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
const viewUrl = id => `https://drive.google.com/file/d/${id}/view`;

/* ---------- time slots (keep in step with parseSlots_/autoSlots_ in Code.gs) ----------
   Custom: one slot per line; the number of people may be written "| 4", "(4)",
   "(4 people)", "x4", ", 4 people" or "- 4 volunteers". No number = no limit.
   Equal: the event's start–end time cut into slots of one length. */
const SLOT_UNIT = "(?:people|persons?|volunteers?|spots?|ppl)";
const SLOT_RES = [
  new RegExp("^(.*?)\\s*\\|\\s*(\\d+)\\s*" + SLOT_UNIT + "?\\s*$", "i"),
  new RegExp("^(.*?)\\s*[(\\[]\\s*(\\d+)\\s*" + SLOT_UNIT + "?\\s*[)\\]]\\s*$", "i"),
  new RegExp("^(.*?)\\s*[x×]\\s*(\\d+)\\s*$", "i"),
  new RegExp("^(.*?)[\\s,;:–—-]+(\\d+)\\s*" + SLOT_UNIT + "\\s*$", "i")
];
function parseSlots(text) {
  const seen = {}, out = [];
  String(text || "").split(/\r?\n/).forEach(line => {
    line = line.trim();
    if (!line) return;
    let label = line, capacity = null;
    for (const re of SLOT_RES) {
      const m = re.exec(line);
      if (m && m[1].trim()) { label = m[1].replace(/[\s,;:–—|-]+$/, "").trim(); capacity = +m[2]; break; }
    }
    if (label && !seen[label]) { seen[label] = 1; out.push({ label, capacity: capacity > 0 ? capacity : null }); }
  });
  return out;
}
const slotMinutes = s => { const m = /([\d.]+)\s*(min|hour|hr)/i.exec(s || ""); return m ? Math.round(+m[1] * (/^min/i.test(m[2]) ? 1 : 60)) : 0; };
const clockMin = t => { const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(String(t || "").trim()); return m ? (+m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + +(m[2] || 0) : null; };
const clockText = (min, ampm) => { const h = Math.floor(min / 60) % 24, mm = min % 60; return ((h % 12) || 12) + ":" + (mm < 10 ? "0" : "") + mm + (ampm ? " " + (h < 12 ? "AM" : "PM") : ""); };
const SLOT_DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], SLOT_MONS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function autoSlots(from, start, end, length, people) {
  const a = clockMin(start), b = clockMin(end), len = slotMinutes(length), cap = Math.floor(+people || 0);
  if (!from || a == null || b == null || b <= a || !len || cap < 1) return [];
  const day = SLOT_DAYS[from.getDay()] + " " + SLOT_MONS[from.getMonth()] + " " + from.getDate() + ", ";
  const out = [];
  for (let t = a; t < b && out.length < 24; t += len) {
    const u = Math.min(t + len, b);
    out.push({ label: day + clockText(t, (t < 720) !== (u < 720)) + "–" + clockText(u, true), capacity: cap });
  }
  return out;
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", q = false;
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i+1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function toRecords(text) {
  const rows = parseCSV(text).filter(r => r.some(c => c.trim() !== ""));
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim().toLowerCase());
  const at = name => head.indexOf(name);
  const cols = ["id","section","title","summary","event_date","end_date","dates_text","start_time","end_time","location","flyer","goal","slots","signup","slot_mode","slot_length","slot_people"];
  const ix = Object.fromEntries(cols.map(c => [c, at(c)]));
  return rows.slice(1).map(r => {
    const get = k => (ix[k] >= 0 && r[ix[k]] != null) ? String(r[ix[k]]).trim() : "";
    const from = parseISO(get("event_date"));
    let until = parseISO(get("end_date")) || from;
    if (from && until < from) until = from;
    /* "Would you like to create a service opportunity sign-up?" Yes = tracked
       sign-up here; No = not tracked (a link in the summary becomes the Sign up
       button); blank (older submissions) = tracked unless the summary has a link. */
    const answer = get("signup").toLowerCase(), yes = /^y/.test(answer), no = /^n/.test(answer);
    const mode = get("slot_mode").toLowerCase();
    const slots = mode.indexOf("equal") >= 0 ? autoSlots(from, get("start_time"), get("end_time"), get("slot_length"), get("slot_people"))
                : mode.indexOf("no time") >= 0 ? [] : parseSlots(get("slots"));
    const link = firstUrl(get("summary"));
    return {
      id: get("id"), section: yes ? "Service" : get("section"), title: get("title"), summary: get("summary"),
      from, until, multi: !!(from && until > from), dates_text: get("dates_text"),
      start: get("start_time"), end: get("end_time"), location: get("location"),
      flyers: get("flyer").split(/[\s,]+/).map(driveId).filter(Boolean),
      goal: Math.max(0, Math.floor(+get("goal") || 0)), slots,
      tracked: yes || (!no && !link), outside: yes ? "" : link
    };
  }).filter(r => r.title);
}

/* ---------- sign-up API ---------- */
let SUMMARY = null;                 // null = not loaded / unavailable
const apiOn = () => !!CONFIG.API_URL;
function apiGet(params) {
  const q = new URLSearchParams(params).toString();
  return fetch(CONFIG.API_URL + "?" + q, { cache:"no-store" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
}
function apiPost(body) {
  /* plain-text body keeps this a "simple" request Apps Script accepts */
  return fetch(CONFIG.API_URL, { method:"POST", body:JSON.stringify(body) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
}
function loadSummary() {
  if (window.PRELOADED_SUMMARY) { SUMMARY = window.PRELOADED_SUMMARY; return Promise.resolve(SUMMARY); }
  if (!apiOn()) return Promise.resolve(null);
  return apiGet({ action:"summary" }).then(s => (SUMMARY = s && s.ok ? s : null)).catch(() => (SUMMARY = null));
}

/* sign-ups made on this device, so they can be cancelled here */
const STORE = "sws-signups";
const mine = {
  all() { try { return JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (_) { return []; } },
  save(list) { try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (_) {} },
  add(x) { const l = this.all(); l.push(x); this.save(l); },
  drop(token) { this.save(this.all().filter(x => x.token !== token)); }
};

/* ---------- shared rendering ---------- */
function whenOf(r) {
  const time = [r.start, r.end].filter(Boolean).join(" – ");
  if (!r.from) return "";
  return r.multi ? `${fmtLong(r.from)} – ${fmtLong(r.until)}` + (time ? `<br>${esc(time)}` : "")
                 : fmtLong(r.from) + (time ? ` at ${esc(time)}` : "");
}

/* compact = main page: service sign-ups show progress and a link to the
   Service page, where the full sign-up form lives */
function eventCard(r, compact) {
  const s = sectionOf(r);
  const service = s.key === "service";
  const outside = service ? r.outside : "";
  const tracked = service && r.id && r.tracked;
  const mini = compact === true && tracked;
  const when = whenOf(r);
  const flyers = r.flyers.length ? `
    <figure class="flyers" data-n="${r.flyers.length}">
      ${r.flyers.map(id => `<button class="flyerbtn" data-full="${thumb(id,2000)}" data-view="${viewUrl(id)}" aria-label="Open flyer full screen"><img src="${thumb(id,900)}" alt="Flyer for ${esc(r.title)}"></button>`).join("")}
    </figure>` : "";
  const actions = [];
  if (mini) actions.push(`<a class="signup" href="${esc(shareUrl(r.id))}" aria-label="Sign up: ${esc(r.title)}">Sign up <span aria-hidden="true">&rarr;</span></a>`);
  if (outside) actions.push(`<a class="signup" href="${esc(outside)}" target="_blank" rel="noopener noreferrer" aria-label="Sign up: ${esc(r.title)}">Sign up <span aria-hidden="true">&rarr;</span></a>`);
  if (service && r.id) actions.push(`<button type="button" class="copylink" data-copy="${esc(shareUrl(r.id))}">Copy link</button>`);
  return `
    <article class="event ${r.flyers.length ? "event--flyered" : ""}"${r.id ? ` id="${service ? "opp-" : "a-"}${esc(r.id)}"` : ""}>
      <div>
        <h3>${mini ? `<a class="event__link" href="${esc(shareUrl(r.id))}">${esc(r.title)}</a>` : esc(r.title)}</h3>
        <p>${richText(r.summary)}</p>
        <dl class="meta">
          ${when ? `<div><dt>When</dt><dd>${when}</dd></div>` : ""}
          ${r.dates_text ? `<div><dt>Schedule</dt><dd>${esc(r.dates_text)}</dd></div>` : ""}
          ${r.location ? `<div><dt>Where</dt><dd>${esc(r.location)}</dd></div>` : ""}
        </dl>
        ${mini ? miniBox(r) : ""}
        ${actions.length ? `<div class="actions">${actions.join("")}</div>` : ""}
        ${tracked && !mini ? signupBox(r) : ""}
      </div>
      ${flyers}
    </article>`;
}

/* sign-up box: drawn empty, then filled by hydrate() once counts arrive */
function signupBox(r) {
  const fid = "f" + r.id;
  return `
    <div class="sbox" data-id="${esc(r.id)}">
      <h4>Sign up to help</h4>
      <div class="progress" data-role="progress" hidden></div>
      <ul class="slots" data-role="slots" hidden></ul>
      <div class="mine" data-role="mine"></div>
      <form class="sform" data-role="form" hidden novalidate>
        ${r.slots.length ? `<label>Time slot<select name="slot" required id="${fid}-slot"></select></label>` : ""}
        <div class="sform__row">
          <label class="f-name">Name<input name="name" autocomplete="name" maxlength="60" required></label>
          <label>Ward<select name="ward" required></select></label>
          <label>People<input name="people" type="number" inputmode="numeric" min="1" max="${CONFIG.MAX_PEOPLE}" value="1" required></label>
        </div>
        <label>Email <span class="hint">(optional — we'll send a confirmation with a link to cancel)</span>
          <input name="email" type="email" autocomplete="email" maxlength="120"></label>
        <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
        <button class="sform__go" type="submit">Sign up</button>
      </form>
      <p class="sbox__off" data-role="off">Loading sign-up&hellip;</p>
      <p class="smsg" data-role="msg" aria-live="polite"></p>
    </div>`;
}

/* main-page status: progress, open slots, this device's sign-up */
function miniBox(r) {
  return `<div class="sbox sbox--mini" data-id="${esc(r.id)}">
      <div class="progress" data-role="progress" hidden></div>
      <p class="mini__slots" data-role="slots" hidden></p>
      <p class="mini__mine" data-role="mine" hidden></p>
      <p class="sbox__off" data-role="off">Loading sign-ups&hellip;</p>
    </div>`;
}

let RECORDS = [];
const recordById = id => RECORDS.filter(r => r.id === id)[0];

function progressHtml(r, o) {
  if (r.goal) {
    const pct = Math.min(100, Math.round(100 * o.total / r.goal));
    return `<p class="progress__text">${o.total} of ${r.goal} volunteers signed up</p>
      <div class="progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="${r.goal}" aria-valuenow="${o.total}"><div class="progress__fill" style="width:${pct}%"></div></div>`;
  }
  return `<p class="progress__text">${o.total ? `${o.total} volunteer${o.total === 1 ? "" : "s"} signed up` : "Be the first to sign up"}</p>`;
}
function hydrateMini(box, r) {
  const part = n => box.querySelector(`[data-role="${n}"]`);
  const off = part("off");
  if (!SUMMARY) { off.textContent = (apiOn() || window.PRELOADED_SUMMARY) ? "Sign-up counts couldn't load." : ""; off.hidden = !off.textContent; return; }
  const o = (SUMMARY.opps && SUMMARY.opps[r.id]) || { total:0, slots:{} };
  part("progress").innerHTML = progressHtml(r, o);
  part("progress").hidden = false;
  if (r.slots.length) {
    const open = r.slots.filter(s => s.capacity == null || ((o.slots[s.label] && o.slots[s.label].taken) || 0) < s.capacity).length;
    const sl = part("slots");
    sl.textContent = open ? `${open} of ${r.slots.length} time slot${r.slots.length === 1 ? "" : "s"} still open` : "All time slots are full";
    sl.dataset.full = open ? "0" : "1";
    sl.hidden = false;
  }
  const n = mine.all().filter(x => x.id === r.id).length;
  part("mine").innerHTML = n ? "&#10003; You're signed up" : "";
  part("mine").hidden = !n;
  off.hidden = true;
}

function hydrate() {
  document.querySelectorAll(".sbox--mini").forEach(box => { const r = recordById(box.dataset.id); if (r) hydrateMini(box, r); });
  document.querySelectorAll(".sbox:not(.sbox--mini)").forEach(box => {
    const r = recordById(box.dataset.id);
    if (!r) return;
    const part = n => box.querySelector(`[data-role="${n}"]`);
    const off = part("off"), form = part("form");
    if (!apiOn() && !window.PRELOADED_SUMMARY) { off.textContent = "Online sign-up isn't available yet."; return; }
    if (!SUMMARY) { off.textContent = "Sign-up couldn't load. Please refresh, or try again in a few minutes."; form.hidden = true; return; }
    if (!SUMMARY.wards || !SUMMARY.wards.length) { off.textContent = "Online sign-up isn't available yet."; return; }

    const o = (SUMMARY.opps && SUMMARY.opps[r.id]) || { total:0, slots:{} };

    /* progress toward the goal (a target, not a limit) */
    const prog = part("progress");
    prog.innerHTML = progressHtml(r, o);
    prog.hidden = false;

    /* time slots (capacity is a hard limit) */
    let open = 0;
    if (r.slots.length) {
      const ul = part("slots"), sel = form.querySelector('[name="slot"]');
      const keep = sel.value;
      ul.innerHTML = r.slots.map(s => {
        const taken = (o.slots[s.label] && o.slots[s.label].taken) || 0;
        const full = s.capacity != null && taken >= s.capacity;
        if (!full) open++;
        return `<li data-full="${full ? 1 : 0}"><span class="slot__label">${esc(s.label)}</span>
          <span class="slot__count">${full ? "Full" : s.capacity == null ? `${taken} signed up` : `${taken} of ${s.capacity} filled`}</span></li>`;
      }).join("");
      ul.hidden = false;
      sel.innerHTML = `<option value="">Choose a time slot</option>` + r.slots.map(s => {
        const taken = (o.slots[s.label] && o.slots[s.label].taken) || 0;
        const left = s.capacity == null ? null : s.capacity - taken;
        const full = left != null && left <= 0;
        return `<option value="${esc(s.label)}"${full ? " disabled" : ""}>${esc(s.label)}${full ? " — full" : left != null ? ` — ${left} spot${left === 1 ? "" : "s"} left` : ""}</option>`;
      }).join("");
      if (keep) sel.value = keep;
    }

    /* ward list */
    const wsel = form.querySelector('[name="ward"]');
    const wkeep = wsel.value || (() => { try { return localStorage.getItem("sws-ward") || ""; } catch (_) { return ""; } })();
    wsel.innerHTML = `<option value="">Choose your ward</option>` + SUMMARY.wards.map(w => `<option>${esc(w)}</option>`).join("");
    if (wkeep && SUMMARY.wards.indexOf(wkeep) >= 0) wsel.value = wkeep;

    /* this device's sign-ups */
    const mineRows = mine.all().filter(x => x.id === r.id);
    part("mine").innerHTML = mineRows.map(x => `
      <div class="mine__row"><span>&#10003; ${esc(x.name)} is signed up${x.slot ? ` · ${esc(x.slot)}` : ""}${x.people > 1 ? ` · ${x.people} people` : ""}</span>
        <button type="button" class="mine__cancel" data-token="${esc(x.token)}">Cancel</button></div>`).join("");

    const allFull = r.slots.length && !open;
    form.hidden = !!allFull;
    off.hidden = !allFull;
    if (allFull) off.textContent = "All time slots are full. Thank you to everyone who signed up!";
  });
}

function refresh() { return loadSummary().then(hydrate); }

/* submit a sign-up */
document.addEventListener("submit", e => {
  const form = e.target.closest(".sform");
  if (!form) return;
  e.preventDefault();
  const box = form.closest(".sbox"), msg = box.querySelector('[data-role="msg"]');
  const f = n => form.querySelector(`[name="${n}"]`);
  const data = {
    action:"signup", id: box.dataset.id,
    slot: f("slot") ? f("slot").value : "", name: f("name").value.trim(), ward: f("ward").value,
    people: +f("people").value || 1, email: f("email").value.trim(), website: f("website").value
  };
  const say = (kind, text) => { msg.dataset.kind = kind; msg.textContent = text; };
  if (f("slot") && !data.slot) return say("err", "Please choose a time slot.");
  if (!data.name) return say("err", "Please enter your name.");
  if (!data.ward) return say("err", "Please choose your ward.");
  if (!(data.people >= 1 && data.people <= CONFIG.MAX_PEOPLE)) return say("err", `Number of people must be 1–${CONFIG.MAX_PEOPLE}.`);

  const go = form.querySelector(".sform__go");
  go.disabled = true; go.textContent = "Signing up…"; say("", "");
  apiPost(data).then(res => {
    if (!res.ok) { say("err", res.error || "Sign-up didn't go through. Please try again."); return refresh(); }
    if (res.token) mine.add({ token:res.token, id:data.id, slot:data.slot, name:data.name, people:data.people });
    try { localStorage.setItem("sws-ward", data.ward); } catch (_) {}
    f("name").value = ""; f("people").value = "1"; f("email").value = "";
    if (f("slot")) f("slot").value = "";
    say("ok", `Thank you! You're signed up${data.slot ? " for " + data.slot : ""}.` +
      (res.emailed ? " A confirmation with a cancel link is on its way to your email." : " You can cancel from this device if your plans change."));
    return refresh();
  }).catch(() => say("err", "Sign-up didn't go through. Please check your connection and try again."))
    .then(() => { go.disabled = false; go.textContent = "Sign up"; });
});

/* cancel from this device (two taps, no pop-up) */
document.addEventListener("click", e => {
  const b = e.target.closest(".mine__cancel");
  if (!b) return;
  if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Tap again to cancel"; return; }
  b.disabled = true; b.textContent = "Cancelling…";
  const msg = b.closest(".sbox").querySelector('[data-role="msg"]');
  apiPost({ action:"cancel", token:b.dataset.token }).then(res => {
    if (res.ok || /couldn't find/i.test(res.error || "")) {
      mine.drop(b.dataset.token);
      msg.dataset.kind = "ok"; msg.textContent = "Your sign-up was cancelled.";
    } else { msg.dataset.kind = "err"; msg.textContent = res.error || "Couldn't cancel. Please try again."; }
    return refresh();
  }).catch(() => { msg.dataset.kind = "err"; msg.textContent = "Couldn't cancel. Please check your connection."; b.disabled = false; });
});

/* cancel from an emailed link: service.html?cancel=TOKEN */
function cancelFromLink() {
  const token = new URLSearchParams(location.search).get("cancel");
  if (!token || !apiOn()) return;
  const bar = document.createElement("section");
  bar.className = "cancelbar";
  bar.innerHTML = `<div class="wrap" aria-live="polite"><p>Looking up your sign-up&hellip;</p></div>`;
  document.body.insertBefore(bar, document.body.firstChild);
  const inner = bar.firstChild;
  const done = text => { inner.innerHTML = `<p>${text}</p>`; history.replaceState(null, "", location.pathname + location.hash); };
  apiGet({ action:"lookup", token }).then(res => {
    if (!res.ok) return done(esc(res.error || "We couldn't find that sign-up."));
    if (res.status === "Cancelled") return done("This sign-up has already been cancelled.");
    inner.innerHTML = `<p>Cancel <b>${esc(res.name)}</b>${res.people > 1 ? ` (${res.people} people)` : ""} for <b>${esc(res.title)}</b>${res.slot ? ` · ${esc(res.slot)}` : ""}?</p>
      <div class="btns"><button type="button" class="btn btn--danger" id="cxyes">Cancel my sign-up</button>
      <button type="button" class="btn" id="cxno">Keep it</button></div>`;
    $("cxno").onclick = () => done("Your sign-up is still in place. Thank you!");
    $("cxyes").onclick = () => {
      $("cxyes").disabled = true;
      apiPost({ action:"cancel", token }).then(r => {
        mine.drop(token);
        done(r.ok ? "Your sign-up was cancelled. Thank you for letting us know." : esc(r.error || "Couldn't cancel. Please try again."));
        refresh();
      }).catch(() => done("Couldn't cancel. Please check your connection and try again."));
    };
  }).catch(() => done("We couldn't reach the sign-up system. Please try again in a few minutes."));
}

/* copy link */
const toast = (() => {
  let el, t;
  return text => {
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = text; el.dataset.open = "1";
    clearTimeout(t); t = setTimeout(() => { el.dataset.open = "0"; }, 2600);
  };
})();
document.addEventListener("click", e => {
  const b = e.target.closest(".copylink");
  if (!b) return;
  const url = b.dataset.copy;
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = url; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (_) {}
    ta.remove();
    toast(ok ? "Link copied" : "Copy this link: " + url);
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(() => toast("Link copied"), fallback);
  else fallback();
});

/* ---------- links to one announcement (index.html#a-ID, service.html#opp-ID) ----------
   The cards are drawn after the page loads, so the browser can't jump to
   them by itself. Scroll to the linked card, mark it, and keep it in view
   while flyers above it finish loading, until the reader scrolls. */
function jumpToHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const t = id && document.getElementById(id);
  if (!t) return;
  if (t.classList.contains("event")) t.dataset.linked = "1";
  const go = () => t.scrollIntoView({ behavior:"instant", block:"start" });   // no slow glide down a long page
  go();
  let moved = false;
  const stop = () => { moved = true; };
  ["wheel", "touchstart", "keydown"].forEach(ev => window.addEventListener(ev, stop, { once:true, passive:true }));
  document.querySelectorAll(".flyerbtn img").forEach(img => {
    if (!img.complete) img.addEventListener("load", () => { if (!moved) go(); }, { once:true });
  });
}

/* ---------- main page ---------- */
function renderMain(all) {
  $("weekline").textContent = "Week of Sunday, " + fmtWeek(sundayOf(TODAY));
  const winEnd = addDays(TODAY, 9);
  const svcEnd = addDays(TODAY, CONFIG.SERVICE_DAYS);

  /* hide anything past its end date; service items appear here 30 days ahead */
  const live = all.filter(r => !r.until || r.until >= TODAY);
  const active = live.filter(r => !isService(r) || !r.from || r.from <= svcEnd);
  const anyService = live.some(isService);

  const stateEl = $("state");
  if (!active.length) { stateEl.textContent = "No announcements this week."; stateEl.hidden = false; }
  else stateEl.hidden = true;

  /* upcoming events */
  const byStart = (a, b) => a.from - b.from || timeRank(a.start) - timeRank(b.start);
  const forecast = active.filter(r => r.from && r.from >= TODAY && r.from <= winEnd).sort(byStart);
  const later    = active.filter(r => r.from && r.from > winEnd).sort(byStart);
  const ongoing  = active.filter(r => !r.from || r.from < TODAY)
                         .sort((a, b) => (a.until ? 0 : 1) - (b.until ? 0 : 1) || (a.until || 0) - (b.until || 0));
  const row = (dowText, dateText, r, meta) => {
    const s = sectionOf(r);
    return `
    <div class="agenda__row" data-g="${s.key}">
      <div class="agenda__date"><span class="dow">${esc(dowText)}</span>${esc(dateText)}</div>
      <div>
        <p class="agenda__title">${esc(r.title)}</p>
        <p class="agenda__meta">${meta}<span class="agenda__group">${esc(s.short)}</span></p>
      </div>
    </div>`;
  };
  const metaOf = parts => { const t = parts.filter(Boolean).map(esc).join(" &middot; "); return t ? t + " &middot; " : ""; };
  const datedRow = r => row(DOW[r.from.getDay()], fmtShort(r.from), r,
    metaOf([r.multi ? `${fmtShort(r.from)} – ${fmtShort(r.until)}` : "", r.start, r.location]));
  if (active.length) {
    let html = `<p class="agenda__subhead">10-Day Forecast</p>`;
    html += forecast.length ? forecast.map(datedRow).join("") : `<p class="agenda__empty">No dated events in the next 10 days.</p>`;
    if (ongoing.length) html += `<p class="agenda__subhead">Ongoing</p>` + ongoing.map(r => r.until
        ? row("Through", fmtShort(r.until), r, metaOf([r.dates_text, r.start, r.location]))
        : row("Ongoing", "", r, metaOf([r.dates_text, r.location]))).join("");
    if (later.length) html += `<p class="agenda__subhead">Coming later</p>` + later.map(datedRow).join("");
    $("agenda").innerHTML = html;
    $("upcoming").hidden = false;
  }

  /* sections */
  const present = [];
  $("sections").innerHTML = SECTIONS.map(s => {
    const rows = active.filter(r => (r.section || "").toLowerCase() === s.name.toLowerCase());
    if (!rows.length) return "";
    present.push(s);
    const count = rows.length === 1 ? "One announcement" : `${rows.length} announcements`;
    const extra = s.key === "service" ? `<a class="seeall" href="service.html">See all service opportunities <span aria-hidden="true">&rarr;</span></a>` : "";
    return `
      <section id="sec-${s.key}" aria-label="${esc(s.label)}">
        <div class="band band--${s.key}"><div class="wrap"><h2>${esc(s.label)}</h2><p>${count} this week</p>${extra}</div></div>
        <div class="wrap"><div class="events">${rows.map(r => eventCard(r, true)).join("")}</div></div>
      </section>`;
  }).join("");

  /* jump buttons: Volunteer opportunities opens the full Service page */
  const buttons = SECTIONS.filter(s => s.key === "service" ? anyService : present.indexOf(s) >= 0);
  $("jump").innerHTML = buttons.map(s =>
    `<li${s.primary ? ' class="jump__primary"' : ""}><a href="${s.key === "service" ? "service.html" : "#sec-" + s.key}" data-g="${s.key}"><span class="dot" aria-hidden="true"></span>${esc(s.button)}</a></li>`).join("");
  $("jump").hidden = !buttons.length;
  jumpToHash();
}

/* ---------- service page ---------- */
function renderService(all) {
  const list = all.filter(r => isService(r) && (!r.until || r.until >= TODAY))
                  .sort((a, b) => (a.from ? a.from.getTime() : -Infinity) - (b.from ? b.from.getTime() : -Infinity) || timeRank(a.start) - timeRank(b.start));
  const stateEl = $("state");
  if (!list.length) { stateEl.textContent = "No service opportunities are posted right now. Please check back soon."; stateEl.hidden = false; return; }
  stateEl.hidden = true;
  $("count").textContent = list.length === 1 ? "One opportunity" : `${list.length} opportunities`;
  $("sections").innerHTML = `<div class="wrap"><div class="events">${list.map(r => eventCard(r)).join("")}</div></div>`;
  jumpToHash();
}

/* ---------- dashboard ---------- */
function renderDashboard() {
  const out = $("dash"), stateEl = $("state");
  if (!SUMMARY) { stateEl.textContent = apiOn() ? "The dashboard couldn't load. Please refresh, or try again in a few minutes." : "The dashboard isn't connected yet."; return; }
  stateEl.hidden = true;
  const wards = SUMMARY.wards || [];
  const opps = Object.keys(SUMMARY.opps || {}).map(k => SUMMARY.opps[k]);
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const today = ymd(TODAY);
  const years = Array.from(new Set(opps.map(o => (o.month || "").slice(0,4)).filter(Boolean).concat([String(TODAY.getFullYear())]))).sort().reverse();

  const pctClass = p => p == null ? "" : p < 50 ? "pct-low" : p < 90 ? "pct-mid" : "pct-ok";
  const sumWard = (list, w) => {
    const have = list.reduce((n, o) => n + ((o.byWard || {})[w] || 0), 0);
    const need = list.reduce((n, o) => n + ((o.targets || {})[w] || 0), 0);
    return { have, need, pct: need ? Math.round(100 * have / need) : null };
  };
  const bar = p => `<div class="mbar"><span style="width:${Math.max(0, Math.min(100, p || 0))}%"></span></div>`;
  const oppDate = o => { const d = parseISO(o.date); return d ? fmtLong(d) : "No set date"; };

  /* ward view: dashboard.html?ward=16th%20Ward highlights one ward and leads with it */
  const asked = (new URLSearchParams(location.search).get("ward") || "").trim().toLowerCase();
  const myWard = wards.filter(w => w.toLowerCase() === asked)[0] || "";
  const mineCls = w => w === myWard ? ' class="is-mine"' : "";
  if (myWard) {
    $("updated").insertAdjacentHTML("afterend",
      `<p class="masthead__week">Showing <b>${esc(myWard)}</b> first &middot; <a href="dashboard.html">View all wards</a></p>`);
  }

  function draw(year) {
    const inYear = opps.filter(o => (o.month || "").slice(0,4) === year && (!o.date || o.date <= today));
    const stakeHave = inYear.reduce((n, o) => n + (o.total || 0), 0);
    const stakeNeed = inYear.reduce((n, o) => n + Object.keys(o.targets || {}).reduce((a, w) => a + o.targets[w], 0), 0);
    /* open now; skip ones with nothing to track yet (no goal, no sign-ups, e.g. outside sign-up links) */
    const upcoming = opps.filter(o => o.current && (!o.date || o.date >= today) && (o.goal || o.total))
                         .sort((a, b) => (a.date || "") < (b.date || "") ? -1 : 1);
    const ytd = wards.map(w => Object.assign({ w }, sumWard(inYear, w))).sort((a, b) => (b.pct || 0) - (a.pct || 0) || b.have - a.have);
    const months = Array.from({ length: year === String(TODAY.getFullYear()) ? TODAY.getMonth() + 1 : 12 }, (_, i) => `${year}-${String(i+1).padStart(2,"0")}`);

    /* this ward's own numbers, rank among wards by % of goal */
    let wardBlock = "";
    if (myWard) {
      const mine = sumWard(inYear, myWard);
      const ranked = ytd.filter(r => r.pct != null);
      const rank = ranked.findIndex(r => r.w === myWard);
      wardBlock = `
      <section class="wardview"><h2>${esc(myWard)}, ${year}</h2>
        <div class="kpis">
          <div class="kpi"><div class="kpi__n">${mine.have}</div><div class="kpi__l">Volunteers</div></div>
          <div class="kpi"><div class="kpi__n">${mine.need || "—"}</div><div class="kpi__l">Target</div></div>
          <div class="kpi"><div class="kpi__n ${pctClass(mine.pct)}">${mine.pct == null ? "—" : mine.pct + "%"}</div><div class="kpi__l">Of goal met</div></div>
          <div class="kpi"><div class="kpi__n">${rank >= 0 ? `${rank + 1} of ${ranked.length}` : "—"}</div><div class="kpi__l">Rank among wards</div></div>
        </div>
        ${upcoming.length ? `<div class="tbl-wrap" style="margin-top:12px"><table class="tbl">
          <thead><tr><th>Open now</th><th class="num">${esc(myWard)}</th><th></th><th></th></tr></thead>
          <tbody>${upcoming.map(o => {
            const have = (o.byWard || {})[myWard] || 0, need = (o.targets || {})[myWard] || 0, p = need ? Math.round(100 * have / need) : null;
            return `<tr><td>${esc(o.title)}<br><span class="sub">${esc(oppDate(o))}</span></td><td class="num ${pctClass(p)}">${have}${need ? " of " + need : ""}</td>
              <td class="barcell">${p == null ? "" : bar(p)}</td>
              <td><button type="button" class="copylink" data-copy="${esc(shareUrl(o.id))}">Copy link</button></td></tr>`;
          }).join("")}</tbody></table></div>` : ""}
      </section>`;
    }

    out.innerHTML = wardBlock + `
      <div class="kpis">
        <div class="kpi"><div class="kpi__n">${stakeHave}</div><div class="kpi__l">Volunteers, ${year}</div></div>
        <div class="kpi"><div class="kpi__n">${stakeNeed ? Math.round(100 * stakeHave / stakeNeed) + "%" : "—"}</div><div class="kpi__l">Of stake goal met</div></div>
        <div class="kpi"><div class="kpi__n">${inYear.length}</div><div class="kpi__l">Opportunities held</div></div>
        <div class="kpi"><div class="kpi__n">${upcoming.length}</div><div class="kpi__l">Open for sign-up now</div></div>
      </div>

      <section><h2>${myWard ? "All wards" : "Ward performance"}, ${year}</h2>
        <p class="sub">Volunteers signed up compared with each ward's targets, for opportunities that have taken place.</p>
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Ward</th><th class="num">Volunteers</th><th class="num">Target</th><th class="num">% of goal</th><th></th></tr></thead>
          <tbody>${ytd.map(r => `<tr${mineCls(r.w)}><td>${esc(r.w)}</td><td class="num">${r.have}</td><td class="num">${r.need || "—"}</td>
            <td class="num ${pctClass(r.pct)}">${r.pct == null ? "—" : r.pct + "%"}</td><td class="barcell">${r.pct == null ? "" : bar(r.pct)}</td></tr>`).join("")}</tbody>
        </table></div></section>

      <section><h2>By month</h2>
        <p class="sub">Volunteers / target for each ward.</p>
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Ward</th>${months.map(m => `<th class="num">${MON[+m.slice(5) - 1]}</th>`).join("")}</tr></thead>
          <tbody>${wards.map(w => `<tr${mineCls(w)}><td>${esc(w)}</td>${months.map(m => {
            const r = sumWard(inYear.filter(o => o.month === m), w);
            return `<td class="num ${pctClass(r.pct)}">${r.have || r.need ? `${r.have}${r.need ? " / " + r.need : ""}` : "·"}</td>`;
          }).join("")}</tr>`).join("")}</tbody>
        </table></div></section>

      <section><h2>Open for sign-up</h2>
        <p class="sub">Current sign-ups by ward. Share the sign-up links with your ward to close the gaps.</p>
        <div class="opps">${upcoming.length ? upcoming.map(o => `
          <div class="oppcard">
            <h3>${esc(o.title)}</h3>
            <p class="meta2">${esc(oppDate(o))} · ${o.total}${o.goal ? ` of ${o.goal}` : ""} volunteers · <a href="service.html#opp-${esc(o.id)}">Sign-up page</a></p>
            <div class="tbl-wrap"><table class="tbl"><tbody>${(myWard ? [myWard].concat(wards.filter(x => x !== myWard)) : wards).map(w => {
              const have = (o.byWard || {})[w] || 0, need = (o.targets || {})[w] || 0, p = need ? Math.round(100 * have / need) : null;
              return `<tr${mineCls(w)}><td>${esc(w)}</td><td class="num ${pctClass(p)}">${have}${need ? " of " + need : ""}</td><td class="barcell">${p == null ? "" : bar(p)}</td></tr>`;
            }).join("")}</tbody></table></div>
          </div>`).join("") : `<p class="sub">No service opportunities are open right now.</p>`}</div></section>`;
  }

  $("year").innerHTML = years.map(y => `<option>${y}</option>`).join("");
  $("year").onchange = e => draw(e.target.value);
  $("yearwrap").hidden = false;
  if (SUMMARY.updated) $("updated").textContent = "Updated " + new Date(SUMMARY.updated).toLocaleString();
  const startYear = years.indexOf(String(TODAY.getFullYear())) >= 0 ? String(TODAY.getFullYear()) : years[0];
  $("year").value = startYear;
  draw(startYear);
}

/* ---------- flyers and lightbox ---------- */
document.addEventListener("error", e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.closest(".flyerbtn")) return;
  const btn = img.closest(".flyerbtn");
  const a = document.createElement("a");
  a.className = "flyerlink";
  a.href = btn.dataset.view; a.target = "_blank"; a.rel = "noopener noreferrer";
  a.textContent = "View flyer";
  btn.replaceWith(a);
}, true);
const lb = $("lb"), lbimg = $("lbimg");
if (lb) {
  document.addEventListener("click", e => {
    const b = e.target.closest(".flyerbtn");
    if (b) { lbimg.src = b.dataset.full; lbimg.alt = b.querySelector("img").alt; lb.dataset.open = "1"; }
    else if (e.target === lb || e.target.id === "lbclose") { lb.dataset.open = "0"; }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") lb.dataset.open = "0"; });
}

/* ---------- load ---------- */
function loadCSV() {
  if (typeof window.PRELOADED_CSV === "string") return Promise.resolve(window.PRELOADED_CSV);
  return fetch(CONFIG.CSV_URL, { cache:"no-store" }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
}

if (PAGE === "dashboard") {
  loadSummary().then(renderDashboard);
} else {
  const summary = loadSummary();                 // in parallel with the sheet
  loadCSV().then(t => {
    RECORDS = toRecords(t);
    (PAGE === "service" ? renderService : renderMain)(RECORDS);
    return summary.then(hydrate);
  }).catch(() => {
    $("state").innerHTML = "This page could not be loaded. Please refresh, or try again in a few minutes.";
  });
  if (PAGE === "service") cancelFromLink();
}
})();
