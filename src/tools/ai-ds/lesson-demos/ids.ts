// A lesson step's demo id: "site:<unit>/<item>" shows the demo made before the two-layer lessons (../item-demos.tsx);
// "<unit>/<item>:<name>" is a new one, exported as `name` from ./<unit>/<item>.tsx. Apart from ./index.tsx so that the
// tests (../lesson-demos.test.mjs) can use it.

// "unit/item:name" → its file and name; null for an id of another form.
export function lessonDemoFile(id: string) {
  const match = /^([a-z0-9-]+)\/([a-z0-9-]+):([a-z0-9:-]+)$/.exec(id);
  return match ? { file: `./${match[1]}/${match[2]}.tsx`, name: match[3] } : null;
}
