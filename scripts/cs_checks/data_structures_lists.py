"""Recomputing the answers of data-structures/lists (called from a check's `expr`, scripts/verify_cs.py)."""


def array_shifts(n, k, remove=False):
    """How many elements move when a value is put at position k (from 1) of n packed elements, or the k-th is taken out."""
    cells, moved = list(range(1, n + 1)) + [None], 0
    if remove:
        for i in range(k, n):
            cells[i - 1] = cells[i]
            moved += 1
    else:
        for i in range(n, k - 1, -1):
            cells[i] = cells[i - 1]
            moved += 1
    return moved


def list_values(head, rows):
    """The values of a linked list kept as rows [address, value, next address] (0: none), from the head on."""
    memory, out = {address: (value, after) for address, value, after in rows}, []
    while head:
        value, head = memory[head]
        out.append(value)
    return out
