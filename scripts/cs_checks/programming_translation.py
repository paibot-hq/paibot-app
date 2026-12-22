"""Recomputing the answers of programming/translation: a small compiler's first phases, and how often a program does an operation
(called from a check's `expr`, scripts/verify_cs.py)."""

import re

import pseudo

_TOKEN = re.compile(r'\s*(?:([A-Za-z][A-Za-z0-9]*)|(\d+)|(<=|>=|==|!=|[-+*/=<>();{}]))')


def translation_lex(source):
    """The tokens of a line, each as long as it can be."""
    tokens, at = [], 0
    source = source.rstrip()
    while at < len(source):
        m = _TOKEN.match(source, at)
        if not m:
            raise ValueError(f'字句解析: {source[at:].strip()[0]}')
        tokens.append(m.group(0).strip())
        at = m.end()
    return tokens


def translation_tokens(source):
    """How many tokens a line has."""
    return len(translation_lex(source))


def _phase(source, declared):
    """Where 名前 = 式 stops: 字句解析, 構文解析, 意味解析 (a name that is not declared), or None."""
    try:
        tokens = translation_lex(source)
    except ValueError:
        return '字句解析'
    at = 0

    def take(ok):
        nonlocal at
        if at < len(tokens) and ok(tokens[at]):
            at += 1
            return True
        return False

    def factor():
        if take(lambda t: t == '('):
            return expr() and take(lambda t: t == ')')
        return take(str.isalnum)

    def chain(below, ops):
        if not below():
            return False
        while take(lambda t: t in ops):
            if not below():
                return False
        return True

    def expr():
        return chain(lambda: chain(factor, '*/'), '+-')

    if not (take(lambda t: t[0].isalpha()) and take(lambda t: t == '=') and expr() and at == len(tokens)):
        return '構文解析'
    return '意味解析' if any(t[0].isalpha() and t not in declared for t in tokens) else None


def translation_stops(sources, phase, declared):
    """Which of the lines are first found wrong in the phase."""
    return [s for s in sources if _phase(s, declared) == phase]


class _Counting(pseudo.Machine):
    done = 0

    def ev(self, node, env):
        if node[0] == 'bin' and node[1] == self.op:
            self.done += 1
        return super().ev(node, env)


def translation_ops(code, op='*'):
    """How many times the program does an operation (* + - /)."""
    program = pseudo.Program(code)
    machine = _Counting(program)
    machine.op = op
    machine.run(program.body, machine.globals)
    return machine.done
