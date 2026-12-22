"""Recomputing the answers of security/fundamentals (called from a check's `expr`, scripts/verify_cs.py)."""

from fractions import Fraction


def _percent(p):
    return f'{float(p * 100):.4f}'.rstrip('0').rstrip('.') + '%'


def risk_copies(n, loss_percent, leak_percent):
    """n copies in places independent of one another: [all of them lost, at least one leaked], in percent, as texts."""
    loss, leak = Fraction(str(loss_percent)) / 100, Fraction(str(leak_percent)) / 100
    lost, silent = Fraction(1), Fraction(1)
    for _ in range(n):
        lost, silent = lost * loss, silent * (1 - leak)
    return [_percent(lost), _percent(1 - silent)]


def risk_copies_text(n, loss_percent, leak_percent):
    lost, leaked = risk_copies(n, loss_percent, leak_percent)
    return f'全部なくす {lost}、どこかから漏れる {leaked}'


def risk_yearly(times, damage, cost=0):
    """What a year costs: the expected damage and the measure itself."""
    return float(Fraction(str(times)) * Fraction(str(damage)) + Fraction(str(cost)))


def risk_best_plan(plans):
    """[[name, times a year, damage each time, the measure's cost a year], ...]: the name of the cheapest year (it must be the only one)."""
    costs = [(risk_yearly(times, damage, cost), name) for name, times, damage, cost in plans]
    least = [name for c, name in costs if c == min(costs)[0]]
    if len(least) != 1:
        raise ValueError(f'more than one best plan: {least}')
    return least[0]
