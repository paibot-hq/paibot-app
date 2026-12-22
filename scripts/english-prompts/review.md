# Reviewing English items

Someone else wrote these items of `/english` (`src/tools/english/data/<step>/<item>.json`). You are the second pair of eyes: a native-level editor of English who teaches
Japanese learners. The brief the writer had is `scripts/english-prompts/write.md`, the model `src/tools/english/data/step1/be-verb.json`; read both. For each item, in this order:

1. **Blind.** `node scripts/english-review.mjs blind <step/item>`, before opening the file. Solve every question from what is shown. For each choice you reject, try hard to make it fit:
   could a native speaker say it, with that Japanese? For `order`, look for every valid order of the words. Write your answers as a JSON array (the choice's text; for `order` the whole sentence)
   and run `grade`. Any difference, and any second choice that could fit, is a fault in the question: repair the question (change the sentence, the Japanese or the choice), do not argue it away.
2. **Read.** Open the file and check each sentence:
   - English: natural, current, correct, at the item's level (only grammar taught up to it, see `catalog.ts`)?
   - Japanese: means the same as the English, natural, says who and when?
   - Every `note`: is it **true**? Does the sentence with that choice really mean, or sound like, what it says? This is the heart of the site; a false claim here is the worst fault.
   - Every explanation: true without exceptions, or worded so that it is? No made-up rules.
   - `alt` in the drill: add natural answers that are missing; remove any that means something else.
   - `words`: the translation is the everyday one and the example shows it.
   - `passage`: facts true, answers to the questions really in the text.
   - Voice: "say it this way and it means this", never a scolding; no dashes, no 「間違い」「不正解」; not dull. Rewrite flat explanations.
   - No sentence taken from a test, a textbook, a song or a film as far as you can tell.
3. **Repair** faults in the file yourself, small and exact. Solve anew any question you changed.
4. `node scripts/english-review.mjs pass <step/item>` when, and only when, you would put your name to it.

Do not run git, and touch no other file. Report, per item, in one line: what you changed (or nothing), and anything you are not sure of.
