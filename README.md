# Know Yourself With Sona

Personality tests and an honest IQ estimate, made for blind and sighted people.
Everything works with a screen reader, the keyboard, a mouse or a touch screen, and the app
can speak for itself.

Version 1.0.0. For Linux (GTK 3), Android, Windows, and any web browser (iPhone too):
https://sona-groop.github.io/know-yourself-with-sona/

## The tests

1. **Big Five Personality** (50 statements, about 8 minutes). The personality model scientists
   trust most: openness, conscientiousness, extraversion, agreeableness and emotional
   sensitivity. These are the public domain IPIP Big-Five Factor Markers by Lewis R. Goldberg
   (ipip.ori.org). Each trait is given as low, average or high, with a percentile.
2. **Four-Letter Type** (16 types). Worked out from the Big Five answers, using the links
   McCrae and Costa found in 1989. It is like the 16 types you may know, but it is not the
   official Myers-Briggs test. If you took the Big Five already, your type is ready at once.
3. **Self-Esteem** (10 statements, 2 minutes). The Rosenberg Self-Esteem Scale (1965).
4. **Life Satisfaction** (5 statements, 1 minute). The Satisfaction With Life Scale by Diener,
   Emmons, Larsen and Griffin (1985).
5. **Career Interests** (42 activities, 5 minutes). Holland's six interest types (Doer,
   Thinker, Creator, Helper, Persuader, Organizer), with jobs to explore. The activities were
   written for this app.
6. **IQ Estimate** (about 25 minutes). See below.

## How the IQ estimate works, and how true it is

- **Number memory**: hear numbers one at a time, then type them back, forward and then
  backward. The lists grow until two tries at one length are both wrong, like the digit span
  part of the Wechsler tests. Adult averages are about 6.5 forward and 5 backward.
- **25 reasoning questions** from a bank of 137: number patterns, letter patterns, word pairs,
  word meanings, logic puzzles and everyday math, 4 choices each. The test is adaptive: after
  each answer it updates its estimate of you (item response theory, three-parameter model)
  and picks the question that tells it the most, harder after a right answer, easier after a
  wrong one. A retake picks mostly new questions.
- Only words, numbers and sound are used, so the test is as fair to blind people as to
  sighted people.
- The result is an IQ number with a range (where your true score most likely is), a
  percentile, how you did in each part, and a review of every question with the right answer
  and why.
- **Honesty**: this is not an official IQ test. An official IQ comes from a psychologist who
  tests you in person with a test measured on thousands of people. The difficulty of each
  question here is a careful estimate, so the range is made wider to allow for that. In the
  app's own checks, pretend test takers with known IQs from 70 to 130 were estimated within
  about 3 to 4 points on average, and their true IQ was inside the range 95 to 99 out of 100
  times. Real people are less tidy than pretend ones, so think of the number as a good guide.

These tests are for learning about yourself. They are not a medical or psychological
diagnosis. Low results in self-esteem or life satisfaction show where to find help
(in the United States, call or text 988).

## Keys

- Tab and the arrow keys move; Enter or Space chooses; Escape goes back.
- In a test, press the number of your answer (1 to 7). B goes back one statement.
- F1 help, F2 voice on or off, F3 sound effects on or off, F5 repeat the last message.
- Control+1 to 5 open the tabs (Linux and Windows): Tests, My Results, Sign In, Settings, About.

## Sounds

Every sound is made by the app's own synthesizer: 24-bit, 48,000 Hz, stereo.

## Install

- **Linux**: `curl -fsSL https://raw.githubusercontent.com/sona-groop/know-yourself-with-sona/main/scripts/build-linux.sh | bash`
  or, with Nix, `nix-build` in this folder.
- **Android**: install `KnowYourselfSona.apk` from the release page.
- **Windows**: run `KnowYourselfSona-Setup.exe` from the release page, or unzip `KnowYourselfSona-Windows.zip`.
- **Web and iPhone**: open https://sona-groop.github.io/know-yourself-with-sona/ (on iPhone, Share, then Add to Home Screen).

Results are saved on your own device only: on Linux in
`~/.config/know-yourself-with-sona/profiles.json`, elsewhere in the app's own storage.
Nothing is sent anywhere.

## Building

- Linux: `nix-build` (runs the tests too)
- Android: `cd mobile/android && nix-shell sdk.nix --run ./build.sh`
- Windows (on Linux): `nix-shell -p curl unzip zip nsis librsvg imagemagick python3 --run windows/build.sh`
- Tests: `node tests/test_mind.js` (scoring, question bank, IQ accuracy, sounds, saving)
  and `electron tests/web_smoke.js` on a hidden display. The Linux app has a self test:
  `KNOW_YOURSELF_SILENT=1 KNOW_YOURSELF_SELFTEST=1 know-yourself-with-sona` on a hidden display.

## License

Know Yourself With Sona
Copyright (C) 2026 Carol and Josh (jhdrummer3)

This program is free software: you can redistribute it and/or modify it under the terms of the
GNU Affero General Public License as published by the Free Software Foundation, either version 3
of the License, or (at your option) any later version. See [LICENSE](LICENSE).
