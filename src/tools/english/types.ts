// English lessons (/english): step (level) → item. An item is one file, data/<step>/<item>.json, and holds a short lesson, a
// Japanese-to-English speaking drill and a quiz. Text for the reader is Japanese. In any text, [square brackets] mark the part to
// look at (drawn highlighted, left out when read aloud: lib in ./text.ts).

// One way of saying it in the "say it another way" widget: what the sentence says, and what it sounds like to a listener.
export interface EnglishVariant {
  // The words on the button.
  label: string;
  en: string;
  // What it means to the listener.
  ja: string;
  note?: string;
  // A few emoji that draw the meaning.
  pic?: string;
  // The form is off (people may still understand): shown as such, never as plain "wrong".
  odd?: boolean;
}

export interface EnglishQuick { q: string; choices: string[]; answer: string; why: string }

export interface EnglishLessonStep {
  heading: string;
  paragraphs: string[];
  compare?: { lead?: string; variants: EnglishVariant[] };
  quick: EnglishQuick;
}

export interface EnglishWord { en: string; ja: string; pic?: string; ex: string; exJa: string }

// A text to read (a notice, an e-mail, a story) or a conversation, a line at a time with its translation.
export interface EnglishPassage {
  kind: 'notice' | 'mail' | 'story' | 'talk';
  title: string;
  lines: { en: string; ja: string; who?: string }[];
}

// Japanese → English, said aloud. `alt`: other answers that say the same. `note`: what a likely other wording would mean.
export interface EnglishDrill { ja: string; en: string; alt?: string[]; note?: string }

// A choice other than the answer says what the sentence would mean, or how it would sound, with it.
export interface EnglishChoice { text: string; note?: string }
interface Choices { choices: EnglishChoice[]; answer: string; why: string }
export type EnglishQuestion =
  // A sentence with one blank (___) and what the speaker wants to say.
  | ({ type: 'fill'; en: string; ja: string } & Choices)
  // A conversation with one blank, a word or a whole line.
  | ({ type: 'reply'; lines: { who: string; en: string; ja: string }[] } & Choices)
  // Words to put in order; every order that is right is listed, without the end mark, which is `end`.
  | { type: 'order'; ja: string; tokens: string[]; answers: string[]; end: '.' | '?' | '!'; why: string }
  // A sentence or a short conversation to hear, then what it says (choices in Japanese) or the reply to it (choices in English).
  | ({ type: 'listen'; say: string[]; ja: string; q: string } & Choices)
  // A question about the item's passage.
  | ({ type: 'read'; q: string; qJa: string } & Choices);

// A piece to write by oneself, with a model and things to check.
export interface EnglishWriting {
  task: string;
  prompt?: { en: string; ja: string }[];
  frame: { en: string; ja: string }[];
  model: { en: string; ja: string }[];
  checks: string[];
}

export interface EnglishItemContent {
  hook: { title: string; lead: string[]; pic?: string };
  steps: EnglishLessonStep[];
  words?: EnglishWord[];
  passage?: EnglishPassage;
  writing?: EnglishWriting;
  drill: EnglishDrill[];
  quiz: EnglishQuestion[];
  summary: string[];
  // The day someone other than the writer solved the quiz blind and passed the text. Without it the item is not shown.
  reviewedAt?: string;
}
