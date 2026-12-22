"""Recomputing the answers of data-structures/stacks-queues (called from a check's `expr`, scripts/verify_cs.py)."""

import re as _re
from fractions import Fraction as _Fraction

_WIDE = {'+': '＋', '-': '－', '*': '×', '/': '÷'}


def to_rpn(infix):
    """An infix expression (letters or numbers, + - * / and brackets, left to right for equals) as reverse Polish, by a stack."""
    level, out, ops = {'+': 1, '-': 1, '*': 2, '/': 2}, [], []
    for token in _re.findall(r'\d+|[A-Za-z]|[-+*/()]', infix):
        if token == '(':
            ops.append(token)
        elif token == ')':
            while ops[-1] != '(':
                out.append(ops.pop())
            ops.pop()
        elif token in level:
            while ops and ops[-1] != '(' and level[ops[-1]] >= level[token]:
                out.append(ops.pop())
            ops.append(token)
        else:
            out.append(token)
    out += reversed(ops)
    return ' '.join(_WIDE.get(token, token) for token in out)


def _rpn(text):
    stack, deepest = [], 0
    for token in text.split():
        if token in '+-*/':
            right, left = stack.pop(), stack.pop()
            stack.append(left + right if token == '+' else left - right if token == '-' else left * right if token == '*' else left / right)
        else:
            stack.append(_Fraction(int(token)))
        deepest = max(deepest, len(stack))
    if len(stack) != 1:
        raise ValueError('not one value left')
    return stack[0], deepest


def rpn_value(text):
    """The value of a reverse Polish expression ("7 2 3 + -")."""
    value = float(_rpn(text)[0])
    return int(value) if value.is_integer() else value


def rpn_depth(text):
    """The most values on the stack at once while it is worked out."""
    return _rpn(text)[1]


def _stack_can(order):
    """Whether 1, 2, ..., n pushed in this order can be popped in `order`, by trying it."""
    stack, wanted = [], list(order)
    for x in range(1, len(order) + 1):
        stack.append(x)
        while stack and wanted and stack[-1] == wanted[0]:
            stack.pop()
            wanted.pop(0)
    return not wanted


def stack_orders(orders, possible=1):
    """The only one of the orders that a stack can give (possible=1) or cannot (possible=0)."""
    found = [order for order in orders if _stack_can(order) == bool(possible)]
    if len(found) != 1:
        raise ValueError(f'{len(found)} such orders')
    return found[0]
