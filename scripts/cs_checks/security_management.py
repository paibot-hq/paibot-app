"""Recomputing the answers of security/management (called from a check's `expr`, scripts/verify_cs.py)."""


def risks_to_treat(risks, accept):
    """The names of the risks [name, likelihood, impact] whose level is over what is accepted, the highest first."""
    over = sorted(((likelihood * impact, name) for name, likelihood, impact in risks if likelihood * impact > accept), reverse=True)
    if len({level for level, _ in over}) != len(over):
        raise ValueError('two risks have the same level')
    return '、'.join(name for _, name in over)


def risks_over(pairs, accept):
    """How many [likelihood, impact] are over what is accepted."""
    return sum(likelihood * impact > accept for likelihood, impact in pairs)


def measure_gain(loss, times, loss_after, times_after, cost):
    """What a measure brings in a year: the expected loss before, less the one after, less its cost."""
    return round(loss * times - loss_after * times_after - cost, 9)


def best_measure(loss, times, measures):
    """The measure [name, loss after, times after, cost] that brings the most."""
    gains = sorted(((measure_gain(loss, times, *rest), name) for name, *rest in measures), reverse=True)
    if gains[0][0] == gains[1][0]:
        raise ValueError('two measures bring the same')
    return gains[0][1]
