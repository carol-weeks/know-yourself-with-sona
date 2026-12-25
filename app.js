// SPDX-License-Identifier: AGPL-3.0-or-later
// Know Yourself With Sona for phones (Android), Windows and web browsers (iPhone too).
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The tests, scoring and sounds are the same files the Linux app uses.
"use strict";
const NAME = APP_NAME;
const $ = id => document.getElementById(id);
const native = window.AppNative || null;
const KEY = "knowyourselfsona";
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.users) return v; } catch (e) { /* none yet */ } return { last: null, users: {} }; }
const P = load();
function persist() { if (!user) return true; try { localStorage.setItem(KEY, JSON.stringify(P)); return true; } catch (e) { say("Could not save. The storage for this app may be full.", true); return false; } }
const READER = !!(native && native.isScreenReaderOn && native.isScreenReaderOn());
const DEFAULTS = { speech: true, readQuestions: !READER, rate: 1, sounds: true, effectsVolume: 80, digitPace: 1, big: false, contrast: false };
function fillSettings(s) { s = s || {}; for (const k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k]; for (const k of Object.keys(s)) if (!(k in DEFAULTS)) delete s[k]; return s; }
let user = null, signedIn = false, S = fillSettings({}), guest = newRecord();
const rng = makeRng((Date.now() ^ 0x5eed) >>> 0);
function rec() { const u = user ? P.users[user] : null; if (!u) { guest = fixRecord(guest); return guest; } u.record = fixRecord(u.record); return u.record; }
async function hashPin(pin, salt) {
  const text = salt + ":" + pin;
  if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
  let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return "f" + h.toString(16);
}

// ---- Speech: the device's voice speaks questions, instructions and results (unless turned off).
let lastText = "", alt = false;
function speak(text, urgent) {
  if (!S.speech || !text) return;
  if (native && native.speak) native.speak(text, S.rate, !!urgent);
  else if (window.speechSynthesis) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function say(text, urgent) {
  if (!text) return;
  lastText = text; alt = !alt;
  $("status").textContent = text + (alt ? "" : " ");
  speak(text, urgent);
}
function hush() { if (native && native.stop) native.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); }

// ---- Sound: every effect is made by the app (48,000 Hz stereo).
let ac = null; const buffers = {};
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SK.SOUND_RATE }); } catch (e) { try { ac = new AudioContext(); } catch (e2) { ac = null; } } }
  if (ac && ac.state === "suspended") ac.resume();
  return ac;
}
function play(name, vol) {
  if (!S.sounds || !audio()) return;
  if (!buffers[name]) { const b = SK.makeSound(name), buf = ac.createBuffer(2, b.l.length, SK.SOUND_RATE); buf.copyToChannel(b.l, 0); buf.copyToChannel(b.r, 1); buffers[name] = buf; }
  const src = ac.createBufferSource(); src.buffer = buffers[name]; const g = ac.createGain(); g.gain.value = (vol === undefined ? 1 : vol) * S.effectsVolume / 100; src.connect(g).connect(ac.destination); src.start();
}
function applyLooks() { document.body.classList.toggle("contrast", !!S.contrast); document.body.classList.toggle("big", !!S.big); }

// ---- Building pages -----------------------------------------------------------------------
const TABS = [["tests", "Tests"], ["results", "My Results"], ["account", "Sign In"], ["settings", "Settings"], ["about", "About"]];
let backFn = null, pageId = "", keyFn = null, timers = [];
function clearTimers() { timers.forEach(t => clearTimeout(t)); timers = []; }
function el(tag, props, kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else e.setAttribute(k, props[k]); }
  for (const kid of kids || []) if (kid) e.appendChild(kid);
  return e;
}
function btn(label, fn, desc, aria) {
  const b = el("button", { type: "button", text: label });
  if (aria || desc) b.setAttribute("aria-label", (aria || label) + (desc ? ". " + desc : ""));
  b.addEventListener("click", () => { audio(); play("click", 0.5); fn(); });
  return b;
}
const p_ = (text, cls) => el("p", { text: text, cls: cls || "" });
const reading = (text, label) => el("div", { cls: "reading", tabindex: "-1", role: "region", "aria-label": label || "Text", text: text });
function nav(current) {
  const n = el("nav", { "aria-label": "Tabs" });
  TABS.forEach(([id, label]) => { const b = btn(label, () => openTab(id)); if (id === current) { b.setAttribute("aria-current", "page"); b.className = "current"; } n.appendChild(b); });
  return n;
}
function page(id, title, kids, focus, back, tab) {
  clearTimers(); keyFn = null;
  pageId = id; backFn = back || null;
  const m = $("main"); m.innerHTML = "";
  if (tab !== null && signedIn) m.appendChild(nav(tab || ""));
  const h = el("h1", { text: title, tabindex: "-1" }); m.appendChild(h);
  for (const k of kids) if (k) m.appendChild(k);
  document.title = title + " - " + NAME; (focus || h).focus(); window.scrollTo(0, 0);
}
function openTab(id) { if (!signedIn) return; ({ tests: () => testsPage(), results: () => resultsPage(), account: () => accountPage(), settings: () => settingsPage(), about: () => helpPage(() => testsPage()) })[id](); }

// ---- Sign in ------------------------------------------------------------------------------------
function signInPage(first) {
  user = null; signedIn = false;
  const names = Object.keys(P.users).sort((a, b) => (b === P.last) - (a === P.last) || a.localeCompare(b));
  const people = names.map(n => btn(n, () => signIn(n), (P.users[n].salt ? "Has a password. " : "") + fixRecord(P.users[n].record).results.length + " results saved", "Sign in as " + n));
  const fresh = btn("New profile", () => newProfilePage(), "Make a profile so your results are saved");
  page("signin", "Welcome to " + NAME, [p_(names.length ? "Who is here today? Choose your name. Your results and settings are saved for you." : "Make a profile to save your results, or try the tests as a guest."),
    ...people, fresh, btn("Use as a guest", () => useProfile(null), "Nothing is saved"), btn("Help", () => helpPage(() => signInPage()))], people[0] || fresh, null, null);
  say((first ? "Welcome to " + NAME + "! " : "") + "Who is here today? Choose your name, make a new profile, or use the app as a guest.", true);
}
function signIn(n) {
  const u = P.users[n]; if (!u.salt) { useProfile(n); return; }
  const inp = el("input", { type: "password", id: "pw", autocomplete: "current-password" });
  const go = async () => { if (await hashPin(inp.value, u.salt) === u.hash) useProfile(n); else { play("wrong"); say("That password is not right. Try again.", true); inp.value = ""; inp.focus(); } };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
  page("password", "Password for " + n, [el("label", { for: "pw", text: "Password" }), inp, btn("Sign in", go), btn("Back", () => signInPage())], inp, () => signInPage(), null);
  say("Type the password for " + n + ", then press Sign in.", true);
}
function newProfilePage(keepGuest) {
  const name = el("input", { type: "text", id: "nm", maxlength: "30", autocomplete: "off" }), pw = el("input", { type: "password", id: "p1" }), pw2 = el("input", { type: "password", id: "p2" });
  const back = () => (signedIn ? accountPage() : signInPage());
  const make = btn("Make my profile", async () => {
    const n = name.value.trim(); let err = "";
    if (!n) err = "Type your name first."; else if (Object.keys(P.users).some(k => k.toLowerCase() === n.toLowerCase())) err = "There is already a profile called " + n + "."; else if (pw.value !== pw2.value) err = "The two passwords are not the same.";
    if (err) { play("wrong"); say(err, true); return; }
    const salt = pw.value ? Math.random().toString(36).slice(2) + Date.now().toString(36) : "";
    P.users[n] = { salt: salt, hash: salt ? await hashPin(pw.value, salt) : "", settings: fillSettings({}), record: keepGuest && !user ? guest : newRecord() };
    user = n; persist(); useProfile(n, true);
  });
  page("newprofile", "New profile", [el("label", { for: "nm", text: "Your name" }), name, el("label", { for: "p1", text: "Password (you can leave it empty)" }), pw, el("label", { for: "p2", text: "Type the password again" }), pw2, make, btn("Back", back)], name, back, null);
  say("Make a new profile. Type your name. A password is only needed if you want one. Then press Make my profile.", true);
}
function useProfile(n, fresh) {
  user = n; signedIn = true;
  if (n) { const u = P.users[n]; u.settings = fillSettings(u.settings); u.record = fixRecord(u.record); S = u.settings; P.last = n; persist(); }
  else { S = fillSettings({}); guest = newRecord(); }
  applyLooks(); play("hello");
  testsPage(n ? (fresh ? "Welcome, " + n + "!" : "Welcome back, " + n + "!") : "Hi, guest! Your results will not be saved. Choose Sign In to make a profile.");
}

// ---- The list of tests ----------------------------------------------------------------------------
function allTests() { return TESTS.concat([{ id: "iq", title: "IQ Estimate", minutes: 25, about: "Reasoning, words, math and a number memory game. It changes with your answers, like modern IQ tests, and gives an honest estimate with a range." }]); }
function testsPage(greet) {
  const r = rec(), items = allTests().map((t, i) => { const last = lastResult(r, t.id); return btn((i + 1) + ". " + t.title + ", about " + t.minutes + " minutes" + (last ? ". Last result: " + last.headline : ""), () => introPage(t), t.about); });
  page("tests", "Tests", [p_("Choose a test. Answer honestly; there are no right or wrong answers in the personality tests."), ...items], items[0], null, "tests");
  say((greet ? greet + " " : "") + "Tests. Six tests: Big Five Personality, Four-Letter Type, Self-Esteem, Life Satisfaction, Career Interests, and an IQ estimate. Choose one.", true);
}
function introPage(t) {
  if (t.id === "iq") { iqIntroPage(); return; }
  const r = rec(), kids = [p_(t.about), reading(t.intro, "How it works")], start = btn("Start the test", () => startTest(t), t.items.length + " questions");
  let focus = start;
  if (t.sameAs && r.answers[t.sameAs]) { focus = btn("See my type now, from my Big Five answers", () => showResult(scoreLikert(t, r.answers[t.sameAs]), t)); kids.push(focus); }
  kids.push(start, btn("Back to the tests", () => testsPage()));
  page("intro", t.title, kids, focus, () => testsPage(), "tests");
  say(t.title + ". " + t.about + " " + t.intro + (t.sameAs && r.answers[t.sameAs] ? " Your Big Five answers are saved, so your type is ready right away." : " Choose Start when you are ready."), true);
}

// ---- Answering a personality test -------------------------------------------------------------------
let Z = null;
function startTest(t) { Z = { test: t, i: 0, answers: [] }; play("page", 0.6); questionPage(true); }
function questionPage(first) {
  const t = Z.test, q = (t.prefix || "") + t.items[Z.i], kids = [p_("Statement " + (Z.i + 1) + " of " + t.items.length + ".", "big"), reading(q, "Statement")];
  const pick = k => { Z.answers[Z.i] = k; play("answer", 0.6); if (Z.i + 1 >= t.items.length) finishTest(); else { Z.i++; questionPage(false); } };
  const choices = t.scale.map((c, k) => { const b = btn((k + 1) + ". " + c + (Z.answers[Z.i] === k ? " (your answer)" : ""), () => pick(k)); return b; });
  kids.push(...choices);
  if (Z.i > 0) kids.push(btn("Back one question", () => { Z.i--; questionPage(false); }, "Press B"));
  kids.push(btn("Leave the test", () => introPage(t), "Your answers are not kept"));
  page("question", t.title, kids, choices[Z.answers[Z.i] !== undefined ? Z.answers[Z.i] : 0], () => introPage(t), "tests");
  keyFn = e => { const n = parseInt(e.key, 10); if (n >= 1 && n <= t.scale.length) { pick(n - 1); return true; } if ((e.key === "b" || e.key === "B") && Z.i > 0) { Z.i--; questionPage(false); return true; } return false; };
  const lead = first ? t.title + ". " + t.items.length + " statements. Press a number key, 1 to " + t.scale.length + ", or choose your answer. " : "";
  if (S.readQuestions || first) say(lead + (Z.i + 1) + ". " + q + (first ? " Choices: " + t.scale.map((c, k) => (k + 1) + ", " + c).join("; ") + "." : ""), true);
  else $("status").textContent = (Z.i + 1) + ". " + q;
}
function finishTest() {
  const t = Z.test, res = scoreLikert(t, Z.answers), r = rec();
  addResult(r, res, Z.answers); persist();
  showResult(res, t, true);
}
function showResult(res, t, fresh) {
  if (!fresh) { addResult(rec(), res, null); persist(); }
  const body = reading(res.text, "Your result");
  page("result", "Your result: " + res.title, [body, btn("Read aloud", () => say(res.text, true)), btn("Stop reading", () => hush()), btn("Take it again", () => introPage(t)), btn("Back to the tests", () => testsPage()), btn("My results", () => resultsPage())], body, () => testsPage(), "tests");
  play("calm"); setTimeout(() => play("applause", 0.5), 1500);
  say(res.headline + (user ? " Saved." : "") + " The full result has focus. Read it with your screen reader, or press Read aloud.", true);
}

// ---- The IQ estimate ---------------------------------------------------------------------------------
let IQ = null;
function iqIntroPage() {
  const body = reading(IQ_INTRO, "How the IQ test works"), start = btn("Start the IQ test", () => { IQ = iqStart(rng, rec().seen); play("page", 0.6); iqStep(true); });
  page("iqintro", "IQ Estimate", [body, start, btn("Try a practice question", () => iqPractice()), btn("Back to the tests", () => testsPage())], body, () => testsPage(), "tests");
  say("IQ Estimate. " + IQ_INTRO.split("\n\n").slice(0, 1).join(" ") + " The instructions have focus. Read them, then choose Start the IQ test.", true);
}
function iqPractice() {
  const q = "Practice: 1, 3, 5, 7. What number comes next?", ch = ["8", "9", "10", "11"];
  const kids = [reading(q, "Practice question")], pick = c => { const right = c === "9"; play(right ? "right" : "wrong"); say((right ? "Right! " : "Not quite. The answer is 9. ") + "Add 2 each time. In the real test you will hear whether you were right only at the end.", true); };
  ch.forEach((c, i) => kids.push(btn((i + 1) + ". " + c, () => pick(c))));
  kids.push(btn("Back", () => iqIntroPage()));
  page("iqpractice", "Practice question", kids, kids[1], () => iqIntroPage(), "tests");
  keyFn = e => { const n = parseInt(e.key, 10); if (n >= 1 && n <= 4) { pick(ch[n - 1]); return true; } return false; };
  say(q + " Choices: 8, 9, 10, 11.", true);
}
function iqStep(first) {
  const c = IQ.cur;
  if (!c) { iqDone(); return; }
  if (c.type === "digits") iqDigits(c, first); else iqQuestion(c);
}
function iqDigits(c, first) {
  const dir = c.dir === "fwd" ? "in the same order" : "backward, last number first";
  const show = el("p", { cls: "digit", "aria-hidden": S.speech ? "true" : "false", text: "Listen" });
  const ready = btn("I am ready: say the numbers", () => run());
  page("digits", IQ_KINDS[c.dir], [p_(c.len + " numbers. Try " + (c.trial + 1) + " of 2. Then type them " + dir + ".", "big"), show, ready, btn("Leave the IQ test", () => iqIntroPage(), "Nothing is kept")], ready, () => iqIntroPage(), "tests");
  say((first || c.len === (c.dir === "fwd" ? 3 : 2) && c.trial === 0 ? (c.dir === "fwd" ? "Number memory. Listen to the numbers, then type them in the same order. " : "Now backward. Listen, then type the numbers backward, last number first. For example, if you hear 1, 2, 3, type 3, 2, 1. ") : "") + c.len + " numbers. Press the button when you are ready.", true);
  function run() {
    hush(); ready.disabled = true; ready.textContent = "Listen";
    const gap = Math.round(1000 * S.digitPace);
    c.digits.forEach((d, i) => timers.push(setTimeout(() => { show.textContent = String(d); if (S.speech) speak(String(d), true); else $("status").textContent = String(d); play("answer", 0.15); timers.push(setTimeout(() => { show.textContent = ""; }, gap - 200)); }, 400 + i * gap)));
    timers.push(setTimeout(() => iqType(c), 400 + c.digits.length * gap + 500));
  }
}
function iqType(c) {
  const inp = el("input", { type: "text", id: "dg", inputmode: "numeric", autocomplete: "off" });
  const go = () => { const res = iqAnswer(IQ, inp.value); play("answer"); if (res.sectionDone && IQ.cur) { play("levelup"); } iqStep(false); };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  page("digittype", IQ_KINDS[c.dir], [el("label", { for: "dg", text: "Type the " + c.len + " numbers " + (c.dir === "fwd" ? "in the same order" : "backward") + ", then press Enter" }), inp, btn("Done", go), btn("Leave the IQ test", () => iqIntroPage(), "Nothing is kept")], inp, () => iqIntroPage(), "tests");
  say("Type them " + (c.dir === "fwd" ? "in order" : "backward") + ", then press Enter.", true);
}
function iqQuestion(c) {
  const kids = [p_("Question " + c.number + " of " + IQ_REASONING + ". " + IQ_KINDS[c.item.kind] + ".", "big"), reading(c.item.q, "Question")];
  const pick = ch => { iqAnswer(IQ, ch); play("answer", 0.6); iqStep(false); };
  const bs = c.choices.map((ch, i) => btn((i + 1) + ". " + ch, () => pick(ch)));
  kids.push(...bs, btn("Hear the question again", () => say(c.item.q + " Choices: " + c.choices.map((x, i) => (i + 1) + ", " + x).join("; ") + ".", true)), btn("Leave the IQ test", () => iqIntroPage(), "Nothing is kept"));
  page("iqq", "IQ Estimate", kids, bs[0], () => iqIntroPage(), "tests");
  keyFn = e => { const n = parseInt(e.key, 10); if (n >= 1 && n <= 4) { pick(c.choices[n - 1]); return true; } return false; };
  say((c.number === 1 ? "Reasoning questions. 25 questions, 4 choices each. " : "") + "Question " + c.number + ". " + c.item.q + " Choices: " + c.choices.map((x, i) => (i + 1) + ", " + x).join("; ") + ".", true);
}
function iqDone() {
  const res = iqResult(IQ), r = rec(), review = iqReview(IQ);
  res.text = res.headline + "\n\n" + res.lines.join("\n\n");
  addResult(r, res); persist();
  const body = reading(res.text, "Your IQ estimate");
  page("iqresult", "Your IQ estimate", [body, btn("Read aloud", () => say(res.text, true)), btn("Stop reading", () => hush()), btn("Review every question and answer", () => {
    const rb = reading(review, "Review"); page("iqreview", "Review of your IQ test", [rb, btn("Read aloud", () => say(review, true)), btn("Back to my result", () => showSaved(res))], rb, () => showSaved(res), "tests"); say("Review. Every question, your answer, and the right answer with why.", true);
  }), btn("Back to the tests", () => testsPage())], body, () => testsPage(), "tests");
  play("fanfare"); setTimeout(() => play("applause", 0.5), 2300);
  say(res.headline + (user ? " Saved." : "") + " The full result has focus. Read it with your screen reader, or press Read aloud.", true);
}

// ---- My results ------------------------------------------------------------------------------------------
function showSaved(r) {
  const body = reading(r.text, r.title);
  page("saved", r.title + ", " + r.date, [body, btn("Read aloud", () => say(r.text, true)), btn("Stop reading", () => hush()), btn("Back to my results", () => resultsPage())], body, () => resultsPage(), "results");
  say(r.title + ", " + r.date + ". " + r.headline, true);
}
function resultsPage() {
  const r = rec(), items = r.results.map(x => btn(x.date + ", " + x.title + ": " + x.headline, () => showSaved(x)));
  const kids = [p_(r.results.length ? r.results.length + " results, newest first. Choose one to read it all." : "No results yet. Take a test, and your results are kept here." + (user ? "" : " You are a guest, so results are kept only until you close the app."))].concat(items);
  if (r.results.length) kids.push(btn("Clear all my results", () => { if (window.confirm("Clear all your results? This cannot be undone.")) { r.results = []; persist(); resultsPage(); say("All results cleared.", true); } }));
  page("results", "My Results", kids, items[0] || null, () => testsPage(), "results");
  say("My Results. " + (r.results.length ? r.results.length + " results." : "No results yet."), true);
}

// ---- Account, settings, help --------------------------------------------------------------------------
function accountPage() {
  const items = [], n = rec().results.length;
  let text;
  if (user) {
    text = "You are signed in as " + user + ". Your results save by themselves. " + n + " results saved.";
    items.push(p_(text), btn("Save now", () => { const okSaved = persist(); play(okSaved ? "star" : "wrong"); if (okSaved) say("Saved! Your results are safe.", true); }), btn("Change my password", () => passwordPage()), btn("Switch profile", () => signInPage()), btn("Make a new profile", () => newProfilePage()));
  } else {
    text = "You are a guest, so your results are not saved yet. Make a profile to keep them.";
    items.push(p_(text), btn("Make a profile and keep my results", () => newProfilePage(true)), btn("Sign in as someone else", () => signInPage()));
  }
  items.push(p_("Your results are kept on this device only, in this app's own storage. Nothing is sent anywhere."));
  page("account", "Sign In", items, items[1], () => testsPage(), "account");
  say("Sign In. " + text, true);
}
function passwordPage() {
  const u = P.users[user], old = el("input", { type: "password", id: "op" }), pw = el("input", { type: "password", id: "np" }), pw2 = el("input", { type: "password", id: "np2" });
  const ok = btn("Change password", async () => {
    if (u.salt && await hashPin(old.value, u.salt) !== u.hash) { play("wrong"); say("The old password is not right.", true); return; }
    if (pw.value !== pw2.value) { play("wrong"); say("The two new passwords are not the same.", true); return; }
    u.salt = pw.value ? Math.random().toString(36).slice(2) + Date.now().toString(36) : ""; u.hash = u.salt ? await hashPin(pw.value, u.salt) : "";
    persist(); accountPage(); say(u.salt ? "Your new password is saved." : "Your password is removed.", true);
  });
  page("password2", "Change my password", (u.salt ? [el("label", { for: "op", text: "Old password" }), old] : []).concat([el("label", { for: "np", text: "New password (empty for none)" }), pw, el("label", { for: "np2", text: "Type the new password again" }), pw2, ok, btn("Back", () => accountPage())]), u.salt ? old : pw, () => accountPage(), "account");
  say("Change your password.", true);
}
function settingsPage() {
  const check = (key, label, after) => { const c = el("input", { type: "checkbox", id: "s_" + key }); c.checked = !!S[key]; c.addEventListener("change", () => { S[key] = c.checked; persist(); if (after) after(); play("click"); }); return el("label", {}, [c, document.createTextNode(" " + label)]); };
  const range = (key, label, lo, hi, step) => { const r = el("input", { type: "range", id: "s_" + key, min: lo, max: hi, step: step }); r.value = S[key]; r.addEventListener("change", () => { S[key] = parseFloat(r.value); persist(); }); return el("label", {}, [document.createTextNode(label + " "), r]); };
  page("settings", "Settings", [check("speech", "Voice (questions, instructions and results)"), check("readQuestions", "Read each statement aloud"), range("rate", "Voice speed", 0.5, 2.5, 0.1),
    range("digitPace", "Seconds between numbers in the memory game", 0.8, 2, 0.1),
    check("sounds", "Sound effects"), range("effectsVolume", "Effects volume", 0, 100, 5),
    check("big", "Large text", applyLooks), check("contrast", "High contrast", applyLooks), p_(user ? "Settings are saved for " + user + "." : "You are a guest: settings are not saved."), btn("Help", () => helpPage(() => settingsPage()))], null, () => testsPage(), "settings");
  say("Settings.", true);
}
function helpPage(back) {
  const body = reading(HELP_TEXT, "Help");
  page("help", "About and Help", [body, btn("Back", back)], body, back, signedIn ? "about" : null);
  say("About and Help.", true);
}

// ---- Keys, Back button ------------------------------------------------------------------------------
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { hush(); e.preventDefault(); if (backFn) backFn(); return; }
  if (e.key === "F1") { e.preventDefault(); if (pageId !== "help") helpPage(signedIn ? () => testsPage() : () => signInPage()); return; }
  if (e.key === "F2") { e.preventDefault(); S.speech = !S.speech; persist(); if (!S.speech) hush(); else say("Voice on.", true); return; }
  if (e.key === "F3") { e.preventDefault(); S.sounds = !S.sounds; persist(); say(S.sounds ? "Sound effects on." : "Sound effects off.", true); return; }
  if (e.key === "F5" && lastText) { e.preventDefault(); say(lastText, true); return; }
  const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (keyFn && !typing && !e.ctrlKey && !e.altKey && !e.metaKey && keyFn(e)) { e.preventDefault(); return; }
  // Control+1 to 5 open the tabs in the Windows and phone app (a web browser keeps them for its own tabs).
  if (native && e.ctrlKey && /^[1-5]$/.test(e.key) && signedIn) { e.preventDefault(); openTab(TABS[parseInt(e.key, 10) - 1][0]); }
});
window.appBack = () => { if (backFn) { backFn(); return true; } return false; };
window.appPause = () => { hush(); };
signInPage(true);
