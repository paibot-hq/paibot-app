"""Recomputing the answers of the systems unit (called from a check's `expr`, scripts/verify_cs.py)."""

from fractions import Fraction as _Fraction
from itertools import combinations as _combinations, product as _product


def _exact(x):
    return _Fraction(str(x))


def vm_fit(memory, app, guest):
    """How many applications of `app` fit in `memory`, each with `guest` more for an operating system of its own (0: a container)."""
    return int(_exact(memory) // (_exact(app) + _exact(guest)))


def servers_needed(apps, memory, app, guest):
    """How many servers it takes to hold `apps` applications, none of them split."""
    each, left, servers = vm_fit(memory, app, guest), apps, 0
    while left > 0:
        left, servers = left - each, servers + 1
    return servers


def autoscale_saving(periods, price):
    """What following the demand saves in a day over always keeping the most servers; periods of [hours, servers]."""
    most = max(servers for _, servers in periods)
    return price * sum(hours * (most - servers) for hours, servers in periods)


def availability(mtbf, mttr):
    return mtbf / (mtbf + mttr)


def mttr_from(mtbf, up):
    """The mean time to repair of what fails every `mtbf` hours and is up the share `up` of the time."""
    return float(_exact(mtbf) / _exact(up) - _exact(mtbf))


def series(ups):
    """The availability of parts that must all work, going through every pattern of working and failed parts."""
    return at_least(len(ups), len(ups), ups)


def parallel(ups):
    """The availability of parts of which one is enough."""
    return at_least(1, len(ups), ups)


def at_least(k, n, up):
    """The probability that k or more of n independent parts work (`up`: one number for all, or a list)."""
    ups = up if isinstance(up, list) else [up] * n
    total = 0.0
    for pattern in _product((True, False), repeat=n):
        if sum(pattern) >= k:
            p = 1.0
            for works, a in zip(pattern, ups):
                p *= a if works else 1 - a
            total += p
    return total


def better_than_one(options):
    """The one option [name, sizes of the parallel groups in series] that beats a single machine, whatever its availability."""
    winners = [name for name, groups in options if all(series([parallel([a] * size) for size in groups]) > a for a in (0.05, 0.3, 0.5, 0.8, 0.99))]
    mixed = [name for name, groups in options if name not in winners and any(series([parallel([a] * size) for size in groups]) > a for a in (0.05, 0.3, 0.5, 0.8, 0.99))]
    if len(winners) != 1 or mixed:
        raise ValueError(f'{winners} win, {mixed} sometimes')
    return winners[0]


def wrong_step(web, ap, db, claimed):
    """The first step whose value is not what the system (two groups and a database, all needed) gives; 0 when all are right."""
    right = [parallel(web), parallel(ap), series([parallel(web), parallel(ap), db])]
    return next((k + 1 for k, (x, y) in enumerate(zip(right, claimed)) if abs(x - y) > 1e-6), 0)


def parallel_needed(up, goal):
    """The fewest machines in parallel that reach the availability `goal`."""
    n = 1
    while 1 - (1 - _exact(up)) ** n < _exact(goal):
        n += 1
    return n


def mm1_wait(rho, service):
    """The mean time in the queue of an M/M/1 system: who comes waits for those already there, p_n = (1 - rho) rho^n of them n."""
    if not 0 <= rho < 1:
        raise ValueError('the queue has no steady state')
    rho = _exact(rho)
    # The mean number present, found from its own recursion L = rho (1 + L): one term out of the geometric sum.
    return float(rho / (1 - rho) * _exact(service))


def mm1_response(rho, service):
    return mm1_wait(rho, service) + service


def average_wait(arrivals, services):
    """The mean wait before service of customers served one at a time in the order they come."""
    free, waits = 0, []
    for come, takes in zip(arrivals, services):
        start = max(free, come)
        waits.append(start - come)
        free = start + takes
    return sum(waits) / len(waits)


def _bisect(good, low, high):
    """The largest x of [low, high] with good(x), good being true up to some point."""
    for _ in range(80):
        middle = (low + high) / 2
        low, high = (middle, high) if good(middle) else (low, middle)
    return low


def largest_arrivals(service, limit):
    """The most arrivals a second whose mean response time in an M/M/1 system stays within `limit`."""
    return _bisect(lambda rate: rate * service < 1 and mm1_response(rate * service, service) <= limit, 0, 1 / service)


def longest_service(rate, limit):
    """The longest mean service time whose mean response time in an M/M/1 system stays within `limit`."""
    return _bisect(lambda service: rate * service < 1 and mm1_response(rate * service, service) <= limit, 0, 1 / rate)


def speedup(share, machines):
    """How many times faster `machines` finish a job of which `share` can be split evenly: the two times, one over the other."""
    alone, split = 1 - _exact(share), _exact(share)
    return float((alone + split) / (alone + split / machines))


def speedup_limit(share):
    """What the speedup comes to as machines are added without end."""
    return speedup(share, 10 ** 12)


def parallel_share(machines, one, many):
    """The share that can be split, of a job taking `one` seconds alone and `many` on `machines`."""
    return float((_exact(one) - _exact(many)) / (_exact(one) - _exact(one) / machines))


def _reads_newest(copies, w, r):
    """Whether every choice of r copies meets every choice of w written ones."""
    return all(set(wrote) & set(read) for wrote in _combinations(range(copies), w) for read in _combinations(range(copies), r))


def fewest_reads(copies, w):
    return next(r for r in range(1, copies + 1) if _reads_newest(copies, w, r))


def sure_quorum(copies, options):
    """The one option [w, r] whose reads always see the last write."""
    sure = [f'W={w}、R={r}' for w, r in options if _reads_newest(copies, w, r)]
    if len(sure) != 1:
        raise ValueError(f'{sure} are sure')
    return sure[0]


def fastest_count(counts, alone, split, talk):
    """Which number of machines n makes alone + split / n + talk * n the smallest."""
    times = {n: alone + split / n + talk * n for n in counts}
    best = [n for n in counts if times[n] == min(times.values())]
    if len(best) != 1:
        raise ValueError(f'{best} tie')
    return best[0]


def lagging_reads(first, writes, lags, reads):
    """What reads [time, copy] return when writes [time, value] reach copy k only lags[k] later."""
    return [([first] + [value for time, value in writes if time + lags[copy] <= at])[-1] for at, copy in reads]
