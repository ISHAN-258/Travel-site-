// Gaadi Desk: pure logic (no DOM), shared by the page and the tests.

// ---------------------------------------------------------------- dates
export const DAY = 864e5;
export function toISO(d) { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); }
export function daysBetween(fromISO, toISO_) { return Math.round((new Date(toISO_) - new Date(fromISO)) / DAY); }

// ---------------------------------------------------------------- vehicle documents
export const DOCS = [
  { key: "fitness", hi: "Fitness" },
  { key: "insurance", hi: "Insurance" },
  { key: "permit", hi: "Permit" },
  { key: "tax", hi: "Road tax" },
  { key: "puc", hi: "PUC (pollution)" },
  { key: "aitp", hi: "AITP authorisation" },
];

/** "expired" | "soon" (within `soonDays`) | "ok" | "missing" */
export function docStatus(expiryISO, todayISO, soonDays = 30) {
  if (!expiryISO) return { state: "missing", days: null };
  const days = daysBetween(todayISO, expiryISO);
  return { state: days < 0 ? "expired" : days <= soonDays ? "soon" : "ok", days };
}

/** All reminders across vehicles, most urgent first. */
export function reminders(vehicles, todayISO, soonDays = 30) {
  const out = [];
  for (const v of vehicles) for (const d of DOCS) {
    const s = docStatus(v.docs?.[d.key], todayISO, soonDays);
    if (s.state === "expired" || s.state === "soon") out.push({ vehicle: v.number, vehicleId: v.id, doc: d.key, docHi: d.hi, ...s, date: v.docs[d.key] });
  }
  return out.sort((a, b) => a.days - b.days);
}

// ---------------------------------------------------------------- quote
/**
 * Trip cost estimate. Everything is editable; nothing here is an official rate.
 * input: { km, roundTrip, days, vehicle: { mileage, permit: "AITP"|state code, seats },
 *          diesel, driverPerDay, tollPerKm, tollManual, states: [codes], homeState,
 *          stateTax: { [code]: { perSeatPerDay } }, permitFeePerDay, marginPct, extra }
 */
export function quote(i) {
  const km = Math.max(0, +i.km || 0) * (i.roundTrip ? 2 : 1);
  const days = Math.max(1, Math.round(+i.days || 1));
  const v = i.vehicle || {};
  const mileage = Math.max(0.5, +v.mileage || 4);
  const fuel = (km / mileage) * (+i.diesel || 0);
  const driver = days * (+i.driverPerDay || 0);
  const toll = i.tollManual != null && i.tollManual !== "" ? +i.tollManual : km * (+i.tollPerKm || 0);
  // other states: an All-India permit covers them (its yearly fee is already paid);
  // a single-state permit pays that state's entry tax + a temporary permit
  const others = [...new Set((i.states || []).filter((s) => s && s !== (v.permit === "AITP" ? null : v.permit)))].filter((s) => v.permit !== "AITP" && s !== v.permit);
  const stateLines = others.map((s) => {
    const t = (i.stateTax || {})[s] || {};
    const tax = (+t.perSeatPerDay || 0) * (+v.seats || 0) * days;
    const permitFee = (+i.permitFeePerDay || 0) * days;
    return { state: s, tax: Math.round(tax), permitFee: Math.round(permitFee) };
  });
  const stateTotal = stateLines.reduce((a, l) => a + l.tax + l.permitFee, 0);
  const extra = +i.extra || 0;
  const cost = fuel + driver + toll + stateTotal + extra;
  const margin = cost * ((+i.marginPct || 0) / 100);
  const r = (n) => Math.round(n);
  return {
    km: r(km), days,
    lines: [
      { k: "fuel", hi: `Diesel (${r(km)} km ÷ ${mileage} km/l × ₹${+i.diesel || 0})`, amt: r(fuel) },
      { k: "driver", hi: `Driver bhatta (${days} din)`, amt: r(driver) },
      { k: "toll", hi: i.tollManual != null && i.tollManual !== "" ? "Toll (aapne bhara)" : `Toll anumaan (₹${+i.tollPerKm || 0}/km)`, amt: r(toll) },
      ...stateLines.map((l) => ({ k: "state", hi: `${l.state}: tax + temporary permit`, amt: l.tax + l.permitFee })),
      ...(extra ? [{ k: "extra", hi: "Aur kharche", amt: r(extra) }] : []),
      { k: "margin", hi: `Munafa (${+i.marginPct || 0}%)`, amt: r(margin) },
    ],
    cost: r(cost), total: r(cost + margin), statesCharged: others,
  };
}

// ---------------------------------------------------------------- Devanagari -> Roman
// Phone speech recognition in Hindi gives Devanagari ("कल रमेश जी वाराणसी से").
// A simple transliteration is enough for the note reader to find its words.
const V = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri" };
const M = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri", "ं": "n", "ँ": "n", "ः": "h", "ॉ": "o" };
const C = { "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "dh", "फ़": "f" };
export function deva2roman(text) {
  if (!/[\u0900-\u097F]/.test(text)) return text;
  let out = "";
  const chars = [...text.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], nx = chars[i + 1];
    if (C[ch]) {
      out += C[ch];
      if (nx === "्") { i++; continue; }            // half letter
      if (M[nx]) { out += M[nx]; i++; continue; }   // with a vowel sign
      // inherent "a", dropped at the end of a word (kal, din, ramesh)
      const end = !nx || !/[\u0900-\u097F]/.test(nx);
      out += end ? "" : "a";
    } else if (V[ch]) out += V[ch];
    else if (M[ch]) out += M[ch];
    else if (ch >= "०" && ch <= "९") out += String(ch.charCodeAt(0) - 0x0966);
    else if (ch === "्" || ch === "़") continue;
    else out += ch;
  }
  // common spellings the reader expects
  return out.replace(/\bhajaar|hajar|hazaar\b/g, "hazar").replace(/\bseet\b/g, "seat").replace(/\bjee\b/g, "ji").replace(/\bvaaraanasee\b/g, "varanasi").replace(/aa(?=\b)/g, "a");
}

// ---------------------------------------------------------------- Hinglish notes -> data
const MONTHS = { jan: 1, january: 1, janvari: 1, feb: 2, february: 2, farvari: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, mai: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12, disambar: 12 };
const NUMWORD = { ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10 };

function money(str) {
  // "20 hazar", "20k", "20,000", "1.5 lakh"
  const m = /(\d+(?:[.,]\d+)*)\s*(lakh|lac|l\b|hazar|hazaar|k\b|thousand)?/i.exec(str);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ""));
  const u = (m[2] || "").toLowerCase();
  if (/^l/.test(u)) n *= 100000; else if (u) n *= 1000;
  return Math.round(n);
}

function findDate(t, todayISO) {
  const today = new Date(todayISO);
  if (/\bparso\b/.test(t)) return toISO(+today + 2 * DAY);
  if (/\b(kal|tomorrow)\b/.test(t)) return toISO(+today + DAY);
  if (/\b(aaj|today)\b/.test(t)) return todayISO;
  let m = /\b(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?\b/.exec(t);
  if (m) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear(); return toISO(new Date(y, +m[2] - 1, +m[1])); }
  m = new RegExp(`\\b(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s*(${Object.keys(MONTHS).join("|")})\\b(?:\\s*(\\d{4}))?`).exec(t);
  if (m) {
    let y = m[3] ? +m[3] : today.getFullYear();
    let d = new Date(y, MONTHS[m[2]] - 1, +m[1]);
    if (!m[3] && d < today && /tak|expire|khatam|valid/.test(t)) { /* keep: an expiry in the past is still a date */ }
    if (!m[3] && d < new Date(+today - 200 * DAY)) d = new Date(y + 1, MONTHS[m[2]] - 1, +m[1]);
    return toISO(d);
  }
  return null;
}

const VEHICLE_NO = /\b([a-z]{2})\s?-?(\d{1,2})\s?-?([a-z]{1,3})\s?-?(\d{3,4})\b/i;

/**
 * Turn a spoken/typed Hinglish note into structured data.
 * Returns { kind: "doc" | "payment" | "lead" | "unknown", ...fields, said }
 */
export function parseNote(text, todayISO) {
  const said = deva2roman(String(text || "").trim());
  const t = " " + said.toLowerCase().replace(/[₹]/g, " ").replace(/\s+/g, " ") + " ";
  const vno = VEHICLE_NO.exec(said.replace(/\b(yoopee|upi)\b/gi, "UP"));
  const vehicle = vno ? `${vno[1]} ${vno[2]} ${vno[3]} ${vno[4]}`.toUpperCase() : null;

  // 1) document expiry: "UP65 AB 1234 ka fitness 12 march tak"
  const docWord = [["fitness", /fitness|fitnes/], ["insurance", /insurance|bima|beema/], ["puc", /\bpuc\b|pollution|pradushan/], ["aitp", /aitp|all india permit|national permit/], ["permit", /permit/], ["tax", /\btax\b|road tax|tex/]];
  const doc = docWord.find(([, re]) => re.test(t));
  if (vehicle && doc) return { kind: "doc", vehicle, doc: doc[0], date: findDate(t, todayISO), said };

  // 2) payment: "Ramesh ji ne 5000 advance diya" / "Sharma ji ko 3000 dena hai"
  const name = (/([a-z][a-z.]+(?:\s[a-z]+)?)\s+(?:ji\s+)?(?:ne|ko|se)\b/i.exec(said) || [])[1];
  const cleanName = name ? name.replace(/\b(ji|sir|bhai)\b/gi, "").trim().replace(/\b\w/g, (c) => c.toUpperCase()) : null;
  if (/(advance|diya|diye|mila|mile|jama|received|lena hai|dena hai|baaki|udhaar|udhar)/.test(t) && !/\bse\b.*\b(tak|ke liye)\b/.test(t)) {
    const amt = money(t);
    if (amt) {
      const dir = /(dena hai|dene hai|ko dena|pay karna)/.test(t) ? "out" : /(lena hai|baaki|udhaar|udhar)/.test(t) ? "due" : "in";
      return { kind: "payment", name: cleanName, amount: amt, direction: dir, date: findDate(t, todayISO) || todayISO, said };
    }
  }

  // 3) lead / booking: "Kal Ramesh ji Varanasi se Ayodhya, 2 din, 45 seat, 9876543210, 20 hazar"
  const route = /([a-z][a-z ]{1,30}?)\s+se\s+([a-z][a-z ]{1,30}?)(?=\s+(?:tak|ke liye|jana|jaana|,|\d|ka|ki|ke|kal|aaj|parso|$)|[,.]|\s*$)/i.exec(said);
  if (route) {
    // the word before "se" can include the customer's name ("Ramesh ji Varanasi se"): keep the last word as the place
    const fromWords = route[1].trim().split(/\s+/);
    const fromPlace = fromWords[fromWords.length - 1];
    const toPlace = route[2].trim().split(/\s+/)[0];
    const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
    const days = (/(\d+|ek|do|teen|char|chaar|paanch|panch)\s*(din|day|days)/.exec(t) || [])[1];
    const seats = (/(\d{1,3})\s*(seat|seater|log|aadmi|sawari|passenger)/.exec(t) || [])[1];
    const phone = (/\b([6-9]\d{9})\b/.exec(t.replace(/[\s-]/g, (m) => (m === " " ? " " : ""))) || [])[1];
    const amtM = /(\d+(?:[.,]\d+)*\s*(?:lakh|lac|hazar|hazaar|k\b|thousand)|\d{4,6})(?!\d)/i.exec(t.replace(/\b[6-9]\d{9}\b/, ""));
    const person = (/(?:^|\s)([a-z]+)\s+(?:ji|sir|bhai)\b/i.exec(said) || [])[1];
    return {
      kind: "lead", name: person ? cap(person) : cleanName, from: cap(fromPlace), to: cap(toPlace),
      date: findDate(t, todayISO), days: days ? (NUMWORD[days] || +days) : 1, seats: seats ? +seats : null,
      phone: phone || null, amount: amtM ? money(amtM[1]) : null, said,
    };
  }
  return { kind: "unknown", said };
}

// ---------------------------------------------------------------- money summary
export function ledgerSummary(entries) {
  let received = 0, due = 0, toPay = 0;
  for (const e of entries) {
    if (e.direction === "in") received += e.amount;
    else if (e.direction === "due" && !e.settled) due += e.amount;
    else if (e.direction === "out" && !e.settled) toPay += e.amount;
  }
  return { received, due, toPay };
}

export const STATES = { UP: "Uttar Pradesh", BR: "Bihar", MP: "Madhya Pradesh", DL: "Delhi", UK: "Uttarakhand", HR: "Haryana", RJ: "Rajasthan", JH: "Jharkhand", WB: "West Bengal", PB: "Punjab", HP: "Himachal Pradesh", MH: "Maharashtra", GJ: "Gujarat", CG: "Chhattisgarh", OD: "Odisha", JK: "Jammu & Kashmir", AS: "Assam", KA: "Karnataka", TN: "Tamil Nadu", AP: "Andhra Pradesh", TS: "Telangana", KL: "Kerala", GA: "Goa" };
export function stateCode(name) {
  const n = String(name || "").toLowerCase();
  return Object.entries(STATES).find(([, v]) => v.toLowerCase() === n || n.includes(v.toLowerCase()))?.[0] || null;
}
