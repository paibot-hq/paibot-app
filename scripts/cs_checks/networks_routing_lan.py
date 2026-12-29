"""Recomputing the answers of networks/routing-lan (called from a check's `expr`, scripts/verify_cs.py)."""

import ipaddress as _ip


def _best(rows, address):
    """The row [prefix, next hop] with the longest prefix that holds the address, or None."""
    fits = [(net.prefixlen, via) for net, via in ((_ip.ip_network(prefix), via) for prefix, via in rows) if _ip.ip_address(address) in net]
    return max(fits)[1] if fits else None


def route_next(rows, address):
    """The next hop a routing table [[prefix, next hop], ...] gives an address."""
    return _best(rows, address) or '破棄'


def route_fate(tables, first, address, ttl):
    """What becomes of a packet: tables {router: [[prefix, next hop or '直接'], ...]}; a router takes 1 off the TTL, and discards at 0."""
    at = first
    while True:
        ttl -= 1
        if ttl == 0:
            return f'{at} で破棄される'
        via = _best(tables[at], address)
        if via is None:
            return f'{at} で破棄される'
        if via == '直接':
            return f'{at} から宛先へ届く'
        at = via


def route_by_neighbours(neighbours):
    """Distance vector: [[neighbour, cost to it, the cost it tells], ...] -> the best one and the total."""
    cost, name = min((to + told, name) for name, to, told in neighbours)
    return f'{name} 経由、コスト {cost}'


def frame_on_link(interfaces, link, destination):
    """The addresses of a frame on the link-th hop (1 for the first): interfaces [sender, in, out, in, out, ..., receiver]."""
    return [interfaces[2 * link - 2], interfaces[2 * link - 1], destination]


def switch_extra(hosts, frames):
    """How many hosts other than the destination get a frame in all, one host a port, the switch's table empty at first."""
    known, extra = set(), 0
    for source, target in frames:
        known.add(source)
        if target not in known:
            extra += hosts - 2
    return extra


def same_network(a, b, length):
    """1 when two IPv4 addresses share the network of this prefix length."""
    return int(_ip.ip_interface(f'{a}/{length}').network == _ip.ip_interface(f'{b}/{length}').network)
