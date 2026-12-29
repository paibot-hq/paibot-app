"""Recomputing the answers of algorithms/numeric (called from a check's `expr`, scripts/verify_cs.py)."""


def common_largest(a, b):
    """The greatest common divisor, by trying every divisor (not the way the lesson teaches)."""
    return max(d for d in range(1, min(a, b) + 1) if a % d == 0 and b % d == 0)


def common_least(a, b):
    """The least common multiple, by trying the multiples of a."""
    return next(m for m in range(a, a * b + 1, a) if m % b == 0)


def euclid_divisions(a, b):
    """How many divisions Euclid's algorithm makes until the remainder is 0."""
    count = 0
    while b:
        a, b, count = b, a % b, count + 1
    return count


def euclid_longest(pairs):
    """Of some pairs, the one with the most divisions (it must be only one)."""
    counts = [euclid_divisions(*p) for p in pairs]
    if counts.count(max(counts)) != 1:
        raise ValueError(f'not one: {counts}')
    return pairs[counts.index(max(counts))]


def smallest_factor(n):
    return next(d for d in range(2, n + 1) if n % d == 0)


def newton_root(a, x, times):
    """The value after some steps of Newton's method for x² = a."""
    for _ in range(times):
        x = x - (x * x - a) / (2 * x)
    return x
