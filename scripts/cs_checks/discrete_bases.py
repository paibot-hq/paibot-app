"""Recomputing the answers of discrete/bases (called from a check's `expr`, scripts/verify_cs.py). Exact: fractions, no floats."""

from fractions import Fraction

_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'


def _value(text, base):
    whole, _, part = str(text).replace(' ', '').partition('.')
    digits = [_DIGITS.index(c) for c in whole + part]
    if any(d >= base for d in digits):
        raise ValueError(f'{text} is not a number in base {base}')
    total = Fraction(0)
    for d in digits:
        total = total * base + d
    return total / Fraction(base) ** len(part)


def _write(x, base, places):
    whole, part, out = x.numerator // x.denominator, x - x.numerator // x.denominator, ''
    while True:
        whole, r = divmod(whole, base)
        out = _DIGITS[r] + out
        if whole == 0:
            break
    if part:
        out += '.'
    for _ in range(places):
        if not part:
            return out
        part *= base
        d = part.numerator // part.denominator
        out, part = out + _DIGITS[d], part - d
    if part:
        raise ValueError(f'more than {places} places')
    return out


def bases_from(text, base):
    """The value of a numeral written in the base: bases_from("1101.1", 2) is 13.5."""
    x = _value(text, base)
    return int(x) if x.denominator == 1 else float(x)


def bases_convert(text, base, to):
    """The same number written in another base, all its digits (an error if it does not end)."""
    return _write(_value(text, base), to, 40)


def bases_finite(texts, base):
    """Which of these decimals end when written in the base."""
    out = []
    for text in texts:
        q = _value(text, 10).denominator
        while any(q % p == 0 and base % p == 0 for p in range(2, base + 1)):
            q //= next(p for p in range(2, base + 1) if q % p == 0 and base % p == 0)
        if q == 1:
            out.append(text)
    return out


def bases_where_sum(a, b, c):
    """The one base, up to 36, in which a + b = c."""
    found = []
    for base in range(2, 37):
        try:
            if _value(a, base) + _value(b, base) == _value(c, base):
                found.append(base)
        except ValueError:
            pass
    if len(found) != 1:
        raise ValueError(f'bases {found}')
    return found[0]
