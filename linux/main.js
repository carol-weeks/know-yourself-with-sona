// SPDX-License-Identifier: AGPL-3.0-or-later
// Know Yourself With Sona for Linux: GTK 3, run with GJS.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The tests, scoring and sounds are shared with the phone, Windows and web app (in ../www).
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.KnowYourself";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("KNOW_YOURSELF_WWW") || GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("KNOW_YOURSELF_SILENT");   // tests: no speech, no sound
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const FILES = ["sounds.js", "mind.js", "iq.js"];
const NS = (0, eval)(FILES.map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") +
  "\n;({ VERSION, APP_NAME, TESTS, SK, HELP_TEXT, findTest, scoreLikert, makeRng, newRecord, fixRecord, addResult, lastResult, IQ_INTRO, IQ_KINDS, IQ_REASONING, iqStart, iqAnswer, iqResult, iqReview })");
const NAME = NS.APP_NAME;

// ---- Settings and profiles ---------------------------------------------------------------
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "know-yourself-with-sona"]);
const PROFILES = GLib.build_filenamev([CONFIG_DIR, "profiles.json"]);
const DEFAULTS = { speech: true, speakMenus: null, readQuestions: null, rate: 165, sounds: true, effectsVolume: 80, digitPace: 10, large: false, contrast: false };
function loadStore() { try { const st = JSON.parse(readText(PROFILES)); st.users = st.users || {}; return st; } catch (e) { return { last: null, users: {} }; } }
function saveStore(st) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(PROFILES, JSON.stringify(st, null, 1)); GLib.chmod(PROFILES, 0o600); return true; } catch (e) { return false; } }
function hashPin(pin, salt) { return GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, salt + ":" + pin, -1); }
let readerCache = null;
function screenReaderRunning() {
  if (readerCache !== null) return readerCache;
  try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); readerCache = parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { readerCache = false; }
  return readerCache;
}
function fillSettings(s) {
  s = s || {};
  for (const k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k];
  for (const k of Object.keys(s)) if (!(k in DEFAULTS)) delete s[k];
  // With a screen reader, it reads buttons and statements itself; the app still speaks results.
  if (s.speakMenus === null) s.speakMenus = !screenReaderRunning();
  if (s.readQuestions === null) s.readQuestions = !screenReaderRunning();
  return s;
}

// ---- Speech and sound ---------------------------------------------------------------------
class Speaker {
  constructor() { this.pipe = null; this.proc = null; if (SILENT) return; try { this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE); this.pipe = this.proc.get_stdin_pipe(); } catch (e) { this.proc = null; } }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate) { this.send("SAY " + Math.round(rate || 165) + " " + (urgent ? 1 : 0) + " 0 " + String(text).replace(/\s+/g, " ")); }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}
class Audio {
  constructor(settings) {
    this.settings = settings; this.playing = new Set();
    this.dir = GLib.build_filenamev([GLib.get_user_cache_dir(), "know-yourself-with-sona", "sounds-" + NS.VERSION]);
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null && !SILENT;
    if (this.ok) { try { this.maker = Gio.Subprocess.new(["gjs", GLib.build_filenamev([HERE, "makesounds.js"]), this.dir, WWW], Gio.SubprocessFlags.NONE); } catch (e) { this.maker = null; } }
  }
  path(name) { return GLib.build_filenamev([this.dir, name + ".wav"]); }
  play(name, vol) {
    if (!this.ok || !this.settings.sounds || this.playing.size > 20 || !GLib.file_test(this.path(name), GLib.FileTest.EXISTS)) return;
    const pb = Gst.ElementFactory.make("playbin", null); if (!pb) return;
    pb.set_property("uri", GLib.filename_to_uri(this.path(name), null)); pb.set_property("volume", Math.max(0, Math.min(1.5, (vol === undefined ? 1 : vol) * this.settings.effectsVolume / 100)));
    const bus = pb.get_bus(); bus.add_signal_watch();
    bus.connect("message", (_b, msg) => { if (msg.type === Gst.MessageType.EOS || msg.type === Gst.MessageType.ERROR) { pb.set_state(Gst.State.NULL); bus.remove_signal_watch(); this.playing.delete(pb); } });
    this.playing.add(pb); pb.set_state(Gst.State.PLAYING);
  }
  stopAll() { for (const pb of this.playing) pb.set_state(Gst.State.NULL); this.playing.clear(); if (this.maker) this.maker.force_exit(); }
}

// ---- The window --------------------------------------------------------------------------------
const TABS = [["tests", "_Tests"], ["results", "My _Results"], ["account", "Sign _In"], ["settings", "Setti_ngs"], ["about", "_About"]];
const IQ_TEST = { id: "iq", title: "IQ Estimate", minutes: 25, about: "Reasoning, words, math and a number memory game. It changes with your answers, like modern IQ tests, and gives an honest estimate with a range." };
class Win {
  constructor(app) {
    this.store = loadStore(); this.user = null; this.signedIn = false; this.timers = [];
    this.settings = fillSettings({}); this.guest = NS.newRecord();
    this.speaker = new Speaker(); this.audio = new Audio(this.settings);
    this.rng = NS.makeRng((Date.now() ^ 0x5eed) >>> 0);
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 960, default_height: 740 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
    this.stack = new Gtk.Stack({ vexpand: true });
    this.status = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true });
    this.status.get_style_context().add_class("status");
    outer.pack_start(this.stack, true, true, 0); outer.pack_start(this.status, false, false, 0);
    this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev));
    this.win.connect("set-focus", (_w, widget) => this.onFocus(widget));
    this.win.connect("delete-event", () => { this.quit(); return false; });
    this.applyStyle();
    this.signInPage(true);
    this.win.show_all();
  }
  // ---- helpers
  say(text, urgent) { if (!text) return; this.lastText = text; this.status.set_text(text); if (this.settings.speech) this.speaker.say(text, urgent, this.settings.rate); }
  name(widget, name, desc) {
    const acc = widget.get_accessible();
    if (acc) { if (name) Atk.Object.prototype.set_name.call(acc, name); if (desc) Atk.Object.prototype.set_description.call(acc, desc); }
    if (desc) widget.set_tooltip_text(desc);
    return widget;
  }
  button(label, fn, desc, spoken) {
    const b = Gtk.Button.new_with_mnemonic(label);
    b.connect("clicked", () => { this.audio.play("click", 0.5); fn(); });
    this.name(b, spoken || label.replace(/_/g, ""), desc);
    const l = b.get_child(); if (l instanceof Gtk.Label) { l.set_line_wrap(true); l.set_xalign(0); }
    return b;
  }
  // A plain button whose label has no mnemonic (for text that may hold underscores).
  plain(label, fn, desc) { const b = new Gtk.Button({ label: label }); b.connect("clicked", () => { this.audio.play("click", 0.5); fn(); }); this.name(b, label, desc); const l = b.get_child(); if (l instanceof Gtk.Label) { l.set_line_wrap(true); l.set_xalign(0); } return b; }
  label(text, cls) { const l = new Gtk.Label({ label: text, wrap: true, xalign: 0, selectable: false }); if (cls) l.get_style_context().add_class(cls); return l; }
  reading(text, name) { const l = new Gtk.Label({ label: text, wrap: true, xalign: 0, selectable: true, can_focus: true }); l.get_style_context().add_class("reading"); if (name) this.name(l, name); return l; }
  entry(labelText, secret) {
    const box = new Gtk.Box({ spacing: 8 }), e = new Gtk.Entry({ visibility: !secret }), l = Gtk.Label.new_with_mnemonic(labelText);
    l.set_mnemonic_widget(e); this.name(e, labelText.replace(/_/g, "").replace(/:$/, ""));
    box.pack_start(l, false, false, 0); box.pack_start(e, true, true, 0); return [box, e];
  }
  navBar(current) {
    const bar = new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 5, min_children_per_line: 2 });
    TABS.forEach(([id, label], i) => {
      const b = this.button(label + (id === current ? " (open)" : ""), () => this.openTab(id), "Control+" + (i + 1), label.replace(/_/g, "") + " tab" + (id === current ? ", open" : ""));
      if (id === current) b.get_style_context().add_class("current");
      bar.add(b);
    });
    return bar;
  }
  clearTimers() { for (const t of this.timers) GLib.source_remove(t); this.timers = []; }
  later(ms, fn) { const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { this.timers = this.timers.filter(t => t !== id); fn(); return false; }); this.timers.push(id); }
  page(id, title, widgets, focus, back, tab) {
    this.clearTimers(); this.keyFn = null;
    const old = this.stack.get_child_by_name(id); if (old) this.stack.remove(old);
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 18 });
    if (tab !== null && this.signedIn) box.pack_start(this.navBar(tab || ""), false, false, 0);
    const h = this.label(title, "title"); box.pack_start(h, false, false, 0);
    for (const w of widgets) if (w) box.pack_start(w, false, false, 0);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }); scroll.add(box);
    this.stack.add_named(scroll, id); scroll.show_all(); this.stack.set_visible_child_name(id);
    this.pageId = id; this.backFn = back || null; this.win.set_title(title + " - " + NAME);
    if (focus) { this.quiet = true; focus.grab_focus(); this.quiet = false; }
  }
  onFocus(widget) {
    if (!widget || this.quiet || !this.settings.speech || !this.settings.speakMenus) return;
    const acc = widget.get_accessible(); let text = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (widget instanceof Gtk.CheckButton) text += widget.get_active() ? ", on" : ", off";
    if (widget instanceof Gtk.Scale) text += ", " + Math.round(widget.get_value());
    if (widget instanceof Gtk.Label && widget.get_selectable()) text = widget.get_text().slice(0, 300);
    const desc = acc ? Atk.Object.prototype.get_description.call(acc) : ""; if (desc && !(widget instanceof Gtk.Label)) text += ". " + desc;
    if (text) { this.audio.play("click", 0.3); this.speaker.say(text, true, this.settings.rate); }
  }
  applyStyle() {
    const size = this.settings.large ? 24 : 17;
    const colors = this.settings.contrast
      ? "window, scrolledwindow, viewport, box, label, flowbox, flowboxchild { background: #000; color: #fff; } button { background: #000; color: #ff0; border: 3px solid #ff0; } button:focus { background: #ff0; color: #000; } button label { background: transparent; color: inherit; } .current { border-width: 6px; }"
      : "window, viewport { background: #eef6f4; } button { background: #ffffff; border: 2px solid #1f6f63; border-radius: 12px; } button:focus { background: #cfeee8; outline: 4px solid #1c71d8; } .current { background: #bfe5dd; font-weight: bold; } .status { background: #dcefeb; } .reading { background: #ffffff; padding: 12px; }";
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } .big { font-size: ${size + 4}px; font-weight: bold; } .digit { font-size: ${size * 4}px; font-weight: bold; } button { padding: 8px; } ${colors}`);
  }
  persist() { if (this.user) saveStore(this.store); }
  rec() { const u = this.user ? this.store.users[this.user] : null; if (!u) { this.guest = NS.fixRecord(this.guest); return this.guest; } u.record = NS.fixRecord(u.record); return u.record; }
  openTab(id) {
    if (!this.signedIn) return;
    ({ tests: () => this.testsPage(), results: () => this.resultsPage(), account: () => this.accountPage(), settings: () => this.settingsPage(), about: () => this.helpPage(() => this.testsPage()) })[id]();
  }

  // ---- sign in
  signInPage(first) {
    this.signedIn = false; this.user = null;
    const names = Object.keys(this.store.users).sort((a, b) => (b === this.store.last) - (a === this.store.last) || a.localeCompare(b));
    const people = names.map(n => this.plain(n, () => this.signIn(n), (this.store.users[n].salt ? "Has a password. " : "") + NS.fixRecord(this.store.users[n].record).results.length + " results saved"));
    const fresh = this.button("_New profile", () => this.newProfilePage(), "Make a profile so your results are saved");
    this.page("signin", "Welcome to " + NAME, [this.label(names.length ? "Who is here today? Choose your name. Your results and settings are saved for you." : "Make a profile to save your results, or try the tests as a guest."),
      ...people, fresh, this.button("Use as a _guest", () => this.useProfile(null), "Nothing is saved"), this.button("_Help", () => this.helpPage(() => this.signInPage())), this.button("_Quit", () => this.quit())], people[0] || fresh, null, null);
    this.audio.play("hello");
    this.say((first ? "Welcome to " + NAME + "! " : "") + "Who is here today? Choose your name, make a new profile, or use the app as a guest. Press F1 for help.", false);
  }
  signIn(name) {
    const u = this.store.users[name]; if (!u.salt) { this.useProfile(name); return; }
    const [box, e] = this.entry("_Password:", true);
    const ok = this.button("_Sign in", () => { if (hashPin(e.get_text(), u.salt) === u.hash) this.useProfile(name); else { this.audio.play("wrong"); this.say("That password is not right. Try again.", true); e.set_text(""); e.grab_focus(); } });
    e.connect("activate", () => ok.clicked());
    this.page("password", "Password for " + name, [box, ok, this.button("_Back", () => this.signInPage())], e, () => this.signInPage(), null);
    this.say("Type the password for " + name + ", then press Enter.", true);
  }
  newProfilePage(keepGuest) {
    const [nb, name] = this.entry("_Name:", false), [pb, pin] = this.entry("_Password (you can leave it empty):", true), [pb2, pin2] = this.entry("_Type the password again:", true);
    const back = () => (this.signedIn ? this.accountPage() : this.signInPage());
    const make = this.button("_Make my profile", () => {
      const n = name.get_text().trim(); let err = "";
      if (!n) err = "Type your name first."; else if (n.length > 30) err = "Use a shorter name, 30 letters or fewer.";
      else if (Object.keys(this.store.users).some(k => k.toLowerCase() === n.toLowerCase())) err = "There is already a profile called " + n + ".";
      else if (pin.get_text() !== pin2.get_text()) err = "The two passwords are not the same.";
      if (err) { this.audio.play("wrong"); this.say(err, true); return; }
      const salt = pin.get_text() ? GLib.uuid_string_random() : "";
      this.store.users[n] = { salt: salt, hash: salt ? hashPin(pin.get_text(), salt) : "", settings: fillSettings({}), record: keepGuest && !this.user ? this.guest : NS.newRecord() };
      if (!saveStore(this.store)) this.say("Your profile could not be saved to disk.", true);
      this.useProfile(n, true);
    });
    name.connect("activate", () => pin.grab_focus());
    this.page("newprofile", "New profile", [nb, pb, pb2, make, this.button("_Back", back)], name, back, null);
    this.say("Make a new profile. Type your name. A password is only needed if you want one. Then press Make my profile.", true);
  }
  useProfile(name, fresh) {
    this.user = name; this.signedIn = true;
    if (name) { const u = this.store.users[name]; u.settings = fillSettings(u.settings); u.record = NS.fixRecord(u.record); this.settings = u.settings; this.store.last = name; saveStore(this.store); }
    else { this.settings = fillSettings({}); this.guest = NS.newRecord(); }
    this.audio.settings = this.settings; this.applyStyle();
    this.testsPage(name ? (fresh ? "Welcome, " + name + "!" : "Welcome back, " + name + "!") : "Hi, guest! Your results will not be saved. Choose Sign In to make a profile.");
  }

  // ---- tests
  allTests() { return NS.TESTS.concat([IQ_TEST]); }
  testsPage(greet) {
    const r = this.rec(), items = this.allTests().map((t, i) => { const last = NS.lastResult(r, t.id); return this.plain((i + 1) + ". " + t.title + ", about " + t.minutes + " minutes" + (last ? ". Last result: " + last.headline : ""), () => this.introPage(t), t.about); });
    this.page("tests", "Tests", [this.label("Choose a test. Answer honestly; there are no right or wrong answers in the personality tests."), ...items], items[0], null, "tests");
    this.say((greet ? greet + " " : "") + "Tests. Six tests: Big Five Personality, Four-Letter Type, Self-Esteem, Life Satisfaction, Career Interests, and an IQ estimate. Choose one.", true);
  }
  introPage(t) {
    if (t.id === "iq") { this.iqIntroPage(); return; }
    const r = this.rec(), kids = [this.label(t.about), this.reading(t.intro, "How it works")], start = this.button("_Start the test", () => this.startTest(t), t.items.length + " questions");
    let focus = start;
    if (t.sameAs && r.answers[t.sameAs]) { focus = this.button("See my _type now, from my Big Five answers", () => this.showResult(NS.scoreLikert(t, r.answers[t.sameAs]), t)); kids.push(focus); }
    kids.push(start, this.button("_Back to the tests", () => this.testsPage()));
    this.page("intro", t.title, kids, focus, () => this.testsPage(), "tests");
    this.say(t.title + ". " + t.about + " " + t.intro + (t.sameAs && r.answers[t.sameAs] ? " Your Big Five answers are saved, so your type is ready right away." : " Choose Start when you are ready."), true);
  }
  startTest(t) { this.z = { test: t, i: 0, answers: [] }; this.audio.play("page", 0.6); this.questionPage(true); }
  questionPage(first) {
    const z = this.z, t = z.test, q = (t.prefix || "") + t.items[z.i];
    const pick = k => { z.answers[z.i] = k; this.audio.play("answer", 0.6); if (z.i + 1 >= t.items.length) this.finishTest(); else { z.i++; this.questionPage(false); } };
    const choices = t.scale.map((c, k) => this.plain((k + 1) + ". " + c + (z.answers[z.i] === k ? " (your answer)" : ""), () => pick(k), "Key " + (k + 1)));
    const kids = [this.label("Statement " + (z.i + 1) + " of " + t.items.length + ".", "big"), this.reading(q, "Statement"), ...choices];
    if (z.i > 0) kids.push(this.button("_Back one question", () => { z.i--; this.questionPage(false); }, "Press B"));
    kids.push(this.button("_Leave the test", () => this.introPage(t), "Your answers are not kept"));
    this.page("question", t.title, kids, choices[z.answers[z.i] !== undefined ? z.answers[z.i] : 0], () => this.introPage(t), "tests");
    this.keyFn = k => { const n = parseInt(k, 10); if (n >= 1 && n <= t.scale.length) { pick(n - 1); return true; } if (k.toLowerCase() === "b" && z.i > 0) { z.i--; this.questionPage(false); return true; } return false; };
    const lead = first ? t.title + ". " + t.items.length + " statements. Press a number key, 1 to " + t.scale.length + ", or choose your answer. " : "";
    if (this.settings.readQuestions || first) this.say(lead + (z.i + 1) + ". " + q + (first ? " Choices: " + t.scale.map((c, k) => (k + 1) + ", " + c).join("; ") + "." : ""), true);
    else this.status.set_text((z.i + 1) + ". " + q);
  }
  finishTest() { const t = this.z.test, res = NS.scoreLikert(t, this.z.answers); NS.addResult(this.rec(), res, this.z.answers); this.persist(); this.showResult(res, t, true); }
  showResult(res, t, fresh) {
    if (!fresh) { NS.addResult(this.rec(), res, null); this.persist(); }
    const body = this.reading(res.text, "Your result");
    this.page("result", "Your result: " + res.title, [body, this.button("_Read aloud", () => this.say(res.text, true)), this.button("_Stop reading", () => this.speaker.stop()), this.button("Take it _again", () => this.introPage(t)), this.button("_Back to the tests", () => this.testsPage()), this.button("_My results", () => this.resultsPage())], body, () => this.testsPage(), "tests");
    this.audio.play("calm"); this.later(1500, () => this.audio.play("applause", 0.5));
    this.say(res.headline + (this.user ? " Saved." : "") + " The full result has focus. Read it with your screen reader, or press Read aloud.", true);
  }

  // ---- IQ estimate
  iqIntroPage() {
    const body = this.reading(NS.IQ_INTRO, "How the IQ test works");
    const start = this.button("_Start the IQ test", () => { this.iq = NS.iqStart(this.rng, this.rec().seen); this.audio.play("page", 0.6); this.iqStep(true); });
    this.page("iqintro", "IQ Estimate", [body, start, this.button("Try a _practice question", () => this.iqPractice()), this.button("_Back to the tests", () => this.testsPage())], body, () => this.testsPage(), "tests");
    this.say("IQ Estimate. " + NS.IQ_INTRO.split("\n\n")[0] + " The instructions have focus. Read them, then choose Start the IQ test.", true);
  }
  iqPractice() {
    const q = "Practice: 1, 3, 5, 7. What number comes next?", ch = ["8", "9", "10", "11"];
    const pick = c => { const right = c === "9"; this.audio.play(right ? "right" : "wrong"); this.say((right ? "Right! " : "Not quite. The answer is 9. ") + "Add 2 each time. In the real test you will hear whether you were right only at the end.", true); };
    const bs = ch.map((c, i) => this.plain((i + 1) + ". " + c, () => pick(c)));
    this.page("iqpractice", "Practice question", [this.reading(q, "Practice question"), ...bs, this.button("_Back", () => this.iqIntroPage())], bs[0], () => this.iqIntroPage(), "tests");
    this.keyFn = k => { const n = parseInt(k, 10); if (n >= 1 && n <= 4) { pick(ch[n - 1]); return true; } return false; };
    this.say(q + " Choices: 8, 9, 10, 11.", true);
  }
  iqStep(first) { const c = this.iq.cur; if (!c) this.iqDone(); else if (c.type === "digits") this.iqDigits(c, first); else this.iqQuestion(c); }
  iqDigits(c, first) {
    const dir = c.dir === "fwd" ? "in the same order" : "backward, last number first";
    const show = this.label("Listen", "digit"); show.set_xalign(0.5);
    let ready;
    const run = () => {
      this.speaker.stop(); ready.set_sensitive(false);
      const gap = Math.round(100 * this.settings.digitPace);
      c.digits.forEach((d, i) => this.later(400 + i * gap, () => {
        show.set_text(String(d)); this.audio.play("answer", 0.15);
        if (this.settings.speech) this.speaker.say(String(d), true, this.settings.rate); else this.status.set_text(String(d));
        this.later(gap - 200, () => show.set_text(""));
      }));
      this.later(400 + c.digits.length * gap + 500, () => this.iqType(c));
    };
    ready = this.button("I am _ready: say the numbers", run);
    this.page("digits", NS.IQ_KINDS[c.dir], [this.label(c.len + " numbers. Try " + (c.trial + 1) + " of 2. Then type them " + dir + ".", "big"), show, ready, this.button("_Leave the IQ test", () => this.iqIntroPage(), "Nothing is kept")], ready, () => this.iqIntroPage(), "tests");
    const firstOfPart = c.len === (c.dir === "fwd" ? 3 : 2) && c.trial === 0;
    this.say((first || firstOfPart ? (c.dir === "fwd" ? "Number memory. Listen to the numbers, then type them in the same order. " : "Now backward. Listen, then type the numbers backward, last number first. For example, if you hear 1, 2, 3, type 3, 2, 1. ") : "") + c.len + " numbers. Press the button when you are ready.", true);
  }
  iqType(c) {
    const [box, e] = this.entry("_Type the " + c.len + " numbers " + (c.dir === "fwd" ? "in the same order" : "backward") + ", then press Enter:", false);
    const go = () => { const res = NS.iqAnswer(this.iq, e.get_text()); this.audio.play(res.sectionDone && this.iq.cur ? "levelup" : "answer"); this.iqStep(false); };
    e.connect("activate", go);
    this.page("digittype", NS.IQ_KINDS[c.dir], [box, this.button("_Done", go), this.button("_Leave the IQ test", () => this.iqIntroPage(), "Nothing is kept")], e, () => this.iqIntroPage(), "tests");
    this.say("Type them " + (c.dir === "fwd" ? "in order" : "backward") + ", then press Enter.", true);
  }
  iqQuestion(c) {
    const pick = ch => { NS.iqAnswer(this.iq, ch); this.audio.play("answer", 0.6); this.iqStep(false); };
    const spoken = c.item.q + " Choices: " + c.choices.map((x, i) => (i + 1) + ", " + x).join("; ") + ".";
    const bs = c.choices.map((ch, i) => this.plain((i + 1) + ". " + ch, () => pick(ch), "Key " + (i + 1)));
    this.page("iqq", "IQ Estimate", [this.label("Question " + c.number + " of " + NS.IQ_REASONING + ". " + NS.IQ_KINDS[c.item.kind] + ".", "big"), this.reading(c.item.q, "Question"), ...bs,
      this.button("_Hear the question again", () => this.say(spoken, true)), this.button("_Leave the IQ test", () => this.iqIntroPage(), "Nothing is kept")], bs[0], () => this.iqIntroPage(), "tests");
    this.keyFn = k => { const n = parseInt(k, 10); if (n >= 1 && n <= 4) { pick(c.choices[n - 1]); return true; } return false; };
    this.say((c.number === 1 ? "Reasoning questions. 25 questions, 4 choices each. " : "") + "Question " + c.number + ". " + spoken, true);
  }
  iqDone() {
    const res = NS.iqResult(this.iq), review = NS.iqReview(this.iq);
    res.text = res.headline + "\n\n" + res.lines.join("\n\n");
    NS.addResult(this.rec(), res); this.persist();
    const body = this.reading(res.text, "Your IQ estimate");
    const showReview = () => { const rb = this.reading(review, "Review"); this.page("iqreview", "Review of your IQ test", [rb, this.button("_Read aloud", () => this.say(review, true)), this.button("_Back to my result", () => this.showSaved(res))], rb, () => this.showSaved(res), "tests"); this.say("Review. Every question, your answer, and the right answer with why.", true); };
    this.page("iqresult", "Your IQ estimate", [body, this.button("_Read aloud", () => this.say(res.text, true)), this.button("_Stop reading", () => this.speaker.stop()), this.button("Re_view every question and answer", showReview), this.button("_Back to the tests", () => this.testsPage())], body, () => this.testsPage(), "tests");
    this.audio.play("fanfare"); this.later(2300, () => this.audio.play("applause", 0.5));
    this.say(res.headline + (this.user ? " Saved." : "") + " The full result has focus. Read it with your screen reader, or press Read aloud.", true);
  }

  // ---- results, account, settings, help
  showSaved(r) {
    const body = this.reading(r.text, r.title);
    this.page("saved", r.title + ", " + r.date, [body, this.button("_Read aloud", () => this.say(r.text, true)), this.button("_Stop reading", () => this.speaker.stop()), this.button("_Back to my results", () => this.resultsPage())], body, () => this.resultsPage(), "results");
    this.say(r.title + ", " + r.date + ". " + r.headline, true);
  }
  resultsPage() {
    const r = this.rec(), items = r.results.map(x => this.plain(x.date + ", " + x.title + ": " + x.headline, () => this.showSaved(x)));
    const kids = [this.label(r.results.length ? r.results.length + " results, newest first. Choose one to read it all." : "No results yet. Take a test, and your results are kept here." + (this.user ? "" : " You are a guest, so results are kept only until you close the app."))].concat(items);
    if (r.results.length) kids.push(this.button("_Clear all my results", () => this.clearPage()));
    this.page("results", "My Results", kids, items[0] || null, () => this.testsPage(), "results");
    this.say("My Results. " + (r.results.length ? r.results.length + " results." : "No results yet."), true);
  }
  clearPage() {
    const no = this.button("_No, keep them", () => this.resultsPage());
    this.page("clear", "Clear all results?", [this.label("This removes every saved result for " + (this.user || "the guest") + ". It cannot be undone."), no, this.button("_Yes, clear them all", () => { this.rec().results = []; this.persist(); this.resultsPage(); this.say("All results cleared.", true); })], no, () => this.resultsPage(), "results");
    this.say("Clear all results? This cannot be undone. Choose No or Yes.", true);
  }
  accountPage() {
    const items = [], n = this.rec().results.length;
    let text;
    if (this.user) {
      text = "You are signed in as " + this.user + ". Your results save by themselves. " + n + " results saved.";
      items.push(this.label(text), this.button("_Save now", () => { const okSaved = saveStore(this.store); this.audio.play(okSaved ? "star" : "wrong"); this.say(okSaved ? "Saved! Your results are safe." : "Could not save. Is the disk full?", true); }),
        this.button("_Change my password", () => this.passwordPage()), this.button("S_witch profile", () => this.signInPage()), this.button("Make a _new profile", () => this.newProfilePage()));
    } else {
      text = "You are a guest, so your results are not saved yet. Make a profile to keep them.";
      items.push(this.label(text), this.button("_Make a profile and keep my results", () => this.newProfilePage(true)), this.button("Sign _in as someone else", () => this.signInPage()));
    }
    items.push(this.label("Your results are kept on this computer, in your own folder: " + PROFILES + ". Nothing is sent anywhere."));
    this.page("account", "Sign In", items, items[1], () => this.testsPage(), "account");
    this.say("Sign In. " + text, true);
  }
  passwordPage() {
    const u = this.store.users[this.user];
    const [ob, old] = this.entry("_Old password:", true), [pb, pin] = this.entry("_New password (empty for none):", true), [pb2, pin2] = this.entry("_Type the new password again:", true);
    const ok = this.button("_Change password", () => {
      if (u.salt && hashPin(old.get_text(), u.salt) !== u.hash) { this.audio.play("wrong"); this.say("The old password is not right.", true); return; }
      if (pin.get_text() !== pin2.get_text()) { this.audio.play("wrong"); this.say("The two new passwords are not the same.", true); return; }
      u.salt = pin.get_text() ? GLib.uuid_string_random() : ""; u.hash = u.salt ? hashPin(pin.get_text(), u.salt) : "";
      saveStore(this.store); this.accountPage(); this.say(u.salt ? "Your new password is saved." : "Your password is removed.", true);
    });
    this.page("password2", "Change my password", (u.salt ? [ob] : []).concat([pb, pb2, ok, this.button("_Back", () => this.accountPage())]), u.salt ? old : pin, () => this.accountPage(), "account");
    this.say("Change your password. " + (u.salt ? "Type your old password first." : "Type a new password, twice."), true);
  }
  settingsPage() {
    const st = this.settings;
    const check = (label, key, after) => { const c = Gtk.CheckButton.new_with_mnemonic(label); c.set_active(!!st[key]); this.name(c, label.replace(/_/g, "")); c.connect("toggled", () => { st[key] = c.get_active(); this.persist(); if (after) after(); this.audio.play("click"); }); return c; };
    const scale = (label, key, lo, hi, step) => { const box = new Gtk.Box({ spacing: 8 }), sc = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, lo, hi, step); sc.set_value(st[key]); sc.set_hexpand(true);
      const l = Gtk.Label.new_with_mnemonic(label); l.set_mnemonic_widget(sc); this.name(sc, label.replace(/_/g, "").replace(/:$/, ""));
      sc.connect("value-changed", () => { st[key] = Math.round(sc.get_value()); this.persist(); }); box.pack_start(l, false, false, 0); box.pack_start(sc, true, true, 0); return box; };
    const first = check("_Voice (questions, instructions and results)", "speech");
    this.page("settings", "Settings", [first, check("Read _buttons aloud as I move", "speakMenus"), check("Read each _statement aloud", "readQuestions"), scale("Voice _speed:", "rate", 90, 300, 5),
      scale("Tenths of a second between numbers in the _memory game:", "digitPace", 8, 20, 1),
      check("Sound _effects", "sounds"), scale("Effects _volume:", "effectsVolume", 0, 100, 5),
      check("_Large text", "large", () => this.applyStyle()), check("_High contrast", "contrast", () => this.applyStyle()),
      this.label(this.user ? "Settings are saved for " + this.user + "." : "You are a guest: settings are not saved."), this.button("_Help", () => this.helpPage(() => this.settingsPage()))], first, () => this.testsPage(), "settings");
    this.say("Settings. Voice, reading, sounds, text size and contrast.", true);
  }
  helpPage(back) {
    const l = this.reading(NS.HELP_TEXT, "Help"), b = this.button("_Back", back);
    this.page("help", "About and Help", [l, b], l, back, this.signedIn ? "about" : null);
    this.say("About and Help. The help text has focus. Press Escape to go back.", true);
  }

  // ---- keys
  onKey(ev) {
    const name = Gdk.keyval_name(ev.get_keyval()[1]) || "", st = this.settings, mods = ev.get_state()[1], ctrl = mods & Gdk.ModifierType.CONTROL_MASK;
    if (name === "F1") { if (this.pageId !== "help") this.helpPage(this.signedIn ? () => this.testsPage() : () => this.signInPage()); return true; }
    if (name === "F2") { st.speech = !st.speech; this.persist(); if (!st.speech) this.speaker.stop(); this.speaker.say(st.speech ? "Voice on." : "Voice off.", true, st.rate); return true; }
    if (name === "F3") { st.sounds = !st.sounds; this.persist(); this.say(st.sounds ? "Sound effects on." : "Sound effects off.", true); return true; }
    if (name === "F5") { if (this.lastText) this.say(this.lastText, true); return true; }
    if (ctrl && /^[1-5]$/.test(name) && this.signedIn) { this.openTab(TABS[parseInt(name, 10) - 1][0]); return true; }
    if (name === "Escape") { this.speaker.stop(); if (this.backFn) this.backFn(); return true; }
    const focus = this.win.get_focus(), typing = focus instanceof Gtk.Entry || focus instanceof Gtk.TextView;
    if (this.keyFn && !typing && !(mods & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.MOD1_MASK))) {
      const key = name.replace(/^KP_/, "");
      if (this.keyFn(key)) return true;
    }
    return false;
  }
  quit() { this.clearTimers(); this.audio.stopAll(); this.speaker.close(); this.persist(); this.win.destroy(); }
}

// A check for tests: take every test on a hidden screen, then quit.
function selfTest(w) {
  const check = (c, m) => { if (!c) throw new Error("self test: " + m); };
  w.useProfile(null);
  for (const t of TABS) w.openTab(t[0]);
  for (const t of NS.TESTS) {
    w.introPage(t); w.startTest(t);
    for (let i = 0; i < t.items.length; i++) check(w.keyFn(String(1 + (i % t.scale.length))), "number key answers");
    check(w.pageId === "result", t.id + " result shown");
  }
  check(w.rec().results.length === 5, "five results kept");
  w.introPage(NS.findTest("type")); w.iqIntroPage(); w.iqPractice(); check(w.keyFn("2"), "practice key");
  w.iq = NS.iqStart(w.rng, []); w.iqStep(true);
  let guard = 0;
  while (w.iq.cur && guard++ < 80) {
    const c = w.iq.cur;
    if (c.type === "digits") { w.iqType(c); w.win.get_focus().set_text(c.len < 6 ? (c.dir === "bwd" ? c.digits.slice().reverse() : c.digits).join(" ") : "1"); w.win.get_focus().activate(); }
    else check(w.keyFn(String(1 + c.choices.indexOf(c.item.answer))), "IQ key answers");
  }
  check(w.pageId === "iqresult" && NS.lastResult(w.rec(), "iq").iq >= 110, "IQ result shown on page " + w.pageId + ", " + NS.lastResult(w.rec(), "iq").headline);
  w.resultsPage(); w.showSaved(w.rec().results[0]); w.clearPage(); w.accountPage(); w.settingsPage(); w.helpPage(() => {}); w.signInPage(); w.newProfilePage();
  print("SELFTEST OK " + NS.TESTS.length + " personality tests and the IQ estimate, " + NS.lastResult(w.rec(), "iq").headline);
  w.quit();
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; }
  main = new Win(app);
  if (GLib.getenv("KNOW_YOURSELF_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => { try { selfTest(main); } catch (e) { print("SELFTEST FAILED " + e.message + "\n" + e.stack); main.quit(); } return false; });
});
app.run([System.programInvocationName].concat(ARGV));
