#!/usr/bin/env node
// The English and Chinese text of the AI and data science book (/ai-ds): its lessons and its published problems, which are
// written in Japanese (src/tools/ai-ds/lessons.json, data/<unit>.json). Translations are made outside the repository, one file
// per language and unit, and this script checks them against the Japanese and writes what the pages load:
//
//   node scripts/ai-ds-translations.mjs extract <dir>            the Japanese to translate: <dir>/src/<unit>.lessons.json and
//                                                                <unit>.problems.json (published problems only)
//   node scripts/ai-ds-translations.mjs check <dir> [locale] [unit]   checks <dir>/<locale>/<unit>.{lessons,problems}.json
//   node scripts/ai-ds-translations.mjs build <dir>              checks every unit in en and zh, then writes
//                                                                src/tools/ai-ds/i18n/<locale>/{lessons,problems}/<unit>.json
//
// A translation has the Japanese's shape (as math's lessons, scripts/math-lessons-v2.mjs: the same steps, choices, where the
// answer is, demos, formulas, the きっちり marks in the page's form), keeps every TeX formula of the Japanese text it
// translates (words in \text{} aside), keeps a problem's choices' formulas and numbers as they are (the answer is still
// answerIndex), renders with KaTeX and has no kana left. Number warnings are printed but do not fail.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import katex from 'katex';
import { MARKERS, shapeProblems, shipped } from './math-lessons-v2.mjs';
import { AI_DS_CATALOG } from '../src/tools/ai-ds/catalog.ts';

const ROOT = new URL('../src/tools/ai-ds/', import.meta.url);
const OUT = new URL('i18n/', ROOT);
export const TRANSLATED = ['en', 'zh'];
const UNITS = AI_DS_CATALOG.map(unit => unit.id);

const readJson = url => JSON.parse(readFileSync(url, 'utf8'));
const jaLessons = () => readJson(new URL('lessons.json', ROOT));
const jaProblems = unit => readJson(new URL(`data/${unit}.json`, ROOT)).problems.filter(p => p.published);

// What a translator gets of a lesson: the page's text, the demos by id only, no example checks.
export function lessonSource(lesson) {
  return {
    hook: lesson.hook,
    steps: lesson.steps.map(({ heading, paragraphs, figures, demo, quick }) =>
      ({ heading, paragraphs, ...(figures ? { figures } : {}), demo: demo && { id: demo.id }, quick })),
    formal: lesson.formal.map(({ heading, fold, paragraphs, formulas, after, figures }) =>
      ({ heading, fold, paragraphs, ...(formulas ? { formulas } : {}), ...(after ? { after } : {}), ...(figures ? { figures } : {}) })),
    examples: lesson.examples.map(({ prompt, steps, answer, figure }) => ({ prompt, steps, answer, ...(figure ? { figure } : {}) })),
    summary: lesson.summary,
  };
}
const problemSource = problem => ({ question: problem.question, choices: problem.choices, explanation: problem.explanation });

function extract(dir) {
  const base = new URL(`file://${dir.replace(/\/?$/, '/')}src/`);
  mkdirSync(base, { recursive: true });
  const lessons = jaLessons();
  for (const unit of UNITS) {
    const mine = Object.fromEntries(Object.entries(lessons).filter(([key, l]) => key.startsWith(`${unit}/`) && l.reviewedAt)
      .map(([key, l]) => [key, lessonSource(l)]));
    writeFileSync(new URL(`${unit}.lessons.json`, base), `${JSON.stringify(mine, null, 2)}\n`);
    const problems = Object.fromEntries(jaProblems(unit).map(p => [p.id, problemSource(p)]));
    writeFileSync(new URL(`${unit}.problems.json`, base), `${JSON.stringify(problems, null, 2)}\n`);
  }
  console.log(`wrote ${UNITS.length} units to ${base.pathname}`);
}

// --- checks of one text against its Japanese ---

// A TeX formula as it must survive translation: words (\text{...}, \mathrm{...} with CJK) and spacing aside.
const normTex = tex => tex
  .replace(/\\(?:text|textrm|textbf)\{[^{}]*\}/g, '\\text{}')
  .replace(/\\(?:mathrm|operatorname)\{[^{}]*[\u3040-\u30ff\u3400-\u9fff][^{}]*\}/g, '\\text{}')
  .replace(/\\fallingdotseq/g, '\\approx')
  .replace(/\s+/g, '');
const texOf = text => [...text.matchAll(/\$([^$]+)\$/g)].map(match => normTex(match[1]));
const KANA = /[\u3040-\u30ff\uff66-\uff9f]/;
const CJK = /[\u3400-\u9fff]/g;
// Words the English may keep in Japanese: the exams' own names.
const EN_ALLOWED = /DS検定|G検定|E資格|検定|資格/g;
const numbersOf = text => (text.replace(/\$[^$]*\$/g, ' ').match(/\d+(?:[.,]\d+)*/g) ?? []).map(n => n.replace(/,/g, ''));

function render(tex, displayMode) {
  katex.renderToString(tex, { throwOnError: true, displayMode, strict: 'ignore' });
}

// Checks one translated string against its Japanese; pushes errors and warnings.
function checkText(where, ja, text, locale, { exactTex = false, errors, warnings }) {
  if (typeof text !== 'string' || !text.trim()) { errors.push(`${where}: missing or empty`); return; }
  if (KANA.test(text)) errors.push(`${where}: kana left: ${text.slice(0, 60)}`);
  if (locale === 'en') {
    const cjk = text.replace(EN_ALLOWED, '').match(CJK);
    if (cjk) errors.push(`${where}: CJK left in English (${cjk.slice(0, 5).join('')}): ${text.slice(0, 60)}`);
  }
  if ((text.match(/\$/g) ?? []).length % 2) { errors.push(`${where}: unbalanced $`); return; }
  for (const [, tex] of text.matchAll(/\$([^$]+)\$/g)) {
    try { render(tex, false); } catch (error) { errors.push(`${where}: ${tex}: ${error.message.slice(0, 100)}`); }
  }
  const want = texOf(ja), have = texOf(text);
  if (exactTex) {
    if (JSON.stringify(want) !== JSON.stringify(have)) errors.push(`${where}: formulas differ from the ja: ${JSON.stringify(want)} / ${JSON.stringify(have)}`);
  } else {
    const left = [...have];
    const missing = want.filter(tex => { const at = left.indexOf(tex); if (at < 0) return true; left.splice(at, 1); return false; });
    if (missing.length) errors.push(`${where}: formulas of the ja missing: ${missing.map(t => `$${t}$`).join(' ')}`);
  }
  const wantN = numbersOf(ja), haveN = numbersOf(text);
  const leftN = [...haveN];
  const missingN = wantN.filter(n => { const at = leftN.indexOf(n); if (at < 0) return true; leftN.splice(at, 1); return false; });
  if (missingN.length) (exactTex ? errors : warnings).push(`${where}: numbers of the ja not found: ${missingN.join(', ')}`);
}

function* lessonTexts(lesson) {
  yield ['hook.title', l => l.hook.title];
  for (let i = 0; i < lesson.hook.lead.length; i++) yield [`hook.lead[${i}]`, l => l.hook.lead[i]];
  for (const [n, step] of lesson.steps.entries()) {
    yield [`steps[${n}].heading`, l => l.steps[n].heading];
    for (let i = 0; i < step.paragraphs.length; i++) yield [`steps[${n}].paragraphs[${i}]`, l => l.steps[n].paragraphs[i]];
    for (const [i] of (step.figures ?? []).entries()) yield [`steps[${n}].figures[${i}].caption`, l => l.steps[n].figures?.[i]?.caption];
    yield [`steps[${n}].quick.q`, l => l.steps[n].quick.q];
    yield [`steps[${n}].quick.why`, l => l.steps[n].quick.why];
    yield [`steps[${n}].quick.answer`, l => l.steps[n].quick.answer, true];
    for (let i = 0; i < (step.quick.choices ?? []).length; i++) yield [`steps[${n}].quick.choices[${i}]`, l => l.steps[n].quick.choices?.[i], true];
  }
  for (const [n, section] of lesson.formal.entries()) {
    yield [`formal[${n}].heading`, l => l.formal[n].heading];
    for (let i = 0; i < section.paragraphs.length; i++) yield [`formal[${n}].paragraphs[${i}]`, l => l.formal[n].paragraphs[i]];
    for (let i = 0; i < (section.after ?? []).length; i++) yield [`formal[${n}].after[${i}]`, l => l.formal[n].after?.[i]];
    for (const [i] of (section.figures ?? []).entries()) yield [`formal[${n}].figures[${i}].caption`, l => l.formal[n].figures?.[i]?.caption];
  }
  for (const [n, example] of lesson.examples.entries()) {
    yield [`examples[${n}].prompt`, l => l.examples[n].prompt];
    for (let i = 0; i < example.steps.length; i++) yield [`examples[${n}].steps[${i}]`, l => l.examples[n].steps[i]];
    yield [`examples[${n}].answer`, l => l.examples[n].answer];
    if (example.figure) yield [`examples[${n}].figure.caption`, l => l.examples[n].figure?.caption];
  }
  for (let i = 0; i < lesson.summary.length; i++) yield [`summary[${i}]`, l => l.summary[i]];
}

// shipped() marks the きっちり paragraphs of both translations at once; for one language at a time, the other is this one's
// text with its marker words swapped for the other language's.
const other = locale => (locale === 'en' ? 'zh' : 'en');
const COLONS = { en: ': ', zh: '：' };
function asOther(lesson, locale) {
  const swap = text => {
    for (const words of Object.values(MARKERS)) {
      for (const word of [...words[locale]].sort((a, b) => b.length - a.length)) {
        const match = new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[：:]\\s*`).exec(text);
        if (match) return `${words[other(locale)][0]}${COLONS[other(locale)]}${text.slice(match[0].length)}`;
      }
    }
    return text;
  };
  return { ...lesson, formal: lesson.formal.map(s => ({ ...s, paragraphs: s.paragraphs.map(swap), ...(s.after ? { after: s.after.map(swap) } : {}) })) };
}

// Checks one unit in one language; returns { errors, warnings, lessons (as shipped), problems }.
export function checkUnit(dir, locale, unit) {
  const errors = [], warnings = [];
  const file = kind => new URL(`file://${dir.replace(/\/?$/, '/')}${locale}/${unit}.${kind}.json`);
  const ja = Object.fromEntries(Object.entries(jaLessons()).filter(([key, l]) => key.startsWith(`${unit}/`) && l.reviewedAt)
    .map(([key, l]) => [key, lessonSource(l)]));
  const out = { lessons: {}, problems: {} };
  // Lessons.
  if (!existsSync(file('lessons'))) errors.push(`${locale}/${unit}.lessons.json: missing`);
  else {
    let tr;
    try { tr = readJson(file('lessons')); } catch (error) { errors.push(`${locale}/${unit}.lessons.json: ${error.message}`); }
    if (tr) {
      const missing = Object.keys(ja).filter(key => !tr[key]), extra = Object.keys(tr).filter(key => !ja[key]);
      if (missing.length) errors.push(`${locale} lessons missing: ${missing.join(', ')}`);
      if (extra.length) errors.push(`${locale} lessons not in ja: ${extra.join(', ')}`);
      for (const key of Object.keys(ja).filter(key => tr[key])) {
        // shapeProblems wants all three languages; give it the translation twice.
        const shape = shapeProblems(key, { ja: ja[key], en: tr[key], zh: tr[key] });
        if (shape.length) { errors.push(...shape.map(p => `${locale} ${p}`)); continue; }
        for (const [where, get, exactTex] of lessonTexts(ja[key])) {
          checkText(`${locale} ${key} ${where}`, get(ja[key]), get(tr[key]), locale, { exactTex: !!exactTex, errors, warnings });
        }
        tr[key].formal.forEach((section, n) => (section.formulas ?? []).forEach(tex => {
          try { render(tex, true); } catch (error) { errors.push(`${locale} ${key} formal[${n}]: ${tex}: ${error.message.slice(0, 100)}`); }
          if (KANA.test(tex)) errors.push(`${locale} ${key} formal[${n}]: kana left in a formula: ${tex}`);
        }));
        try {
          out.lessons[key] = shipped(key, { ja: ja[key], [locale]: tr[key], [other(locale)]: asOther(tr[key], locale) }, jaLessons()[key].reviewedAt)[locale];
        } catch (error) { errors.push(`${locale} ${error.message}`); }
      }
    }
  }
  // Problems.
  if (!existsSync(file('problems'))) errors.push(`${locale}/${unit}.problems.json: missing`);
  else {
    let tr;
    try { tr = readJson(file('problems')); } catch (error) { errors.push(`${locale}/${unit}.problems.json: ${error.message}`); }
    if (tr) {
      const problems = jaProblems(unit);
      const ids = problems.map(p => p.id);
      const missing = ids.filter(id => !tr[id]), extra = Object.keys(tr).filter(id => !ids.includes(id));
      if (missing.length) errors.push(`${locale} problems missing: ${missing.join(', ')}`);
      if (extra.length) errors.push(`${locale} problems not in ja: ${extra.join(', ')}`);
      for (const p of problems.filter(p => tr[p.id])) {
        const t = tr[p.id];
        const where = `${locale} ${p.id}`;
        if (!Array.isArray(t.choices) || t.choices.length !== 4) { errors.push(`${where}: four choices`); continue; }
        if (new Set(t.choices).size !== 4) errors.push(`${where}: two choices read the same`);
        checkText(`${where} question`, p.question, t.question, locale, { errors, warnings });
        checkText(`${where} explanation`, p.explanation, t.explanation, locale, { errors, warnings });
        p.choices.forEach((choice, i) => checkText(`${where} choices[${i}]`, choice, t.choices[i], locale, { exactTex: true, errors, warnings }));
        out.problems[p.id] = { question: t.question, choices: t.choices, explanation: t.explanation };
      }
    }
  }
  return { errors, warnings, ...out };
}

function check(dir, locales, units) {
  let failed = 0;
  for (const locale of locales) for (const unit of units) {
    const { errors, warnings } = checkUnit(dir, locale, unit);
    for (const w of warnings) console.log(`warning: ${w}`);
    for (const e of errors) console.log(`ERROR: ${e}`);
    console.log(`${locale}/${unit}: ${errors.length} error(s), ${warnings.length} warning(s)`);
    failed += errors.length;
  }
  return failed;
}

function build(dir) {
  const results = {};
  let failed = 0;
  for (const locale of TRANSLATED) for (const unit of UNITS) {
    const result = checkUnit(dir, locale, unit);
    for (const e of result.errors) console.log(`ERROR: ${e}`);
    failed += result.errors.length;
    (results[locale] ??= {})[unit] = result;
  }
  if (failed) { console.error(`${failed} error(s); nothing written`); process.exit(1); }
  rmSync(OUT, { recursive: true, force: true });
  let bytes = 0;
  for (const locale of TRANSLATED) for (const kind of ['lessons', 'problems']) {
    mkdirSync(new URL(`${locale}/${kind}/`, OUT), { recursive: true });
    for (const unit of UNITS) {
      const text = `${JSON.stringify(results[locale][unit][kind], null, 2)}\n`;
      bytes += Buffer.byteLength(text);
      writeFileSync(new URL(`${locale}/${kind}/${unit}.json`, OUT), text);
    }
  }
  console.log(`wrote ${TRANSLATED.join(', ')} × ${UNITS.length} units (${(bytes / 1e6).toFixed(2)} MB) to src/tools/ai-ds/i18n/`);
}

function main() {
  const [command, dir, ...rest] = process.argv.slice(2);
  if (!dir || !['extract', 'check', 'build'].includes(command)) {
    console.error('usage: node scripts/ai-ds-translations.mjs extract|check|build <dir> [locale] [unit]');
    process.exit(2);
  }
  if (command === 'extract') return extract(dir);
  if (command === 'build') return build(dir);
  const locales = rest[0] ? [rest[0]] : TRANSLATED;
  const units = rest[1] ? [rest[1]] : UNITS.filter(unit => locales.some(locale => existsSync(`${dir}/${locale}/${unit}.lessons.json`)));
  process.exit(check(dir, locales, units) ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();

