"""Recomputing the answers of networks/addressing (called from a check's `expr`, scripts/verify_cs.py), on Python's ipaddress."""

import ipaddress as _ip


def ip_hosts(prefix):
    """How many addresses of an IPv4 network machines can have: all but the network's own and the broadcast one. A number or a mask."""
    return _ip.ip_network(f'0.0.0.0/{prefix}').num_addresses - 2


def ip_network_of(address):
    """The network address of "192.0.2.77/26"."""
    return str(_ip.ip_interface(address).network.network_address)


def ip_broadcast_of(address):
    return str(_ip.ip_interface(address).network.broadcast_address)


def ip_same_network(a, b, prefix):
    return _ip.ip_interface(f'{a}/{prefix}').network == _ip.ip_interface(f'{b}/{prefix}').network


def ip_prefix_for(machines):
    """The longest IPv4 prefix (the smallest network) that has room for so many machines."""
    return max(p for p in range(1, 31) if ip_hosts(p) >= machines)


def ip_plan(network, machines):
    """Networks for each number of machines, the smallest that fits each, laid from the front of `network` in the order given."""
    whole = _ip.ip_network(network)
    at, out = int(whole.network_address), []
    for count in machines:
        prefix = ip_prefix_for(count)
        size = 2 ** (32 - prefix)
        at = -(-at // size) * size
        out.append(f'{_ip.ip_address(at)}/{prefix}')
        at += size
        if at > int(whole.broadcast_address) + 1:
            raise ValueError('the network is too small')
    return out


def ipv6_short(address):
    return _ip.IPv6Address(address).compressed


def napt_inside(table, port):
    """Whom a packet to the router's outside port is for: table rows are [outside port, inside address, inside port]."""
    [(address, inside)] = [(a, p) for out, a, p in table if out == port]
    return f'{address} の {inside} 番'
