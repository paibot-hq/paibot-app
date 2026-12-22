"""An interpreter for the pseudocode of the computer science practice (/cs): the notation the IPA exams describe
(試験で使用する情報技術に関する用語・プログラム言語など, 別紙2), so that the program a page shows is the program that is run.

    run(source, main='')  ->  Result(output=[...], calls={...}, steps=N)

Statements, one a line (indentation is free, comments are // ... and /* ... */):
    ○整数型: f(整数型: n, 整数型の配列: a)     a function or procedure, up to the next ○ line or the end of its block
    大域: 整数型: x ← 0                       a global; at the top level a plain declaration is global too
    整数型: x, y ← 0        x ← 式            declaration (the type is not checked), assignment (x, a[i], a[i, j], p.next)
    if (条件) / elseif (条件) / else / endif    while (条件) / endwhile    do / while (条件)
    for (i を 1 から n まで 1 ずつ増やす) / endfor    (減らす; "a の要素を順に x に代入する" walks an array)
    return 式     式 を出力する     式, 式 をこの順に出力する     a の末尾に 式 を追加する     f(x)
Expressions: ＋ － × ÷ mod, ＝ ≠ ＜ ＞ ≦ ≧, and or not, 整数 ÷ 整数 の商 / の余り, a の要素数, s の文字数, {1, 2, 3}, "文字", 'c', true, false,
未定義の値, a[i], a[i, j], obj.field, obj.method(...), f(...). Arrays start at 1. ASCII + - * / = < > <= >= are accepted as well.
÷ on whole numbers that do not divide gives a real number, as in the exams' notation.

Classes: `classes={'ListElement': ['val', 'next']}` makes ListElement(1) (fields not given are 未定義). Stack, Queue and PriorityQueue
are there with push/pop, enqueue/dequeue, isEmpty(), size(), peek().
"""

import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field


class PseudoError(Exception):
    pass


class Undefined:
    def __repr__(self):
        return '未定義'


UNDEF = Undefined()


@dataclass
class Result:
    output: list
    calls: Counter
    steps: int
    globals: dict = field(default_factory=dict)


class Obj:
    def __init__(self, cls, fields):
        self.cls, self.fields = cls, fields


class Box:
    """Stack, Queue and PriorityQueue (the smallest first)."""

    def __init__(self, cls):
        self.cls, self.items = cls, []

    def call(self, name, args):
        name = name.lower()
        if name in ('push', 'enqueue', 'enq', 'add'):
            if self.cls == 'PriorityQueue':
                at = 0
                while at < len(self.items) and self.items[at] <= args[0]:
                    at += 1
                self.items.insert(at, args[0])
            else:
                self.items.append(args[0])
            return UNDEF
        if name in ('pop', 'dequeue', 'deq'):
            if not self.items:
                raise PseudoError(f'{self.cls} is empty')
            return self.items.pop() if self.cls == 'Stack' else self.items.pop(0)
        if name in ('peek', 'top', 'front'):
            return self.items[-1] if self.cls == 'Stack' else self.items[0]
        if name == 'isempty':
            return not self.items
        if name == 'size':
            return len(self.items)
        raise PseudoError(f'no method {name}')


OPS = {'＋': '+', '－': '-', '−': '-', '×': '*', '÷': '/', '＝': '=', '≠': '!=', '≦': '<=', '≧': '>=', '≤': '<=', '≥': '>=', '＜': '<', '＞': '>',
       '（': '(', '）': ')', '，': ',', '、': ',', '［': '[', '］': ']', '｛': '{', '｝': '}', '：': ':', '∧': 'and', '∨': 'or', '¬': 'not'}
WORDS = ['未定義の値', '未定義', 'の要素数', 'の文字数', 'の商', 'の余り']
TOKEN = re.compile(r'''\s*(?:(?P<num>\d+\.\d+|\d+)|(?P<str>"[^"]*"|'[^']*')|(?P<name>[A-Za-z_][A-Za-z0-9_]*)|(?P<op><=|>=|!=|<>|==|[-+*/%=<>()\[\]{},.])|(?P<word>WORDS))'''.replace('WORDS', '|'.join(WORDS)))


def tokenize(text):
    out = []
    at = 0
    # Operators to ASCII, outside string literals only.
    parts = re.split(r'("[^"]*"|\'[^\']*\')', text)
    text = ''.join(p if i % 2 else re.sub(r'\s+(の(?:要素数|文字数|商|余り))', r' \1', ''.join(f' {OPS[c]} ' if OPS.get(c, '').isalpha() else OPS.get(c, c) for c in p)) for i, p in enumerate(parts))
    text = text.rstrip()
    while at < len(text):
        m = TOKEN.match(text, at)
        if not m:
            raise PseudoError(f'cannot read {text[at:]!r} in {text!r}')
        kind = m.lastgroup
        value = m.group(kind)
        if kind == 'num':
            out.append(('num', float(value) if '.' in value else int(value)))
        elif kind == 'str':
            out.append(('str', value[1:-1]))
        elif kind == 'name' and value in ('and', 'or', 'not', 'mod'):
            out.append(('op', value))
        else:
            out.append((kind, {'==': '=', '<>': '!='}.get(value, value)))
        at = m.end()
    return out


class Parser:
    """Expressions, by precedence: or, and, comparison, + -, * / mod, unary (not, -), then . [] () and の要素数, as the exams'
    notation: not binds before a comparison, so "not (x ＝ 5)" needs its brackets."""
    COMPARE = ('=', '!=', '<', '>', '<=', '>=')

    def __init__(self, text):
        self.text, self.toks, self.at = text, tokenize(text), 0

    def peek(self, *values):
        return self.at < len(self.toks) and self.toks[self.at][0] in ('op', 'word') and self.toks[self.at][1] in values

    def take(self, value):
        if not self.peek(value):
            raise PseudoError(f'expected {value} in {self.text!r}')
        self.at += 1

    def whole(self):
        node = self.either()
        if self.at != len(self.toks):
            raise PseudoError(f'left over {self.toks[self.at:]} in {self.text!r}')
        return node

    def many(self):
        nodes = [self.either()]
        while self.peek(','):
            self.at += 1
            nodes.append(self.either())
        if self.at != len(self.toks):
            raise PseudoError(f'left over {self.toks[self.at:]} in {self.text!r}')
        return nodes

    def _left(self, ops, below):
        node = below()
        while self.peek(*ops):
            op = self.toks[self.at][1]
            self.at += 1
            node = ('bin', op, node, below())
        return node

    def either(self):
        return self._left(('or',), self.both)

    def both(self):
        return self._left(('and',), self.comparison)

    def comparison(self):
        node = self._left(('=', '!=', '<', '>', '<=', '>='), self.sum)
        if node[0] == 'bin' and node[1] in self.COMPARE and node[2][0] == 'bin' and node[2][1] in self.COMPARE:
            raise PseudoError(f'comparisons in a row (write "a ≦ b and b ≦ c"): {self.text!r}')
        return node

    def sum(self):
        return self._left(('+', '-'), self.product)

    def product(self):
        node = self.unary()
        while self.peek('*', '/', '%', 'mod'):
            op = self.toks[self.at][1]
            self.at += 1
            node = ('bin', op, node, self.unary())
            if op == '/' and self.peek('の商', 'の余り'):
                node = ('bin', '//' if self.toks[self.at][1] == 'の商' else 'mod', node[2], node[3])
                self.at += 1
        return node

    def unary(self):
        if self.peek('-'):
            self.at += 1
            return ('neg', self.unary())
        if self.peek('+'):
            self.at += 1
            return self.unary()
        if self.peek('not'):
            self.at += 1
            return ('not', self.unary())
        return self.postfix()

    def args(self, close):
        nodes = []
        if self.peek(close):
            self.at += 1
            return nodes
        while True:
            nodes.append(self.either())
            if self.peek(close):
                self.at += 1
                return nodes
            self.take(',')

    def postfix(self):
        if self.at >= len(self.toks):
            raise PseudoError(f'the expression ends early: {self.text!r}')
        kind, value = self.toks[self.at]
        self.at += 1
        if kind == 'num' or kind == 'str':
            node = ('const', value)
        elif kind == 'word' and value.startswith('未定義'):
            node = ('const', UNDEF)
        elif kind == 'name':
            if value in ('true', 'false'):
                node = ('const', value == 'true')
            elif self.peek('('):
                self.at += 1
                node = ('call', value, self.args(')'))
            else:
                node = ('var', value)
        elif value == '(':
            node = self.either()
            self.take(')')
        elif value == '{':
            node = ('array', self.args('}'))
        else:
            raise PseudoError(f'unexpected {value!r} in {self.text!r}')
        while True:
            if self.peek('['):
                self.at += 1
                node = ('index', node, self.args(']'))
            elif self.peek('.'):
                self.at += 1
                kind, name = self.toks[self.at]
                if kind != 'name':
                    raise PseudoError(f'a field name is expected in {self.text!r}')
                self.at += 1
                if self.peek('('):
                    self.at += 1
                    node = ('method', node, name, self.args(')'))
                else:
                    node = ('field', node, name)
            elif self.peek('の要素数', 'の文字数'):
                self.at += 1
                node = ('len', node)
            else:
                return node


TYPE = r'(?:[A-Za-z_][A-Za-z0-9_]*|[^\s:：A-Za-z0-9(（←]+?型|文字列型)(?:の?二次元配列|の?配列の配列|配列の配列|の?配列|の?リスト)?(?:の参照)?'
DECL = re.compile(rf'^(?:大域\s*[:：]\s*)?({TYPE})\s*[:：]\s*(.+)$')
FUNC = re.compile(rf'^○\s*(?:({TYPE})\s*[:：]\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*[(（](.*)[)）]\s*$')


def split_top(text, sep=','):
    """Split at commas outside brackets and strings."""
    out, depth, quote, start = [], 0, None, 0
    for i, c in enumerate(text):
        if quote:
            quote = None if c == quote else quote
        elif c in '"\'':
            quote = c
        elif c in '([{（［｛':
            depth += 1
        elif c in ')]}）］｝':
            depth -= 1
        elif depth == 0 and c in (sep, '，', '、'):
            out.append(text[start:i])
            start = i + 1
    out.append(text[start:])
    return [x.strip() for x in out]


def lines_of(source):
    source = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
    out = []
    for line in source.split('\n'):
        line = re.sub(r'//.*$', '', line).strip().strip('　').strip()
        if line:
            out.append(line)
    return out


def condition(line, word):
    m = re.match(rf'^{word}\s*[(（](.*)[)）]\s*$', line)
    return m.group(1) if m else None


class Program:
    def __init__(self, source):
        self.lines = lines_of(source)
        self.at = 0
        self.functions = {}
        self.body = []
        while self.at < len(self.lines):
            m = FUNC.match(self.lines[self.at])
            if m:
                self.at += 1
                params = [split_top(p, ':')[-1] if re.search('[:：]', p) else p for p in split_top(m.group(3))] if m.group(3).strip() else []
                params = [re.split('[:：]', p)[-1].strip() for p in params]
                body = self.block(('○',))
                self.functions[m.group(2)] = (params, body)
            elif self.lines[self.at].startswith('○'):
                raise PseudoError(f'cannot read the heading {self.lines[self.at]!r} (it must be on one line)')
            else:
                self.body += self.block(('○',), one=True)

    def ends(self, words):
        line = self.lines[self.at]
        return any(line == w or (w in ('elseif', 'while') and re.match(rf'^{w}\s*[(（]', line)) or (w == '○' and line.startswith('○')) for w in words)

    def block(self, until, one=False):
        out = []
        while self.at < len(self.lines) and not self.ends(until):
            out.append(self.statement())
            if one:
                break
        return out

    def expect(self, word):
        if self.at >= len(self.lines) or self.lines[self.at] != word:
            raise PseudoError(f'{word} is missing' + (f' before {self.lines[self.at]!r}' if self.at < len(self.lines) else ''))
        self.at += 1

    def statement(self):
        line = self.lines[self.at]
        self.at += 1
        if (c := condition(line, 'if')) is not None:
            branches, other = [(Parser(c).whole(), self.block(('elseif', 'else', 'endif')))], []
            while self.at < len(self.lines) and (c := condition(self.lines[self.at], 'elseif')) is not None:
                self.at += 1
                branches.append((Parser(c).whole(), self.block(('elseif', 'else', 'endif'))))
            if self.at < len(self.lines) and self.lines[self.at] == 'else':
                self.at += 1
                other = self.block(('endif',))
            self.expect('endif')
            return ('if', branches, other)
        if line == 'do':
            body = []
            # `while (...)` alone ends the do; a while loop inside it has its own endwhile.
            while True:
                if self.at >= len(self.lines):
                    raise PseudoError('while (...) is missing after do')
                c = condition(self.lines[self.at], 'while')
                if c is not None and not self.has_endwhile():
                    self.at += 1
                    return ('do', Parser(c).whole(), body)
                body.append(self.statement())
        if (c := condition(line, 'while')) is not None:
            body = self.block(('endwhile',))
            self.expect('endwhile')
            return ('while', Parser(c).whole(), body)
        if (c := condition(line, 'for')) is not None:
            body = self.block(('endfor',))
            self.expect('endfor')
            m = re.match(r'^\s*([A-Za-z_]\w*)\s*を\s*(.+?)\s*から\s*(.+?)\s*まで\s*(.+?)\s*ずつ\s*(増やす|減らす)\s*$', c)
            if m:
                return ('for', m.group(1), Parser(m.group(2)).whole(), Parser(m.group(3)).whole(), Parser(m.group(4)).whole(), m.group(5) == '増やす', body)
            m = re.match(r'^\s*(.+?)\s*の要素を順に\s*([A-Za-z_]\w*)\s*に代入する\s*$', c) or None
            if m:
                return ('each', m.group(2), Parser(m.group(1)).whole(), body)
            m = re.match(r'^\s*([A-Za-z_]\w*)\s*に\s*(.+?)\s*の要素を順に代入する\s*$', c)
            if m:
                return ('each', m.group(1), Parser(m.group(2)).whole(), body)
            raise PseudoError(f'cannot read for ({c})')
        if line == 'return':
            return ('return', None)
        if m := re.match(r'^return\s*(.+)$', line):
            return ('return', Parser(m.group(1)).whole())
        if m := re.match(r'^(.+?)\s*(?:の値)?\s*を\s*(?:この順に)?\s*(?:コンマ区切りで|空白区切りで|改行して)?\s*出力する$', line):
            return ('print', Parser(m.group(1)).many())
        if m := re.match(r'^(.+?)\s*の末尾に\s*(.+?)\s*(?:の値)?\s*を?\s*追加する$', line):
            return ('append', Parser(m.group(1)).whole(), Parser(m.group(2)).whole())
        if m := DECL.match(line):
            wide = bool(re.match(r'^大域', line))
            declared = []
            for part in split_top(m.group(2)):
                name, arrow, value = part.partition('←')
                declared.append((name.strip(), Parser(value).whole() if arrow else None))
            return ('declare', wide, declared, 'の配列' in m.group(1) or m.group(1).endswith('配列'))
        if '←' in line:
            left, _, right = line.partition('←')
            return ('assign', Parser(left).whole(), Parser(right).whole())
        node = Parser(line).whole()
        if node[0] not in ('call', 'method'):
            raise PseudoError(f'not a statement: {line!r}')
        return ('do-call', node)

    def has_endwhile(self):
        """Whether the while (...) at this line opens a loop (its endwhile comes before the enclosing block ends)."""
        depth = 0
        for line in self.lines[self.at:]:
            if line.startswith('○'):
                return False
            if line in ('do', ) or condition(line, 'if') is not None or condition(line, 'for') is not None:
                depth += 1
            elif line in ('endif', 'endfor'):
                depth -= 1
                if depth < 0:
                    return False
            elif line == 'endwhile' and depth == 0:
                return True
        return False


class Return(Exception):
    def __init__(self, value):
        self.value = value


class Machine:
    def __init__(self, program, classes=None, limit=200_000):
        self.p, self.classes, self.limit = program, classes or {}, limit
        self.globals, self.output, self.calls, self.steps, self.depth = {}, [], Counter(), 0, 0

    # -- values
    def name(self, env, name):
        for scope in (env, self.globals):
            if name in scope:
                return scope[name]
        raise PseudoError(f'{name} has no value')

    def index(self, array, at):
        for i, k in enumerate(at):
            if not isinstance(array, (list, str)):
                raise PseudoError('not an array')
            if isinstance(k, float) and k.is_integer():
                k = int(k)
            if not isinstance(k, int) or isinstance(k, bool) or not 1 <= k <= len(array):
                raise PseudoError(f'index {k} is out of 1..{len(array)}')
            if i == len(at) - 1:
                return array, k - 1
            array = array[k - 1]

    def ev(self, node, env):
        self.steps += 1
        if self.steps > self.limit:
            raise PseudoError('too many steps (an endless loop?)')
        kind = node[0]
        if kind == 'const':
            return node[1]
        if kind == 'var':
            return self.name(env, node[1])
        if kind == 'array':
            return [self.ev(x, env) for x in node[1]]
        if kind == 'neg':
            return -self.ev(node[1], env)
        if kind == 'not':
            return not self.truth(self.ev(node[1], env))
        if kind == 'len':
            return len(self.ev(node[1], env))
        if kind == 'index':
            array, k = self.index(self.ev(node[1], env), [self.ev(x, env) for x in node[2]])
            return array[k]
        if kind == 'field':
            obj = self.ev(node[1], env)
            if not isinstance(obj, Obj) or node[2] not in obj.fields:
                raise PseudoError(f'no field {node[2]} on {show(obj)}')
            return obj.fields[node[2]]
        if kind == 'method':
            obj = self.ev(node[1], env)
            if not isinstance(obj, Box):
                raise PseudoError(f'no method {node[2]}')
            return obj.call(node[2], [self.ev(x, env) for x in node[3]])
        if kind == 'call':
            return self.call(node[1], [self.ev(x, env) for x in node[2]])
        op, a = node[1], self.ev(node[2], env)
        if op == 'and':
            return self.truth(a) and self.truth(self.ev(node[3], env))
        if op == 'or':
            return self.truth(a) or self.truth(self.ev(node[3], env))
        b = self.ev(node[3], env)
        if op in ('=', '!='):
            same = a is b if isinstance(a, (Undefined, Obj)) or isinstance(b, (Undefined, Obj)) else a == b
            return same if op == '=' else not same
        if isinstance(a, Undefined) or isinstance(b, Undefined):
            raise PseudoError(f'未定義 used with {op}')
        if op == '+' and isinstance(a, str) != isinstance(b, str):
            raise PseudoError('text ＋ number')
        if op == '/':
            if b == 0:
                raise PseudoError('÷ 0')
            q = a / b
            return a // b if isinstance(a, int) and isinstance(b, int) and a % b == 0 else q
        if op in ('//', '%', 'mod') and b == 0:
            raise PseudoError('÷ 0')
        if op in ('//', '%', 'mod') and (a < 0 or b < 0):
            raise PseudoError('the quotient and remainder of a negative number depend on the language: avoid them')
        return {'+': lambda: a + b, '-': lambda: a - b, '*': lambda: a * b, '//': lambda: a // b, '%': lambda: a % b, 'mod': lambda: a % b,
                '<': lambda: a < b, '>': lambda: a > b, '<=': lambda: a <= b, '>=': lambda: a >= b}[op]()

    @staticmethod
    def truth(value):
        if not isinstance(value, bool):
            raise PseudoError(f'a condition must be true or false, got {show(value)}')
        return value

    def call(self, name, args):
        if name in self.p.functions:
            self.calls[name] += 1
            params, body = self.p.functions[name]
            if len(params) != len(args):
                raise PseudoError(f'{name} takes {len(params)} arguments, got {len(args)}')
            self.depth += 1
            if self.depth > 150:
                raise PseudoError('the calls nest too deep')
            try:
                self.run(body, dict(zip(params, args)))
            except Return as done:
                return done.value
            finally:
                self.depth -= 1
            return UNDEF
        if name in self.classes:
            fields = self.classes[name]
            return Obj(name, {f: args[i] if i < len(args) else UNDEF for i, f in enumerate(fields)})
        if name in ('Stack', 'Queue', 'PriorityQueue'):
            return Box(name)
        raise PseudoError(f'no function {name}')

    # -- statements
    def set(self, target, value, env):
        if target[0] == 'var':
            scope = env if target[1] in env or target[1] not in self.globals else self.globals
            scope[target[1]] = value
        elif target[0] == 'index':
            array, k = self.index(self.ev(target[1], env), [self.ev(x, env) for x in target[2]])
            if not isinstance(array, list):
                raise PseudoError('cannot assign into text')
            array[k] = value
        elif target[0] == 'field':
            obj = self.ev(target[1], env)
            if not isinstance(obj, Obj):
                raise PseudoError(f'no field {target[2]} on {show(obj)}')
            obj.fields[target[2]] = value
        else:
            raise PseudoError('cannot assign to that')

    def run(self, body, env):
        for s in body:
            self.steps += 1
            if self.steps > self.limit:
                raise PseudoError('too many steps (an endless loop?)')
            kind = s[0]
            if kind == 'assign':
                self.set(s[1], self.ev(s[2], env), env)
            elif kind == 'declare':
                for name, value in s[2]:
                    scope = self.globals if s[1] else env
                    scope[name] = self.ev(value, env) if value is not None else ([] if s[3] else UNDEF)
            elif kind == 'if':
                for test, block in s[1]:
                    if self.truth(self.ev(test, env)):
                        self.run(block, env)
                        break
                else:
                    self.run(s[2], env)
            elif kind == 'while':
                while self.truth(self.ev(s[1], env)):
                    self.run(s[2], env)
            elif kind == 'do':
                while True:
                    self.run(s[2], env)
                    if not self.truth(self.ev(s[1], env)):
                        break
            elif kind == 'for':
                _, name, start, stop, by, up, block = s
                i = self.ev(start, env)
                while True:
                    end, step = self.ev(stop, env), self.ev(by, env)
                    if (i > end) if up else (i < end):
                        break
                    self.set(('var', name), i, env)
                    self.run(block, env)
                    i = i + step if up else i - step
            elif kind == 'each':
                for x in list(self.ev(s[2], env)):
                    self.set(('var', s[1]), x, env)
                    self.run(s[3], env)
            elif kind == 'return':
                raise Return(UNDEF if s[1] is None else self.ev(s[1], env))
            elif kind == 'print':
                self.output += [show(self.ev(x, env)) for x in s[1]]
            elif kind == 'append':
                self.ev(s[1], env).append(self.ev(s[2], env))
            elif kind == 'do-call':
                self.ev(s[1], env)


def show(value):
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, Undefined):
        return '未定義'
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else f'{value:.10g}'
    if isinstance(value, list):
        return '{' + ', '.join(show(x) for x in value) + '}'
    if isinstance(value, Obj):
        return value.cls
    return str(value)


def run(source, main='', classes=None, limit=200_000):
    """Run a program, then `main` (more lines at the top level), and return what it printed."""
    program = Program(source + '\n○__main__()\n' + main if main else source)
    machine = Machine(program, classes, limit)
    machine.run(program.body, machine.globals)
    if main:
        try:
            machine.run(program.functions['__main__'][1], machine.globals)
        except Return:
            pass
    return Result(machine.output, machine.calls, machine.steps, machine.globals)


BLANK = re.compile(r'［\s*([a-zａ-ｚ])\s*］')


def fill(source, blanks):
    """The program with its blanks ［ a ］ ［ b ］ ... filled: `blanks` is a text (one blank) or {'a': text, ...}."""
    names = sorted({unicodedata.normalize('NFKC', m) for m in BLANK.findall(source)})
    if isinstance(blanks, str):
        if len(names) != 1:
            raise PseudoError(f'the program has {len(names)} different blanks')
        blanks = {names[0]: blanks}
    if set(blanks) != set(names):
        raise PseudoError(f'the blanks are {names}, not {sorted(blanks)}')
    return BLANK.sub(lambda m: blanks[unicodedata.normalize('NFKC', m.group(1))], source)
