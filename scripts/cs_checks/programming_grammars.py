"""Recomputing the answers of programming/grammars: what a BNF generates, what its tree gives, and what a regular expression matches
(called from a check's `expr`, scripts/verify_cs.py). A grammar is a text: '<S> ::= a | b<S>' lines joined by ' ; ', the first the start."""

import re
from functools import lru_cache


def _rules(bnf):
    rules, start = {}, None
    for line in re.split(r'\s+;\s+|\n', bnf):
        name, body = line.split('::=')
        name = name.strip()
        start = start or name
        rules[name] = [tuple(re.findall(r'<[^<>]+>|[^\s]', part)) for part in body.split('|')]
    return start, rules


def grammars_words(bnf, longest):
    """Every string of at most `longest` letters the grammar generates, in order."""
    start, rules = _rules(bnf)
    made = {name: set() for name in rules}
    while True:
        before = sum(map(len, made.values()))
        for name, bodies in rules.items():
            for body in bodies:
                words = {''}
                for symbol in body:
                    words = {w + x for w in words for x in made.get(symbol, {symbol}) if len(w + x) <= longest}
                made[name] |= words
        if sum(map(len, made.values())) == before:
            return sorted(made[start], key=lambda w: (len(w), w))


def grammars_count(bnf, longest):
    """How many strings of at most `longest` letters the grammar generates."""
    return len(grammars_words(bnf, longest))


def grammars_made(bnf, strings):
    """Which of the strings the grammar generates."""
    words = grammars_words(bnf, max(map(len, strings)))
    return [s for s in strings if s in words]


def grammars_fitting(bodies, bnf, yes, no):
    """Which of the bodies, put in the blank of the grammar, generate all of `yes` and none of `no`."""
    fitting = []
    for body in bodies:
        made = grammars_made(bnf.replace('［ a ］', body), [*yes, *no])
        if made == yes:
            fitting.append(body)
    return fitting


def grammars_eval(bnf, text):
    """The value of an expression worked out from the bottom of the tree the grammar gives it (an error when it has several values)."""
    start, rules = _rules(bnf)

    @lru_cache(None)
    def values(name, i, j):
        found = set()
        for body in rules[name]:
            for parts in splits(body, i, j):
                got = [v for v in parts if v is not None]
                if len(got) == 1:
                    found.add(got[0])
                elif len(got) == 2:
                    a, b = got
                    found.add({'+': a + b, '-': a - b, '*': a * b}[next(s for s in body if s in '+-*')])
        return frozenset(found)

    def splits(body, i, j):
        if not body:
            return [()] if i == j else []
        head, rest = body[0], body[1:]
        if head not in rules:
            if i < j and text[i] == head:
                return [((int(head) if head.isdigit() else None), *more) for more in splits(rest, i + 1, j)]
            return []
        return [(v, *more) for k in range(i + 1, j - len(rest) + 1) for more in splits(rest, k, j) for v in values(head, i, k)]

    found = values(start, 0, len(text))
    if len(found) != 1:
        raise ValueError(f'{len(found)} values: {sorted(found)}')
    return next(iter(found))


def grammars_matching(regex, strings):
    """Which of the strings the whole regular expression matches."""
    return [s for s in strings if re.fullmatch(regex, s)]
