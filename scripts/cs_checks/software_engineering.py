"""Recomputing the answers of the software engineering unit (called from a check's `expr`, scripts/verify_cs.py)."""

import itertools as _itertools
import math as _math

import pseudo as _pseudo


class _Watched(_pseudo.Machine):
    """A run of a pseudocode program that notes the statements done (declarations aside), how each if and while came out, and how each
    simple condition inside them did (all of them worked out, as if and and or never stopped early)."""

    def __init__(self, program):
        super().__init__(program)
        self.done, self.came, self.parts = set(), set(), set()

    def _judge(self, test, env):
        simple = lambda node: [x for part in node[2:] for x in simple(part)] if node[0] not in ('not',) and node[1] in ('and', 'or') else simple(node[1]) if node[0] == 'not' else [node]
        for node in simple(test):
            self.parts.add((id(node), self.truth(self.ev(node, env))))
        self.came.add((id(test), self.truth(self.ev(test, env))))

    def run(self, body, env):
        for s in body:
            if s[0] != 'declare':
                self.done.add(id(s))
            if s[0] == 'if':
                for test, _ in s[1]:
                    self._judge(test, env)
                    if self.ev(test, env):
                        break
            elif s[0] == 'while':
                raise ValueError('only programs without loops are watched')
            super().run([s], env)


def _statements(body):
    for s in body:
        if s[0] != 'declare':
            yield s
        if s[0] == 'if':
            for _, block in s[1]:
                yield from _statements(block)
            yield from _statements(s[2])


def se_cover(code, tests, kind):
    """The share (%) of the statements, decisions or conditions of a one-function program without loops that the tests (each a list of
    arguments) go through."""
    program = _pseudo.Program(code)
    (name, (params, body)), = program.functions.items()
    machine = _Watched(program)
    for test in tests:
        machine.call(name, list(test))
    every = list(_statements(body))
    decisions = [test for s in every if s[0] == 'if' for test, _ in s[1]]
    if kind == 'statement':
        return round(100 * len(machine.done) / len(every), 1)
    if kind == 'decision':
        return round(100 * len(machine.came) / (2 * len(decisions)), 1)
    simple = lambda node: [x for part in node[2:] for x in simple(part)] if node[0] != 'not' and node[1] in ('and', 'or') else simple(node[1]) if node[0] == 'not' else [node]
    return round(100 * len(machine.parts) / (2 * sum(len(simple(test)) for test in decisions)), 1)


def se_cover_text(code, tests):
    """The statement and the decision coverage in whole % (rounded down), as the choices say them."""
    return f"命令網羅 {_math.floor(se_cover(code, tests, 'statement'))}%、判定網羅 {_math.floor(se_cover(code, tests, 'decision'))}%"


def se_condition_not_decision(code, sets, names):
    """The name of the only set of tests that brings every condition out both ways but not the decision."""
    found = [names[k] for k, tests in enumerate(sets) if se_cover(code, tests, 'condition') == 100 and se_cover(code, tests, 'decision') < 100]
    if len(found) != 1:
        raise ValueError(f'sets {found}')
    return found[0]


def se_fewest(code, tests, kind):
    """The fewest of these tests that reach 100 % of the statements or decisions."""
    for size in range(1, len(tests) + 1):
        if any(se_cover(code, some, kind) == 100 for some in _itertools.combinations(tests, size)):
            return size
    raise ValueError('not reached')


def se_results(code, tests):
    """What a one-function program returns for each test."""
    program = _pseudo.Program(code)
    (name, _), = program.functions.items()
    return [_pseudo.show(_pseudo.Machine(program).call(name, list(test))) for test in tests]


def se_reveals(wrong, right, tests):
    """The tests for which the wrong program gives another result than the right one."""
    return [test[0] if len(test) == 1 else test for test, a, b in zip(tests, se_results(wrong, tests), se_results(right, tests)) if a != b]


def se_boundaries(starts):
    """Two-value boundary values: for whole numbers whose classes start at `starts`, each start and the number before it."""
    return sorted({x for start in starts for x in (start - 1, start)})


def se_rework(every, changed):
    """Months of work to do again when the wish changes at the start of month `changed` and the customer sees the product only at the
    end of every `every` months: what was made from that month until the next showing."""
    shown = _math.ceil(changed / every) * every
    return shown - changed + 1


def se_sprints(points, velocity):
    """How many whole sprints it takes to finish `points` at `velocity` points a sprint."""
    return _math.ceil(points / velocity)


def se_end_state(table, start, events):
    """Where a state machine ends: `table` is the rows of a state table, the heading (events) first, each row its state's name and the
    next state for each event ("" keeps the state)."""
    head, *rows = table
    state = start
    for event in events:
        row = next(row for row in rows if row[0] == state)
        state = row[head.index(event)] or state
    return state


def se_links(parts):
    """The most pairs that `parts` parts can be joined in."""
    return parts * (parts - 1) // 2


def se_lines(printed):
    """How many lines a program printed (as python_prints joins them)."""
    return len(printed.split(', '))


def se_count_classes(starts):
    """How many classes the whole numbers fall into when a new one starts at each of `starts`."""
    return len(starts) + 1


def se_pair(start):
    """The two sides of the edge where a class starts at `start`, as a quick check says them."""
    return ' と '.join(str(x) for x in se_boundaries([start]))


def se_merge(base, mine, yours):
    """A merge of two people's versions of the same lines, line by line: the merged lines, "衝突" where both changed one differently."""
    return [m if m == y or y == b else y if m == b else '衝突' for b, m, y in zip(base, mine, yours)]


def se_conflicts(base, mine, yours):
    """The numbers (from 1) of the lines that a merge cannot settle, as a sentence says them."""
    lines = [f'{n}行目' for n, line in enumerate(se_merge(base, mine, yours), 1) if line == '衝突']
    return 'と'.join(lines) + ('だけ' if len(lines) == 1 else '')


def se_bisect(changes, culprit):
    """The changes tried, each time the middle (rounded down) of the last one known to work (0 before them all) and the first one known
    to fail (the last change at first), until the two are next to each other."""
    good, bad, tried = 0, changes, []
    while bad - good > 1:
        middle = (good + bad) // 2
        tried.append(middle)
        good, bad = (good, middle) if middle >= culprit else (middle, bad)
    return tried


def se_bisect_most(changes):
    """The most tries se_bisect takes, over every culprit."""
    return max(len(se_bisect(changes, culprit)) for culprit in range(1, changes + 1))


def se_months(work, people, loss=0.0):
    """How many months `work` person-months take when each person loses the share `loss` of their time for each colleague."""
    return work / (people * (1 - loss * (people - 1)))


def se_points(counts, weights):
    """Unadjusted function points: the number of functions of each kind times its weight."""
    return sum(n * w for n, w in zip(counts, weights, strict=True))


def se_adjusted(points, influence):
    """Adjusted function points, by the total degree of influence (0 to 70)."""
    return round(points * (0.65 + 0.01 * influence), 9)


def se_three_point(best, likely, worst):
    """The mean of a three-point estimate (PERT)."""
    return (best + 4 * likely + worst) / 6
