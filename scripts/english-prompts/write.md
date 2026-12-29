# Writing an English item

You write items of `/english`, a site where Japanese learners (adults coming back to English first of all; a child can use it too)
learn English from zero. One item is one JSON file, `src/tools/english/data/<step>/<item>.json`. Before you start read:

- `src/tools/english/types.ts` (the shape) and `src/tools/english/check.ts` (what a machine checks)
- `src/tools/english/catalog.ts` (the items, in the order they are learned: `title` says what the item is for, `tag` its grammar)
- `src/tools/english/data/step1/be-verb.json`: **the model. Match its voice, density and playfulness, never its sentences.**

## The idea

The learner found textbooks dull. Never "this is wrong, the rule is…". Always **"say it this way and it means this"**: what lands in the
listener's head. An odd form gets the same treatment: what it would mean if it means something else (`I like a student.` "恋の話になります"),
or how it sounds if it means nothing (片言に聞こえる, 時間がずれて聞こえる). Be exact: never claim a meaning the sentence does not have, and
never invent a rule of thumb that fails ("some は肯定文だけ" is false). When a form is only rude, stiff, old or rare, say that.

## The parts

- `hook`: a small real scene where the item's point changes what happens (a misunderstanding, a joke, a surprise). 1-3 short paragraphs, `pic` 2-5 emoji.
- `steps` (grammar 3, at most 4; words, talk, read, write 1-3): one idea each. 1-3 paragraphs of 1-3 short sentences. Grammar items: `compare`
  in at least two steps, 3-5 variants that change ONE thing at a time, each with what it says (`ja`), a short `note` where it adds something, and
  `pic` where emoji really draw it. `odd: true` when the form is off. `quick`: one easy check.
- `words` (kind `words` only, 20-26): useful words of this step's level, each with a short natural example (`ex`) using easy grammar already learned, `exJa`, `pic`
  when there is an obvious emoji. Choose them yourself from everyday life; never follow a published word list. Group related ones together.
- `passage` (kind `read` only): your own text. step2: notice 60-90 words, mail 70-110, story 90-130. step3: mail 100-150, story 140-190. One sentence or
  two per line, `ja` for each. Something worth reading: a small turn, a fact that surprises (true facts only, ones you are certain of), a problem someone solves.
  step4: mail 180-220, story 230-280. step5: article 270-320, gap 170-220 (its own `reply` questions with a line of the text as context are fine). step6: article 330-380, research 330-380.
  From step 4 on, a passage is on life, society, nature or technology, has an argument or a turn, and marks its paragraphs by beginning a new line entry.
- `writing` (kind `write` only): the task, `prompt` (the mail or question to answer), `frame` (sentence starters, with `…` written as `...`), a `model`, `checks`
  (what to look for in one's own text, in Japanese, "〜が入っている" style). Lengths: step4 mail 40-50 words, opinion 50-60; step5 summary 25-35 (of a text of 130-160 words
  given in `prompt`), opinion 50-60; step6 summary 45-55 (text 140-170), opinion 80-100.
- `drill`: 10 cards. Japanese to say in English aloud within a few seconds. Natural spoken Japanese, but clear about who and when; a needed word the learner
  may not know goes in （） at the end. `alt`: the other natural answers a learner might well say (contractions, a synonym, another structure): **missing alternatives make a right
  learner feel wrong, so think hard**. `note`: only where a likely other wording would say something different.
- `quiz`: 8 for grammar and talk, 10 for words, read and write. Mix: grammar 4 `fill`, 1-2 `order`, 1 `reply`, 2 `listen`. words 6 `fill`, 1 `reply`, 3 `listen`. talk 5 `reply`, 3 `listen`.
  read 5-6 `read`, 2 `fill`, 2 `order`. write 3 `fill`, 3 `reply`, 2 `order`, 2 `listen`. Four choices each (a `listen` may have 3).
- `summary`: three lines that can stand alone, in the voice of the lesson.

## The one rule that matters most: exactly one answer fits

For every question try each other choice **in the sentence** and ask: could a native speaker say this, with the Japanese given (`ja`)? If yes, it is not a wrong choice.
Usual traps: present/past/future all fit without a time word; a/the; can/may/could; will/be going to; big/large; `at`/`in` a place; British/American differences;
American `Do you have` vs `Have you got`; collective nouns; singular they. In an `order` question list **every** valid order in `answers` (adverbs and time phrases move:
"On Sundays I…", "I … on Sundays"), or choose words that can only go one way. Tokens: join words where a
single word would give the answer away or allow another order, and write them in lower case except I and names; write `answers` with their capital, without the end mark, which goes in `end`.

Every choice but the answer has a `note` saying what it would mean or how it would sound (one or two short sentences). The answer has none; `why` explains it.
Refer to choices by their words, never by number. `ja` of a `fill` is shown from the start: it must make the answer certain.
`listen` is read aloud by the device's voice (`say`: one line per speaker or sentence): no numbers or names that a voice may garble, nothing decided by a sound two words share.
In a `listen` with English choices ask 「返事として合うのは？」. Spread the answers over the four places (no place more than half).

## Level and language

- Use only grammar taught up to this item (earlier items and steps) plus set phrases, except where the item teaches it. Words: common and concrete; at step 1 about the first 600,
  step 2 the first 1300, step 3 the first 2100, step 4 about 3600, step 5 about 4300, step 6 about 5100. Anything rarer is glossed.
- American spelling. Natural, contemporary, everyday English as spoken: read each sentence aloud in your head. Vary the people (Ken, Yuki, Emma, Mr. Brown, …), places and topics
  so that items do not repeat each other's sentences. A mix of adult life (work, shopping, trains, family, cooking) and things a child shares. No school-year talk. From step 4 on the scenes are grown up: work, neighbours,
  health, news, plans that go wrong; keep the wit.
- Japanese: plain and warm です・ます, short sentences, no jargon in the つかみ; a grammar term at most once, in passing, after the idea is clear. No dashes (—, ―), no "→" chains,
  no exclamation storms, no 「間違い」「不正解」「×」. Do not call the reader あなた when it can be left out.
- Everything is your own: never copy or closely follow sentences from tests, textbooks, songs, films or famous example sentences ("This is a pen." included). Never name a test.
- No real private people, no politics, religion or medicine advice, no brands.
- English fields: straight quotes and apostrophes, plain ASCII. JSON: 2-space indent; short objects may stay on one line.

## Before you finish

1. `node scripts/english-review.mjs check <step/item> ...` says ok.
2. Go through each question once more as a stranger: solve it without looking at the key, try every other choice, read every note for a false claim.
3. Do not set `reviewedAt`: someone else reviews. Do not run git, and touch no other file.
