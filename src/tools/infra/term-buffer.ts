// What a terminal shows of the text written to it: lines of coloured pieces. Knows the few control codes the practice shell's
// commands print: colours, carriage return, backspace, tabs, clearing a line or the screen.
export interface Style { fg?: string; bg?: string; bold?: boolean; dim?: boolean; underline?: boolean; reverse?: boolean }
export interface Cell { ch: string; style: Style | null }
export interface Piece { text: string; style: Style | null }

const COLOURS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const LIMIT = 1500;

export class TermBuffer {
  lines: Cell[][] = [[]];
  col = 0;
  style: Style | null = null;
  private rest = '';

  write(text: string) {
    const input = this.rest + text;
    this.rest = '';
    for (let i = 0; i < input.length;) {
      const c = input[i];
      if (c === '\x1b') {
        const m = /^\x1b(?:\[([0-9;?]*)([a-zA-Z])|\][^\x07\x1b]*(?:\x07|\x1b\\)|[()][A-Z0-9]|[=>78c])/.exec(input.slice(i, i + 4096));
        if (!m) { if (input.length - i < 64) { this.rest = input.slice(i); return; } i++; continue; }
        if (m[2]) this.control(m[2], m[1]);
        i += m[0].length;
        continue;
      }
      const point = input.codePointAt(i)!;
      const ch = String.fromCodePoint(point);
      i += ch.length;
      const line = this.lines[this.lines.length - 1];
      if (ch === '\n') { this.lines.push([]); this.col = 0; if (this.lines.length > LIMIT) this.lines.splice(0, this.lines.length - LIMIT); }
      else if (ch === '\r') this.col = 0;
      else if (ch === '\b') this.col = Math.max(0, this.col - 1);
      else if (ch === '\t') { const to = (Math.floor(this.width(line, this.col) / 8) + 1) * 8 - this.width(line, this.col); for (let n = 0; n < to; n++) this.put(' '); }
      else if (point >= 0x20 && point !== 0x7f) this.put(point >= 0xd800 && point <= 0xdfff ? '\ufffd' : ch); // a byte that is no character
    }
  }
  private width(line: Cell[], col: number) { return line.slice(0, col).reduce((n, cell) => n + (isWide(cell.ch) ? 2 : 1), 0); }
  private put(ch: string) {
    const line = this.lines[this.lines.length - 1];
    while (line.length < this.col) line.push({ ch: ' ', style: null });
    line[this.col++] = { ch, style: this.style };
  }
  private control(code: string, args: string) {
    const line = this.lines[this.lines.length - 1];
    if (code === 'K') { if (args === '1') for (let i = 0; i < this.col && i < line.length; i++) line[i] = { ch: ' ', style: null }; else if (args === '2') line.length = 0; else line.length = Math.min(line.length, this.col); }
    else if (code === 'J' && (args === '2' || args === '3')) { this.lines = [[]]; this.col = 0; }
    else if (code === 'H') { if (this.lines.length === 1 && !this.lines[0].length) this.col = 0; }
    else if (code === 'C') this.col += Number(args || 1);
    else if (code === 'D') this.col = Math.max(0, this.col - Number(args || 1));
    else if (code === 'G') this.col = Number(args || 1) - 1;
    else if (code === 'm') this.style = sgr(this.style, args);
  }
}

export function sgr(old: Style | null, args: string): Style | null {
  let style: Style = { ...old };
  const codes = (args || '0').split(';').map(Number);
  for (let i = 0; i < codes.length; i++) {
    const n = codes[i];
    if (n === 0) style = {};
    else if (n === 1) style.bold = true;
    else if (n === 2) style.dim = true;
    else if (n === 4) style.underline = true;
    else if (n === 7) style.reverse = true;
    else if (n === 22) { delete style.bold; delete style.dim; }
    else if (n === 24) delete style.underline;
    else if (n === 27) delete style.reverse;
    else if (n >= 30 && n <= 37) style.fg = COLOURS[n - 30];
    else if (n >= 90 && n <= 97) style.fg = COLOURS[n - 90];
    else if (n >= 40 && n <= 47) style.bg = COLOURS[n - 40];
    else if (n === 39) delete style.fg;
    else if (n === 49) delete style.bg;
    else if (n === 38 || n === 48) i += codes[i + 1] === 5 ? 2 : 4;
  }
  return Object.keys(style).length ? style : null;
}

// A line as pieces of one style each.
export function pieces(line: readonly Cell[]): Piece[] {
  const out: Piece[] = [];
  for (const cell of line) {
    const last = out.at(-1);
    if (last && last.style === cell.style) last.text += cell.ch; else out.push({ text: cell.ch, style: cell.style });
  }
  return out;
}
// A program's screen line (vi, less) with colour codes inside, as pieces.
export function screenPieces(text: string): Piece[] { const buffer = new TermBuffer(); buffer.write(text); return pieces(buffer.lines[0]); }

export const isWide = (ch: string) => /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch) || (ch.codePointAt(0) ?? 0) >= 0x1f300;
