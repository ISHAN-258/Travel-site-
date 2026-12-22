// Gaadi Desk demo: vehicles + document reminders, trip quotes, bookings,
// money ledger, and "bolkar daaliye" (speak or type a note, it gets filed).
// Everything is stored in this browser (localStorage).

import { DOCS, docStatus, reminders, quote, parseNote, ledgerSummary, STATES, stateCode, toISO, DAY } from "./logic.js";
import { routeInfo } from "./route.js";

const KEY = "gaadidesk:v1";
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rs = (n) => "₹" + Math.round(+n || 0).toLocaleString("en-IN");
const today = () => toISO(new Date());
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const uid = () => Math.random().toString(36).slice(2, 9);

// ---------------------------------------------------------------- data
function seed() {
  const t = new Date();
  const d = (n) => toISO(+t + n * DAY);
  return {
    vehicles: [
      { id: uid(), number: "UP 65 AB 1234", type: "Bus", seats: 45, mileage: 4.5, permit: "AITP", docs: { fitness: d(-3), insurance: d(120), permit: d(200), tax: d(18), puc: d(9), aitp: d(60) } },
      { id: uid(), number: "UP 65 CT 4321", type: "Bus", seats: 35, mileage: 5, permit: "UP", docs: { fitness: d(240), insurance: d(25), permit: d(300), tax: d(80), puc: d(45) } },
      { id: uid(), number: "UP 62 BT 7788", type: "Mini bus", seats: 26, mileage: 7, permit: "UP", docs: { fitness: d(400), insurance: d(310), permit: d(150), tax: d(150), puc: d(150) } },
    ],
    leads: [
      { id: uid(), name: "Ramesh Yadav", phone: "9876543210", from: "Varanasi", to: "Ayodhya", date: d(1), days: 2, seats: 45, amount: 22000, status: "confirmed", vehicle: "UP 65 AB 1234" },
      { id: uid(), name: "Sharma Parivar (shaadi)", phone: "", from: "Jaunpur", to: "Prayagraj", date: d(6), days: 1, seats: 35, amount: 14000, status: "new" },
      { id: uid(), name: "School trip, DPS", phone: "", from: "Varanasi", to: "Bodh Gaya", date: d(15), days: 3, seats: 45, amount: 0, status: "new" },
    ],
    ledger: [
      { id: uid(), name: "Ramesh Yadav", amount: 5000, direction: "in", date: d(-2), note: "Advance" },
      { id: uid(), name: "Ramesh Yadav", amount: 17000, direction: "due", date: d(3), note: "Baaki trip ke baad" },
      { id: uid(), name: "Diesel pump (Babatpur)", amount: 8400, direction: "out", date: d(-1), note: "Udhaar diesel" },
    ],
    settings: {
      diesel: 92, driverPerDay: 800, tollPerKm: 3.5, permitFeePerDay: 600, marginPct: 15, homeState: "UP", orsKey: "",
      stateTax: Object.fromEntries(Object.keys(STATES).map((k) => [k, { perSeatPerDay: 0 }])),
      soonDays: 30,
    },
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { S = seed(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full */ } };
save();

function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3200);
}

// ---------------------------------------------------------------- tabs
let tab = location.hash.slice(1) || "aaj";
const VIEWS = { aaj: viewToday, gaadi: viewVehicles, kiraya: viewQuote, booking: viewBookings, hisaab: viewLedger, settings: viewSettings };
function render() {
  if (!VIEWS[tab]) tab = "aaj";
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
  $("#view").innerHTML = VIEWS[tab]();
  bind[tab]?.();
}
$("#tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  tab = b.dataset.tab; history.replaceState(null, "", "#" + tab); render(); $("#view").focus();
});

// ---------------------------------------------------------------- Aaj (dashboard)
function viewToday() {
  const t = today();
  const rem = reminders(S.vehicles, t, S.settings.soonDays);
  const expired = rem.filter((r) => r.state === "expired").length;
  const upcoming = S.leads.filter((l) => l.status !== "lost" && l.status !== "done" && l.date >= t).sort((a, b) => a.date.localeCompare(b.date));
  const m = ledgerSummary(S.ledger);
  return `
  <div class="grid g4">
    <div class="card kpi ${expired ? "red" : ""}"><b>${expired}</b><span>kaagaz expire ho chuke</span></div>
    <div class="card kpi amb"><b>${rem.length - expired}</b><span>${S.settings.soonDays} din mein expire honge</span></div>
    <div class="card kpi"><b>${upcoming.length}</b><span>aane wali trips / leads</span></div>
    <div class="card kpi"><b>${rs(m.due)}</b><span>logon se lena baaki</span></div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <section class="card">
      <h2>Kaagaz ke reminder ${rem.length ? `<button class="btn sm amber" id="waRem">WhatsApp par bhejein</button>` : ""}</h2>
      ${rem.length ? rem.map((r) => `
        <div class="rem">
          <span class="plate">${esc(r.vehicle)}</span>
          <span>${esc(r.docHi)}</span>
          <span class="when"><span class="pill ${r.state}">${r.state === "expired" ? `${-r.days} din pehle khatam` : r.days === 0 ? "aaj khatam" : `${r.days} din baaki`}</span><br><span class="small muted">${fmtDate(r.date)}</span></span>
        </div>`).join("") : `<p class="empty">Sab kaagaz theek hain.</p>`}
    </section>
    <section class="card">
      <h2>Aane wali trips</h2>
      ${upcoming.length ? `<table><tbody>${upcoming.slice(0, 6).map((l) => `
        <tr><td><b>${esc(l.from)} → ${esc(l.to)}</b><br><span class="small muted">${esc(l.name || "")}${l.seats ? `, ${l.seats} seat` : ""}</span></td>
        <td class="small">${fmtDate(l.date)}<br><span class="pill ${l.status}">${STATUS[l.status]}</span></td>
        <td class="num">${l.amount ? rs(l.amount) : "—"}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">Koi trip nahi. Upar likhiye: “Kal Ramesh ji Varanasi se Ayodhya”.</p>`}
    </section>
  </div>
  <section class="card" style="margin-top:16px">
    <h2>Paisa</h2>
    <div class="grid g4">
      <div><span class="muted small">Mila (kul)</span><br><b style="font-size:22px">${rs(m.received)}</b></div>
      <div><span class="muted small">Lena baaki</span><br><b style="font-size:22px;color:#8a6200">${rs(m.due)}</b></div>
      <div><span class="muted small">Dena baaki</span><br><b style="font-size:22px;color:var(--red)">${rs(m.toPay)}</b></div>
    </div>
  </section>`;
}
const STATUS = { new: "Nayi lead", confirmed: "Pakki", done: "Ho gayi", lost: "Nahi hui" };

// ---------------------------------------------------------------- Gaadiyan
function viewVehicles() {
  const t = today();
  return `
  <section class="card">
    <h2>Gaadiyan aur kaagaz <button class="btn sm" id="addV">+ Gaadi jodiye</button></h2>
    ${S.vehicles.length ? `<div style="overflow-x:auto"><table>
      <thead><tr><th>Gaadi</th>${DOCS.map((d) => `<th>${d.hi}</th>`).join("")}<th></th></tr></thead>
      <tbody>${S.vehicles.map((v) => `<tr>
        <td><span class="plate">${esc(v.number)}</span><br><span class="small muted">${esc(v.type)}, ${v.seats} seat, ${v.permit === "AITP" ? "All India permit" : `${esc(v.permit)} permit`}</span></td>
        ${DOCS.map((d) => { const s = docStatus(v.docs?.[d.key], t, S.settings.soonDays); return `<td class="small"><span class="pill ${s.state}">${s.state === "missing" ? "—" : s.state === "expired" ? "Khatam" : s.state === "soon" ? `${s.days} din` : "Theek"}</span><br>${v.docs?.[d.key] ? fmtDate(v.docs[d.key]) : ""}</td>`; }).join("")}
        <td><button class="link" data-edit="${v.id}">Badlein</button></td></tr>`).join("")}</tbody></table></div>`
      : `<p class="empty">Koi gaadi nahi. “+ Gaadi jodiye” dabaiye, ya likhiye: “UP65 AB 1234 ka fitness 12 march tak”.</p>`}
    <p class="small muted" style="margin-top:10px">Gaadi number se Vahan/Parivahan ka data apne aap laane wali services paid hain (jaise Surepass, Signzy). Demo mein tareekh ek baar bharni hoti hai, phir reminder apne aap aate hain.</p>
  </section>`;
}

function vehicleForm(v = {}) {
  const permits = ["AITP", ...Object.keys(STATES)];
  return `<form class="f" id="vForm">
    <div class="row">
      <label class="field"><span>Gaadi number</span><input name="number" required value="${esc(v.number || "")}" placeholder="UP 65 AB 1234"></label>
      <label class="field"><span>Kism</span><select name="type">${["Bus", "Mini bus", "Tempo Traveller", "Car"].map((x) => `<option ${v.type === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    </div>
    <div class="row">
      <label class="field"><span>Seat</span><input name="seats" type="number" min="1" value="${v.seats || 45}"></label>
      <label class="field"><span>Mileage (km/litre)</span><input name="mileage" type="number" step="0.1" min="1" value="${v.mileage || 4.5}"></label>
      <label class="field"><span>Permit</span><select name="permit">${permits.map((p) => `<option value="${p}" ${v.permit === p ? "selected" : ""}>${p === "AITP" ? "All India (AITP)" : `${p} (${STATES[p]})`}</option>`).join("")}</select></label>
    </div>
    <div class="row">${DOCS.map((d) => `<label class="field"><span>${d.hi} kab tak</span><input type="date" name="doc_${d.key}" value="${v.docs?.[d.key] || ""}"></label>`).join("")}</div>
    <div class="row" style="justify-content:space-between">
      ${v.id ? `<button type="button" class="link" id="delV" style="flex:0;color:var(--red)">Hatayein</button>` : "<span></span>"}
      <button class="btn" style="flex:0">Save</button>
    </div>
  </form>`;
}

function openVehicle(v) {
  openSheet(v?.id ? "Gaadi badlein" : "Nayi gaadi", vehicleForm(v || {}), (root) => {
    $("#vForm", root).onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const data = { number: String(f.get("number")).toUpperCase().replace(/\s+/g, " ").trim(), type: f.get("type"), seats: +f.get("seats"), mileage: +f.get("mileage"), permit: f.get("permit"), docs: {} };
      DOCS.forEach((d) => { if (f.get("doc_" + d.key)) data.docs[d.key] = f.get("doc_" + d.key); });
      if (v?.id) Object.assign(S.vehicles.find((x) => x.id === v.id), data); else S.vehicles.push({ id: uid(), ...data });
      save(); closeSheet(); render(); toast("Gaadi save ho gayi.");
    };
    const del = $("#delV", root);
    if (del) del.onclick = () => { if (confirm("Yeh gaadi hatani hai?")) { S.vehicles = S.vehicles.filter((x) => x.id !== v.id); save(); closeSheet(); render(); } };
  });
}

// ---------------------------------------------------------------- Kiraya (quote)
let Q = { from: "", to: "", km: "", roundTrip: true, days: 1, vehicleId: "", states: [], tollManual: "", extra: "", route: null };
function viewQuote() {
  const st = S.settings;
  const v = S.vehicles.find((x) => x.id === Q.vehicleId) || S.vehicles[0];
  if (v && !Q.vehicleId) Q.vehicleId = v.id;
  const q = v ? quote({ km: Q.km, roundTrip: Q.roundTrip, days: Q.days, vehicle: v, diesel: st.diesel, driverPerDay: st.driverPerDay, tollPerKm: st.tollPerKm, tollManual: Q.tollManual, states: Q.states, stateTax: st.stateTax, permitFeePerDay: st.permitFeePerDay, marginPct: st.marginPct, extra: Q.extra }) : null;
  return `
  <div class="grid g2">
    <section class="card">
      <h2>Kahan se kahan</h2>
      <form class="f" id="qForm">
        <div class="row">
          <label class="field"><span>Kahan se</span><input name="from" value="${esc(Q.from)}" placeholder="Varanasi"></label>
          <label class="field"><span>Kahan tak</span><input name="to" value="${esc(Q.to)}" placeholder="Ayodhya"></label>
        </div>
        <button type="button" class="btn amber" id="findRoute">Raasta aur doori nikaalein</button>
        <div id="routeOut">${Q.route ? routeBox(Q.route) : ""}</div>
        <div class="row">
          <label class="field"><span>Ek taraf ki doori (km)</span><input name="km" type="number" min="0" value="${esc(Q.km)}" placeholder="210"></label>
          <label class="field"><span>Kitne din</span><input name="days" type="number" min="1" value="${Q.days}"></label>
        </div>
        <label class="check"><input type="checkbox" name="roundTrip" ${Q.roundTrip ? "checked" : ""}> Aana-jaana dono (doori × 2)</label>
        <label class="field"><span>Gaadi</span><select name="vehicleId">${S.vehicles.map((x) => `<option value="${x.id}" ${x.id === Q.vehicleId ? "selected" : ""}>${esc(x.number)} · ${x.seats} seat · ${x.permit === "AITP" ? "All India" : x.permit + " permit"}</option>`).join("")}</select></label>
        <div class="field"><span>Raaste ke rajya</span>
          <div class="states">${Object.keys(STATES).map((k) => `<label title="${STATES[k]}"><input type="checkbox" name="st" value="${k}" ${Q.states.includes(k) ? "checked" : ""}>${k}</label>`).join("")}</div>
        </div>
        <div class="row">
          <label class="field"><span>Toll (pata ho to, ₹)</span><input name="tollManual" type="number" min="0" value="${esc(Q.tollManual)}" placeholder="khaali = anumaan"></label>
          <label class="field"><span>Aur kharche (parking, ₹)</span><input name="extra" type="number" min="0" value="${esc(Q.extra)}"></label>
        </div>
      </form>
    </section>
    <section class="card">
      <h2>Kiraya ${q && q.km ? `<button class="btn sm" id="toLead">Booking banaiye</button>` : ""}</h2>
      ${!v ? `<p class="empty">Pehle “Gaadiyan” mein ek gaadi jodiye.</p>` : !q.km ? `<p class="empty">Doori daaliye ya “Raasta aur doori nikaalein” dabaiye.</p>` : `
      <div class="receipt">
        <div class="ln"><span>Kul doori</span><span>${q.km} km</span></div>
        ${q.lines.map((l) => `<div class="ln"><span>${esc(l.hi)}</span><span>${rs(l.amt)}</span></div>`).join("")}
        <div class="ln tot"><span>Customer ko bataiye</span><span>${rs(q.total)}</span></div>
        <div class="ln small muted"><span>Aapka kharcha</span><span>${rs(q.cost)}</span></div>
      </div>
      <p class="small muted" style="margin-top:10px">${v.permit === "AITP" ? "All India permit: doosre rajyon ka tax nahi juda (saalana fees pehle se bhari hai)." : `Sirf ${esc(v.permit)} permit: ${q.statesCharged.length ? `${q.statesCharged.join(", ")} ka entry tax aur temporary permit juda.` : "raaste mein doosra rajya nahi."}`} Rajyon ke tax rate Settings mein badal sakte hain.</p>
      <button class="btn ghost sm" id="waQuote" style="margin-top:6px">WhatsApp par quote bhejein</button>`}
    </section>
  </div>`;
}
function routeBox(r) {
  return `<div class="route-box"><div><span class="lbl">Sadak ki doori</span><b>${r.km} km</b></div><div><span class="lbl">Samay</span><b>${r.hours} ghante</b></div><div style="flex:1;min-width:160px"><span class="lbl">${esc(r.profile)}</span>${esc(r.states.join(" → "))}</div></div>`;
}

// ---------------------------------------------------------------- Bookings
function viewBookings() {
  const list = [...S.leads].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  return `<section class="card">
    <h2>Bookings aur leads <button class="btn sm" id="addL">+ Nayi</button></h2>
    ${list.length ? `<div style="overflow-x:auto"><table><thead><tr><th>Kaun</th><th>Raasta</th><th>Tareekh</th><th class="hide-sm">Seat</th><th>Halat</th><th style="text-align:right">Rakam</th><th></th></tr></thead><tbody>
    ${list.map((l) => `<tr><td><b>${esc(l.name || "—")}</b>${l.phone ? `<br><a class="small" href="tel:${esc(l.phone)}">${esc(l.phone)}</a>` : ""}</td>
      <td>${esc(l.from)} → ${esc(l.to)}<br><span class="small muted">${l.days || 1} din${l.vehicle ? `, ${esc(l.vehicle)}` : ""}</span></td>
      <td class="small">${fmtDate(l.date)}</td><td class="hide-sm">${l.seats || "—"}</td>
      <td><span class="pill ${l.status}">${STATUS[l.status]}</span></td><td class="num">${l.amount ? rs(l.amount) : "—"}</td>
      <td><button class="link" data-lead="${l.id}">Badlein</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">Koi booking nahi.</p>`}
  </section>`;
}
function leadForm(l = {}) {
  return `<form class="f" id="lForm">
    <div class="row"><label class="field"><span>Naam</span><input name="name" value="${esc(l.name || "")}"></label>
      <label class="field"><span>Phone</span><input name="phone" inputmode="tel" value="${esc(l.phone || "")}"></label></div>
    <div class="row"><label class="field"><span>Kahan se</span><input name="from" required value="${esc(l.from || "")}"></label>
      <label class="field"><span>Kahan tak</span><input name="to" required value="${esc(l.to || "")}"></label></div>
    <div class="row"><label class="field"><span>Tareekh</span><input type="date" name="date" value="${l.date || ""}"></label>
      <label class="field"><span>Din</span><input type="number" min="1" name="days" value="${l.days || 1}"></label>
      <label class="field"><span>Seat</span><input type="number" min="0" name="seats" value="${l.seats || ""}"></label></div>
    <div class="row"><label class="field"><span>Rakam (₹)</span><input type="number" min="0" name="amount" value="${l.amount || ""}"></label>
      <label class="field"><span>Halat</span><select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${l.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="field"><span>Gaadi</span><select name="vehicle"><option value="">—</option>${S.vehicles.map((v) => `<option ${l.vehicle === v.number ? "selected" : ""}>${esc(v.number)}</option>`).join("")}</select></label></div>
    <div class="row" style="justify-content:space-between">${l.id ? `<button type="button" class="link" id="delL" style="flex:0;color:var(--red)">Hatayein</button>` : "<span></span>"}
      <div style="flex:0;display:flex;gap:8px">${l.id ? `<button type="button" class="btn ghost" id="quoteL">Kiraya nikaalein</button>` : ""}<button class="btn">Save</button></div></div>
  </form>`;
}
function openLead(l, isNew = !l?.id) {
  openSheet(isNew ? "Nayi booking" : "Booking badlein", leadForm(l || { status: "new" }), (root) => {
    $("#lForm", root).onsubmit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const data = { ...f, days: +f.days || 1, seats: +f.seats || null, amount: +f.amount || 0 };
      if (!isNew) Object.assign(S.leads.find((x) => x.id === l.id), data); else S.leads.push({ id: uid(), ...data });
      save(); closeSheet(); render(); toast("Booking save ho gayi.");
    };
    const del = $("#delL", root); if (del) del.onclick = () => { S.leads = S.leads.filter((x) => x.id !== l.id); save(); closeSheet(); render(); };
    const qb = $("#quoteL", root); if (qb) qb.onclick = () => { Q = { ...Q, from: l.from, to: l.to, days: l.days || 1, km: "", route: null }; closeSheet(); tab = "kiraya"; history.replaceState(null, "", "#kiraya"); render(); };
  });
}

// ---------------------------------------------------------------- Hisaab (ledger)
function viewLedger() {
  const m = ledgerSummary(S.ledger);
  const list = [...S.ledger].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const DIR = { in: ["Mila", "ok"], due: ["Lena hai", "soon"], out: ["Dena hai", "expired"] };
  return `<div class="grid g4">
      <div class="card kpi"><b>${rs(m.received)}</b><span>mila</span></div>
      <div class="card kpi amb"><b>${rs(m.due)}</b><span>lena baaki</span></div>
      <div class="card kpi red"><b>${rs(m.toPay)}</b><span>dena baaki</span></div>
    </div>
    <section class="card" style="margin-top:16px"><h2>Lena-dena <button class="btn sm" id="addP">+ Jodiye</button></h2>
    ${list.length ? `<table><thead><tr><th>Kaun</th><th>Kya</th><th>Tareekh</th><th style="text-align:right">Rakam</th><th></th></tr></thead><tbody>
    ${list.map((e) => `<tr style="${e.settled ? "opacity:.5" : ""}"><td><b>${esc(e.name || "—")}</b>${e.note ? `<br><span class="small muted">${esc(e.note)}</span>` : ""}</td>
      <td><span class="pill ${DIR[e.direction][1]}">${DIR[e.direction][0]}</span>${e.settled ? ` <span class="small">(chuk gaya)</span>` : ""}</td><td class="small">${fmtDate(e.date)}</td><td class="num">${rs(e.amount)}</td>
      <td>${e.direction !== "in" && !e.settled ? `<button class="link" data-settle="${e.id}">Chuk gaya</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">Kuch nahi. Likhiye: “Sharma ji ne 5000 advance diya”.</p>`}
    </section>`;
}
function payForm(p = {}) {
  return `<form class="f" id="pForm">
    <div class="row"><label class="field"><span>Kaun</span><input name="name" required value="${esc(p.name || "")}"></label>
      <label class="field"><span>Rakam (₹)</span><input name="amount" type="number" min="1" required value="${p.amount || ""}"></label></div>
    <div class="row"><label class="field"><span>Kya</span><select name="direction">${[["in", "Mila"], ["due", "Lena hai"], ["out", "Dena hai"]].map(([k, v]) => `<option value="${k}" ${p.direction === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="field"><span>Tareekh</span><input type="date" name="date" value="${p.date || today()}"></label></div>
    <label class="field"><span>Note</span><input name="note" value="${esc(p.note || "")}"></label>
    <div class="row" style="justify-content:flex-end"><button class="btn" style="flex:0">Save</button></div></form>`;
}
function openPay(p) {
  openSheet("Lena-dena", payForm(p || {}), (root) => {
    $("#pForm", root).onsubmit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      S.ledger.push({ id: uid(), ...f, amount: +f.amount }); save(); closeSheet(); render(); toast("Save ho gaya.");
    };
  });
}

// ---------------------------------------------------------------- Settings
function viewSettings() {
  const s = S.settings;
  return `<div class="grid g2">
    <section class="card"><h2>Kharche ke rate</h2>
      <form class="f" id="sForm">
        <div class="row"><label class="field"><span>Diesel (₹/litre)</span><input name="diesel" type="number" step="0.1" value="${s.diesel}"></label>
          <label class="field"><span>Driver bhatta (₹/din)</span><input name="driverPerDay" type="number" value="${s.driverPerDay}"></label></div>
        <div class="row"><label class="field"><span>Toll anumaan (₹/km, bus)</span><input name="tollPerKm" type="number" step="0.1" value="${s.tollPerKm}"></label>
          <label class="field"><span>Temporary permit (₹/din, doosre rajya)</span><input name="permitFeePerDay" type="number" value="${s.permitFeePerDay}"></label></div>
        <div class="row"><label class="field"><span>Munafa (%)</span><input name="marginPct" type="number" value="${s.marginPct}"></label>
          <label class="field"><span>Reminder kitne din pehle</span><input name="soonDays" type="number" min="1" value="${s.soonDays}"></label></div>
        <label class="field"><span>OpenRouteService key (zaroori nahi, bhaari gaadi ka raasta)</span><input name="orsKey" value="${esc(s.orsKey)}" placeholder="openrouteservice.org par free milti hai"></label>
        <div class="row" style="justify-content:space-between"><button type="button" class="link" id="resetAll" style="flex:0;color:var(--red)">Demo data dobara</button><button class="btn" style="flex:0">Save</button></div>
      </form>
    </section>
    <section class="card"><h2>Rajyon ka tourist tax (₹ prati seat prati din)</h2>
      <p class="small muted">Har rajya alag rate leta hai, aur badalta rehta hai. Apne RTO/Vahan se dekh kar bhariye. 0 matlab nahi joda jayega.</p>
      <form id="tForm"><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">
        ${Object.keys(STATES).map((k) => `<label class="field"><span>${k} · ${STATES[k]}</span><input type="number" min="0" step="1" name="${k}" value="${s.stateTax[k]?.perSeatPerDay || 0}"></label>`).join("")}
      </div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" style="flex:0">Save</button></div></form>
    </section>
  </div>`;
}

// ---------------------------------------------------------------- per-view wiring
const bind = {
  aaj() {
    const b = $("#waRem"); if (!b) return;
    b.onclick = () => {
      const rem = reminders(S.vehicles, today(), S.settings.soonDays);
      const text = "Gaadi kaagaz reminder:\n" + rem.map((r) => `• ${r.vehicle} ${r.docHi}: ${r.state === "expired" ? "KHATAM" : `${r.days} din baaki`} (${fmtDate(r.date)})`).join("\n");
      open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    };
  },
  gaadi() {
    $("#addV").onclick = () => openVehicle();
    document.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => openVehicle(S.vehicles.find((v) => v.id === b.dataset.edit))));
  },
  kiraya() {
    const f = $("#qForm"); if (!f) return;
    const sync = () => {
      const d = new FormData(f);
      Q = { ...Q, from: d.get("from"), to: d.get("to"), km: d.get("km"), days: +d.get("days") || 1, roundTrip: d.get("roundTrip") === "on", vehicleId: d.get("vehicleId"), states: d.getAll("st"), tollManual: d.get("tollManual"), extra: d.get("extra") };
    };
    f.addEventListener("change", () => { sync(); render(); });
    $("#findRoute").onclick = async () => {
      sync();
      if (!Q.from || !Q.to) return toast("Kahan se aur kahan tak dono likhiye.");
      $("#routeOut").innerHTML = `<p class="muted">Naksha dekh rahe hain… (10-15 second)</p>`;
      try {
        const r = await routeInfo(Q.from, Q.to, { orsKey: S.settings.orsKey });
        const codes = r.states.map(stateCode).filter(Boolean);
        // OSRM gives the car route; buses mostly stay on highways, which is usually a bit longer
        const km = S.settings.orsKey ? r.km : Math.round(r.km * 1.07);
        Q = { ...Q, route: r, km, states: [...new Set(codes)] };
        render();
      } catch (e) {
        $("#routeOut").innerHTML = `<p class="small" style="color:var(--red)">Raasta nahi mila: ${esc(e.message)}. Doori khud bhar dijiye.</p>`;
      }
    };
    const tl = $("#toLead"); if (tl) tl.onclick = () => {
      const v = S.vehicles.find((x) => x.id === Q.vehicleId);
      const st = S.settings;
      const q = quote({ km: Q.km, roundTrip: Q.roundTrip, days: Q.days, vehicle: v, diesel: st.diesel, driverPerDay: st.driverPerDay, tollPerKm: st.tollPerKm, tollManual: Q.tollManual, states: Q.states, stateTax: st.stateTax, permitFeePerDay: st.permitFeePerDay, marginPct: st.marginPct, extra: Q.extra });
      openLead({ from: Q.from, to: Q.to, days: Q.days, seats: v.seats, amount: q.total, vehicle: v.number, status: "new" }, true);
    };
    const wq = $("#waQuote"); if (wq) wq.onclick = () => {
      const v = S.vehicles.find((x) => x.id === Q.vehicleId);
      const st = S.settings;
      const q = quote({ km: Q.km, roundTrip: Q.roundTrip, days: Q.days, vehicle: v, diesel: st.diesel, driverPerDay: st.driverPerDay, tollPerKm: st.tollPerKm, tollManual: Q.tollManual, states: Q.states, stateTax: st.stateTax, permitFeePerDay: st.permitFeePerDay, marginPct: st.marginPct, extra: Q.extra });
      const text = `Namaste! ${Q.from || ""} se ${Q.to || ""}${Q.roundTrip ? " (aana-jaana)" : ""}, ${Q.days} din, ${v.seats} seat ${v.type}: kul kiraya ${rs(q.total)} (toll aur driver bhatta milakar).`;
      open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    };
  },
  booking() {
    $("#addL").onclick = () => openLead();
    document.querySelectorAll("[data-lead]").forEach((b) => (b.onclick = () => openLead(S.leads.find((l) => l.id === b.dataset.lead))));
  },
  hisaab() {
    $("#addP").onclick = () => openPay();
    document.querySelectorAll("[data-settle]").forEach((b) => (b.onclick = () => { S.ledger.find((e) => e.id === b.dataset.settle).settled = true; save(); render(); }));
  },
  settings() {
    $("#sForm").onsubmit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      for (const k of ["diesel", "driverPerDay", "tollPerKm", "permitFeePerDay", "marginPct", "soonDays"]) S.settings[k] = +f[k] || 0;
      S.settings.orsKey = String(f.orsKey || "").trim();
      save(); toast("Settings save ho gayi.");
    };
    $("#tForm").onsubmit = (e) => {
      e.preventDefault();
      for (const [k, v] of new FormData(e.target)) S.settings.stateTax[k] = { perSeatPerDay: +v || 0 };
      save(); toast("Tax rate save ho gaye.");
    };
    $("#resetAll").onclick = () => { if (confirm("Saara data hata kar demo data wapas laana hai?")) { S = seed(); save(); render(); } };
  },
};

// ---------------------------------------------------------------- sheet (dialog)
function openSheet(title, html, wire) {
  const back = $("#sheet");
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="x" aria-label="Band karein">×</button></header><div class="body">${html}</div></div>`;
  back.hidden = false;
  $(".x", back).onclick = closeSheet;
  back.onmousedown = (e) => { if (e.target === back) closeSheet(); };
  wire?.(back);
  back.querySelector("input, select, button.btn")?.focus();
}
function closeSheet() { const b = $("#sheet"); b.hidden = true; b.innerHTML = ""; }
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });

// ---------------------------------------------------------------- "Bolkar daaliye"
function understand(text) {
  const r = parseNote(text, today());
  const heard = `<p class="heard">“${esc(text)}”</p>`;
  if (r.kind === "doc") {
    const v = S.vehicles.find((x) => x.number.replace(/\s/g, "") === r.vehicle.replace(/\s/g, ""));
    const docHi = DOCS.find((d) => d.key === r.doc).hi;
    openSheet("Kaagaz ki tareekh", `${heard}<form class="f" id="uForm">
      <p><span class="plate">${esc(r.vehicle)}</span> ka <b>${docHi}</b> ${v ? "" : "<br><span class='small muted'>Yeh gaadi list mein nahi hai, nayi jud jayegi.</span>"}</p>
      <label class="field"><span>Kab tak valid</span><input type="date" name="date" required value="${r.date || ""}"></label>
      <div class="row" style="justify-content:flex-end"><button class="btn" style="flex:0">Save</button></div></form>`, (root) => {
      $("#uForm", root).onsubmit = (e) => {
        e.preventDefault();
        const date = new FormData(e.target).get("date");
        let veh = v;
        if (!veh) { veh = { id: uid(), number: r.vehicle, type: "Bus", seats: 45, mileage: 4.5, permit: S.settings.homeState, docs: {} }; S.vehicles.push(veh); }
        veh.docs[r.doc] = date; save(); closeSheet(); tab = "gaadi"; history.replaceState(null, "", "#gaadi"); render();
        toast(`${r.vehicle} ka ${docHi} ${fmtDate(date)} tak save hua. Reminder apne aap aayega.`);
      };
    });
  } else if (r.kind === "payment") {
    openSheet("Lena-dena samjha", heard + payForm({ name: r.name || "", amount: r.amount, direction: r.direction, date: r.date, note: r.direction === "in" ? "Advance / payment" : "" }), (root) => {
      $("#pForm", root).onsubmit = (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        S.ledger.push({ id: uid(), ...f, amount: +f.amount }); save(); closeSheet(); tab = "hisaab"; history.replaceState(null, "", "#hisaab"); render(); toast("Hisaab mein jud gaya.");
      };
    });
  } else if (r.kind === "lead") {
    openLead({ name: r.name || "", phone: r.phone || "", from: r.from, to: r.to, date: r.date || "", days: r.days, seats: r.seats, amount: r.amount || 0, status: "new" }, true);
    $("#sheet .body").insertAdjacentHTML("afterbegin", heard);
  } else {
    openSheet("Samajh nahi aaya", `${heard}<p>In tarah likhiye ya boliye:</p><ul>
      <li>“Kal Ramesh ji Varanasi se Ayodhya, 2 din, 45 seat, 20 hazar”</li>
      <li>“UP65 AB 1234 ka fitness 12 march tak”</li>
      <li>“Sharma ji ne 5000 advance diya” / “Driver ko 1500 dena hai”</li></ul>`);
  }
}
$("#sayForm").onsubmit = (e) => {
  e.preventDefault();
  const v = $("#sayInput").value.trim(); if (!v) return;
  understand(v); $("#sayInput").value = "";
};

// Voice input (Chrome / Android, works with Hindi-English mix)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = $("#micBtn");
if (!SR) { mic.title = "Is browser mein bolkar daalna nahi chalta (Chrome mein chalega)"; mic.disabled = true; mic.style.opacity = .5; }
else {
  let rec = null;
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = "hi-IN"; rec.interimResults = true;
    mic.classList.add("on");
    rec.onresult = (ev) => { $("#sayInput").value = [...ev.results].map((r) => r[0].transcript).join(" "); };
    rec.onend = () => { mic.classList.remove("on"); rec = null; const v = $("#sayInput").value.trim(); if (v) { understand(v); $("#sayInput").value = ""; } };
    rec.onerror = () => toast("Awaaz nahi suni. Mic ki permission dekhiye.");
    rec.start();
  };
}

render();
