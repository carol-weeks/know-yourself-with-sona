// SPDX-License-Identifier: AGPL-3.0-or-later
// Know Yourself With Sona: the IQ estimate.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// How it works (the same way modern computer tests like the GRE work):
//  - Reasoning: 25 questions picked from a bank of about 130, one at a time. After each
//    answer the app updates its guess of your ability and picks the question that tells it
//    the most about you: harder after a right answer, easier after a wrong one. This uses
//    item response theory (the three-parameter model) and an expected a posteriori estimate.
//  - Memory: hear numbers and say them back, forward and backward, the way the digit span
//    part of the Wechsler tests works. Adult averages (about 6.5 digits forward and about 5
//    backward, with a spread of about 1.3) come from published studies.
//  - Everything is words, numbers and sound, so it is as fair to blind people as to sighted
//    people. Nothing needs pictures.
// Honesty: the questions were written for this app and their difficulty levels are careful
// estimates, not measured on thousands of people. So the app gives a range, not just one
// number, and says plainly that this is not an official IQ test.
"use strict";

// [kind, question, right answer, three wrong answers, difficulty, why]
// Difficulty is on the usual scale: 0 is a question an average adult gets right
// most of the time after guessing is counted; plus 1 is about IQ 115; minus 1 about IQ 85.
var IQ_ITEMS = [
  // ---- Number patterns
  ["num", "2, 4, 6, 8. What number comes next?", "10", ["12", "9", "16"], -2.6, "Add 2 each time."],
  ["num", "5, 10, 15, 20. What number comes next?", "25", ["30", "22", "24"], -2.4, "Add 5 each time."],
  ["num", "20, 17, 14, 11. What number comes next?", "8", ["9", "7", "10"], -1.8, "Take away 3 each time."],
  ["num", "1, 2, 4, 8, 16. What number comes next?", "32", ["24", "20", "30"], -1.3, "Each number is double the one before."],
  ["num", "81, 27, 9, 3. What number comes next?", "1", ["0", "2", "1 and a half"], -0.7, "Divide by 3 each time."],
  ["num", "2, 3, 5, 8, 12. What number comes next?", "17", ["16", "15", "18"], -0.8, "Add 1, then 2, then 3, then 4, then 5."],
  ["num", "1, 4, 9, 16, 25. What number comes next?", "36", ["30", "35", "49"], -0.6, "These are 1 times 1, 2 times 2, 3 times 3, and so on. Next is 6 times 6."],
  ["num", "1, 1, 2, 3, 5, 8. What number comes next?", "13", ["11", "12", "16"], -0.4, "Each number is the two before it added together: 5 plus 8."],
  ["num", "100, 99, 97, 94, 90, 85. What number comes next?", "79", ["80", "78", "75"], -0.3, "Take away 1, then 2, 3, 4, 5, then 6."],
  ["num", "10, 9, 7, 4. What number comes next?", "0", ["1", "minus 1", "2"], -0.2, "Take away 1, then 2, then 3, then 4."],
  ["num", "7, 10, 8, 11, 9, 12. What number comes next?", "10", ["13", "11", "9"], -0.1, "Add 3, take away 2, over and over."],
  ["num", "2, 5, 4, 7, 6, 9. What number comes next?", "8", ["11", "10", "7"], 0.0, "Add 3, take away 1, over and over."],
  ["num", "2, 6, 12, 20, 30. What number comes next?", "42", ["40", "36", "44"], 0.3, "The steps grow by 2: add 4, 6, 8, 10, then 12."],
  ["num", "1, 3, 7, 13, 21, 31. What number comes next?", "43", ["41", "42", "45"], 0.4, "Add 2, 4, 6, 8, 10, then 12."],
  ["num", "3, 8, 15, 24, 35. What number comes next?", "48", ["46", "47", "49"], 0.5, "Add 5, 7, 9, 11, then 13."],
  ["num", "2, 3, 5, 7, 11, 13. What number comes next?", "17", ["15", "16", "19"], 0.5, "These are the prime numbers: numbers only 1 and themselves divide into."],
  ["num", "3, 5, 9, 17, 33. What number comes next?", "65", ["49", "66", "64"], 0.6, "Double the number, then take away 1."],
  ["num", "3, 4, 7, 11, 18, 29. What number comes next?", "47", ["40", "46", "48"], 0.6, "Each number is the two before it added together: 18 plus 29."],
  ["num", "1, 8, 27, 64. What number comes next?", "125", ["100", "81", "216"], 0.7, "These are cubes: 1 times 1 times 1, 2 times 2 times 2, and so on. Next is 5 times 5 times 5."],
  ["num", "0, 1, 3, 7, 15, 31. What number comes next?", "63", ["62", "47", "64"], 0.8, "Double the number, then add 1."],
  ["num", "4, 9, 19, 39, 79. What number comes next?", "159", ["158", "119", "160"], 0.9, "Double the number, then add 1."],
  ["num", "11, 13, 17, 19, 23, 29. What number comes next?", "31", ["33", "30", "37"], 0.9, "These are the prime numbers after 10. The next prime after 29 is 31."],
  ["num", "1, 3, 2, 6, 5, 15, 14. What number comes next?", "42", ["13", "28", "45"], 1.0, "Times 3, then take away 1, over and over. 14 times 3 is 42."],
  ["num", "6, 11, 21, 36, 56. What number comes next?", "81", ["76", "80", "86"], 1.0, "Add 5, 10, 15, 20, then 25."],
  ["num", "1, 4, 13, 40. What number comes next?", "121", ["120", "160", "81"], 1.2, "Times 3, then add 1."],
  ["num", "1, 2, 6, 24, 120. What number comes next?", "720", ["240", "600", "144"], 1.4, "Times 2, times 3, times 4, times 5, then times 6."],
  ["num", "1, 2, 5, 14, 41. What number comes next?", "122", ["123", "82", "121"], 1.5, "Times 3, then take away 1."],
  ["num", "2, 4, 12, 48, 240. What number comes next?", "1440", ["480", "1200", "960"], 1.6, "Times 2, times 3, times 4, times 5, then times 6."],
  ["num", "4, 6, 9, 13 and a half. What number comes next?", "20 and a quarter", ["18", "19 and a half", "20"], 2.0, "Each number is one and a half times the one before."],
  ["num", "2, 12, 36, 80, 150. What number comes next?", "252", ["220", "240", "294"], 2.2, "1 times 1 times 2, then 2 times 2 times 3, then 3 times 3 times 4, and so on. Next is 6 times 6 times 7."],
  // ---- Letter patterns
  ["letter", "A, B, C, D. What letter comes next?", "E", ["F", "D", "G"], -2.8, "The alphabet in order."],
  ["letter", "Z, Y, X, W. What letter comes next?", "V", ["U", "T", "X"], -1.6, "The alphabet backward."],
  ["letter", "A, C, E, G. What letter comes next?", "I", ["H", "J", "K"], -1.4, "Skip one letter each time."],
  ["letter", "A, D, G, J. What letter comes next?", "M", ["K", "L", "N"], -0.5, "Skip two letters each time."],
  ["letter", "C, F, I, L. What letter comes next?", "O", ["N", "P", "M"], -0.3, "Skip two letters each time."],
  ["letter", "A, Z, B, Y, C. What letter comes next?", "X", ["D", "W", "Y"], 0.0, "Two lists take turns: A, B, C from the front, and Z, Y, X from the back."],
  ["letter", "A, B, D, G, K. What letter comes next?", "P", ["O", "Q", "L"], 0.6, "Move 1 letter, then 2, 3, 4, then 5."],
  ["letter", "M, T, W, T, F, S. What letter comes next?", "S", ["M", "T", "F"], 0.8, "The first letters of the days of the week, Monday to Saturday. Next is Sunday."],
  ["letter", "B, D, G, K, P. What letter comes next?", "V", ["U", "W", "T"], 0.9, "Move 2 letters, then 3, 4, 5, then 6."],
  ["letter", "A, C, F, J, O. What letter comes next?", "U", ["T", "V", "P"], 1.0, "Move 2 letters, then 3, 4, 5, then 6."],
  ["letter", "Z, X, U, Q. What letter comes next?", "L", ["M", "K", "N"], 1.2, "Go back 2 letters, then 3, then 4, then 5."],
  ["letter", "J, F, M, A, M, J, J. What letter comes next?", "A", ["S", "J", "M"], 1.6, "The first letters of the months, January to July. Next is August."],
  ["letter", "O, T, T, F, F, S, S. What letter comes next?", "E", ["N", "T", "O"], 2.0, "The first letters of the numbers: one, two, three, four, five, six, seven. Next is eight."],
  // ---- Word pairs (analogies)
  ["verbal", "Hot is to cold as up is to what?", "down", ["over", "high", "warm"], -2.5, "Hot and cold are opposites, and so are up and down."],
  ["verbal", "Puppy is to dog as kitten is to what?", "cat", ["mouse", "cub", "pet"], -2.2, "A puppy grows into a dog, and a kitten grows into a cat."],
  ["verbal", "Finger is to hand as toe is to what?", "foot", ["leg", "shoe", "nail"], -1.8, "Fingers are part of a hand, and toes are part of a foot."],
  ["verbal", "Bird is to nest as bee is to what?", "hive", ["honey", "flower", "sting"], -1.6, "A bird lives in a nest, and a bee lives in a hive."],
  ["verbal", "Fish is to water as bird is to what?", "air", ["tree", "nest", "feather"], -1.5, "A fish moves through water, and a bird moves through the air."],
  ["verbal", "Hammer is to nail as screwdriver is to what?", "screw", ["bolt", "tool", "wood"], -1.4, "A hammer drives a nail, and a screwdriver turns a screw."],
  ["verbal", "Hour is to minute as minute is to what?", "second", ["hour", "clock", "day"], -1.2, "An hour is made of minutes, and a minute is made of seconds."],
  ["verbal", "Brick is to wall as page is to what?", "book", ["paper", "word", "ink"], -0.9, "Bricks make up a wall, and pages make up a book."],
  ["verbal", "Ice is to water as water is to what?", "steam", ["cold", "rain", "ocean"], -0.8, "Ice melts into water, and water boils into steam."],
  ["verbal", "Author is to book as composer is to what?", "symphony", ["orchestra", "piano", "conductor"], -0.6, "An author writes a book, and a composer writes a symphony."],
  ["verbal", "Thermometer is to temperature as scale is to what?", "weight", ["fish", "music", "size"], -0.5, "A thermometer measures temperature, and a scale measures weight."],
  ["verbal", "Pen is to writer as scalpel is to what?", "surgeon", ["nurse", "knife", "patient"], -0.4, "A writer works with a pen, and a surgeon works with a scalpel."],
  ["verbal", "Sheep is to flock as wolf is to what?", "pack", ["herd", "den", "howl"], -0.3, "Sheep live in a flock, and wolves live in a pack."],
  ["verbal", "Optimist is to hope as pessimist is to what?", "gloom", ["joy", "courage", "calm"], 0.3, "An optimist is full of hope; a pessimist is full of gloom."],
  ["verbal", "Mile is to distance as decibel is to what?", "loudness", ["speed", "light", "weight"], 0.5, "A mile measures distance, and a decibel measures loudness."],
  ["verbal", "Drought is to rain as famine is to what?", "food", ["hunger", "thirst", "death"], 0.6, "A drought is a lack of rain; a famine is a lack of food."],
  ["verbal", "Cub is to bear as gosling is to what?", "goose", ["duck", "swan", "chicken"], 0.7, "A cub is a baby bear, and a gosling is a baby goose."],
  ["verbal", "Sculptor is to marble as weaver is to what?", "thread", ["loom", "cloth", "needle"], 0.8, "Marble is what a sculptor shapes, and thread is what a weaver works with. A loom is a tool, not the material."],
  ["verbal", "Library is to books as archive is to what?", "records", ["history", "buildings", "librarians"], 0.9, "A library keeps books, and an archive keeps records."],
  ["verbal", "Benevolent is to kind as malevolent is to what?", "cruel", ["sad", "weak", "lazy"], 1.0, "Benevolent means kind, and malevolent means wishing harm, or cruel."],
  ["verbal", "Prologue is to novel as overture is to what?", "opera", ["song", "applause", "ending"], 1.2, "A prologue opens a novel, and an overture opens an opera."],
  ["verbal", "Ornithologist is to birds as entomologist is to what?", "insects", ["words", "fish", "rocks"], 1.3, "An ornithologist studies birds, and an entomologist studies insects. Someone who studies word origins is an etymologist."],
  ["verbal", "Abundant is to scarce as candid is to what?", "secretive", ["honest", "frank", "plenty"], 1.5, "Abundant is the opposite of scarce, and candid, meaning open and honest, is the opposite of secretive."],
  ["verbal", "Fickle is to loyalty as timid is to what?", "courage", ["fear", "shyness", "kindness"], 1.6, "A fickle person lacks loyalty, and a timid person lacks courage."],
  ["verbal", "Ephemeral is to lasting as obscure is to what?", "well known", ["hidden", "brief", "dark"], 1.9, "Ephemeral, meaning short-lived, is the opposite of lasting. Obscure, meaning little known, is the opposite of well known."],
  // ---- Word meanings
  ["vocab", "Which word means the same as big?", "large", ["tiny", "tall", "heavy"], -2.7, "Big and large mean the same."],
  ["vocab", "Which word means the same as happy?", "glad", ["angry", "sleepy", "quick"], -2.6, "Happy and glad mean the same."],
  ["vocab", "Which word means the same as begin?", "start", ["finish", "wait", "stop"], -2.0, "Begin and start mean the same."],
  ["vocab", "Which word means the same as enormous?", "huge", ["normal", "tiny", "loud"], -1.6, "Enormous means huge."],
  ["vocab", "Which word means the opposite of generous?", "stingy", ["kind", "rich", "friendly"], -1.2, "A generous person gives freely; a stingy person does not like to give."],
  ["vocab", "Which word means the same as ancient?", "very old", ["very large", "very far", "very new"], -1.0, "Ancient means very old."],
  ["vocab", "Which word means the same as diligent?", "hard-working", ["clever", "lazy", "careless"], -0.3, "A diligent person works hard and carefully."],
  ["vocab", "Which word means the same as reluctant?", "unwilling", ["eager", "late", "angry"], -0.2, "Reluctant means not wanting to do something."],
  ["vocab", "Which word means the same as ambiguous?", "unclear", ["certain", "ambitious", "two-handed"], 0.3, "Ambiguous means it could mean more than one thing, so it is unclear."],
  ["vocab", "Which word means the same as frugal?", "thrifty", ["generous", "fragile", "fruitful"], 0.4, "Frugal means careful with money, or thrifty."],
  ["vocab", "Which word means the same as benign?", "harmless", ["deadly", "two-sided", "beginning"], 0.5, "Benign means harmless or gentle, like a benign lump that is not cancer."],
  ["vocab", "Which word means the same as candid?", "frank", ["sweet", "hidden", "careful"], 0.6, "Candid means open and honest, or frank. Candied, with an e, is sweet."],
  ["vocab", "Which word means the same as pragmatic?", "practical", ["dreamy", "stubborn", "talkative"], 0.8, "Pragmatic means dealing with things in a practical way."],
  ["vocab", "Which word means the same as ubiquitous?", "found everywhere", ["very rare", "one of a kind", "very loud"], 1.1, "Ubiquitous means found everywhere."],
  ["vocab", "Which word means the same as mitigate?", "lessen", ["increase", "move", "measure"], 1.2, "To mitigate is to make something less bad, to lessen it."],
  ["vocab", "Which word means the same as ephemeral?", "short-lived", ["everlasting", "ghostly", "delicate"], 1.4, "Ephemeral means lasting only a short time."],
  ["vocab", "Which word means the same as laconic?", "using few words", ["lazy", "very talkative", "sad"], 1.6, "A laconic person says a lot with very few words."],
  ["vocab", "Which word means the same as obsequious?", "too eager to please", ["stubborn", "hard to see", "old-fashioned"], 1.9, "Obsequious means trying too hard to please and obey others."],
  ["vocab", "Which word means the same as sagacious?", "wise", ["sad", "tasty", "brave"], 2.0, "Sagacious means wise, with good judgment."],
  ["vocab", "Which word means the same as perfidious?", "disloyal", ["perfect", "very careful", "long-lasting"], 2.2, "Perfidious means disloyal, betraying trust."],
  // ---- Logic
  ["logic", "All dogs are animals. Rex is a dog. Is Rex an animal?", "Yes, certainly", ["No", "Cannot tell", "Only sometimes"], -2.2, "Every dog is an animal, and Rex is a dog, so Rex must be an animal."],
  ["logic", "Which one does not belong: apple, banana, carrot, grape?", "carrot", ["apple", "banana", "grape"], -1.7, "A carrot is a vegetable; the others are fruits."],
  ["logic", "Tom is taller than Sam. Sam is taller than Ben. Who is the shortest?", "Ben", ["Tom", "Sam", "Cannot tell"], -1.5, "Tom is taller than Sam, who is taller than Ben, so Ben is the shortest."],
  ["logic", "Anna is older than Beth. Carla is older than Anna. Who is the oldest?", "Carla", ["Anna", "Beth", "Cannot tell"], -1.1, "Carla is older than Anna, and Anna is older than Beth."],
  ["logic", "Which one does not belong: violin, cello, flute, harp?", "flute", ["violin", "cello", "harp"], -0.3, "A flute is played by blowing; the others have strings."],
  ["logic", "Some cats are black. Tiger is a cat. Is Tiger black?", "Cannot tell", ["Yes", "No", "Only at night"], -0.2, "Only some cats are black, so Tiger may or may not be black."],
  ["logic", "If yesterday was Friday, what day will it be the day after tomorrow?", "Monday", ["Sunday", "Tuesday", "Saturday"], -0.2, "Today is Saturday, tomorrow is Sunday, so the day after tomorrow is Monday."],
  ["logic", "No birds are fish. All robins are birds. Which of these must be true?", "No robins are fish", ["Some robins are fish", "All birds are robins", "Some fish are birds"], -0.1, "Every robin is a bird, and no bird is a fish, so no robin is a fish."],
  ["logic", "Jill has twice as many books as Kate. Kate has 3 more books than Lin. Lin has 4 books. How many books does Jill have?", "14", ["11", "8", "12"], -0.1, "Lin has 4, so Kate has 7, so Jill has 14."],
  ["logic", "Which one does not belong: square, triangle, circle, rectangle?", "circle", ["square", "triangle", "rectangle"], 0.0, "A circle has no straight sides or corners; the others do."],
  ["logic", "Five people stand in a line. Kim is in the middle. Lee is just in front of Kim. Counting from the front, which place is Lee in?", "second", ["first", "third", "fourth"], 0.1, "The middle of five is third place, so just in front of it is second."],
  ["logic", "If it rains, the street gets wet. The street is dry. Did it rain?", "No", ["Yes", "Cannot tell", "Only a little"], 0.4, "If it had rained, the street would be wet. It is dry, so it did not rain."],
  ["logic", "Mary's father has five daughters. Four of them are Nana, Nene, Nini and Nono. What is the fifth daughter's name?", "Mary", ["Nunu", "Nana", "Cannot tell"], 0.5, "The question says Mary's father, so Mary is the fifth daughter."],
  ["logic", "If it rains, the street gets wet. The street is wet. Did it rain?", "Cannot tell", ["Yes, certainly", "No, certainly not", "It rained yesterday"], 0.6, "Something else, like a hose, could have made the street wet."],
  ["logic", "Which one does not belong: 2, 3, 5, 9, 11?", "9", ["2", "5", "11"], 0.6, "9 is 3 times 3. The others are prime numbers."],
  ["logic", "It is 3 o'clock. The hour hand moves a quarter of the way around the clock. What time is it now?", "6 o'clock", ["4 o'clock", "quarter past 3", "9 o'clock"], 0.7, "A full turn of the hour hand is 12 hours, so a quarter turn is 3 hours."],
  ["logic", "Spell the letters R, A, P, I, S in a new order. They make the name of a what?", "city", ["animal", "river", "country"], 0.8, "The letters spell Paris, a city."],
  ["logic", "Sam faces north. He turns right, then right again, then left. Which way does he face now?", "east", ["west", "north", "south"], 0.8, "Right from north is east, right again is south, then left from south is east."],
  ["logic", "Five friends ran a race. Ada beat Ben. Cal beat Ada. Dee finished just after Ben. Eve was last. Who won?", "Cal", ["Ada", "Ben", "Dee"], 0.9, "The order is Cal, Ada, Ben, Dee, then Eve."],
  ["logic", "Lily pads in a pond double in size every day. They cover the whole pond on day 30. On which day did they cover half the pond?", "day 29", ["day 15", "day 20", "day 28"], 1.0, "They double each day, so the day before they covered it all, they covered half."],
  ["logic", "A notebook and a pen cost 1 dollar and 20 cents together. The notebook costs 1 dollar more than the pen. How much is the pen?", "10 cents", ["20 cents", "5 cents", "15 cents"], 1.1, "If the pen is 10 cents, the notebook is 1 dollar 10, and together they are 1 dollar 20."],
  ["logic", "Some Zips are Zaps. All Zaps are Zops. Which of these must be true?", "Some Zips are Zops", ["All Zips are Zops", "All Zops are Zips", "No Zips are Zops"], 1.2, "The Zips that are Zaps must also be Zops, so at least some Zips are Zops."],
  ["logic", "Everyone in the choir sings. Some singers play piano. Which of these must be true?", "None of these must be true", ["Some choir members play piano", "All piano players sing", "No choir members play piano"], 1.4, "The piano-playing singers might not be in the choir, so nothing about the choir and piano is certain."],
  ["logic", "3 machines make 3 toys in 3 minutes. How long do 100 machines take to make 100 toys?", "3 minutes", ["100 minutes", "33 minutes", "1 minute"], 1.5, "Each machine makes one toy in 3 minutes, so 100 machines make 100 toys in 3 minutes."],
  // ---- Everyday math
  ["math", "You have 5 apples and eat 2. How many are left?", "3", ["2", "7", "4"], -2.8, "5 take away 2 is 3."],
  ["math", "A pencil costs 25 cents. How much do 4 pencils cost?", "1 dollar", ["75 cents", "1 dollar 25", "90 cents"], -1.9, "4 times 25 cents is 100 cents, or 1 dollar."],
  ["math", "A bus has 30 seats. 18 are taken. How many are empty?", "12", ["18", "13", "48"], -1.8, "30 take away 18 is 12."],
  ["math", "What is 15 plus 27?", "42", ["32", "41", "43"], -1.7, "15 plus 27 is 42."],
  ["math", "What is 12 times 12?", "144", ["124", "142", "154"], -0.9, "12 times 12 is 144."],
  ["math", "6 eggs cost 2 dollars. How much do 18 eggs cost?", "6 dollars", ["4 dollars", "8 dollars", "12 dollars"], -0.6, "18 eggs is 3 times as many, so 3 times 2 dollars."],
  ["math", "What is the average of 4, 8 and 12?", "8", ["24", "6", "12"], -0.5, "Add them to get 24, then divide by 3."],
  ["math", "A train goes 60 miles in an hour. How far does it go in two and a half hours?", "150 miles", ["120 miles", "160 miles", "140 miles"], -0.4, "60 times two and a half is 150."],
  ["math", "A store sells 3 pens for 2 dollars. How much do 12 pens cost?", "8 dollars", ["6 dollars", "24 dollars", "9 dollars"], -0.4, "12 pens is 4 groups of 3, so 4 times 2 dollars."],
  ["math", "How many minutes are in three and a half hours?", "210", ["350", "180", "230"], -0.3, "3 hours is 180 minutes, plus 30 more."],
  ["math", "A shirt costs 40 dollars and is 25 percent off. What is the sale price?", "30 dollars", ["35 dollars", "15 dollars", "10 dollars"], -0.2, "25 percent of 40 is 10, and 40 take away 10 is 30."],
  ["math", "Three friends share 45 dollars equally. Then each one spends 8 dollars. How much does each have left?", "7 dollars", ["15 dollars", "37 dollars", "9 dollars"], -0.1, "Each gets 15, and 15 take away 8 is 7."],
  ["math", "What is half of a quarter?", "one eighth", ["one half", "one sixteenth", "one third"], 0.0, "Half of one fourth is one eighth."],
  ["math", "What is 30 percent of 200?", "60", ["30", "70", "600"], 0.0, "10 percent of 200 is 20, so 30 percent is 60."],
  ["math", "A number is doubled, then 6 is added, and the answer is 20. What is the number?", "7", ["13", "14", "10"], 0.2, "20 take away 6 is 14, and half of 14 is 7."],
  ["math", "4 workers paint a fence in 6 hours. How long would 8 workers take at the same speed?", "3 hours", ["12 hours", "4 hours", "2 hours"], 0.3, "Twice as many workers take half the time."],
  ["math", "A recipe uses 3 cups of flour for 12 cookies. How many cups are needed for 20 cookies?", "5 cups", ["6 cups", "4 cups", "7 cups"], 0.4, "That is a quarter cup for each cookie, and 20 quarters is 5."],
  ["math", "What is 7 times 7, take away 3 times 3?", "40", ["16", "4", "58"], 0.6, "49 take away 9 is 40."],
  ["math", "A car goes 30 miles on a gallon of gas. Gas costs 3 dollars a gallon. How much does it cost to drive 240 miles?", "24 dollars", ["21 dollars", "27 dollars", "80 dollars"], 0.7, "240 miles takes 8 gallons, and 8 times 3 dollars is 24."],
  ["math", "What is 1 divided by one quarter?", "4", ["one quarter", "0.4", "2"], 0.9, "There are 4 quarters in 1."],
  ["math", "x plus x plus x equals 24 take away x. What is x?", "6", ["8", "12", "4"], 1.0, "That means 4 x is 24, so x is 6."],
  ["math", "Two trains are 300 miles apart and drive toward each other, one at 70 miles an hour and one at 80. How long until they meet?", "2 hours", ["4 hours", "3 hours", "one and a half hours"], 1.2, "Together they close 150 miles each hour, and 300 divided by 150 is 2."],
  ["math", "A price goes up 10 percent, then down 10 percent. Compared with where it started, the price is now what?", "1 percent lower", ["the same", "1 percent higher", "10 percent lower"], 1.3, "100 goes up to 110, then 10 percent of 110 is 11, so it drops to 99."],
  ["math", "A father is 3 times as old as his son. In 10 years he will be twice as old as his son. How old is the son now?", "10", ["5", "15", "20"], 1.6, "The son is 10 and the father 30. In 10 years they are 20 and 40."],
  ["math", "What do you get when you add all the whole numbers from 1 to 100?", "5050", ["5000", "10000", "5100"], 1.9, "Pair them: 1 and 100, 2 and 99, and so on. That is 50 pairs of 101."]
];
var IQ_KINDS = {
  num: "Number patterns", letter: "Letter patterns", verbal: "Word pairs", vocab: "Word meanings", logic: "Logic puzzles", math: "Everyday math", fwd: "Number memory, forward", bwd: "Number memory, backward"
};
var IQ_CYCLE = ["num", "verbal", "logic", "math", "vocab", "letter"];
var IQ_REASONING = 25;            // reasoning questions in one test
var IQ_GUESS = 0.2;               // chance of a lucky guess with 4 choices
var IQ_CALIBRATION = 0.2;         // honest extra doubt, because the difficulties are estimates
var SPAN_NORMS = { fwd: [6.5, 1.3], bwd: [4.9, 1.3] };
var SPAN_LIMITS = { fwd: [3, 9], bwd: [2, 8] };

function iqItemList() {
  return IQ_ITEMS.map(function (x, i) { return { id: x[0] + "-" + i, kind: x[0], q: x[1], answer: x[2], wrong: x[3], b: x[4], a: x[0] === "vocab" ? 1.1 : 1.3, why: x[5] }; });
}
var IQ_BANK = iqItemList();
function iqP(item, th) { return IQ_GUESS + (1 - IQ_GUESS) / (1 + Math.exp(-1.7 * item.a * (th - item.b))); }
function iqInfo(item, th) { var p = iqP(item, th), k = 1.7 * item.a; return k * k * Math.pow(p - IQ_GUESS, 2) / Math.pow(1 - IQ_GUESS, 2) * (1 - p) / p; }
// Expected a posteriori estimate, with a normal prior: never wild after few answers.
function iqEstimate(resp) {
  var sw = 0, st = 0, st2 = 0;
  for (var g = -40; g <= 40; g++) {
    var th = g / 10, w = Math.exp(-th * th / 2);
    for (var i = 0; i < resp.length; i++) { var p = iqP(resp[i].item, th); w *= resp[i].right ? p : 1 - p; }
    sw += w; st += w * th; st2 += w * th * th;
  }
  var m = st / sw;
  return { theta: m, se: Math.sqrt(Math.max(0.0001, st2 / sw - m * m)) };
}
function iqPick(z) {
  var kind = IQ_CYCLE[z.resp.length % IQ_CYCLE.length], used = {};
  z.resp.forEach(function (r) { used[r.item.id] = true; });
  var pool = IQ_BANK.filter(function (it) { return it.kind === kind && !used[it.id]; });
  var fresh = pool.filter(function (it) { return z.seen.indexOf(it.id) < 0; });
  if (fresh.length >= 2) pool = fresh;
  if (!pool.length) pool = IQ_BANK.filter(function (it) { return !used[it.id]; });
  // Best information at the current estimate, with a little chance so it is not always the same.
  var scored = pool.map(function (it) { return [iqInfo(it, z.est.theta) * (0.85 + 0.3 * z.rng()), it]; });
  scored.sort(function (a, b) { return b[0] - a[0]; });
  return scored[0][1];
}
function digitList(n, rng) {
  var out = [], last = -1;
  while (out.length < n) { var d = Math.floor(rng() * 10); if (d === last || Math.abs(d - last) === 1 && out.length > 1 && Math.abs(out[out.length - 2] - last) === 1) continue; out.push(d); last = d; }
  return out;
}
// The test: first the two memory parts, then the reasoning questions.
function iqStart(rng, seen) {
  var z = { rng: rng, seen: seen || [], resp: [], est: { theta: -0.3, se: 1 }, span: { fwd: 0, bwd: 0 }, spanLog: [], phase: "fwd", len: SPAN_LIMITS.fwd[0], trial: 0, passedLen: false, cur: null, started: Date.now() };
  iqNext(z);
  return z;
}
function iqNext(z) {
  if (z.phase === "fwd" || z.phase === "bwd") { z.cur = { type: "digits", dir: z.phase, digits: digitList(z.len, z.rng), len: z.len, trial: z.trial }; return; }
  if (z.phase === "reason" && z.resp.length < IQ_REASONING) {
    var it = iqPick(z), choices = [it.answer].concat(it.wrong);
    for (var i = choices.length - 1; i > 0; i--) { var j = Math.floor(z.rng() * (i + 1)), t = choices[i]; choices[i] = choices[j]; choices[j] = t; }
    z.cur = { type: "choice", item: it, choices: choices, number: z.resp.length + 1 };
    return;
  }
  z.phase = "done"; z.cur = null;
}
function digitsTyped(text) { return String(text || "").replace(/[^0-9]/g, ""); }
function iqAnswer(z, answer) {
  var c = z.cur; if (!c) return null;
  if (c.type === "digits") {
    var want = (c.dir === "bwd" ? c.digits.slice().reverse() : c.digits).join(""), right = digitsTyped(answer) === want;
    z.spanLog.push({ dir: c.dir, len: c.len, right: right, digits: c.digits.join(" "), typed: digitsTyped(answer) });
    if (right) { z.span[c.dir] = Math.max(z.span[c.dir], c.len); z.passedLen = true; }
    var lim = SPAN_LIMITS[c.dir];
    if (right || z.trial === 1) {
      // Move on after a right answer, or after the second try at this length.
      if (!z.passedLen || c.len >= lim[1]) { z.phase = c.dir === "fwd" ? "bwd" : "reason"; z.len = SPAN_LIMITS.bwd[0]; }
      else z.len = c.len + 1;
      z.trial = 0; z.passedLen = false;
    } else z.trial = 1;
    iqNext(z);
    return { right: right, sectionDone: z.phase !== c.dir };
  }
  var ok = answer === c.item.answer;
  z.resp.push({ item: c.item, right: ok, chose: answer });
  z.est = iqEstimate(z.resp);
  iqNext(z);
  return { right: ok, sectionDone: z.phase === "done" };
}
function iqWord(iq) {
  return iq >= 130 ? "very high, in the gifted range" : iq >= 120 ? "high, also called superior" : iq >= 110 ? "high average" : iq >= 90 ? "average" : iq >= 80 ? "low average" : iq >= 70 ? "below average" : "well below average";
}
function spanTheta(z) {
  var zf = ((z.span.fwd || 2) - SPAN_NORMS.fwd[0]) / SPAN_NORMS.fwd[1], zb = ((z.span.bwd || 1) - SPAN_NORMS.bwd[0]) / SPAN_NORMS.bwd[1];
  return { theta: Math.max(-3, Math.min(3, (zf + zb) / 2)), se: 0.65 };
}
function iqResult(z) {
  var r = z.est, m = spanTheta(z);
  // Join the two: each counts by how sure it is.
  var wr = 1 / (r.se * r.se), wm = 1 / (m.se * m.se), th = (r.theta * wr + m.theta * wm) / (wr + wm);
  var se = Math.sqrt(1 / (wr + wm) + IQ_CALIBRATION * IQ_CALIBRATION);
  var iq = Math.round(100 + 15 * th), low = Math.round(100 + 15 * (th - 1.645 * se)), high = Math.round(100 + 15 * (th + 1.645 * se));
  var shown = iq > 145 ? "above 145" : iq < 55 ? "below 55" : String(iq);
  var pct = normCdf(th), minutes = Math.max(1, Math.round((Date.now() - z.started) / 60000));
  var byKind = {};
  z.resp.forEach(function (x) { var k = byKind[x.item.kind] = byKind[x.item.kind] || { n: 0, right: 0, expect: 0 }; k.n++; k.right += x.right ? 1 : 0; k.expect += iqP(x.item, r.theta); });
  var parts = IQ_CYCLE.filter(function (k) { return byKind[k]; }).map(function (k) {
    var b = byKind[k], diff = b.right - b.expect;
    return IQ_KINDS[k] + ": " + b.right + " of " + b.n + " right" + (diff >= 0.9 ? ", a strength for you" : diff <= -0.9 ? ", harder for you than the rest" : "") + ".";
  });
  parts.push("Number memory: you repeated " + (z.span.fwd || "fewer than 3") + " numbers forward and " + (z.span.bwd || "fewer than 2") + " backward. Most adults manage about 6 or 7 forward and about 5 backward.");
  var lines = [
    "Your estimated IQ is " + shown + ", which is " + iqWord(iq) + ". That is about the " + pctText(pct) + ".",
    "Your true score is most likely between " + Math.max(40, low) + " and " + Math.min(160, high) + ". No test is exact, so it is honest to think of your IQ as this range.",
    "How you did in each part:\n" + parts.join("\n"),
    "About IQ scores: 100 is the average. About 2 out of 3 people score between 85 and 115, and about 95 out of 100 score between 70 and 130.",
    "How true is this? This test works the way real IQ tests do: it changes with your answers, and it uses reasoning, word, math and memory questions like the Wechsler tests. But it is not an official IQ test. An official IQ, for school, work or the law, comes from a psychologist who tests you in person with a test measured on thousands of people. The difficulty levels of the questions here are careful estimates, so treat your number as a good guide within the range above.",
    "Your score can be lower than your real ability if you were tired, rushed, worried, unwell, or if English is not your first language. Taking the test again soon can raise the score a little, because some questions will feel familiar.",
    "IQ is only one part of you. It does not measure kindness, creativity, wisdom, courage, faith, or how hard you work, and those often matter more in life.",
    "You took " + minutes + " minute" + (minutes === 1 ? "" : "s") + "."
  ];
  return { testId: "iq", title: "IQ Estimate", date: today(), iq: iq, low: low, high: high, headline: "Your estimated IQ is " + shown + " (" + iqWord(iq) + "). Most likely between " + Math.max(40, low) + " and " + Math.min(160, high) + ".", lines: lines, text: "", seen: z.resp.map(function (x) { return x.item.id; }) };
}
// After the test: every question, your answer and the right one, with why.
function iqReview(z) {
  var out = z.spanLog.map(function (s, i) { return (i + 1) + ". " + IQ_KINDS[s.dir] + ", " + s.len + " numbers: " + s.digits + ". You typed " + (s.typed ? s.typed.split("").join(" ") : "nothing") + ". " + (s.right ? "Right." : "Not quite."); });
  var n = out.length;
  z.resp.forEach(function (x, i) { out.push((n + i + 1) + ". " + x.item.q + " You chose: " + x.chose + ". " + (x.right ? "Right! " : "The answer is " + x.item.answer + ". ") + x.item.why); });
  return out.join("\n\n");
}
var IQ_INTRO = "This test estimates your IQ with 25 reasoning questions and a number memory game. It takes about 20 to 30 minutes.\n\n" +
  "First, the memory game: you will hear some numbers, one at a time. Then type them back, in the same order the first time, and backward the second time. The lists get longer until they get too hard. You get two tries at each length.\n\n" +
  "Then the reasoning questions: number and letter patterns, word pairs, word meanings, logic puzzles and everyday math. Each one has 4 choices. The questions get harder when you are right and easier when you are wrong, so everyone gets some hard ones. That is normal.\n\n" +
  "There is no time limit. Take your time, but do not spend too long on one question; if you are not sure, choose your best guess. You will not hear whether you were right until the end.\n\n" +
  "For a true result, please do this alone, in a quiet place, without a calculator, paper, or help from anyone or anything else.";
