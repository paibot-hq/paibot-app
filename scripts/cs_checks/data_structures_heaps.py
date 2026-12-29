"""Recomputing the answers of data-structures/heaps (called from a check's `expr`, scripts/verify_cs.py). Heaps have the smallest
at the root unless `largest`; positions are 1-based."""

import heapq


def heap_broken(xs):
    """The positions (from 2) of the elements smaller than their parent."""
    return [i for i in range(2, len(xs) + 1) if xs[i // 2 - 1] > xs[i - 1]]


def heap_which(arrays):
    """The one array that is a heap."""
    good = [xs for xs in arrays if not heap_broken(xs)]
    if len(good) != 1:
        raise ValueError(f'{len(good)} of the arrays are heaps')
    return good[0]


def heap_add_swaps(xs, value):
    """How many swaps adding a value takes."""
    if heap_broken(xs):
        raise ValueError('not a heap')
    heap, i, swaps = [*xs, value], len(xs) + 1, 0
    while i > 1 and heap[i // 2 - 1] > heap[i - 1]:
        heap[i // 2 - 1], heap[i - 1] = heap[i - 1], heap[i // 2 - 1]
        i, swaps = i // 2, swaps + 1
    return swaps


def heap_largest(xs, k):
    """The k largest, kept in a heap of k whose root is the smallest of them, in ascending order."""
    heap = list(xs[:k])
    heapq.heapify(heap)
    for x in xs[k:]:
        if x > heap[0]:
            heapq.heapreplace(heap, x)
    return sorted(heap)


def heap_rule_for_smallest(xs, k):
    """Of the four rules (a heap of k with the smallest or the largest at its root; a new value takes the root's place when it is
    smaller, or when it is larger), the one that leaves the k smallest of xs, in the words of the choices."""
    found = []
    for name, sign in (('最小ヒープ', 1), ('最大ヒープ', -1)):
        for word, smaller in (('小さければ', True), ('大きければ', False)):
            heap = [sign * x for x in xs[:k]]
            heapq.heapify(heap)
            for x in xs[k:]:
                root = sign * heap[0]
                if (x < root) if smaller else (x > root):
                    heapq.heapreplace(heap, sign * x)
            if sorted(sign * x for x in heap) == sorted(xs)[:k]:
                found.append(f'{name}を使い、届いた距離が根より{word}')
    if len(found) != 1:
        raise ValueError(f'{len(found)} rules do')
    return found[0]
