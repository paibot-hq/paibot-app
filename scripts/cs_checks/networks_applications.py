"""Recomputing the answers of networks/applications (called from a check's `expr`, scripts/verify_cs.py)."""


def dns_asked(names):
    """How many times a resolver that starts knowing only the root asks other servers, one after another, for these names; what it
    is told (the servers of a domain, an address) it keeps throughout."""
    known, asked = {''}, 0
    for name in names:
        if name in known:
            continue
        labels = name.split('.')
        zones = [''] + ['.'.join(labels[-n:]) for n in range(1, len(labels))]
        start = max(i for i, zone in enumerate(zones) if zone in known)
        asked += len(zones) - start
        known.update(zones[start:] + [name])
    return asked


def dns_last_stale(events, moved):
    """The last minute an old address can still come from a cache: events [[minute from which this TTL holds, TTL in minutes], ...] in
    order, the address changed at minute `moved`. An answer taken just before a change of TTL (or the move) lives its whole TTL."""
    ends = [events[i + 1][0] if i + 1 < len(events) else moved for i in range(len(events))]
    return max(min(end, moved) + ttl for (_, ttl), end in zip(events, ends))


def clock_text(minutes):
    return f'{minutes // 60}:{minutes % 60:02d}'


def cart_replies(actions):
    """What a server that counts by cookie answers: actions 'X+' (browser X adds one) or 'X-' (X deletes its cookies); the counts, in order."""
    cookies, carts, replies = {}, {}, []
    for action in actions:
        browser, what = action[:-1], action[-1]
        if what == '-':
            cookies.pop(browser, None)
            continue
        number = cookies.setdefault(browser, len(carts) + 1)
        carts[number] = carts.get(number, 0) + 1
        replies.append(carts[number])
    return replies
