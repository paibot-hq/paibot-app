import type { Topology, Kind } from './device';
import type { Net } from './net';
import { interfaceName, shortName } from './grammar';
import styles from './console.module.css';

// The drawing of a practice network: its devices where the topology puts them, the cables with the ports' names, and once it runs a
// light at each end (green: up). Choosing a device by touching it is a shortcut for the tabs below it.
const X = 96, Y = 108, PAD = 48, FOOT = 56;
// Half the width and height of each device's shape.
const HALF: Record<Kind, [number, number]> = { router: [18, 18], switch: [24, 13], pc: [19, 16], server: [13, 18], hub: [20, 9], ap: [16, 12], phone: [15, 14] };
const ends = (link: string) => link.split(',')[0].split(' - ').map(end => { const [name, ...port] = end.trim().split(/\s+/); return { name, port: port.length ? interfaceName(port.join(' ')) : null }; });
const NAMES: Record<Kind, string> = { router: 'ルーター', switch: 'スイッチ', pc: 'パソコン', server: 'サーバー', hub: 'ハブ', ap: 'アクセスポイント', phone: '電話機' };

export default function NetMap({ topology, net, chosen, onChoose, beat }: { topology: Topology; net: Net | null; chosen: string | null; onChoose?: (name: string) => void; beat: number }) {
  void beat;
  const devices = Object.entries(topology.devices), first = Math.min(...devices.map(([, d]) => d.at[1])), right = Math.max(...devices.map(([, d]) => d.at[0])), low = Math.max(...devices.map(([, d]) => d.at[1])) - first;
  const couples = topology.links.map(link => ends(link).map(end => end.name).sort().join(' '));
  // Cables side by side carry their names in two rows, which need room above.
  const TOP = new Set(couples).size < couples.length ? 46 : 28;
  const place = (name: string) => { const [x, y] = topology.devices[name].at; return { x: PAD + x * X, y: TOP + (y - first) * Y }; };
  const open = (name: string) => onChoose && !topology.devices[name].locked && ['router', 'switch', 'pc', 'server'].includes(topology.devices[name].kind);
  const seen = new Map<string, number>();
  const words = `ネットワークの図。${devices.map(([name, d]) => `${d.label ?? name}（${NAMES[d.kind]}）`).join('、')}。${topology.links.map(link => ends(link).map(end => `${topology.devices[end.name].label ?? end.name}${end.port ? `の${shortName(end.port)}` : ''}`).join('と')).join('、')}がつながっています。`;
  return <div className={styles.map}><svg viewBox={`0 0 ${PAD * 2 + right * X} ${TOP + FOOT + low * Y}`} role="img" aria-label={words} style={{ minWidth: `${(PAD * 2 + right * X) * .74}px`, maxWidth: `${(PAD * 2 + right * X) * 1.25}px`, marginInline: 'auto' }}>
    {topology.links.map((link, n) => {
      const [a, b] = ends(link), from = place(a.name), to = place(b.name), pair = couples[n], nth = seen.get(pair) ?? 0, all = couples.filter(other => other === pair).length;
      seen.set(pair, nth + 1);
      const dx = to.x - from.x, dy = to.y - from.y, size = Math.hypot(dx, dy) || 1, side = (nth - (all - 1) / 2) * 24, ox = -dy / size * side, oy = dx / size * side;
      // One end of the cable, seen from its device: `ux`, `uy` point along the cable. The light sits just outside the shape. A name
      // stands clear of the shape, of the device's own name below it and of the name at the other end.
      const end = (name: string, at: { x: number; y: number }, ux: number, uy: number) => {
        const d = topology.devices[name], [w, h] = HALF[d.kind], edge = Math.min(Math.abs(ux) > .01 ? w / Math.abs(ux) : 999, Math.abs(uy) > .01 ? h / Math.abs(uy) : 999) + 5, x = at.x + ox, y = at.y + oy;
        const light = { cx: x + ux * edge, cy: y + uy * edge };
        if (Math.abs(uy) < .01) return { light, text: { x: x + Math.sign(ux) * (w + (net ? 10 : 3)), y: y + (side < 0 ? ux > 0 ? -4 : -15 : side > 0 ? ux > 0 ? 12 : 23 : ux > 0 ? -4 : 12), textAnchor: ux > 0 ? 'start' as const : 'end' as const } };
        const straight = Math.abs(ux) < .01, away = uy > 0 ? d.ip && d.ip !== 'dhcp' ? 62 : straight ? 46 : 58 : straight ? 20 : 36;
        return { light, text: { x: x + ux / Math.abs(uy) * away + (straight ? 5 : 0), y: y + (uy > 0 ? away : -away) + 4, textAnchor: straight ? 'start' as const : 'middle' as const } };
      };
      const real = net?.data.links[n], up = (end: 'a' | 'b') => Boolean(real && net!.lineUp(net!.device(real[end][0])!, real[end][1]));
      return <g key={n}>
        <line className={styles.cable} x1={from.x + ox} y1={from.y + oy} x2={to.x + ox} y2={to.y + oy} data-fiber={/fiber/.test(link) || undefined} data-down={net && !up('a') ? true : undefined} />
        {([[a, from, 1], [b, to, -1]] as const).map(([{ name, port }, at, way], k) => {
          const { light, text } = end(name, at, dx / size * way, dy / size * way);
          return <g key={k}>{net && <circle className={styles.light} data-down={!up(k ? 'b' : 'a') || undefined} {...light} r="3.5" />}{port && <text className={styles.port} {...text}>{shortName(port).replace('Gi', 'G')}</text>}</g>;
        })}
      </g>;
    })}
    {devices.map(([name, d]) => { const { x, y } = place(name); return <g key={name} className={styles.device} data-chosen={name === chosen || undefined} data-open={open(name) || undefined} onClick={open(name) ? () => onChoose!(name) : undefined} transform={`translate(${x} ${y})`}>
      <Shape kind={d.kind} /><text textAnchor="middle" y="33">{d.label ?? name}</text>{d.ip && d.ip !== 'dhcp' && <text className={styles.own} textAnchor="middle" y="46">{d.ip.replace(/\/.*/, '')}</text>}
    </g>; })}
  </svg></div>;
}
function Shape({ kind }: { kind: Kind }) {
  if (kind === 'router') return <><circle className={styles.shape} r="18" /><path className={styles.sign} d="M-10 -3H-3M-6 -6l3 3l-3 3M10 3H3M6 0l-3 3l3 3M-3 10V4M3 -10V-4" /></>;
  if (kind === 'switch') return <><rect className={styles.shape} x="-24" y="-13" width="48" height="26" rx="4" /><path className={styles.sign} d="M-14 -4H10M7 -7l3 3l-3 3M14 5H-10M-7 2l-3 3l3 3" /></>;
  if (kind === 'server') return <><rect className={styles.shape} x="-13" y="-18" width="26" height="36" rx="3" /><path className={styles.sign} d="M-7 -10H7M-7 -4H7M5 11h.1" /></>;
  if (kind === 'ap') return <><rect className={styles.shape} x="-16" y="-2" width="32" height="13" rx="6" /><path className={styles.sign} d="M-9 -7a13 13 0 0 1 18 0M-5 -4a7 7 0 0 1 10 0" /></>;
  if (kind === 'phone') return <><rect className={styles.shape} x="-15" y="-14" width="30" height="28" rx="4" /><path className={styles.sign} d="M-9 -8V8M-2 -7H9V-1H-2ZM-1 6h.1M4 6h.1M9 6h.1" /></>;
  if (kind === 'hub') return <><rect className={styles.shape} x="-20" y="-9" width="40" height="18" rx="4" /><path className={styles.sign} d="M-12 0h.1M-4 0h.1M4 0h.1M12 0h.1" /></>;
  return <><rect className={styles.shape} x="-19" y="-16" width="38" height="25" rx="3" /><path className={styles.sign} d="M-8 15H8M0 9V15" /></>;
}
