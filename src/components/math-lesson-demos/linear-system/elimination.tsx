import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { fracAbs, poly } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Label, Mat, Plane, f, frame, lineAcross, useLoc, type Frame, type T3 } from '../linear-function/kit/plane';
import { C_CHOICES, K_CHOICES, START, WALK, apply, isRref, opText, qNum, qText, sameOp, tooBig, type Aug, type Op, type Row } from './elimination-math';

// linear-system/elimination, step 1 (lines): the augmented matrix of x + 2y = 1, 3x + y = 8, changed by row operations
// chosen below; the two equations as lines (① blue, ② orange) turn, but their intersection (3, −1) stays put.

const W = {
  title: { ja: '行基本変形をしても、交点は動かない', en: 'Row operations move the lines, not their intersection', zh: '做初等行变换，交点不动' },
  fig: { ja: '2本の式が表す直線と交点', en: 'The lines of the two equations and their intersection', zh: '两个方程表示的直线与交点' },
  row: { ja: '対象の行', en: 'Row', zh: '要变换的行' },
  kind: { ja: '操作', en: 'Operation', zh: '操作' },
  swap: { ja: '入れかえ', en: 'Swap', zh: '交换' },
  scale: { ja: 'k 倍', en: 'Multiply by k', zh: '乘 k' },
  add: { ja: 'もう一方の行の c 倍を足す', en: 'Add c times the other row', zh: '加上另一行的 c 倍' },
  run: { ja: '実行', en: 'Apply', zh: '执行' },
  undo: { ja: '1つ戻す', en: 'Undo', zh: '撤销一步' },
  reset: { ja: '最初に戻す', en: 'Start over', zh: '回到最初' },
  walk: { ja: '掃き出しを1手ずつ', en: 'Eliminate step by step', zh: '逐步消元' },
  last: { ja: '直前の操作', en: 'Last operation', zh: '上一步操作' },
  stays: { ja: '交点は (3, −1) のまま', en: 'The intersection stays at (3, −1)', zh: '交点仍是 (3, −1)' },
  rref: { ja: '簡約階段形：x = 3, y = −1', en: 'Reduced row echelon form: x = 3, y = −1', zh: '行最简形，x = 3, y = −1' },
  big: { ja: '数が大きくなりすぎるので、1つ戻してください', en: 'The numbers would get too big; undo a step', zh: '数会变得太大，请撤销一步' },
} satisfies Record<string, T3>;
type Kind = 'swap' | 'scale' | 'add';

const eqText = (r: Row) => `${poly([[qNum(r[0]), 'x'], [qNum(r[1]), 'y']], fracAbs)} = ${qText(r[2])}`;

// Where the line a x + b y = c leaves the window to the right (or at the top or bottom), 12px inside.
function labelAt(fr: Frame, r: Row): [number, number] {
  const a = qNum(r[0]), b = qNum(r[1]), c = qNum(r[2]);
  if (b === 0) return [fr.X(c / a) + 8, fr.Y(fr.y1) + 16];
  const y6 = (c - a * fr.x1) / b;
  if (y6 >= fr.y0 && y6 <= fr.y1) return [fr.X(fr.x1) - 12, fr.Y(y6) + (a / b > 0 ? -6 : 14)];
  const edge = y6 > fr.y1 ? fr.y1 : fr.y0, x = (c - b * edge) / a;
  return [fr.X(x) + (edge === fr.y1 ? -12 : -12), fr.Y(edge) + (edge === fr.y1 ? 16 : -8)];
}

function Lines() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [ops, setOps] = useState<readonly Op[]>([]);
  const [row, setRow] = useState<0 | 1>(1);
  const [kind, setKind] = useState<Kind>('add');
  const [ki, setKi] = useState(5);
  const [ci, setCi] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-2, 6], y: [-4, 4] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const M: Aug = ops.reduce(apply, START);
  const op: Op = kind === 'swap' ? { kind } : kind === 'scale' ? { kind, row, k: K_CHOICES[ki] } : { kind, row, c: C_CHOICES[ci] };
  const blocked = tooBig(apply(M, op));
  const inWalk = ops.length <= WALK.length && ops.every((o, i) => sameOp(o, WALK[i]));
  const walkNext = () => {
    if (!inWalk) setOps([WALK[0]]);
    else if (ops.length < WALK.length) setOps([...ops, WALK[ops.length]]);
  };
  const line = (r: Row, color: string) => {
    const a = qNum(r[0]), b = qNum(r[1]), c = qNum(r[2]);
    const l = b === 0 ? { x1: X(c / a), y1: Y(fr.y0 - 1), x2: X(c / a), y2: Y(fr.y1 + 1) } : lineAcross(fr, -a / b, c / b);
    return <line {...l} style={{ stroke: color }} strokeWidth={3} />;
  };
  const l1 = labelAt(fr, M[0]), l2 = labelAt(fr, M[1]);
  if (Math.hypot(l1[0] - l2[0], l1[1] - l2[1]) < 24) l2[1] += 24;
  return (
    <Card title={t('title')}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><Mat rows={M.map(r => r.map(qText))} bar={2} /></span>
        <span className={f.line} style={{ color: C.blue }}>① {eqText(M[0])}</span>
        <span className={f.line} style={{ color: C.orange }}>② {eqText(M[1])}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: ① ${eqText(M[0])}, ② ${eqText(M[1])}`} grid={{ label: 1 }}>
          <Clipped>{line(M[0], C.blue)}{line(M[1], C.orange)}</Clipped>
          <Label x={l1[0]} y={l1[1]} anchor="end" color={C.blue} weight={700}>①</Label>
          <Label x={l2[0]} y={l2[1]} anchor="end" color={C.orange} weight={700}>②</Label>
          <circle cx={X(3)} cy={Y(-1)} r={6} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(3) - 10} y={Y(-1) + 22} anchor="middle" weight={700}>(3, −1)</Label>
        </Plane>
      </div>
      <p className={f.status}>{isRref(M) ? t('rref') : t('stays')}</p>
      <Choice label={t('kind')} value={kind} onChange={setKind} options={[{ key: 'swap', label: t('swap') }, { key: 'scale', label: t('scale') }, { key: 'add', label: t('add') }]} />
      {kind !== 'swap' && <Choice label={t('row')} value={row} onChange={setRow} options={[{ key: 0, label: '①' }, { key: 1, label: '②' }]} />}
      {kind === 'scale' && <Choice strip label="k" value={ki} onChange={setKi} options={K_CHOICES.map((k, i) => ({ key: i, label: `k = ${qText(k)}` }))} />}
      {kind === 'add' && <Choice strip label="c" value={ci} onChange={setCi} options={C_CHOICES.map((c, i) => ({ key: i, label: `c = ${qText(c)}` }))} />}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={blocked} onClick={() => setOps([...ops, op])}>{t('run')}: {opText(op)}</button>
      </div>
      {blocked && <p className={f.warnLine}>{t('big')}</p>}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={!ops.length} onClick={() => setOps(ops.slice(0, -1))}>{t('undo')}</button>
        <button type="button" className={f.button} disabled={!ops.length} onClick={() => setOps([])}>{t('reset')}</button>
        <button type="button" className={f.button} disabled={inWalk && ops.length === WALK.length} onClick={walkNext}>{t('walk')}</button>
      </div>
      {ops.length > 0 && <p className={f.readout}>{t('last')}: {opText(ops[ops.length - 1])}</p>}
    </Card>
  );
}

export const demos: LessonDemos = {
  'lines': () => <Lines />,
};
