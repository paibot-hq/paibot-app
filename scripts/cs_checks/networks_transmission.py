"""Recomputing the answers of networks/transmission (called from a check's `expr`, scripts/verify_cs.py)."""

from fractions import Fraction as _F


def send_seconds(size, speed, efficiency=1):
    """Seconds to send `size` bytes at `speed` bits a second, of which the share `efficiency` carries data."""
    return float(_F(size) * 8 / (_F(speed) * _F(str(efficiency))))


def packets_seconds(size, most, header, speed):
    """Seconds to send `size` bytes in packets of at most `most` bytes of data, each with a header, one packet at a time."""
    bits, left = 0, size
    while left > 0:
        data = min(left, most)
        bits += 8 * (data + header)
        left -= data
    return float(_F(bits, speed))


def relay_ms(size, links):
    """Milliseconds until the last bit arrives over links [[bits a second, delay in ms], ...], each relay sending only what it has whole."""
    return float(sum(_F(size * 8 * 1000, speed) + delay for speed, delay in links))
