"""Recomputing the answers of algorithms/design (called from a check's `expr`, scripts/verify_cs.py)."""

from itertools import combinations as _combinations


def greedy_coins(coins, amount):
    """How many coins, taking the largest that fits each time."""
    count = 0
    for coin in sorted(coins, reverse=True):
        count += amount // coin
        amount %= coin
    return count


def min_coins(coins, amount):
    """The fewest coins for an amount."""
    reach, count = {0}, 0
    while amount not in reach:
        reach = {a + c for a in reach for c in coins if a + c <= amount}
        count += 1
    return count


def most_meetings(meetings):
    """The most [start, end] pairs that do not overlap (one may begin when another ends), over all the choices."""
    fits = lambda chosen: all(a[1] <= b[0] or b[1] <= a[0] for a, b in _combinations(chosen, 2))
    return max(k for k in range(len(meetings) + 1) for chosen in _combinations(meetings, k) if fits(chosen))


def meetings_by_end(meetings):
    """The numbers (from 1) of the meetings taken by the earliest end first."""
    out, last = [], float('-inf')
    for k in sorted(range(len(meetings)), key=lambda k: meetings[k][1]):
        if meetings[k][0] >= last:
            out.append(k + 1)
            last = meetings[k][1]
    return out


def knapsack_best(weights, values, cap):
    """The most value of items (each at most once) within cap, over all the choices."""
    items = range(len(weights))
    return max(sum(values[i] for i in chosen) for k in range(len(weights) + 1) for chosen in _combinations(items, k)
               if sum(weights[i] for i in chosen) <= cap)


def subset_first(numbers, target):
    """The first subset with that sum when each number is first taken, then left out."""
    def go(k, chosen):
        if sum(chosen) == target:
            return chosen
        if k == len(numbers) or sum(chosen) > target:
            return None
        return go(k + 1, [*chosen, numbers[k]]) or go(k + 1, chosen)
    return go(0, [])


def queens_boards(n):
    """The boards with a queen in each of the first rows, none in the way of another, that a search for all solutions makes."""
    def go(placed):
        if len(placed) == n:
            return 0
        return sum(1 + go([*placed, c]) for c in range(n) if all(c != x and abs(c - x) != len(placed) - i for i, x in enumerate(placed)))
    return go([])
