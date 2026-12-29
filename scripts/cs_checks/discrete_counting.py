"""Recomputing the answers of discrete/counting (called from a check's `expr`, scripts/verify_cs.py), by going through every case."""

from fractions import Fraction
from itertools import combinations, product


def count_strings(length, groups, needed):
    """How many strings of the length over kinds of characters (`groups`: how many of each kind) have the kind number `needed` in them."""
    total = 0
    for kinds in product(range(len(groups)), repeat=length):
        if needed in kinds:
            ways = 1
            for kind in kinds:
                ways *= groups[kind]
            total += ways
    return total


def draw_probability(counts, drawn, rule):
    """The probability, drawing without putting back from counts[0] of kind a, counts[1] of kind b, that `rule` (Python over a and b,
    how many of each were drawn) holds."""
    things = ['a'] * counts[0] + ['b'] * counts[1]
    hands = [''.join(hand) for hand in combinations(things, drawn)]
    good = sum(bool(eval(rule, {'__builtins__': {}}, {'a': hand.count('a'), 'b': hand.count('b')})) for hand in hands)  # noqa: S307 - our own text
    return float(Fraction(good, len(hands)))


def draw_mean(counts, drawn):
    """The mean number of kind a among those drawn without putting back."""
    things = [1] * counts[0] + [0] * counts[1]
    hands = list(combinations(things, drawn))
    return sum(map(sum, hands)) / len(hands)


def dice_probability(count, total):
    """The probability that `count` dice add up to `total`."""
    rolls = list(product(range(1, 7), repeat=count))
    return sum(sum(roll) == total for roll in rolls) / len(rolls)


def mean_attempts(success, most):
    """The mean number of tries, trying again until one succeeds but at most `most` times: P(at least k tries) added up over k."""
    return sum((1 - success) ** (k - 1) for k in range(1, most + 1))
