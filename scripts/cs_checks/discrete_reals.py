"""Recomputing the answers of discrete/reals (called from a check's `expr`, scripts/verify_cs.py)."""

import math
import struct
from decimal import Decimal


def _single(x):
    """x as the nearest single-precision number (ties to even)."""
    return struct.unpack('>f', struct.pack('>f', x))[0]


def reals_half(x):
    """x as the nearest half-precision number (ties to even)."""
    x = struct.unpack('>e', struct.pack('>e', x))[0]
    return int(x) if x == int(x) else x


def _fields(x):
    b = f'{struct.unpack(">I", struct.pack(">f", x))[0]:032b}'
    return b[0], b[1:9], b[9:]


def reals_fixed(x, places):
    """The multiple of 2^-places nearest to x: what a fixed-point number with that many bits after the point holds."""
    return math.floor(x * 2 ** places + 0.5) / 2 ** places


def reals_fixed_value(pattern, places):
    """An unsigned fixed-point pattern with `places` bits after the point."""
    return int(pattern.replace(' ', ''), 2) / 2 ** places


def reals_exponent_bits(x):
    return _fields(x)[1]


def reals_single_bits(x):
    return ' '.join(_fields(x))


def reals_single(pattern):
    """The value of 32 bits read as a single-precision number."""
    return struct.unpack('>f', int(pattern.replace(' ', ''), 2).to_bytes(4, 'big'))[0]


def reals_count_stops():
    """Where counting up by 1 in single precision stops: the first power of two p with p + 1 rounded back to p, after making sure
    that every p - 1 before it was still counted up to p."""
    for k in range(0, 40):
        p = float(2 ** k)
        if _single(p + 1) == p:
            return int(p)
        if _single(_single(2 * p - 1) + 1) != 2 * p:
            raise ValueError(f'stops before {2 * p}')
    raise ValueError('never stops')


def reals_sig(x, digits):
    """x rounded to so many significant digits (half up on the decimal digits shown)."""
    if x == 0:
        return 0.0
    place = digits - 1 - math.floor(math.log10(abs(x)))
    return math.copysign(math.floor(abs(x) * 10 ** place + 0.5 + 1e-12), x) / 10 ** place


def reals_least_digits(expressions):
    """Of "a - b" and "a + b" with approximate decimals, the one whose result keeps the fewest reliable digits (its digits down to the
    last place of the numbers)."""
    kept = {}
    for text in expressions:
        a, op, b = text.split(' ')
        a, b = Decimal(a), Decimal(b)
        value = a - b if op == '-' else a + b
        kept[text] = len(value.as_tuple().digits)
    least = min(kept.values())
    found = [text for text, digits in kept.items() if digits == least]
    if len(found) != 1:
        raise ValueError(f'{kept}')
    return found[0]
