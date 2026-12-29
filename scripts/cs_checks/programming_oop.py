"""Recomputing the answers of programming/oop and programming/functional: the Python a page shows is the Python that is run."""

import contextlib as _contextlib
import io as _io
import re as _re


def python_prints(code, main=''):
    """What the Python code, then `main`, prints: its lines joined by ", "."""
    out = _io.StringIO()
    names = {'__name__': 'lesson'}
    with _contextlib.redirect_stdout(out):
        exec(compile(code + '\n' + main, '<lesson>', 'exec'), names)  # noqa: S102 - the book's own programs
    return ', '.join(out.getvalue().split('\n')[:-1])


def python_fill_choice(code, choices, fills, out):
    """The only choice whose texts for the blanks ［ a ］, ［ b ］ ... make the Python code print `out`."""
    right = []
    for choice, texts in zip(choices, fills, strict=True):
        filled = _re.sub(r'［ ([a-z]) ］', lambda m: texts['abcdef'.index(m.group(1))], code)
        try:
            if python_prints(filled) == out:
                right.append(choice)
        except Exception:  # noqa: BLE001 - a wrong choice may not run at all
            continue
    if len(right) != 1:
        raise ValueError(f'{len(right)} choices print {out}')
    return right[0]


def broken_pair(scenes, left, right):
    """Scenes [name, [how many right objects each left one has], [how many left objects each right one has]]: the two that a line with
    the multiplicity `left` at the left end and `right` at the right end does not allow, as "アとイ"."""

    def allows(many, count):
        low, _, high = many.partition('..')
        return int(low) <= count and (high == '*' or count <= int(high or low))

    broken = [name for name, rights, lefts in scenes if not all(allows(right, n) for n in rights) or not all(allows(left, n) for n in lefts)]
    if len(broken) != 2:
        raise ValueError(f'{broken} are not allowed')
    return 'と'.join(broken)
