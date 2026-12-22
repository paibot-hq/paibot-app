// The runs of the transport demos (./transport.tsx): six pieces of data of which one may be lost (deliverRun), and the congestion
// window round trip by round trip (congestionRun).

export const PIECES = 6;
export type Piece = 'waiting' | 'here' | 'held' | 'lost';
// `ack`: the piece the receiver asks for next (TCP); `same`: how many times in a row it has asked for it again; `app`: the pieces the
// application has been given, in order.
export interface DeliverState { pieces: Piece[]; ack: number | null; same: number; app: number[]; event: 'start' | 'arrive' | 'lost' | 'fast' | 'timeout' | 'end'; at: number }

export function deliverRun(protocol: 'tcp' | 'udp', lost: number): DeliverState[] {
  const pieces: Piece[] = Array.from({ length: PIECES }, () => 'waiting');
  const states: DeliverState[] = [];
  let ack = 1, same = 0, app: number[] = [];
  const push = (event: DeliverState['event'], at: number) => states.push({ pieces: [...pieces], ack: protocol === 'tcp' && states.length ? ack : null, same, app: [...app], event, at });
  push('start', 0);
  for (let n = 1; n <= PIECES; n++) {
    if (n === lost) { pieces[n - 1] = 'lost'; push('lost', n); continue; }
    if (protocol === 'udp') { pieces[n - 1] = 'here'; app = [...app, n]; }
    else if (n === ack) { pieces[n - 1] = 'here'; app = [...app, n]; ack++; same = 0; }
    else { pieces[n - 1] = 'held'; same++; }
    push('arrive', n);
  }
  if (protocol === 'tcp' && lost) {
    const event = same >= 3 ? 'fast' : 'timeout';
    push(event, lost);
    for (let n = lost; n <= PIECES; n++) pieces[n - 1] = 'here';
    app = Array.from({ length: PIECES }, (_, k) => k + 1); ack = PIECES + 1; same = 0;
  }
  push('end', 0);
  return states;
}

// One state a round trip. The window doubles up to the threshold (slow start), then grows by 1 (congestion avoidance). Sending more than the
// road holds loses something: noticed from repeated ACKs the threshold and the window become half; after a timeout the window starts from 1.
export interface Round { window: number; threshold: number; lost: boolean; phase: 'start' | 'avoid' }
export function congestionRun(capacity: number, notice: 'acks' | 'timeout', rounds: number, firstThreshold = 8): Round[] {
  const out: Round[] = [];
  let window = 1, threshold = firstThreshold;
  for (let k = 0; k < rounds; k++) {
    const lost = window > capacity;
    out.push({ window, threshold, lost, phase: window < threshold ? 'start' : 'avoid' });
    if (lost) {
      threshold = Math.max(2, Math.floor(window / 2));
      window = notice === 'acks' ? threshold : 1;
    } else window = window < threshold ? Math.min(window * 2, threshold) : window + 1;
  }
  return out;
}
