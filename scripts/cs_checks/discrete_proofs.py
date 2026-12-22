"""Recomputing the answers of discrete/proofs (called from a check's `expr`, scripts/verify_cs.py)."""


def _true(rule, **names):
    return bool(eval(rule, {'__builtins__': {}, 'abs': abs}, names))  # noqa: S307 - our own text


def condition_kind(p, q, first=-300, last=300):
    """What the condition p is for q, over the whole numbers n (or x) from first to last: both are Python over n and x."""
    enough = all(_true(q, n=v, x=v) for v in range(first, last + 1) if _true(p, n=v, x=v))
    needed = all(_true(p, n=v, x=v) for v in range(first, last + 1) if _true(q, n=v, x=v))
    return ('必要十分条件である' if enough and needed else '十分条件だが必要条件ではない' if enough
            else '必要条件だが十分条件ではない' if needed else '必要条件でも十分条件でもない')


def induction_flaw(term, closed, added, reached, upto=60):
    """Where a proof by induction that term(1) + ... + term(n) = closed(n) goes wrong. `added` (Python over k) is what its line (2)
    adds, `reached` what its line (3) says comes out: '(2)', '(3)', or 'n=1' when only the start is false."""
    value = lambda rule, **names: eval(rule, {'__builtins__': {}}, names)  # noqa: S307 - our own text
    if any(value(added, k=k) != value(term, n=k + 1) for k in range(1, upto)):
        return '(2)'
    if any(value(closed, n=k) + value(added, k=k) != value(reached, k=k) or value(reached, k=k) != value(closed, n=k + 1) for k in range(1, upto)):
        return '(3)'
    return 'n=1' if value(closed, n=1) != value(term, n=1) else 'nothing'


def true_statement(table, candidates):
    """Of the TeX statements like \\forall x \\, \\exists y \\, \\lnot P(x, y), the one true of the table (table[x][y] is 1 for P(x, y))."""
    rows, columns = range(len(table)), range(len(table[0]))

    def holds(tex):
        words = tex.replace('\\,', ' ').split()
        first, second = (words[0], words[1]), (words[2], words[3])
        negated = words[4].startswith('\\lnot') or '\\lnot' in words
        over = {'x': rows, 'y': columns}
        quantifier = {'\\forall': all, '\\exists': any}
        def atom(at):
            return (table[at['x']][at['y']] == 1) != negated
        return quantifier[first[0]](quantifier[second[0]](atom({first[1]: u, second[1]: v}) for v in over[second[1]]) for u in over[first[1]])

    true = [tex for tex in candidates if holds(tex)]
    if len(true) != 1:
        raise ValueError(f'{len(true)} of the statements are true')
    return true[0]

