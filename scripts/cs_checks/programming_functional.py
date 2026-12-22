"""Recomputing the answers of programming/functional (called from a check's `expr`, scripts/verify_cs.py). The Python shown is run by
python_prints and python_fill_choice of programming_oop.py."""

import contextlib as _contextlib
import copy as _copy
import io as _io


def the_pure_function(code, names, argument):
    """The only function of the Python code that gives the same value twice for the same argument, leaves the argument and the global
    variables as they were, and prints nothing."""
    pure = []
    for name in names:
        world = {}
        exec(compile(code, '<lesson>', 'exec'), world)  # noqa: S102 - the book's own programs
        before = {k: _copy.deepcopy(v) for k, v in world.items() if isinstance(v, (int, list))}
        args, out = [_copy.deepcopy(argument) for _ in range(2)], _io.StringIO()
        with _contextlib.redirect_stdout(out):
            values = [world[name](x) for x in args]
        same = all(world[k] == v for k, v in before.items())
        if values[0] == values[1] and all(x == argument for x in args) and same and not out.getvalue():
            pure.append(name)
    if len(pure) != 1:
        raise ValueError(f'pure: {pure}')
    return pure[0]


def split_reduce_differs(op, xs):
    """Whether reducing the two halves apart and joining the results gives another value than reducing the whole from the left."""
    f = {'+': lambda a, x: a + x, 'max': max, '-': lambda a, x: a - x}[op]

    def fold(values):
        a = values[0]
        for x in values[1:]:
            a = f(a, x)
        return a

    half = len(xs) // 2
    return 'はい' if f(fold(xs[:half]), fold(xs[half:])) != fold(xs) else 'いいえ'


def the_unsplittable(names, ops, xs):
    """The only one of `names` whose operation (`ops`) gives another answer when the list is split in two."""
    found = [name for name, op in zip(names, ops, strict=True) if split_reduce_differs(op, xs) == 'はい']
    if len(found) != 1:
        raise ValueError(f'{found}')
    return found[0]
