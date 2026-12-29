"""Recomputing the answers of databases/transactions (called from a check's `expr`, scripts/verify_cs.py).

A schedule is a text of steps in time order: 'r1(x) w2(x)' is transaction 1 reading x, then transaction 2 writing it."""

import re
from itertools import permutations


def _steps(schedule):
    return [(kind, int(t), item) for kind, t, item in re.findall(r'([rw])(\d+)\((\w+)\)', schedule)]


def tx_final(start, changes, order):
    """The value left when each transaction reads it, adds its change and writes it back. `order` is like 'r1 r2 w1 w2'."""
    value, seen = start, {}
    for step in order.split():
        t = int(step[1:])
        if step[0] == 'r':
            seen[t] = value
        else:
            value = seen[t] + changes[t - 1]
    return value


def tx_edges(schedule):
    """The precedence graph: [a, b] when a step of Ta comes before a conflicting step of Tb."""
    steps = _steps(schedule)
    return sorted({(a[1], b[1]) for i, a in enumerate(steps) for b in steps[i + 1:]
                   if a[1] != b[1] and a[2] == b[2] and 'w' in (a[0], b[0])})


def tx_orders(schedule):
    """The serial orders the schedule is (conflict-)equivalent to, each as a text; empty when it is not serialisable."""
    edges = tx_edges(schedule)
    names = sorted({t for _, t, _ in _steps(schedule)})
    return [' → '.join(f'T{t}' for t in order) for order in permutations(names) if all(order.index(a) < order.index(b) for a, b in edges)]


def tx_waits(held, wanted):
    """Whether a second transaction asking for a lock has to wait: only two shared locks go together."""
    return not (held == '共有' and wanted == '共有')


def tx_goes_together(pairs):
    """The one pair ('共有ロック、共有ロック' ...) whose second lock is given at once."""
    free = [pair for pair in pairs if not tx_waits(*re.findall('共有|専有', pair)[:2])]
    return free[0] if len(free) == 1 else free


def tx_can_deadlock(orders):
    """Whether transactions that each take exclusive locks in the given order ('A B') and keep them to the end can end up waiting
    for each other: every interleaving is tried."""
    orders = [o.split() for o in orders]
    seen, todo = set(), [tuple(0 for _ in orders)]
    while todo:
        at = todo.pop()
        if at in seen:
            continue
        seen.add(at)
        # at[i] locks taken; one more step than locks: finished, everything released.
        held = {x for i, n in enumerate(at) if n <= len(orders[i]) for x in orders[i][:n]}
        moves = [i for i, n in enumerate(at) if n < len(orders[i]) and orders[i][n] not in held or n == len(orders[i])]
        if not moves and any(n <= len(orders[i]) for i, n in enumerate(at)):
            return True
        todo += [tuple(n + (i == j) for j, n in enumerate(at)) for i in moves]
    return False


def tx_deadlocking(choices):
    """The one choice ('T1：A → B、T2：B → A') whose locking orders can deadlock."""
    bad = [c for c in choices if tx_can_deadlock([' '.join(re.findall(r'[A-Z]\b', part.split('：')[1])) for part in c.split('、')])]
    return bad[0] if len(bad) == 1 else bad


def tx_cycle(waits):
    """The transactions on a ring of a wait-for graph ('T1 -> T2'), as a sorted list."""
    edges = [tuple(w.replace(' ', '').split('->')) for w in waits]
    names = {x for e in edges for x in e}

    def reach(a):
        known, todo = set(), [a]
        while todo:
            for x, y in edges:
                if x == todo[-1] and y not in known:
                    known.add(y)
                    todo.insert(0, y)
            todo.pop()
        return known
    return sorted(n for n in names if n in reach(n))


def tx_two_phase(actions):
    """Whether no lock is taken after one was released ('lock(x) unlock(x) lock(y)')."""
    kinds = re.findall(r'\b(lock|unlock)\(', actions)
    return 'unlock' not in kinds or 'lock' not in kinds[kinds.index('unlock'):]
