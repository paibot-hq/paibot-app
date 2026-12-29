"""Recomputing the answers of algorithms/sorting (called from a check's `expr`, scripts/verify_cs.py): the sorts are carried out."""


def selection_after(xs, rounds):
    """The list after so many rounds of selection sort (the smallest of the rest swapped to the front)."""
    xs = list(xs)
    for i in range(rounds):
        least = min(range(i, len(xs)), key=xs.__getitem__)
        xs[i], xs[least] = xs[least], xs[i]
    return xs


def bubble_after(xs, rounds):
    """The list after so many rounds of bubble sort, from the left, the largest going to the right end."""
    xs = list(xs)
    for i in range(rounds):
        for j in range(len(xs) - 1 - i):
            if xs[j] > xs[j + 1]:
                xs[j], xs[j + 1] = xs[j + 1], xs[j]
    return xs


def insert_comparisons(hand, card):
    """How many cards of a sorted hand are looked at, from the right, to find the place of a new one."""
    count = 0
    for x in reversed(hand):
        count += 1
        if x <= card:
            break
    return count


def merged(xs, ys):
    """Two sorted lists merged, the smaller head first."""
    return _merge(xs, ys)[0]


def merge_comparisons(xs, ys):
    """How many times two heads are compared in merging two sorted lists."""
    return _merge(xs, ys)[1]


def _merge(xs, ys):
    xs, ys, out, count = list(xs), list(ys), [], 0
    while xs and ys:
        count += 1
        out.append(xs.pop(0) if xs[0] <= ys[0] else ys.pop(0))
    return out + xs + ys, count


def names_by_score(rows):
    """The names of [name, score] rows, the highest score first, rows with the same score in the order given."""
    return [name for name, _ in sorted(rows, key=lambda row: -row[1])]


def quick_comparisons(xs):
    """Comparisons with the pivot in a quicksort whose pivot is the leftmost item (the partition the problem shows)."""
    xs = list(xs)

    def sort(left, right):
        if left >= right:
            return 0
        m = left
        for i in range(left + 1, right + 1):
            if xs[i] < xs[left]:
                m += 1
                xs[m], xs[i] = xs[i], xs[m]
        xs[left], xs[m] = xs[m], xs[left]
        return right - left + sort(left, m - 1) + sort(m + 1, right)

    return sort(0, len(xs) - 1)


def quick_fewest(lists):
    """The one list that quicksort sorts with the fewest comparisons."""
    counts = [quick_comparisons(xs) for xs in lists]
    if counts.count(min(counts)) != 1:
        raise ValueError(f'no single fewest: {counts}')
    return lists[counts.index(min(counts))]
