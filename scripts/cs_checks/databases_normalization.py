"""Recomputing the answers of databases/normalization (called from a check's `expr`, scripts/verify_cs.py).

A dependency is written '会員番号 動画番号 -> 評価' (columns separated by spaces); a relation is the list of its columns."""

import re
from itertools import combinations


def _fds(fds):
    return [tuple(frozenset(side.split()) for side in fd.split('->')) for fd in fds]


def _closure(columns, fds):
    known = set(columns)
    while True:
        more = {c for left, right in fds if left <= known for c in right} - known
        if not more:
            return known
        known |= more


def _keys(columns, fds):
    keys = []
    for size in range(1, len(columns) + 1):
        for some in combinations(columns, size):
            if not any(set(key) <= set(some) for key in keys) and _closure(some, fds) >= set(columns):
                keys.append(some)
    return keys


def _nf(columns, fds):
    """1, 2 or 3: the highest normal form a relation of single values reaches, from the definitions."""
    keys = _keys(columns, fds)
    others = [c for c in columns if not any(c in key for key in keys)]
    for key in keys:
        for size in range(1, len(key)):
            if any(_closure(part, fds) & set(others) for part in combinations(key, size)):
                return 1
    for size in range(1, len(columns)):
        for some in combinations(columns, size):
            known = _closure(some, fds)
            if not known >= set(columns) and any(c in known and c not in some for c in others):
                return 2
    return 3


def _projected(columns, fds):
    """The dependencies that hold inside a part of a relation."""
    return [(frozenset(some), frozenset(_closure(some, fds) & set(columns)))
            for size in range(1, len(columns)) for some in combinations(columns, size)]


def _lossless(columns, parts, fds):
    """The chase: whether joining the parts always gives the relation back."""
    rows = [{c: ('a',) if c in part else ('b', n) for c in columns} for n, part in enumerate(parts)]
    changed = True
    while changed:
        changed = False
        for left, right in fds:
            for r in rows:
                for s in rows:
                    if r is not s and all(r[c] == s[c] for c in left):
                        for c in right:
                            if r[c] != s[c]:
                                low, high = sorted((r[c], s[c]))
                                for t in rows:
                                    if t[c] == high:
                                        t[c] = low
                                changed = True
    return any(all(v == ('a',) for v in row.values()) for row in rows)


def fd_closure(some, fds):
    """The columns that these columns settle."""
    return sorted(_closure(some.split(), _fds(fds)))


def fd_keys(columns, fds):
    """The candidate keys, each as a text ('A,C')."""
    return [','.join(key) for key in _keys(columns, _fds(fds))]


def fd_normal_form(columns, fds):
    return _nf(columns, _fds(fds))


def fd_normal_form_text(columns, fds):
    return {1: '第1正規形だが、第2正規形ではない', 2: '第2正規形だが、第3正規形ではない', 3: '第3正規形である'}[_nf(columns, _fds(fds))]


def fd_broken(head, rows, candidates):
    """The one dependency of `candidates` ('A -> B') that these rows contradict."""
    broken = []
    for candidate in candidates:
        (left, right), = _fds([candidate.replace('→', '->')])
        seen = {}
        if any(seen.setdefault(tuple(row[head.index(c)] for c in sorted(left)), tuple(row[head.index(c)] for c in sorted(right))) != tuple(row[head.index(c)] for c in sorted(right)) for row in rows):
            broken.append(candidate)
    return broken[0] if len(broken) == 1 else broken


def fd_good_design(columns, fds, designs):
    """The one design (a text like '得点（試合番号, 選手番号）、選手（…）') whose tables are all in the third normal form and always
    join back to the whole; the list of them when there is not exactly one."""
    fds = _fds(fds)
    good = []
    for design in designs:
        parts = [[c.strip() for c in table.split(',')] for table in re.findall(r'（([^）]*)）', design)]
        if set().union(*parts) == set(columns) and _lossless(columns, parts, fds) and all(_nf(part, _projected(part, fds)) == 3 for part in parts):
            good.append(design)
    return good[0] if len(good) == 1 else good


def fd_tables(fds):
    """How many tables bring every dependency home, one for each left side (the dependencies already have no needless parts)."""
    return len({left for left, _ in _fds(fds)})


def er_tables(entities, many_to_many):
    """How many tables an E-R diagram makes: one for each entity and one for each many-to-many relationship."""
    return len(entities) + len(many_to_many)


def rows_when_flat(cells):
    """How many rows a table with several values in a cell becomes with one value in each."""
    return sum(len(cell) for cell in cells)
