"""Recomputing the answers of discrete/integers (called from a check's `expr`, scripts/verify_cs.py)."""


def _bits(pattern):
    return pattern.replace(' ', '')


def ints_signed(pattern):
    """The value of a bit pattern read as two's complement: the highest bit weighs -2^(n-1)."""
    b = _bits(pattern)
    return -int(b[0]) * 2 ** (len(b) - 1) + (int(b[1:], 2) if len(b) > 1 else 0)


def ints_pattern(value, n):
    """The n-bit two's complement pattern of a value (an error when it does not fit)."""
    if not -2 ** (n - 1) <= value < 2 ** (n - 1):
        raise ValueError(f'{value} does not fit in {n} bits')
    return ''.join(str(value >> i & 1) for i in reversed(range(n)))


def ints_wrap(value, n):
    """What is left of a sum in n bits of two's complement, the rest thrown away."""
    return ints_signed(''.join(str(value >> i & 1) for i in reversed(range(n))))


def ints_range(n):
    values = [ints_signed(''.join(str(p >> i & 1) for i in reversed(range(n)))) for p in range(2 ** n)]
    return f'{min(values)}〜{max(values)}'


def ints_overflowing(sums, n):
    """The sums [a, b] whose true value does not fit in n bits of two's complement, written as "a + b"."""
    show = lambda x: f'({x})' if x < 0 else str(x)
    return [f'{a} + {show(b)}' for a, b in sums if ints_wrap(a + b, n) != a + b]


def ints_shift_right(pattern, k, kind):
    """The pattern moved k places to the right: the empty places filled with the sign ("arithmetic") or with 0 ("logical")."""
    b = _bits(pattern)
    return ((b[0] if kind == 'arithmetic' else '0') * k + b)[:len(b)]


def ints_shift_right_pair(pattern, k):
    return f'算術 {ints_signed(ints_shift_right(pattern, k, "arithmetic"))}、論理 {ints_signed(ints_shift_right(pattern, k, "logical"))}'
