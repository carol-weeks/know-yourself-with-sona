// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests the phone, Windows and web app on a hidden display: electron tests/web_smoke.js
// (KY_URL: test the page from a web address). Speech is a list; sound is muted.
const { app, BrowserWindow } = require("electron");
const fs = require("fs"), os = require("os"), path = require("path");
app.commandLine.appendSwitch("mute-audio");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "kys-")));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 420, height: 860, show: false });
  const errors = [];
  win.webContents.on("console-message", (e, level, message) => { const m = e.message || message, l = e.level !== undefined ? e.level : level; if (l === "error" || l === 3 || l === "warning" || l === 2) errors.push(m); });
  let out;
  try {
    if (process.env.KY_URL) await win.loadURL(process.env.KY_URL); else await win.loadFile(path.join(__dirname, "..", "www", "index.html"));
    out = await win.webContents.executeJavaScript(`(async () => {
      const tick = ms => new Promise(r => setTimeout(r, ms));
      const btns = () => [...document.querySelectorAll("#main button")];
      const go = t => { const b = btns().find(b => b.textContent === t) || btns().find(b => b.textContent.startsWith(t)); if (!b) throw new Error("no button " + t + " on " + document.title + ": " + btns().map(b => b.textContent).join(" | ")); b.click(); };
      const key = k => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      const ok = (c, m) => { if (!c) throw new Error(m); };
      const said = []; window.speechSynthesis.speak = u => said.push(u.text); window.speechSynthesis.cancel = () => {};
      const saved = () => JSON.parse(localStorage.getItem("knowyourselfsona"));
      go("New profile"); const ins = document.querySelectorAll("#main input"); ins[0].value = "Sam"; ins[1].value = ins[2].value = "pw1"; go("Make my profile"); await tick(300);
      ok(document.title.startsWith("Tests"), "signed in: " + document.title);
      go("Sign In"); go("Switch profile"); go("Sam"); document.querySelector("#main input").value = "nope"; go("Sign in"); await tick(200); ok(document.title.startsWith("Password"), "wrong password refused");
      document.querySelector("#main input").value = "pw1"; go("Sign in"); await tick(200);
      // Big Five with number keys, one Back.
      go("1. Big Five"); go("Start the test"); key("5"); key("b"); ok(Z.i === 0 && document.body.textContent.includes("(your answer)"), "back one question keeps the answer");
      for (let i = 0; i < 50; i++) key(String(1 + (i % 5)));
      ok(document.title.startsWith("Your result"), "big five result: " + document.title);
      ok(saved().users.Sam.record.results[0].testId === "big5" && saved().users.Sam.record.answers.big5.length === 50, "big five saved");
      go("Back to the tests"); go("2. Four-Letter"); go("See my type now"); ok(/Your type is [EI] [NS] [FT] [JP]/.test(document.querySelector(".reading").textContent), "type from saved answers");
      go("Back to the tests"); go("3. Self-Esteem"); go("Start the test"); for (let i = 0; i < 10; i++) key("3");
      ok(/out of 30/.test(document.querySelector(".reading").textContent), "self-esteem result");
      // IQ: memory part by typing, then the questions by keys.
      go("Back to the tests"); go("6. IQ Estimate"); go("Try a practice question"); key("2"); await tick(50); ok(said[said.length - 1].startsWith("Right"), "practice question");
      go("Back"); go("Start the IQ test");
      let guard = 0;
      while (IQ.cur && guard++ < 80) {
        const c = IQ.cur;
        if (c.type === "digits") { go("I am ready"); await tick(400 + c.len * 1000 + 700); ok(document.title.startsWith("Number memory"), "typing page"); const inp = document.querySelector("#dg"); inp.value = c.len < 7 ? (c.dir === "bwd" ? c.digits.slice().reverse() : c.digits).join("") : "0"; inp.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }
        else key(String(1 + c.choices.indexOf(c.item.answer)));
      }
      ok(document.title.startsWith("Your IQ estimate"), "IQ result: " + document.title);
      const iqRes = saved().users.Sam.record.results[0];
      ok(iqRes.testId === "iq" && iqRes.iq >= 115 && iqRes.low < iqRes.iq && iqRes.high > iqRes.iq, "IQ saved with range: " + iqRes.headline);
      go("Review every question"); ok(document.querySelector(".reading").textContent.split("\\n\\n").length >= 30, "review lists the questions");
      go("Back to my result"); go("Back to my results"); ok(btns().filter(b => /^\\d{4}-/.test(b.textContent)).length === 4, "four results listed");
      go("Settings"); const c = document.querySelector("#s_contrast"); c.checked = true; c.dispatchEvent(new Event("change")); ok(document.body.classList.contains("contrast"), "contrast on");
      key("Escape"); ok(document.title.startsWith("Tests"), "escape goes back");
      key("F1"); ok(document.title.startsWith("About"), "help");
      return "OK: profile, password, Big Five, type, self-esteem, IQ (" + iqRes.headline + "), review, results, settings; " + said.length + " messages spoken";
    })()`);
  } catch (e) { out = "FAIL " + e.message; }
  console.log(out);
  if (errors.length) console.log("Console problems:\n" + errors.join("\n"));
  app.exit(out.startsWith("OK") && !errors.length ? 0 : 1);
});
