"""Recomputing the answers of security/attacks (called from a check's `expr`, scripts/verify_cs.py)."""


def link_site(url):
    """The registered name a link goes to: the last two labels of its host (names right under a top-level domain, as in the lesson)."""
    host = url.split('://', 1)[1].split('/', 1)[0].split(':', 1)[0]
    return '.'.join(host.split('.')[-2:])


def link_to(urls, site):
    """Which of the links goes to the site."""
    hits = [url for url in urls if link_site(url) == site]
    if len(hits) != 1:
        raise ValueError(f'{len(hits)} links go to {site}')
    return hits[0]


def served_legit(legit, attack, capacity):
    """How many of the honest requests a second are answered when every request that comes has the same chance."""
    total = legit + attack
    return legit if total <= capacity else legit * capacity / total


def joined_sql(head, value, tail):
    """The statement a program makes when it puts the input between two strings."""
    return head + value + tail
