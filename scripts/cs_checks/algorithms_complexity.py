"""Recomputing the answers of algorithms/complexity (called from a check's `expr`, scripts/verify_cs.py): the counts are counted."""


def pair_count(n):
    """How many comparisons it takes to compare every two of n people once."""
    return sum(1 for i in range(1, n) for _ in range(i + 1, n + 1))


def lock_worst(digits):
    """The tries a dial lock of that many digits takes when the right number is the last one."""
    return len(range(10 ** digits))


def first_fewer(a, b, limit=100_000):
    """The smallest n >= 1 at which the polynomial a (its coefficients from the constant up) is less than b."""
    value = lambda coefficients, n: sum(c * n ** k for k, c in enumerate(coefficients))
    return next(n for n in range(1, limit) if value(a, n) < value(b, n))


def label_of_least(pairs):
    """The label of the smallest value among [label, value] pairs (the only smallest one)."""
    least = min(value for _, value in pairs)
    (label,) = [name for name, value in pairs if value == least]
    return label


def worst_and_average(tries):
    """The worst and the average number of tries, from [tries, percent] pairs, as a choice says them."""
    if sum(share for _, share in tries) != 100:
        raise ValueError('the shares must add up to 100')
    average = sum(count * share for count, share in tries) / 100
    return f'最悪 {max(count for count, _ in tries)} 回、平均 {average:g} 回'


def method_that_fits(methods, most_steps, most_bytes):
    """The one method among [name, steps, bytes] that stays within both limits."""
    (name,) = [m[0] for m in methods if m[1] <= most_steps and m[2] <= most_bytes]
    return name
