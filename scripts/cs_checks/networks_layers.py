"""Recomputing the answers of networks/layers (called from a check's `expr`, scripts/verify_cs.py)."""


def layers_frame(data, headers, trailer=0):
    """The length of what goes on the line: the data with each layer's header in front of it, one after another, and the trailer behind."""
    size = data
    for header in headers:
        size += header
    return size + trailer


def layers_path(machines):
    """[times a frame gets a new header, times a packet gets its IP header] on the way through the machines, sender and receiver included:
    hosts and routers write the outer header anew for each link they send on, switches and hubs pass the frame as it is."""
    frames = packets = 0
    for at, machine in enumerate(machines[:-1]):
        if machine not in ('host', 'router', 'switch', 'hub'):
            raise ValueError(machine)
        frames += machine in ('host', 'router')
        packets += machine == 'host' and at == 0
    return [frames, packets]


def layers_path_text(machines):
    return '{}回と{}回'.format(*layers_path(machines))


def layers_demux(ether_type, protocol, port):
    """Who gets the contents next: the protocol the frame names, the one the packet names, the service at the port."""
    return [{0x0800: 'IPv4', 0x86DD: 'IPv6', 0x0806: 'ARP'}[ether_type], {1: 'ICMP', 6: 'TCP', 17: 'UDP'}[protocol], {53: 'DNS', 80: 'HTTP', 443: 'HTTPS'}[port]]
