"""Recomputing the answers of programming/types: a language where whole ÷ whole drops the fraction, a type checker for calls of generic
functions, and programs that stop on a type error (called from a check's `expr`, scripts/verify_cs.py)."""

import ast
import re

import pseudo


def types_eval(expr):
    """The value of an expression as in C and Java: whole / whole drops the fraction (towards zero), whole with real is real,
    int(...) drops the fraction, real(...) makes a real number."""
    def value(node):
        if isinstance(node, ast.Constant):
            return node.value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return -value(node.operand)
        if isinstance(node, ast.Call):
            return {'int': int, 'real': float}[node.func.id](value(node.args[0]))
        a, b = value(node.left), value(node.right)
        if isinstance(node.op, ast.Div):
            return int(a / b) if isinstance(a, int) and isinstance(b, int) else a / b
        return {ast.Add: lambda: a + b, ast.Sub: lambda: a - b, ast.Mult: lambda: a * b}[type(node.op)]()
    return value(ast.parse(expr, mode='eval').body)


def _parse(text):
    """'List<A>' -> ('List', 'A'); 'A -> B' and '(A, B) -> C' -> ('->', (A, B), C). A single capital is a type variable."""
    text = text.strip()
    depth, cut = 0, None
    for i, c in enumerate(text):
        depth += (c in '(<') - (c in ')' or (c == '>' and text[i - 1] != '-'))
        if depth == 0 and text.startswith('->', i):
            cut = i
            break
    if cut is not None:
        left, parts, depth, start = text[:cut].strip(), [], 0, 0
        if left.startswith('('):
            left = left[1:-1]
        for i, c in enumerate(left + ','):
            if c == ',' and depth == 0:
                parts.append(_parse(left[start:i]))
                start = i + 1
            depth += (c in '(<') - (c in ')' or (c == '>' and left[i - 1] != '-'))
        return ('->', tuple(parts), _parse(text[cut + 2:]))
    m = re.fullmatch(r'List<(.*)>', text)
    return ('List', _parse(m.group(1))) if m else text


def _shown(t):
    return f'List<{_shown(t[1])}>' if t[0] == 'List' else t if isinstance(t, str) else f'({", ".join(map(_shown, t[1]))}) -> {_shown(t[2])}'


def types_apply(expr, names):
    """The type of a call such as filter(map(xs, f), g), given 'xs: List<整数型>; f: 整数型 -> 論理型; map: (List<A>, A -> B) -> List<B>'."""
    known = {name.strip(): _parse(t) for name, t in (part.split(':', 1) for part in names.split(';'))}
    bound, fresh = {}, [0]

    def rename(t, tag):
        if isinstance(t, str):
            return f'{t}#{tag}' if re.fullmatch('[A-Z]', t) else t
        return ('->', tuple(rename(x, tag) for x in t[1]), rename(t[2], tag)) if t[0] == '->' else ('List', rename(t[1], tag))

    def seen(t):
        while isinstance(t, str) and t in bound:
            t = bound[t]
        if isinstance(t, str):
            return t
        return ('->', tuple(seen(x) for x in t[1]), seen(t[2])) if t[0] == '->' else ('List', seen(t[1]))

    def same(a, b):
        a, b = seen(a), seen(b)
        if a == b:
            return
        for x, y in ((a, b), (b, a)):
            if isinstance(x, str) and '#' in x:
                bound[x] = y
                return
        if isinstance(a, str) or isinstance(b, str) or a[0] != b[0]:
            raise ValueError(f'{_shown(a)} is not {_shown(b)}')
        if a[0] == 'List':
            same(a[1], b[1])
        else:
            if len(a[1]) != len(b[1]):
                raise ValueError('another number of arguments')
            for x, y in zip(a[1], b[1]):
                same(x, y)
            same(a[2], b[2])

    def of(node):
        fresh[0] += 1
        if isinstance(node, ast.Name):
            return rename(known[node.id], fresh[0])
        result = f'R#{fresh[0]}'
        function = of(node.func)
        same(function, ('->', tuple(of(x) for x in node.args), result))
        return seen(result)

    return _shown(seen(of(ast.parse(expr, mode='eval').body)))


def types_failing(code, calls):
    """Which of the calls stop on a type error when the program is run with each (texts and numbers never mix by themselves)."""
    failing = []
    for call in calls:
        try:
            pseudo.run(code, f'{call} を出力する')
        except (pseudo.PseudoError, TypeError):
            failing.append(call)
    return failing
