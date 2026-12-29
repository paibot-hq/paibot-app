"""Recomputing the answers of data-structures/hashing (called from a check's `expr`, scripts/verify_cs.py). A key's own shelf is
key mod m, counted from 0."""


def hash_chain(keys, m, shelf):
    """What the chain of a shelf holds after the keys are put in, in order."""
    return [k for k in keys if k % m == shelf]


def hash_chain_looks(keys, m, key):
    """How many keys a search for `key` looks at in its chain (new keys go to the end)."""
    chain = hash_chain(keys, m, key % m)
    return chain.index(key) + 1 if key in chain else len(chain)


def hash_longest(keys, m):
    """The length of the longest chain."""
    return max(len(hash_chain(keys, m, shelf)) for shelf in range(m))


def hash_same(candidates, key, m):
    """The one candidate that falls on the same shelf as key."""
    same = [c for c in candidates if c % m == key % m]
    if len(same) != 1:
        raise ValueError(f'{len(same)} candidates collide')
    return same[0]


def hash_collision(n, m):
    """The probability that n keys, each on one of m shelves at random, do not all have a shelf of their own."""
    free = 1.0
    for i in range(n):
        free *= 1 - i / m
    return 1 - free


def hash_text_sum(text, m):
    """The sum of the letters' character codes, mod m."""
    return sum(ord(c) for c in text) % m


def hash_text_poly(text, b, m):
    """The letters' codes as the digits of a number in base b, mod m (Horner)."""
    h = 0
    for c in text:
        h = (h * b + ord(c)) % m
    return h
