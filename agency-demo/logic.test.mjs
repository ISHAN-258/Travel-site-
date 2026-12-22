import test from "node:test";
import assert from "node:assert/strict";
import { parseNote, quote, reminders, docStatus, ledgerSummary } from "./logic.js";

const today = "2026-12-23";

test("document note", () => {
  const r = parseNote("UP65 AB 1234 ka fitness 12 march tak hai", today);
  assert.equal(r.kind, "doc"); assert.equal(r.vehicle, "UP 65 AB 1234"); assert.equal(r.doc, "fitness"); assert.equal(r.date, "2027-03-12");
  const b = parseNote("up65ct4321 insurance 05/01/2027 ko khatam", today);
  assert.equal(b.doc, "insurance"); assert.equal(b.date, "2027-01-05"); assert.equal(b.vehicle, "UP 65 CT 4321");
});

test("lead note", () => {
  const r = parseNote("Kal Ramesh ji Varanasi se Ayodhya, 2 din, 45 seat, 9876543210, 20 hazar", today);
  assert.equal(r.kind, "lead");
  assert.equal(r.name, "Ramesh"); assert.equal(r.from, "Varanasi"); assert.equal(r.to, "Ayodhya");
  assert.equal(r.date, "2026-12-24"); assert.equal(r.days, 2); assert.equal(r.seats, 45);
  assert.equal(r.phone, "9876543210"); assert.equal(r.amount, 20000);
});

test("payment notes", () => {
  const a = parseNote("Sharma ji ne 5000 advance diya", today);
  assert.deepEqual([a.kind, a.name, a.amount, a.direction], ["payment", "Sharma", 5000, "in"]);
  const b = parseNote("Driver ko 1.5 hazar dena hai", today);
  assert.deepEqual([b.kind, b.amount, b.direction], ["payment", 1500, "out"]);
  const c = parseNote("Gupta ji se 12k baaki hai", today);
  assert.deepEqual([c.kind, c.amount, c.direction], ["payment", 12000, "due"]);
});

test("quote: AITP pays no state tax, UP permit pays for Bihar", () => {
  const base = { km: 300, roundTrip: true, days: 2, diesel: 90, driverPerDay: 800, tollPerKm: 3, stateTax: { BR: { perSeatPerDay: 50 } }, permitFeePerDay: 500, marginPct: 10, states: ["UP", "BR"] };
  const aitp = quote({ ...base, vehicle: { mileage: 5, permit: "AITP", seats: 45 } });
  assert.equal(aitp.km, 600);
  assert.deepEqual(aitp.statesCharged, []);
  assert.equal(aitp.cost, Math.round(600 / 5 * 90 + 1600 + 1800));
  const up = quote({ ...base, vehicle: { mileage: 5, permit: "UP", seats: 45 } });
  assert.deepEqual(up.statesCharged, ["BR"]);
  assert.equal(up.cost - aitp.cost, 50 * 45 * 2 + 500 * 2);
  assert.equal(up.total, Math.round(up.cost * 1.1));
});

test("reminders and ledger", () => {
  assert.equal(docStatus("2026-12-20", today).state, "expired");
  assert.equal(docStatus("2027-01-10", today).state, "soon");
  const r = reminders([{ id: "v", number: "UP 65 AB 1234", docs: { fitness: "2026-12-20", insurance: "2027-06-01", puc: "2027-01-02" } }], today);
  assert.deepEqual(r.map((x) => x.doc), ["fitness", "puc"]);
  assert.deepEqual(ledgerSummary([{ direction: "in", amount: 5000 }, { direction: "due", amount: 2000 }, { direction: "out", amount: 700 }, { direction: "due", amount: 100, settled: true }]), { received: 5000, due: 2000, toPay: 700 });
});

import { deva2roman } from "./logic.js";
test("spoken Hindi in Devanagari is understood", () => {
  const r = parseNote("कल रमेश जी वाराणसी से अयोध्या 2 दिन 45 सीट 20 हजार", today);
  assert.equal(r.kind, "lead");
  assert.equal(r.from.toLowerCase(), "varanasi");
  assert.equal(r.to.toLowerCase(), "ayodhya");
  assert.equal(r.date, "2026-12-24");
  assert.equal(r.days, 2); assert.equal(r.seats, 45); assert.equal(r.amount, 20000);
  const p = parseNote("शर्मा जी ने 5000 एडवांस दिया", today);
  assert.equal(p.kind, "payment"); assert.equal(p.amount, 5000);
});
