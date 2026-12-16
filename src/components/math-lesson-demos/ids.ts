// A math lesson step's demo id (src/data/lessons-v2, steps[].demo.id), apart from ./index.tsx so that the tests
// (tests/unit/math-lessons-v2.test.mjs) can use it:
// - "<unit>/<item>:<name>": math's own, exported as `demos[name]` from ./<unit>/<item>.tsx (as the ai-ds lesson demos);
// - "ai-ds:<id>": an ai-ds lesson demo ("ai-ds:<unit>/<item>:<name>") or an ai-ds item's demo ("ai-ds:site:<unit>/<item>"),
//   drawn by src/tools/ai-ds/lesson-demos;
// - "lab:<tool>": a site tool the lesson points to (not drawn yet).
export type MathLessonDemoId =
  | { kind: 'math'; file: string; name: string }
  | { kind: 'ai-ds'; id: string }
  | { kind: 'lab'; tool: string };

export function mathLessonDemoId(id: string): MathLessonDemoId | null {
  if (id.startsWith('ai-ds:')) return { kind: 'ai-ds', id: id.slice('ai-ds:'.length) };
  if (id.startsWith('lab:')) return { kind: 'lab', tool: id.slice('lab:'.length) };
  const match = /^([a-z0-9-]+)\/([a-z0-9-]+):([a-z0-9:-]+)$/.exec(id);
  return match ? { kind: 'math', file: `./${match[1]}/${match[2]}.tsx`, name: match[3] } : null;
}
