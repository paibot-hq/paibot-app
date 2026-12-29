"""Recomputing the answers of discrete/sets (called from a check's `expr`, scripts/verify_cs.py)."""

import re


def _parse(tex, sets):
    """The set a TeX expression stands for: names, \\cup, \\cap, - and \\overline{...}; brackets needed when operators mix."""
    tokens = re.findall(r'\\cup|\\cap|\\overline|[A-Z]|[-(){}]', tex)
    at = 0

    def atom():
        nonlocal at
        token = tokens[at]
        at += 1
        if token == '\\overline':
            at += 1  # {
            inner = whole()
            at += 1  # }
            return sets['U'] - inner
        if token == '(':
            inner = whole()
            at += 1  # )
            return inner
        return sets[token]

    def whole():
        nonlocal at
        value, used = atom(), set()
        while at < len(tokens) and tokens[at] in ('\\cup', '\\cap', '-'):
            op = tokens[at]
            used.add(op)
            at += 1
            other = atom()
            value = value | other if op == '\\cup' else value & other if op == '\\cap' else value - other
        if len(used) > 1:
            raise ValueError(f'mixed operators without brackets in {tex!r}')
        return value

    value = whole()
    if at != len(tokens):
        raise ValueError(f'left over in {tex!r}')
    return value


def set_size(xs):
    return len(set(xs))


def set_value(tex, u, a, b):
    """The elements, in order, of a TeX set expression over U, A and B."""
    return sorted(_parse(tex, {'U': set(u), 'A': set(a), 'B': set(b)}))


def multiples(k, first, last):
    return [x for x in range(first, last + 1) if x % k == 0]


def whole_numbers(first, last):
    return list(range(first, last + 1))


def set_formula(meaning, candidates):
    """Of the TeX candidates, the one that holds exactly the x for which `meaning` (Python over a, b: x in A, x in B) is true."""
    cases = {(a, b) for a in (True, False) for b in (True, False)}
    sets = {'U': cases, 'A': {c for c in cases if c[0]}, 'B': {c for c in cases if c[1]}}
    want = {c for c in cases if eval(meaning, {'__builtins__': {}}, {'a': c[0], 'b': c[1]})}  # noqa: S307 - our own text
    same = [tex for tex in candidates if _parse(tex, sets) == want]
    if len(same) != 1:
        raise ValueError(f'{len(same)} candidates mean {meaning!r}')
    return same[0]


def _properties(elements, related):
    return [
        ('反射的', all(related(x, x) for x in elements)),
        ('対称的', all(related(y, x) for x in elements for y in elements if related(x, y))),
        ('推移的', all(related(x, z) for x in elements for y in elements for z in elements if related(x, y) and related(y, z))),
    ]


def relation_properties(elements, rule):
    """The properties a relation on the elements has: `rule` is Python over x and y, or a list of pairs."""
    if isinstance(rule, str):
        related = lambda x, y: bool(eval(rule, {'__builtins__': {}}, {'x': x, 'y': y}))  # noqa: S307 - our own text
    else:
        pairs = {tuple(p) for p in rule}
        related = lambda x, y: (x, y) in pairs
    return [name for name, holds in _properties(elements, related) if holds]


def relation_verdict(elements, rule):
    """The same as a choice words it."""
    have = relation_properties(elements, rule)
    if len(have) == 3:
        return '反射的・対称的・推移的のすべてを満たす'
    lacking = [name for name in ('反射的', '対称的', '推移的') if name not in have]
    if len(have) != 2:
        raise ValueError(f'the choices name two properties, the relation has {have}')
    return f'{"・".join(have)}だが、{lacking[0]}でない'


def bijection_among(size, candidates):
    """Of the TeX rules like 5x + 2 or x^2, the one that maps 0..size-1 one-to-one onto 0..size-1 when reduced modulo size."""
    def values(tex):
        rule = re.sub(r'(\d)x', r'\1*x', tex).replace('^', '**')
        return {eval(rule, {'__builtins__': {}}, {'x': x}) % size for x in range(size)}  # noqa: S307 - our own text
    good = [tex for tex in candidates if values(tex) == set(range(size))]
    if len(good) != 1:
        raise ValueError(f'{len(good)} of the candidates are one-to-one')
    return good[0]


def mapping_kind(pairs, codomain):
    """'単射' / '全射' for a function given as [input, output] pairs."""
    outputs = [y for _, y in pairs]
    one, onto = len(set(outputs)) == len(outputs), set(outputs) == set(codomain)
    return '全単射' if one and onto else '単射だが全射ではない' if one else '全射だが単射ではない' if onto else '単射でも全射でもない'
