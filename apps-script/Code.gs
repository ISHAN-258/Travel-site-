/**
 * Tripathi Travels: reviews backend (Google Sheet "Travels review").
 *
 * Paste this whole file into: the sheet → Extensions → Apps Script → Code.gs
 * Then: Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.
 * (Editing the existing deployment keeps the same /exec URL, so the website keeps working.)
 *
 * Admin password: NOT stored here (this file is public on GitHub).
 * Set it once in Apps Script → ⚙️ Project Settings → Script Properties:
 *     Property: ADMIN_PASSWORD     Value: <your password>
 *
 * Sheet columns (created automatically if missing):
 *   A Name | B Rating | C Text | D Date | E Approved | F ID | G Status | H Submitted At
 * Status is "pending", "approved" or "rejected". "Approved" (TRUE/FALSE) is kept in sync.
 */

const HEADERS = ["Name", "Rating", "Text", "Date", "Approved", "ID", "Status", "Submitted At"];
const COL = { name: 0, rating: 1, text: 2, date: 3, approved: 4, id: 5, status: 6, submitted: 7 };
const SESSION_HOURS = 6;
const MAX_FAILED_LOGINS = 5;      // then locked for LOCK_MINUTES
const LOCK_MINUTES = 15;

// ---------- helpers ----------
function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getSheet() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  const first = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (first.join("|") !== HEADERS.join("|")) {
    // Keep existing A–E headers, add the new columns F–H
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function clean(v, max) {
  let s = String(v == null ? "" : v).trim().slice(0, max);
  // A cell starting with = + - @ could run as a formula; make it plain text
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function rating(v) {
  const n = Math.round(Number(v));
  return n >= 1 && n <= 5 ? n : 5;
}

function isTrue(v) {
  return v === true || String(v).toUpperCase() === "TRUE";
}

/** Read every review row, giving an ID and status to old rows that lack them. */
function readAll(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const range = sh.getRange(2, 1, last - 1, HEADERS.length);
  const rows = range.getValues();
  let changed = false;
  const list = [];
  rows.forEach((r, i) => {
    if (!String(r[COL.name]).trim() && !String(r[COL.text]).trim()) return; // empty row
    if (!r[COL.id]) { r[COL.id] = Utilities.getUuid().slice(0, 8); changed = true; }
    if (!r[COL.status]) { r[COL.status] = isTrue(r[COL.approved]) ? "approved" : "pending"; changed = true; }
    list.push({
      row: i + 2,
      id: String(r[COL.id]),
      name: String(r[COL.name]),
      rating: rating(r[COL.rating]),
      text: String(r[COL.text]),
      date: r[COL.date] instanceof Date ? Utilities.formatDate(r[COL.date], "Asia/Kolkata", "dd/MM/yyyy") : String(r[COL.date]),
      status: String(r[COL.status]),
      submitted: r[COL.submitted] instanceof Date ? r[COL.submitted].toISOString() : String(r[COL.submitted] || ""),
    });
  });
  if (changed) range.setValues(rows);
  return list;
}

/** Write a new row into the first empty row (the sheet has pre-made checkbox rows), else at the end. */
function addRow(sh, values) {
  const last = sh.getLastRow();
  if (last >= 2) {
    const ab = sh.getRange(2, 1, last - 1, 3).getValues();
    for (let i = 0; i < ab.length; i++) {
      if (!String(ab[i][0]).trim() && !String(ab[i][2]).trim()) {
        sh.getRange(i + 2, 1, 1, values.length).setValues([values]);
        return;
      }
    }
  }
  sh.appendRow(values);
}

// ---------- admin session ----------
function checkPassword(password) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get("failed_logins") || 0);
  if (fails >= MAX_FAILED_LOGINS) return { error: "Too many wrong tries. Try again in " + LOCK_MINUTES + " minutes." };

  const real = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!real) return { error: "Admin password is not set. Add ADMIN_PASSWORD in Script Properties." };

  if (String(password) !== real) {
    cache.put("failed_logins", String(fails + 1), LOCK_MINUTES * 60);
    Utilities.sleep(800);
    return { error: "Wrong password" };
  }
  cache.remove("failed_logins");
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put("session_" + token, "1", SESSION_HOURS * 3600);
  return { ok: true, token: token };
}

function validToken(token) {
  return !!token && CacheService.getScriptCache().get("session_" + token) === "1";
}

// ---------- public: approved reviews (used by the website) ----------
function doGet(e) {
  const sh = getSheet();
  const approved = readAll(sh)
    .filter((r) => r.status === "approved")
    .reverse() // newest first
    .map((r) => ({ name: r.name, rating: r.rating, text: r.text, date: r.date }));
  return out(approved);
}

// ---------- POST: new review (public) + admin actions ----------
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ error: "bad request" }); }
  const action = req.action || (e.parameter && e.parameter.action) || "post";

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = getSheet();

    if (action === "post") {
      const name = clean(req.name, 60);
      const text = clean(req.text, 600);
      if (!name || !text) return out({ error: "Name and review are required" });
      addRow(sh, [
        name, rating(req.rating), text,
        clean(req.date || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd/MM/yyyy"), 20),
        false, Utilities.getUuid().slice(0, 8), "pending", new Date(),
      ]);
      return out({ ok: true });
    }

    if (action === "login") return out(checkPassword(req.password));

    // Everything below needs a valid admin session
    if (!validToken(req.token)) return out({ error: "unauthorized" });

    if (action === "logout") {
      CacheService.getScriptCache().remove("session_" + req.token);
      return out({ ok: true });
    }

    if (action === "list") return out({ ok: true, reviews: readAll(sh).reverse() });

    if (action === "add") {
      addRow(sh, [
        clean(req.name, 60) || "Guest", rating(req.rating), clean(req.text, 600),
        clean(req.date || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd/MM/yyyy"), 20),
        true, Utilities.getUuid().slice(0, 8), "approved", new Date(),
      ]);
      return out({ ok: true });
    }

    const found = readAll(sh).find((r) => r.id === String(req.id));
    if (!found) return out({ error: "Review not found (refresh and try again)" });

    if (action === "update") {
      const f = req.fields || {};
      const r = sh.getRange(found.row, 1, 1, HEADERS.length).getValues()[0];
      if (f.name !== undefined) r[COL.name] = clean(f.name, 60);
      if (f.rating !== undefined) r[COL.rating] = rating(f.rating);
      if (f.text !== undefined) r[COL.text] = clean(f.text, 600);
      if (f.date !== undefined) r[COL.date] = clean(f.date, 20);
      if (f.status !== undefined && ["pending", "approved", "rejected"].includes(f.status)) {
        r[COL.status] = f.status;
        r[COL.approved] = f.status === "approved";
      }
      sh.getRange(found.row, 1, 1, HEADERS.length).setValues([r]);
      return out({ ok: true });
    }

    if (action === "delete") {
      sh.deleteRow(found.row);
      return out({ ok: true });
    }

    return out({ error: "unknown action" });
  } catch (err) {
    return out({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
