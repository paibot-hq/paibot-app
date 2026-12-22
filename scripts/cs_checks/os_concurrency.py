"""Recomputing the answers of os/concurrency (called from a check's `expr`, scripts/verify_cs.py)."""

from itertools import combinations, product


def _apply(op, value):
    kind, amount = op[0], int(op[1:])
    return value + amount if kind == '+' else value - amount if kind == '-' else value * amount


def shared_run(start, ops, order):
    """The shared variable after threads A, B, ... (ops such as ["+50", "-30"]) each read it, compute and write it back; order names
    the thread that takes the next of its three steps, as in "ABABAB"."""
    shared, kept, at = start, {}, {}
    for name in order:
        step = at.get(name, 0)
        at[name] = step + 1
        if step == 0:
            kept[name] = shared
        elif step == 1:
            kept[name] = _apply(ops['ABCDEFG'.index(name)], kept[name])
        elif step == 2:
            shared = kept[name]
        else:
            raise ValueError(f'{name} has only three steps')
    return shared


def shared_results(start, ops):
    """Every value the shared variable can end with, over all the orders of two threads' three steps."""
    out = set()
    for places in combinations(range(6), 3):
        out.add(shared_run(start, ops, ''.join('A' if i in places else 'B' for i in range(6))))
    return sorted(out)


def shared_not_result(start, ops, values):
    """The one of the values that no order can give."""
    left = [v for v in values if v not in shared_results(start, ops)]
    if len(left) != 1:
        raise ValueError(f'not one value: {left}')
    return left[0]


def _semaphore(value, ops):
    waiting = []
    for op in ops:
        kind, name = op[0], op[1:]
        if name in waiting:
            raise ValueError(f'{name} is waiting and cannot act')
        if kind == 'P' and value == 0:
            waiting.append(name)
        elif kind == 'P':
            value -= 1
        elif waiting:
            waiting.pop(0)
        else:
            value += 1
    return value, waiting


def semaphore_waiting(value, ops):
    """How many wait after the ops."""
    return len(_semaphore(value, ops)[1])


def semaphore_says(value, ops):
    left, waiting = _semaphore(value, ops)
    return f'値は {left}、待ちは{"と".join(waiting) if waiting else "なし"}'


def join_works(initial, takes):
    """Whether C, which does P(S) `takes` times before its work, always starts, and only after both A and B have done V(S) once."""
    ok = initial + 2 >= takes  # with both done, C gets through
    early = any(initial + done >= takes for done in (0, 1))  # C could get through before both are done
    return ok and not early


def join_choice(options):
    """The one [initial, takes] of the options that works, as the choice says it."""
    good = [o for o in options if join_works(*o)]
    if len(good) != 1:
        raise ValueError(f'not one option: {good}')
    return f'S の初期値は {good[0][0]}、C は P(S) を {good[0][1]}回'


def fewest_units(maxima):
    """The fewest units of a resource with which processes that take them one by one, up to these maxima, can never all be stuck:
    a deadlock needs a way to hand out every unit with each process still short of its maximum."""
    total = 1
    while any(sum(held) == total for held in product(*(range(m) for m in maxima))):
        total += 1
    return total


def bank_order(total, held, maxima):
    """An order in which every process can reach its maximum and finish, with `total` units ("P2, P1, P3"), or "なし". Raises if
    there is more than one such order (a lesson that says "the" order would be wrong)."""
    orders = []

    def walk(free, done):
        if len(done) == len(held):
            orders.append(', '.join(f'P{i + 1}' for i in done))
            return
        for i, (h, m) in enumerate(zip(held, maxima)):
            if i not in done and m - h <= free:
                walk(free + h, [*done, i])

    walk(total - sum(held), [])
    if len(orders) > 1:
        raise ValueError(f'more than one order: {orders}')
    return orders[0] if orders else 'なし'
