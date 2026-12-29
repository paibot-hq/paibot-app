// col and colrm: what a printer would leave on the paper of text that moves back over itself (man pages through a pipe).
import { charWidth, linesOf, options, plain, textPrograms, textWidth } from './text-lib.ts';
import { Usage, type Ctx } from '../shell.ts';

const ABOUT = { usage: '[options]', does: '行の中で戻って重ね打ちした文字を、直します（man ls | col -b のように使う）。', version: 'util-linux) 2.39.3|2.37.4', tail: "Try 'col --help' for more information.\n" };
async function col(ctx: Ctx, args: string[]): Promise<number> {
  const o = options(ctx, args, ['b|no-backspaces', 'f|fine', 'p|pass', 'h|tabs', 'x|spaces', 'l|lines=', 'H', 'V'], { ...ABOUT, words: { b: '重ね打ちのうち、最後の字だけを残す', x: 'タブを空白にする', h: '空白をタブにする（もともとこうなっている）', f: '半行の送りを許す', p: '分からない制御文字をそのまま出す', l: 'ためておく行の数' } });
  if (o.rest.length) throw new Usage(`col: bad usage\n${ABOUT.tail}`);
  const last = o.has('b'), spaces = o.has('x'), text = await ctx.in.all();
  let out = '';
  for (const line of linesOf(text)) {
    // Each character printed, with the column it stands in.
    const marks: { at: number; c: string }[] = [];
    let at = 0;
    for (const c of line) {
      if (c === '\b') { const under = marks.findLast(mark => mark.at + charWidth(mark.c) === at); at = Math.max(0, at - (under ? charWidth(under.c) : 1)); continue; }
      if (c === '\r') { at = 0; continue; }
      if (c === '\t') { at = (at >> 3) + 1 << 3; continue; }
      if (c === ' ') { at++; continue; }
      if (c < ' ' || c === '\x7f') { if (o.has('p')) marks.push({ at, c }); continue; }
      marks.push({ at, c }); at += charWidth(c);
    }
    marks.sort((a, b) => a.at - b.at);
    let row = '', here = 0;
    marks.forEach((mark, i) => {
      if (last && marks[i + 1]?.at === mark.at) return;
      if (mark.at < here) { row += '\b'.repeat(here - mark.at); here = mark.at; }
      if (!spaces && mark.at - here > 1) for (let stop = (here >> 3) + 1 << 3; stop <= mark.at; stop += 8) { row += '\t'; here = stop; }
      row += ' '.repeat(mark.at - here) + mark.c;
      here = mark.at + charWidth(mark.c);
    });
    out += `${row}\n`;
  }
  ctx.out(out);
  return 0;
}
// Takes columns out of each line.
async function colrm(ctx: Ctx, args: string[]): Promise<number> {
  const { rest } = options(ctx, args, [], { usage: '[startcol [endcol]]', does: '行から、決めた桁を取り除きます。', version: 'util-linux) 2.39.3|2.37.4' });
  const wrong = rest.findIndex(arg => !/^\d+$/.test(arg));
  if (wrong >= 0) throw plain(ctx, `${wrong ? 'second' : 'first'} argument: '${rest[wrong]}'`);
  const [from = Infinity, to = Infinity] = rest.map(Number);
  for (const line of linesOf(await ctx.in.all())) { let at = 0, row = ''; for (const c of line) { at += textWidth(c); if (at < from || at > to) row += c; } ctx.out(`${row}\n`); }
  return 0;
}
textPrograms({ col, colrm });
