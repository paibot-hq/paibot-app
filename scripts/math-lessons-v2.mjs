#!/usr/bin/env node
// Builds the two-layer math lessons the item pages show (src/data/lessons-v2/<locale>/<unit>.json, {"unit/item": lesson} as
// lib/practice.ts PracticeLesson, drawn by components/practice/lesson.tsx) from the three merged files the writers hand over,
// one per language with the same keys and shape:
//
//   node scripts/math-lessons-v2.mjs <ja.json> <en.json> <zh.json> [--reviewed-at YYYY-MM-DD] [--check]
//
// It checks that the translations have the ja lesson's shape (what tests/unit/math-lessons-v2.test.mjs checks again on the
// output), then writes each language's lessons with:
// - the paragraph markers of the きっちり layer in one form per language: a translation says "a common mix-up" or "See the
//   derivation" here and there where the ja says 取り違えやすい点 or 導出を見る; the page knows "Common mistake:", "Derivation:",
//   "Going further:" (en) and "易错点：", "推导：", "拓展：" (zh), so a marked ja paragraph's translation starts with those;
// - `back` on a section whose ja first paragraph starts "さっき" (the page sets it off; the translations' words differ);
// - only what the page shows: no demo `spec`, no example `check` or `formula` (scripts and reviewers read the source files);
// - `reviewedAt` (today, or --reviewed-at). --check writes nothing.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { MATH_CATALOG } from '../src/lib/math-catalog.ts';

const LOCALES = ['ja', 'en', 'zh'];
const OUT = new URL('../src/data/lessons-v2/', import.meta.url);

// The marker words: ja's, and what each translation writes for them (the first is the one kept).
export const MARKERS = {
  trap: { ja: ['取り違えやすい点'], en: ['Common mistake', 'A common mistake', 'A common mix-up', 'Common mix-up'], zh: ['易错点', '容易弄错的地方', '容易混淆的地方', '容易出错的地方'] },
  derivation: { ja: ['導出を見る'], en: ['Derivation', 'Show the derivation', 'See the derivation', 'Seeing the derivation'], zh: ['推导', '看推导', '看看推导', '推导过程'] },
  advanced: { ja: ['発展'], en: ['Going further'], zh: ['拓展'] },
};
const COLON = { ja: '：', en: ':', zh: '：' };
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const markerOf = (locale, text) => {
  for (const [kind, words] of Object.entries(MARKERS)) {
    // Longest first, so that "A common mistake" is not read as "Common mistake" with something before it.
    for (const word of [...words[locale]].sort((a, b) => b.length - a.length)) {
      const match = new RegExp(`^${escape(word)}\\s*[：:]\\s*`).exec(text);
      if (match) return { kind, length: match[0].length };
    }
  }
  return null;
};

// Every way the translations must match the ja lesson; returns what does not.
export function shapeProblems(key, lessons) {
  const problems = [];
  const ja = lessons.ja;
  const same = (where, f) => {
    const values = LOCALES.map(locale => JSON.stringify(f(lessons[locale])));
    if (values.some(value => value !== values[0])) problems.push(`${key} ${where}: ${LOCALES.map((l, i) => `${l} ${values[i]}`).join(' / ')}`);
  };
  // A figure's drawing, without the words a translation changes (the caption, the curves' and points' labels).
  const drawing = figure => figure && JSON.parse(JSON.stringify({ ...figure, caption: undefined }, (name, value) => name === 'label' ? undefined : value));
  // A display formula without words (no \text) is the same in every language, but for ≒, which only Japanese writes.
  const formulas = (l, n) => (l.formal[n].formulas ?? []).map((formula, at) => /\\text/.test(ja.formal[n].formulas[at])
    ? '(words)' : formula.replace(/\\fallingdotseq/g, '\\approx'));
  same('steps', l => l.steps.length);
  same('formal', l => l.formal.length);
  same('examples', l => l.examples.length);
  same('summary', l => l.summary.length);
  same('hook.lead', l => l.hook.lead.length);
  ja.steps.forEach((_, n) => {
    const at = l => l.steps[n];
    same(`steps[${n}].paragraphs`, l => at(l).paragraphs.length);
    same(`steps[${n}].demo`, l => at(l).demo?.id ?? null);
    same(`steps[${n}].figures`, l => (at(l).figures ?? []).map(drawing));
    same(`steps[${n}].quick.choices`, l => at(l).quick.choices?.length ?? null);
    same(`steps[${n}].quick.answer`, l => at(l).quick.choices ? at(l).quick.choices.indexOf(at(l).quick.answer) : at(l).quick.answer);
  });
  ja.formal.forEach((_, n) => {
    const at = l => l.formal[n];
    same(`formal[${n}].fold`, l => at(l).fold);
    same(`formal[${n}].paragraphs`, l => at(l).paragraphs.length);
    same(`formal[${n}].after`, l => at(l).after?.length ?? 0);
    same(`formal[${n}].formulas`, l => formulas(l, n));
    same(`formal[${n}].figures`, l => (at(l).figures ?? []).map(drawing));
  });
  ja.examples.forEach((_, n) => {
    const at = l => l.examples[n];
    same(`examples[${n}].steps`, l => at(l).steps.length);
    same(`examples[${n}].figure`, l => drawing(at(l).figure) ?? null);
  });
  return problems;
}

// The markers of one formal paragraph in every language: the ja one decides; returns the translations' text with the marker
// in its one form, or throws.
function markParagraph(where, texts) {
  const ja = markerOf('ja', texts.ja);
  const out = { ja: texts.ja };
  for (const locale of ['en', 'zh']) {
    const found = markerOf(locale, texts[locale]);
    if (!ja) {
      if (found) throw new Error(`${where}.${locale}: starts with a marker the ja does not have: ${texts[locale].slice(0, 40)}`);
      out[locale] = texts[locale];
    } else if (!found || found.kind !== ja.kind) {
      throw new Error(`${where}.${locale}: the ja is marked ${ja.kind}, the translation starts ${JSON.stringify(texts[locale].slice(0, 40))}`);
    } else {
      out[locale] = `${MARKERS[ja.kind][locale][0]}${COLON[locale]}${locale === 'en' ? ' ' : ''}${texts[locale].slice(found.length)}`;
    }
  }
  return out;
}

// One lesson in every language, as the page gets it.
export function shipped(key, lessons, reviewedAt) {
  const out = {};
  for (const locale of LOCALES) {
    const lesson = lessons[locale];
    out[locale] = {
      hook: lesson.hook,
      steps: lesson.steps.map(({ heading, paragraphs, figures, demo, quick }) => ({
        heading, paragraphs, ...(figures?.length ? { figures } : {}), demo: demo && { id: demo.id }, quick,
      })),
      formal: lesson.formal.map(({ heading, fold, paragraphs, formulas, after, figures }) => ({
        heading, fold, paragraphs, ...(formulas?.length ? { formulas } : {}), ...(after?.length ? { after } : {}), ...(figures?.length ? { figures } : {}),
      })),
      examples: lesson.examples.map(({ prompt, steps, answer, figure }) => ({ prompt, steps, answer, ...(figure ? { figure } : {}) })),
      summary: lesson.summary,
      reviewedAt,
    };
  }
  lessons.ja.formal.forEach((section, n) => {
    const where = `${key} formal[${n}]`;
    for (const part of ['paragraphs', 'after']) {
      (section[part] ?? []).forEach((_, at) => {
        const marked = markParagraph(`${where}.${part}[${at}]`, Object.fromEntries(LOCALES.map(l => [l, lessons[l].formal[n][part][at]])));
        for (const locale of LOCALES) out[locale].formal[n][part][at] = marked[locale];
      });
    }
    if (section.paragraphs[0]?.startsWith('さっき')) for (const locale of LOCALES) out[locale].formal[n].back = true;
  });
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const option = name => { const at = args.indexOf(name); return at < 0 ? undefined : args.splice(at, 2)[1]; };
  const reviewedAt = option('--reviewed-at') ?? new Date().toISOString().slice(0, 10);
  const checkOnly = args.includes('--check');
  const files = args.filter(arg => !arg.startsWith('--'));
  if (files.length !== 3 || !/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt)) {
    console.error('usage: node scripts/math-lessons-v2.mjs <ja.json> <en.json> <zh.json> [--reviewed-at YYYY-MM-DD] [--check]');
    process.exit(2);
  }
  const sources = Object.fromEntries(LOCALES.map((locale, i) => [locale, JSON.parse(readFileSync(files[i], 'utf8'))]));
  const items = new Set(MATH_CATALOG.flatMap(unit => unit.items.map(item => `${unit.id}/${item.id}`)));
  const problems = [];
  const keys = Object.keys(sources.ja);
  for (const locale of ['en', 'zh']) {
    const missing = keys.filter(key => !sources[locale][key]), extra = Object.keys(sources[locale]).filter(key => !sources.ja[key]);
    if (missing.length || extra.length) problems.push(`${locale}: missing ${missing.join(', ') || 'none'}; not in ja ${extra.join(', ') || 'none'}`);
  }
  const byLocale = Object.fromEntries(LOCALES.map(locale => [locale, {}]));
  for (const key of keys) {
    if (!items.has(key)) { problems.push(`${key}: not a learning item`); continue; }
    const lessons = Object.fromEntries(LOCALES.map(locale => [locale, sources[locale][key]]));
    if (LOCALES.some(locale => !lessons[locale])) continue;
    const found = shapeProblems(key, lessons);
    if (found.length) { problems.push(...found); continue; }
    try {
      const out = shipped(key, lessons, reviewedAt);
      const unit = key.split('/')[0];
      for (const locale of LOCALES) (byLocale[locale][unit] ??= {})[key] = out[locale];
    } catch (error) { problems.push(error.message); }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`${problems.length} problem(s); nothing written`);
    process.exit(1);
  }
  const units = Object.keys(byLocale.ja);
  if (checkOnly) { console.log(`OK: ${keys.length} lessons in ${units.length} units, ja/en/zh`); return; }
  rmSync(OUT, { recursive: true, force: true });
  let bytes = 0;
  for (const locale of LOCALES) {
    mkdirSync(new URL(`${locale}/`, OUT), { recursive: true });
    for (const [unit, lessons] of Object.entries(byLocale[locale])) {
      const text = `${JSON.stringify(lessons, null, 2)}\n`;
      bytes += Buffer.byteLength(text);
      writeFileSync(new URL(`${locale}/${unit}.json`, OUT), text);
    }
  }
  console.log(`wrote ${keys.length} lessons × 3 languages in ${units.length} units (${(bytes / 1e6).toFixed(2)} MB), reviewedAt ${reviewedAt}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
