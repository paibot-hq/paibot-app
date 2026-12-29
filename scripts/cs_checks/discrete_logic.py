r"""Recomputing the answers of discrete/logic (called from a check's `expr`, scripts/verify_cs.py). A formula is written as the page
writes it: capital letters, 0, 1, + (or), \cdot (and), \oplus (xor), \overline{...} (not), brackets."""

import itertools
import re

_TOKEN = re.compile(r'\s*(\\overline\{|\\cdot|\\oplus|[A-Z01+(){}])')


def _parse(tex):
    toks, at = [], 0
    while tex[at:].strip():
        m = _TOKEN.match(tex, at)
        if not m:
            raise ValueError(f'cannot read {tex[at:]!r}')
        toks.append(m.group(1))
        at = m.end()
    pos = 0

    def total():
        nonlocal pos
        node = product()
        while pos < len(toks) and toks[pos] in ('+', '\\oplus'):
            op = toks[pos]
            pos += 1
            node = (op, node, product())
        return node

    def product():
        nonlocal pos
        node = factor()
        while pos < len(toks) and toks[pos] == '\\cdot':
            pos += 1
            node = ('.', node, factor())
        return node

    def factor():
        nonlocal pos
        tok = toks[pos]
        pos += 1
        if tok in ('\\overline{', '('):
            node = total()
            if toks[pos] != ('}' if tok != '(' else ')'):
                raise ValueError(f'a bracket is open in {tex!r}')
            pos += 1
            return ('not', node) if tok != '(' else node
        if tok in '01':
            return ('const', int(tok))
        if tok.isalpha():
            return ('var', tok)
        raise ValueError(f'unexpected {tok!r} in {tex!r}')

    node = total()
    if pos != len(toks):
        raise ValueError(f'left over in {tex!r}')
    return node


def _value(node, env):
    kind = node[0]
    if kind == 'var':
        return env[node[1]]
    if kind == 'const':
        return node[1]
    if kind == 'not':
        return 1 - _value(node[1], env)
    a, b = _value(node[1], env), _value(node[2], env)
    return a & b if kind == '.' else a | b if kind == '+' else a ^ b


def _table(tex, names):
    node = _parse(tex)
    return [_value(node, dict(zip(names, row))) for row in itertools.product((0, 1), repeat=len(names))]


def _one(found, what):
    if len(found) != 1:
        raise ValueError(f'{what}: {found}')
    return found[0]


def logic_value(tex, names, values):
    """The value of a formula for the given 0/1 values: logic_value("A + B", "AB", [1, 0])."""
    return _value(_parse(tex), dict(zip(names, values)))


def logic_true_at(formulas, names, values):
    """The one formula that is 1 for the given values."""
    return _one([x for x in formulas if logic_value(x, names, values)], 'true at')


def logic_equal(tex, formulas, names):
    """The one formula with the same truth table."""
    return _one([x for x in formulas if _table(x, names) == _table(tex, names)], 'equal')


def logic_simplest(ones, formulas, names):
    """Of the sums of products that are 1 just in these rows of the truth table (0 is the first), the one with the fewest terms, then
    the fewest letters; and no sum of products at all may do with less."""
    want = [1 if i in ones else 0 for i in range(2 ** len(names))]
    cost = lambda x: (x.count('+') + 1, len(re.findall('[A-Z]', x)))
    same = sorted((x for x in formulas if _table(x, names) == want), key=cost)
    if not same or (len(same) > 1 and cost(same[0]) == cost(same[1])):
        raise ValueError(f'no single simplest one: {same}')
    # Every product that covers only ones, and the cheapest set of them that covers them all.
    cubes = []
    for cube in itertools.product((0, 1, None), repeat=len(names)):
        cells = {i for i, row in enumerate(itertools.product((0, 1), repeat=len(names))) if all(c is None or c == r for c, r in zip(cube, row))}
        if cells <= set(ones):
            cubes.append((cells, sum(c is not None for c in cube)))
    primes = [c for c in cubes if not any(c[0] < d[0] for d in cubes)]
    best = min((n, sum(c[1] for c in chosen)) for n in range(1, len(primes) + 1) for chosen in itertools.combinations(primes, n)
               if set().union(*(c[0] for c in chosen)) == set(ones))
    if cost(same[0]) != best:
        raise ValueError(f'{same[0]} costs {cost(same[0])}, the least is {best}')
    return same[0]


def logic_same_condition(condition, candidates, grid):
    """The one condition that agrees with `condition` for every combination of the values of the grid, [["age", [17, 18]], ...]."""
    table = str.maketrans({'＜': '<', '＞': '>', '（': '(', '）': ')', '＋': '+', '－': '-'})
    plain = lambda x: x.translate(table).replace('≧', '>=').replace('≦', '<=').replace('≠', '!=').replace('＝', '==')
    names = [name for name, _ in grid]
    for text in (condition, *candidates):
        if set(re.findall(r'[A-Za-z_]\w*', plain(text))) - {*names, 'and', 'or', 'not'}:
            raise ValueError(f'unknown name in {text!r}')
    row = lambda text: [bool(eval(plain(text), {'__builtins__': {}}, dict(zip(names, values)))) for values in itertools.product(*(v for _, v in grid))]  # noqa: S307
    return _one([x for x in candidates if row(x) == row(condition)], 'same condition')
