// SPDX-License-Identifier: AGPL-3.0-or-later
// Know Yourself With Sona: the personality tests and how they are scored.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Shared by the Linux app (linux/main.js) and the phone, Windows and web app (app.js).
//
// Where the questions come from:
//  - Big Five: the 50 IPIP Big-Five Factor Markers by Lewis R. Goldberg (1992),
//    from the International Personality Item Pool (ipip.ori.org). Public domain.
//  - Self-Esteem: the Rosenberg Self-Esteem Scale (Morris Rosenberg, 1965). Free to use.
//  - Life Satisfaction: the Satisfaction With Life Scale (Diener, Emmons, Larsen and
//    Griffin, 1985). Free to use, as its authors say.
//  - Career Interests: written for this app, on Holland's six RIASEC interest types.
//  - Four-Letter Type: worked out from the Big Five answers, using the links between
//    the two systems that McCrae and Costa found in 1989. It is not the official MBTI.
"use strict";
var VERSION = "1.0.0";
var APP_NAME = "Know Yourself With Sona";

function makeRng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function shuffle(list, rng) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
// The normal curve: the share of people below z.
function normCdf(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function pctText(p) { var n = Math.max(1, Math.min(99, Math.round(p * 100))); return ordinal(n) + " percentile, which means you scored higher than about " + n + " out of 100 people"; }
function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

// ---- Big Five ---------------------------------------------------------------------------------
var ACCURATE = ["Very inaccurate", "Moderately inaccurate", "Neither accurate nor inaccurate", "Moderately accurate", "Very accurate"];
var BIG5_ITEMS = [
  ["Am the life of the party.", "E", 1], ["Feel little concern for others.", "A", -1], ["Am always prepared.", "C", 1], ["Get stressed out easily.", "N", 1], ["Have a rich vocabulary.", "O", 1],
  ["Don't talk a lot.", "E", -1], ["Am interested in people.", "A", 1], ["Leave my belongings around.", "C", -1], ["Am relaxed most of the time.", "N", -1], ["Have difficulty understanding abstract ideas.", "O", -1],
  ["Feel comfortable around people.", "E", 1], ["Insult people.", "A", -1], ["Pay attention to details.", "C", 1], ["Worry about things.", "N", 1], ["Have a vivid imagination.", "O", 1],
  ["Keep in the background.", "E", -1], ["Sympathize with others' feelings.", "A", 1], ["Make a mess of things.", "C", -1], ["Seldom feel blue.", "N", -1], ["Am not interested in abstract ideas.", "O", -1],
  ["Start conversations.", "E", 1], ["Am not interested in other people's problems.", "A", -1], ["Get chores done right away.", "C", 1], ["Am easily disturbed.", "N", 1], ["Have excellent ideas.", "O", 1],
  ["Have little to say.", "E", -1], ["Have a soft heart.", "A", 1], ["Often forget to put things back in their proper place.", "C", -1], ["Get upset easily.", "N", 1], ["Do not have a good imagination.", "O", -1],
  ["Talk to a lot of different people at parties.", "E", 1], ["Am not really interested in others.", "A", -1], ["Like order.", "C", 1], ["Change my mood a lot.", "N", 1], ["Am quick to understand things.", "O", 1],
  ["Don't like to draw attention to myself.", "E", -1], ["Take time out for others.", "A", 1], ["Shirk my duties.", "C", -1], ["Have frequent mood swings.", "N", 1], ["Use difficult words.", "O", 1],
  ["Don't mind being the center of attention.", "E", 1], ["Feel others' emotions.", "A", 1], ["Follow a schedule.", "C", 1], ["Get irritated easily.", "N", 1], ["Spend time reflecting on things.", "O", 1],
  ["Am quiet around strangers.", "E", -1], ["Make people feel at ease.", "A", 1], ["Am exacting in my work.", "C", 1], ["Often feel blue.", "N", 1], ["Am full of ideas.", "O", 1]
];
// Rough averages and spreads (10 to 50 points) from large online samples of adults
// who took these same 50 questions. Good enough to say low, average or high.
var BIG5_NORMS = { E: [30, 9], A: [38, 7], C: [34, 7], N: [30, 8.5], O: [38, 6.5] };
var BIG5_TRAITS = {
  O: { name: "Openness to experience", high: "You are curious and imaginative. You enjoy new ideas, art, deep talks and trying things in new ways.", mid: "You like some new things and some familiar things. You can enjoy ideas and imagination, and you also value what is practical and proven.", low: "You are practical and down to earth. You like what is familiar and proven, and you prefer plain facts to abstract ideas." },
  C: { name: "Conscientiousness", high: "You are organized, careful and dependable. You plan ahead, keep your promises and finish what you start.", mid: "You are fairly organized when it matters, and you can also be relaxed and flexible about plans.", low: "You are easygoing and spontaneous. You like to keep your options open, and schedules and tidiness are not your first concern." },
  E: { name: "Extraversion", high: "You are outgoing and full of energy around people. Talking and being with others lifts you up.", mid: "You are in the middle, sometimes called an ambivert. You enjoy people, and you also need quiet time.", low: "You are quieter and more reserved. You get your energy from time alone or with a few close people, and you think before you speak." },
  A: { name: "Agreeableness", high: "You are warm, kind and caring. You trust people, like to help, and try to keep the peace.", mid: "You are kind and cooperative, and you can also stand your ground when you need to.", low: "You are direct and tough-minded. You say what you think, question others, and do not mind a debate." },
  N: { name: "Emotional sensitivity (Neuroticism)", high: "You feel things strongly, and stress, worry and sadness can hit you hard. Many caring, thoughtful people score here. Rest, support and calming habits can help a lot.", mid: "Your moods are fairly steady. Stress affects you sometimes, like most people, and you usually bounce back.", low: "You are calm and steady. Stress rarely shakes you, and you stay level-headed when things go wrong." }
};
var BIG5_ORDER = ["O", "C", "E", "A", "N"];
function band(p) { return p >= 0.7 ? "high" : p <= 0.3 ? "low" : "mid"; }
function bandWord(p) { return p >= 0.7 ? "High" : p <= 0.3 ? "Low" : "Average"; }
function big5Raw(answers) {
  var raw = { E: 0, A: 0, C: 0, N: 0, O: 0 };
  BIG5_ITEMS.forEach(function (it, i) { var a = answers[i]; if (a === undefined || a === null) a = 2; raw[it[1]] += it[2] > 0 ? a + 1 : 5 - a; });
  return raw;
}
function scoreBig5(answers) {
  var raw = big5Raw(answers), lines = [], scores = {};
  BIG5_ORDER.forEach(function (t) {
    var z = (raw[t] - BIG5_NORMS[t][0]) / BIG5_NORMS[t][1], p = normCdf(z), tr = BIG5_TRAITS[t];
    scores[t] = { raw: raw[t], z: z, pct: Math.round(p * 100) };
    lines.push(tr.name + ": " + bandWord(p) + ". " + raw[t] + " out of 50 points, about the " + pctText(p) + ". " + tr[band(p)]);
  });
  var top = BIG5_ORDER.slice().sort(function (a, b) { return Math.abs(scores[b].z) - Math.abs(scores[a].z); })[0];
  var headline = "Your strongest stand-out trait is " + BIG5_TRAITS[top].name.toLowerCase() + ": " + bandWord(normCdf(scores[top].z)).toLowerCase() + ".";
  var t4 = typeFromBig5(scores);
  lines.push("Your four-letter type from these same answers is " + t4.code + ", " + t4.nick + ". Open the Four-Letter Type test to read about it.");
  return { headline: headline, lines: lines, scores: scores };
}

// ---- Four-Letter Type (from the Big Five) ----------------------------------------------------
var TYPE_NAMES = {
  ISTJ: "The Steady Keeper", ISFJ: "The Quiet Helper", INFJ: "The Gentle Visionary", INTJ: "The Planner",
  ISTP: "The Fixer", ISFP: "The Free Artist", INFP: "The Dreamer", INTP: "The Puzzle Solver",
  ESTP: "The Doer", ESFP: "The Bright Spark", ENFP: "The Idea Sparker", ENTP: "The Inventor",
  ESTJ: "The Organizer", ESFJ: "The Host", ENFJ: "The Encourager", ENTJ: "The Leader"
};
var TYPE_LETTERS = [
  ["E", "I", "E", "Extraverted: you get energy from people and action", "Introverted: you get energy from quiet time and your inner world"],
  ["N", "S", "O", "Intuitive: you notice patterns, ideas and what could be", "Sensing: you notice facts, details and what is real right now"],
  ["F", "T", "A", "Feeling: you decide with your heart, thinking of people and harmony", "Thinking: you decide with your head, thinking of logic and fairness"],
  ["J", "P", "C", "Judging: you like plans, order and things settled", "Perceiving: you like to stay flexible, open and spontaneous"]
];
function typeFromBig5(scores) {
  var code = "", parts = [];
  TYPE_LETTERS.forEach(function (L) {
    var z = scores[L[2]].z, first = z >= 0, letter = first ? L[0] : L[1], strength = Math.abs(z) >= 1 ? "clear" : Math.abs(z) >= 0.35 ? "moderate" : "slight";
    code += letter; parts.push(letter + ", " + strength + ". " + (first ? L[3] : L[4]) + ".");
  });
  var order = ["E", "S", "T", "J"];
  var c2 = code.replace("N", "N"), key = (code[0]) + (code[1]) + (code[2]) + (code[3]);
  void order; void c2;
  return { code: key, nick: TYPE_NAMES[key], parts: parts };
}
function scoreType(answers) {
  var b = scoreBig5(answers), t = typeFromBig5(b.scores);
  var lines = t.parts.concat(["Letters marked slight are close to the middle, so the other letter may fit you almost as well. Your type is a quick summary; your Big Five scores tell more.",
    "This four-letter type is worked out from the Big Five, the personality model scientists trust most. It is like the 16 types you may know, but it is not the official Myers-Briggs test."]);
  return { headline: "Your type is " + t.code.split("").join(" ") + ", " + t.nick + ".", lines: lines, code: t.code };
}

// ---- Self-Esteem (Rosenberg) ---------------------------------------------------------------------
var AGREE4 = ["Strongly disagree", "Disagree", "Agree", "Strongly agree"];
var RSE_ITEMS = [
  ["On the whole, I am satisfied with myself.", 1], ["At times I think I am no good at all.", -1], ["I feel that I have a number of good qualities.", 1],
  ["I am able to do things as well as most other people.", 1], ["I feel I do not have much to be proud of.", -1], ["I certainly feel useless at times.", -1],
  ["I feel that I'm a person of worth, at least on an equal plane with others.", 1], ["I wish I could have more respect for myself.", -1],
  ["All in all, I am inclined to feel that I am a failure.", -1], ["I take a positive attitude toward myself.", 1]
];
function scoreRSE(answers) {
  var total = 0; RSE_ITEMS.forEach(function (it, i) { var a = answers[i]; if (a === undefined) a = 1.5; total += it[1] > 0 ? a : 3 - a; });
  total = Math.round(total);
  var level = total >= 26 ? "high" : total >= 15 ? "healthy, in the normal range" : "low";
  var lines = ["Your score is " + total + " out of 30. Most people score between 15 and 25.",
    total >= 26 ? "You think well of yourself and feel you have real worth. That is a strong base for handling hard times." :
      total >= 15 ? "You see both your good points and the things you want to grow in, like most people. Your self-esteem is in the healthy range." :
        "Right now you are being hard on yourself. Lots of people feel this way at times, and it can change. Talking with someone you trust, a counselor, or a pastor can really help. You have worth, just as you are.",
    "Self-esteem goes up and down with life. Taking this again in a few months can show how you are growing."];
  return { headline: "Your self-esteem is " + level + ": " + total + " out of 30.", lines: lines, total: total };
}

// ---- Life Satisfaction (Diener) -----------------------------------------------------------------------
var AGREE7 = ["Strongly disagree", "Disagree", "Slightly disagree", "Neither agree nor disagree", "Slightly agree", "Agree", "Strongly agree"];
var SWLS_ITEMS = ["In most ways my life is close to my ideal.", "The conditions of my life are excellent.", "I am satisfied with my life.", "So far I have gotten the important things I want in life.", "If I could live my life over, I would change almost nothing."];
var SWLS_BANDS = [[31, "extremely satisfied", "You love your life and feel things are going very well. Enjoy it, and keep doing what works."],
  [26, "satisfied", "You like your life and feel things are going well. Life is not perfect, but it is good."],
  [21, "slightly satisfied", "This is about average for adults. Most parts of your life are going fine, and there are some you would like to improve."],
  [20, "neutral", "You feel about equally satisfied and dissatisfied. Small changes in one area can make a real difference."],
  [15, "slightly dissatisfied", "Some important parts of your life are not where you want them. Think about which area matters most, and take one small step there."],
  [10, "dissatisfied", "You are unhappy with much of your life right now. Hard seasons do pass. Reaching out to people who care about you, or a counselor, can help."],
  [5, "extremely dissatisfied", "Life feels very hard right now. Please talk with someone you trust, a doctor or a counselor soon. You do not have to carry this alone. In the United States you can call or text 988 any time."]];
function scoreSWLS(answers) {
  var total = 0; SWLS_ITEMS.forEach(function (_t, i) { var a = answers[i]; total += (a === undefined ? 3 : a) + 1; });
  var b = SWLS_BANDS.filter(function (x) { return total >= x[0]; })[0] || SWLS_BANDS[6];
  return { headline: "You are " + b[1] + " with your life: " + total + " out of 35.", lines: ["Your score is " + total + " out of 35. Scores from 21 to 25 are about average.", b[2], "This is about how you feel about your life as a whole. It can change as your life changes."], total: total };
}

// ---- Career Interests (RIASEC) ------------------------------------------------------------------------------
var LIKE5 = ["Strongly dislike", "Dislike", "Not sure", "Like", "Strongly like"];
var RIASEC = {
  R: { name: "Realistic, the Doer", about: "You like hands-on work with tools, machines, plants, animals or the outdoors, where you can see what you made.", jobs: "piano tuner, carpenter, chef, mechanic, farmer, electrician, massage therapist, sound engineer" },
  I: { name: "Investigative, the Thinker", about: "You like to figure things out: science, math, research and solving hard problems.", jobs: "scientist, computer programmer, doctor, pharmacist, researcher, accessibility tester, engineer" },
  A: { name: "Artistic, the Creator", about: "You like to create and express yourself through music, writing, art, acting or design.", jobs: "musician, writer, voice actor, composer, podcaster, artist, audio describer, designer" },
  S: { name: "Social, the Helper", about: "You like to help, teach, care for and encourage people.", jobs: "teacher, counselor, nurse, social worker, pastor, braille teacher, orientation and mobility instructor" },
  E: { name: "Enterprising, the Persuader", about: "You like to lead, sell, start things and convince people.", jobs: "business owner, salesperson, manager, lawyer, advocate, real estate agent, politician" },
  C: { name: "Conventional, the Organizer", about: "You like order: working with numbers, records, plans and clear steps.", jobs: "accountant, bookkeeper, office manager, transcriptionist, data entry specialist, bank teller, paralegal" }
};
var RIASEC_ITEMS = [
  ["Build or repair furniture.", "R"], ["Do lab experiments.", "I"], ["Write stories, poems or songs.", "A"], ["Teach someone a new skill.", "S"], ["Start your own business.", "E"], ["Keep careful records of money or supplies.", "C"],
  ["Fix a car engine or a bicycle.", "R"], ["Study how the human body works.", "I"], ["Play a musical instrument or sing.", "A"], ["Help people with their personal problems.", "S"], ["Sell things to people.", "E"], ["Put information into a computer or a spreadsheet.", "C"],
  ["Grow a garden or care for animals.", "R"], ["Solve math puzzles.", "I"], ["Act in a play or do voices.", "A"], ["Care for sick or older people.", "S"], ["Lead a team toward a goal.", "E"], ["Follow clear rules and steps to get a job done.", "C"],
  ["Work with tools and machines.", "R"], ["Find out how computers or electronics work.", "I"], ["Design or decorate a room.", "A"], ["Volunteer to help your community.", "S"], ["Give a speech to persuade people.", "E"], ["Organize files, a schedule or a library.", "C"],
  ["Cook a meal from scratch.", "R"], ["Read about science discoveries.", "I"], ["Make up new recipes, crafts or art.", "A"], ["Comfort a friend who is upset.", "S"], ["Make a deal or bargain for a good price.", "E"], ["Check work carefully for mistakes.", "C"],
  ["Work outdoors.", "R"], ["Research a question until you find the answer.", "I"], ["Write a blog or record a podcast.", "A"], ["Coach or tutor someone.", "S"], ["Run for a leadership role or office.", "E"], ["Do bookkeeping or budgets.", "C"],
  ["Build things with wood, metal or clay.", "R"], ["Do science or computer projects.", "I"], ["Compose music or make up dances.", "A"], ["Work as part of a team helping others.", "S"], ["Manage a store or an event.", "E"], ["Fill out forms and keep things in order.", "C"]
];
function scoreRIASEC(answers) {
  var raw = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 };
  RIASEC_ITEMS.forEach(function (it, i) { var a = answers[i]; raw[it[1]] += (a === undefined ? 2 : a) + 1; });
  var order = Object.keys(raw).sort(function (a, b) { return raw[b] - raw[a] || "RIASEC".indexOf(a) - "RIASEC".indexOf(b); });
  var code = order.slice(0, 3).join("");
  var lines = ["Your interest code is " + code.split("").join(" ") + ". The first letter is your strongest interest."];
  order.forEach(function (t, i) { var r = RIASEC[t]; lines.push((i + 1) + ". " + r.name + ": " + raw[t] + " out of 35. " + (i < 3 ? r.about + " Jobs to explore: " + r.jobs + "." : "")); });
  lines.push("Interests are not the same as skills. Use this as a list of ideas to explore, talk over with people who do those jobs, and try out.");
  return { headline: "Your top interest is " + RIASEC[order[0]].name + ". Your code is " + code + ".", lines: lines, code: code };
}

// ---- The list of personality tests --------------------------------------------------------------------
var TESTS = [
  { id: "big5", title: "Big Five Personality", minutes: 8, scale: ACCURATE, items: BIG5_ITEMS.map(function (x) { return x[0]; }), score: scoreBig5,
    intro: "50 short statements. For each one, say how well it describes you as you generally are now, not as you wish to be. Answer honestly; there are no right or wrong answers.",
    about: "The personality model scientists use most: openness, conscientiousness, extraversion, agreeableness and emotional sensitivity. These are the 50 public domain IPIP questions by Lewis Goldberg.", prefix: "I " },
  { id: "type", title: "Four-Letter Type (16 types)", minutes: 8, scale: ACCURATE, items: BIG5_ITEMS.map(function (x) { return x[0]; }), score: scoreType, sameAs: "big5",
    intro: "This uses the same 50 statements as the Big Five test. For each one, say how well it describes you as you generally are now.",
    about: "Find your four letters, like I N F J, from the Big Five. If you already took the Big Five, your type is ready right away.", prefix: "I " },
  { id: "esteem", title: "Self-Esteem", minutes: 2, scale: AGREE4, items: RSE_ITEMS.map(function (x) { return x[0]; }), score: scoreRSE,
    intro: "10 statements about how you feel about yourself. Say how much you agree with each one.",
    about: "How you feel about yourself. The Rosenberg Self-Esteem Scale, used in research around the world since 1965." },
  { id: "life", title: "Life Satisfaction", minutes: 1, scale: AGREE7, items: SWLS_ITEMS, score: scoreSWLS,
    intro: "5 statements about your life as a whole. Say how much you agree with each one.",
    about: "How happy you are with your life as a whole. The Satisfaction With Life Scale by Ed Diener and his team." },
  { id: "career", title: "Career Interests", minutes: 5, scale: LIKE5, items: RIASEC_ITEMS.map(function (x) { return x[0]; }), score: scoreRIASEC,
    intro: "42 activities. Say how much you would like doing each one. Do not worry about whether you have the skill or the training; just think about whether you would enjoy it.",
    about: "Which kinds of work fit your interests, using Holland's six types: Doer, Thinker, Creator, Helper, Persuader and Organizer." }
];
function findTest(id) { return TESTS.filter(function (t) { return t.id === id; })[0] || null; }
function scoreLikert(test, answers) {
  var r = test.score(answers);
  r.testId = test.id; r.title = test.title; r.date = today();
  r.text = r.headline + "\n\n" + r.lines.join("\n\n");
  return r;
}

// ---- Saved results --------------------------------------------------------------------------------------
function newRecord() { return { results: [], seen: [], answers: {} }; }
function fixRecord(r) { r = r || newRecord(); if (!Array.isArray(r.results)) r.results = []; if (!Array.isArray(r.seen)) r.seen = []; if (!r.answers || typeof r.answers !== "object") r.answers = {}; return r; }
function addResult(rec, res, answers) {
  var keep = { testId: res.testId, title: res.title, date: res.date, headline: res.headline, text: res.text };
  if (res.iq !== undefined) { keep.iq = res.iq; keep.low = res.low; keep.high = res.high; }
  rec.results.unshift(keep);
  if (rec.results.length > 200) rec.results.length = 200;
  if (answers && (res.testId === "big5" || res.testId === "type")) rec.answers.big5 = answers;
  if (res.seen) { rec.seen = res.seen.concat(rec.seen.filter(function (id) { return res.seen.indexOf(id) < 0; })).slice(0, 80); }
}
function lastResult(rec, id) { return rec.results.filter(function (r) { return r.testId === id; })[0] || null; }
function resultsText(rec) {
  if (!rec.results.length) return "No results yet. Take a test, and your results are kept here.";
  return rec.results.map(function (r) { return r.date + ", " + r.title + ": " + r.headline; }).join("\n");
}
var HELP_TEXT = APP_NAME + " " + VERSION + ". Help.\n\n" +
  "This app has five personality tests and an IQ estimate. Every test works with a screen reader, with the app's own voice, with a keyboard, a mouse or a touch screen.\n\n" +
  "The tests: Big Five Personality, Four-Letter Type, Self-Esteem, Life Satisfaction, Career Interests, and the IQ Estimate. The personality tests use questions that scientists made and checked on many thousands of people. Answer honestly, the way you really are, not the way you wish to be.\n\n" +
  "Answering: each statement has a list of choices. Press the number key of your answer, 1 to 7, or choose the button. Press B, or the Back one question button, to change your last answer.\n\n" +
  "Keys: F1 help. F2 turns the voice on or off. F3 turns sound effects on or off. F5 says the last message again. Escape goes back or stops speaking. Control and 1 to 5 open the tabs: Tests, My Results, Sign In, Settings, About.\n\n" +
  "Saving: make a profile with your name, and an optional password, and your results are kept on this device. As a guest, nothing is kept.\n\n" +
  "These tests are for learning about yourself. They are not a medical or psychological diagnosis. If you feel very low, please talk with someone you trust, a doctor, or a counselor. In the United States you can call or text 988 at any time.\n\n" +
  "Copyright 2026 Carol and Josh. Free software under the GNU Affero General Public License, version 3 or later.";
