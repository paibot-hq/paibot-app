"""Recomputing the answers of the management unit (called from a check's `expr`, scripts/verify_cs.py)."""


def _plan(tasks):
    """tasks: [name, days, [the tasks before it]], in an order where those before come first. (start, latest end, total)"""
    start, days, before = {}, {}, {}
    for name, d, needs in tasks:
        days[name], before[name] = d, needs
        start[name] = max([start[n] + days[n] for n in needs], default=0)
    total = max(start[n] + days[n] for n in days)
    end = {}
    for name in reversed(list(days)):
        end[name] = min([end[n] - days[n] for n in days if name in before[n]], default=total)
    return start, days, end, total


def pm_days(tasks, change=()):
    """The days the whole project takes; change: [name, days added] pairs."""
    more = {name: d for name, d in change}
    return _plan([[name, d + more.get(name, 0), needs] for name, d, needs in tasks])[3]


def pm_slack(tasks, name):
    start, days, end, _ = _plan(tasks)
    return end[name] - start[name] - days[name]


def pm_critical(tasks):
    """The tasks with no slack, in order (one critical path)."""
    start, days, end, _ = _plan(tasks)
    return ' → '.join(n for n in days if end[n] - start[n] == days[n])


def pm_arrow_critical(arrows):
    """The same from an arrow diagram: [name, from node, to node, days], a dummy's name empty. Every way through, the longest."""
    first, last = min(a[1] for a in arrows), max(a[2] for a in arrows)

    def ways(node):
        if node == last:
            return [(0, [])]
        return [(a[3] + d, ([a[0]] if a[0] else []) + rest) for a in arrows if a[1] == node for d, rest in ways(a[2])]

    found = sorted(ways(first), key=lambda way: -way[0])
    if len(found) > 1 and found[0][0] == found[1][0]:
        raise ValueError('two critical paths')
    return ' → '.join(found[0][1])


def wbs_total(rows):
    """The sum of the lowest level: [number, value] rows, where 1.2 is the total of 1.2.1, 1.2.2, ..."""
    return sum(v for number, v in rows if not any(other != number and other.startswith(number + '.') for other, _ in rows))


def evm(what, bac, planned, done, ac):
    """PV, EV, SV, CV, SPI, CPI, EAC from the budget, the fractions planned and done by now, and the money paid."""
    pv, ev = bac * planned, bac * done
    return {'PV': pv, 'EV': ev, 'SV': ev - pv, 'CV': ev - ac, 'SPI': ev / pv, 'CPI': ev / ac, 'EAC': bac * ac / ev}[what]


def sla_minutes(days, hours_a_day, level):
    """The minutes a service may be down in `days` days of `hours_a_day` hours, at an availability of `level` %."""
    return round(days * hours_a_day * 60 * (100 - level) / 100, 6)


def sla_down(stops, opens, closes):
    """The minutes of the stops that count: [from, to, planned] rows in minutes of a day; planned ones and those outside the hours do not."""
    return sum(max(0, min(to, closes * 60) - max(since, opens * 60)) for since, to, planned in stops if not planned)


def triage(tickets, matrix):
    """The order to deal with the tickets: [name, impact, urgency] in the order they came; matrix: [impact, urgency, priority] rows."""
    rank = {(impact, urgency): priority for impact, urgency, priority in matrix}
    return ' → '.join(t[0] for t in sorted(tickets, key=lambda t: rank[(t[1], t[2])]))


def _day(date):
    import datetime
    return datetime.date(2026, date[0], date[1]).toordinal()


def audit_early(rows):
    """The numbers of the accounts handed out before (or without) their approval: [number, approved or [], handed] rows, [month, day]."""
    return '、'.join(str(n) for n, approved, handed in rows if not approved or _day(handed) < _day(approved))


def audit_late(rows, days):
    """How many [due from, done] pairs ([month, day]; [] when not done) took more than `days` days."""
    return sum(1 for since, done in rows if not done or _day(done) - _day(since) > days)
