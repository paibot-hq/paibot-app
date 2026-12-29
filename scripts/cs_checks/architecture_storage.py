"""Recomputing the answers of architecture/storage (called from a check's `expr`, scripts/verify_cs.py)."""

from itertools import combinations as _combinations


def disk_ms(seek_ms, rpm, size, bytes_per_second, pieces=1):
    """Milliseconds to read `size` bytes lying in `pieces` places: for each a seek and half a turn on average, and the transfer."""
    return pieces * (seek_ms + 60000 / rpm / 2) + 1000 * size / bytes_per_second


def raid_usable(level, disks, size):
    """What can be stored on `disks` disks of `size` each."""
    return {'0': disks, '1': 1, '5': disks - 1, '6': disks - 2, '10': disks / 2}[level] * size


def _survives(level, disks, lost):
    if level == '10':
        return not any({k, k + 1} <= set(lost) for k in range(0, disks, 2))
    return len(lost) <= {'0': 0, '1': disks - 1, '5': 1, '6': 2}[level]


def raid_that_fits(options, size, need, failures):
    """The one option [name, level, disks] that stores `need` and survives any `failures` disks lost at once."""
    fits = [name for name, level, disks in options if raid_usable(level, disks, size) >= need
            and all(_survives(level, disks, lost) for lost in _combinations(range(disks), failures))]
    if len(fits) != 1:
        raise ValueError(f'{fits} fit')
    return fits[0]


def bits_xor(*texts):
    """The exclusive or of texts of 0 and 1, place by place."""
    return ''.join(str(sum(int(t[k]) for t in texts) % 2) for k in range(len(texts[0])))
