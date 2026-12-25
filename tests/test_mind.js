// SPDX-License-Identifier: AGPL-3.0-or-later
// Checks every test, its questions and scoring, and that the IQ estimate finds
// the right answer for pretend people of known ability.  Run: node tests/test_mind.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const WWW = path.join(__dirname, "..", "www");
const FILES = ["sounds.js", "mind.js", "iq.js"];
vm.runInThisContext(FILES.map(f => fs.readFileSync(path.join(WWW, f), "utf8")).join("\n;\n"), { filename: "www" });
const T = vm.runInThisContext("({ TESTS, findTest, scoreLikert, scoreBig5, typeFromBig5, IQ_BANK, IQ_KINDS, IQ_CYCLE, iqStart, iqAnswer, iqResult, iqReview, iqP, makeRng, newRecord, fixRecord, addResult, resultsText, HELP_TEXT, SK, BIG5_ITEMS, TYPE_NAMES })");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL: " + m); } };

// ---- Personality tests
ok(T.TESTS.length === 5, "five personality tests");
ok(T.BIG5_ITEMS.length === 50, "50 Big Five items");
["E", "A", "C", "N", "O"].forEach(t => ok(T.BIG5_ITEMS.filter(x => x[1] === t).length === 10, "10 items for " + t));
for (const t of T.TESTS) {
  ok(t.items.length > 0 && t.scale.length >= 4 && t.intro && t.about, t.id + " is complete");
  const lowAns = t.items.map(() => 0), highAns = t.items.map(() => t.scale.length - 1), mid = t.items.map(() => Math.floor((t.scale.length - 1) / 2));
  for (const a of [lowAns, highAns, mid]) { const r = T.scoreLikert(t, a); ok(r.headline && r.lines.length >= 2 && r.text.length > 50 && !/undefined|NaN/.test(r.text), t.id + " result reads well: " + r.headline); }
}
// Big Five keyed the right way: agreeing with all extraversion items (and nothing else changed) is high E.
const e = T.BIG5_ITEMS.map(x => x[1] === "E" ? (x[2] > 0 ? 4 : 0) : 2), be = T.scoreBig5(e);
ok(be.scores.E.raw === 50 && be.scores.E.pct > 95, "all-out extravert scores high, got " + be.scores.E.pct);
ok(T.scoreLikert(T.findTest("type"), e).code[0] === "E", "extravert gets E");
const i = T.BIG5_ITEMS.map(x => x[1] === "E" ? (x[2] > 0 ? 0 : 4) : 2);
ok(T.scoreLikert(T.findTest("type"), i).code[0] === "I", "introvert gets I");
ok(Object.keys(T.TYPE_NAMES).length === 16, "16 type names");
ok(T.scoreLikert(T.findTest("esteem"), [3, 0, 3, 3, 0, 0, 3, 0, 0, 3]).total === 30, "self-esteem full score 30");
ok(T.scoreLikert(T.findTest("esteem"), [0, 3, 0, 0, 3, 3, 0, 3, 3, 0]).total === 0, "self-esteem lowest score 0");
ok(T.scoreLikert(T.findTest("life"), [6, 6, 6, 6, 6]).total === 35, "life satisfaction top 35");
ok(/988/.test(T.scoreLikert(T.findTest("life"), [0, 0, 0, 0, 0]).text), "lowest life score shows where to get help");
ok(T.scoreLikert(T.findTest("career"), T.findTest("career").items.map((_x, k) => k % 6 === 2 ? 4 : 0)).code[0] === "A", "artistic answers give A");

// ---- IQ question bank
const ids = new Set();
for (const it of T.IQ_BANK) {
  ok(!ids.has(it.id), "unique " + it.id); ids.add(it.id);
  ok(T.IQ_KINDS[it.kind], it.id + " kind");
  ok(it.wrong.length === 3 && new Set([it.answer].concat(it.wrong)).size === 4, it.id + " has 4 different choices: " + it.q);
  ok(/[?.]$/.test(it.q) && it.why.length > 5 && it.b >= -3 && it.b <= 3, it.id + " question, why and difficulty");
}
for (const k of T.IQ_CYCLE) { const n = T.IQ_BANK.filter(x => x.kind === k).length; ok(n >= 12, k + " has enough questions: " + n); }
console.log(T.IQ_BANK.length + " IQ questions");

// ---- IQ estimate: pretend people answer the way the model says, at a known ability.
function normal(rng) { return Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(2 * Math.PI * rng()); }
function take(theta, rng) {
  const z = T.iqStart(rng, []), fwd = Math.round(6.5 + 1.3 * theta + 0.6 * normal(rng)), bwd = Math.round(4.9 + 1.3 * theta + 0.6 * normal(rng));
  let guard = 0;
  while (z.cur && guard++ < 100) {
    const c = z.cur;
    if (c.type === "digits") { const can = c.len <= (c.dir === "fwd" ? fwd : bwd); const want = (c.dir === "bwd" ? c.digits.slice().reverse() : c.digits).join(" "); T.iqAnswer(z, can ? want : "0"); }
    else T.iqAnswer(z, rng() < T.iqP(c.item, theta) ? c.item.answer : c.item.wrong[0]);
  }
  ok(!z.cur && z.resp.length === 25, "test finishes with 25 reasoning questions");
  return z;
}
const rng = T.makeRng(2026);
for (const theta of [-2, -1, 0, 1, 2]) {
  let sum = 0, inside = 0, sq = 0; const N = 150;
  for (let n = 0; n < N; n++) { const z = take(theta, rng), r = T.iqResult(z), real = 100 + 15 * theta; sum += r.iq; sq += (r.iq - real) * (r.iq - real); if (r.low <= real && real <= r.high) inside++; }
  const mean = sum / N, rmse = Math.sqrt(sq / N);
  console.log("true IQ " + (100 + 15 * theta) + ": average estimate " + mean.toFixed(1) + ", typical error " + rmse.toFixed(1) + ", inside the range " + Math.round(100 * inside / N) + " percent");
  ok(Math.abs(mean - (100 + 15 * theta)) < 6, "estimate close for IQ " + (100 + 15 * theta));
  ok(rmse < 10, "typical error under 10 points at IQ " + (100 + 15 * theta));
  ok(inside / N >= 0.8, "range holds the true IQ at least 80 percent of the time at IQ " + (100 + 15 * theta));
}
// The result reads well and the review lists every question.
const z = take(0.5, rng), r = T.iqResult(z), rev = T.iqReview(z);
ok(/estimated IQ is \d+/.test(r.headline) && !/undefined|NaN/.test(r.lines.join(" ")), "IQ result reads well: " + r.headline);
ok(rev.split("\n\n").length === z.resp.length + z.spanLog.length, "review lists every question");
// Retakes prefer new questions.
const z2 = T.iqStart(T.makeRng(5), r.seen); let reused = 0;
while (z2.cur) { const c = z2.cur; if (c.type === "choice" && r.seen.indexOf(c.item.id) >= 0) reused++; T.iqAnswer(z2, c.type === "choice" ? c.item.answer : ""); }
ok(reused <= 6, "a retake mostly uses new questions, reused " + reused);

// ---- Saving
const rec = T.newRecord(), res = T.scoreLikert(T.findTest("big5"), e);
T.addResult(rec, res, e); ok(rec.results.length === 1 && rec.answers.big5 === e, "big five answers kept for the type test");
T.addResult(rec, r); ok(rec.seen.length === 25, "IQ questions remembered for retakes");
ok(rec.results[0].iq === r.iq && rec.results[0].low === r.low, "IQ number and range saved");
ok(/IQ Estimate/.test(T.resultsText(rec)), "results list");
ok(T.fixRecord({}).results.length === 0, "broken record fixed");
ok(T.HELP_TEXT.includes("F1"), "help");
for (const n of T.SK.SOUND_NAMES) { const w = T.SK.wavBytes(T.SK.makeSound(n)); ok(w[22] === 2 && w[34] === 24 && w[24] + w[25] * 256 + w[26] * 65536 === 48000, n + " is 24-bit 48 kHz stereo"); }

console.log(fails ? fails + " FAILED" : "ALL OK");
process.exit(fails ? 1 : 0);
