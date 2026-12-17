// Checking a typed answer to a lesson's quick check (components/practice/lesson.tsx). The answer is a short value, in practice
// a number: what the learner types is read as a number when it can be (full-width digits, a minus sign of any kind, spaces, a
// fraction "4/5" and a percentage "80%" allowed) and compared within a relative 0.1%; anything else is compared as text, after
// the same normalising.

// Full-width letters and digits become ASCII (NFKC), every minus-like dash becomes "-", spaces go, and "，" "、" become ",".
export function normaliseAnswer(text: string): string {
  return text.normalize('NFKC').replace(/[−‐‑‒–—―ー]/g, '-').replace(/\s+/g, '').replace(/[，、]/g, ',');
}

// The number a typed answer stands for, with whether it was written as a percentage; null when it is not a number.
export function parseAnswerNumber(text: string): { value: number; percent: boolean } | null {
  let t = normaliseAnswer(text);
  const percent = /%$/.test(t);
  if (percent) t = t.slice(0, -1);
  // A thousands separator ("1,000") is dropped; a comma anywhere else is not a number.
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  const fraction = /^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(t);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : { value: Number(fraction[1]) / denominator, percent };
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? { value: Number(t), percent } : null;
}

const close = (x: number, target: number) => Math.abs(x - target) <= 1e-3 * Math.max(Math.abs(target), 1e-9);

// 'right', 'wrong', or 'not-a-number' when the answer is a number and what was typed is not one (nothing is judged then).
export function judgeAnswer(input: string, answer: string): 'right' | 'wrong' | 'not-a-number' {
  const target = parseAnswerNumber(answer);
  if (target) {
    const typed = parseAnswerNumber(input);
    if (!typed) return 'not-a-number';
    const value = target.percent ? target.value / 100 : target.value;
    // "80%" is right for 0.8, and for an answer asked in percent ("95") as well.
    const ok = close(typed.value, target.value) || close(typed.percent ? typed.value / 100 : typed.value, value);
    return ok ? 'right' : 'wrong';
  }
  return normaliseAnswer(input) === normaliseAnswer(answer) ? 'right' : 'wrong';
}
