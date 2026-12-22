"""Recomputing the answers of networks/transport (called from a check's `expr`, scripts/verify_cs.py)."""


def tcp_ack(first, sizes, lost=()):
    """The acknowledgement number after segments of these sizes, the first byte of the first numbered `first`, have been sent and those in
    `lost` (1 for the first) have not arrived: the next byte the receiver is waiting for."""
    at = first
    for n, size in enumerate(sizes, 1):
        if n in lost:
            return at
        at += size
    return at


def tcp_may_send(receive_window, congestion_window, unacknowledged):
    return max(0, min(receive_window, congestion_window) - unacknowledged)


def tcp_windows(rounds, threshold, lost_at, notice):
    """The congestion window (in segments) of each round trip: 1 at first, doubled up to the threshold, then one more each time. In the rounds
    in `lost_at` a loss is noticed: the threshold becomes half the window, and the window that ('acks') or 1 ('timeout')."""
    window, out = 1, []
    for n in range(1, rounds + 1):
        out.append(window)
        if n in lost_at:
            threshold = max(2, window // 2)
            window = threshold if notice == 'acks' else 1
        else:
            window = min(2 * window, threshold) if window < threshold else window + 1
    return out


def tcp_connections(packets):
    """How many connections packets [source address, source port, destination address, destination port] belong to."""
    return len({tuple(packet) for packet in packets})
