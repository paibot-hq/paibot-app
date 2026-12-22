"""Recomputing the answers of the algorithms unit (called from a check's `expr`, scripts/verify_cs.py)."""


def bsearch_count(xs, target):
    """How many middle elements binary search looks at (the middle rounded down) until it finds target or gives up."""
    low, high, count = 0, len(xs) - 1, 0
    while low <= high:
        mid = (low + 1 + high + 1) // 2 - 1
        count += 1
        if xs[mid] == target:
            return count
        low, high = (mid + 1, high) if xs[mid] < target else (low, mid - 1)
    return count
