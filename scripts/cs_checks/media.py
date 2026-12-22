"""Recomputing the answers of the media unit (called from a check's `expr`, scripts/verify_cs.py)."""

import math


def _bytes(text):
    """A list of bytes from hexadecimal written "E3 81 82"."""
    return [int(part, 16) for part in text.split()]


def ascii_code(letter, by=0):
    """The number of an ASCII letter `by` places after this one, in decimal."""
    assert ord(letter) + by < 128
    return ord(letter) + by


def ascii_hex(letter, by=0):
    return f'{ascii_code(letter, by):02X}'


def code_point(letter):
    """The code point as U+XXXX."""
    return f'U+{ord(letter):04X}'


def utf8_size(text):
    """How many bytes the text takes in UTF-8, by the ranges of the code points (compared with Python's own encoder)."""
    size = sum(1 if ord(c) < 0x80 else 2 if ord(c) < 0x800 else 3 if ord(c) < 0x10000 else 4 for c in text)
    assert size == len(text.encode('utf-8'))
    return size


def utf8_hex(text):
    return ' '.join(f'{b:02X}' for b in text.encode('utf-8'))


def utf8_letters(hexes):
    """How many code points a UTF-8 byte string holds: the bytes that are not 10xxxxxx (it must be valid)."""
    data = _bytes(hexes)
    count = sum(1 for b in data if b & 0xC0 != 0x80)
    assert count == len(bytes(data).decode('utf-8'))
    return count


def utf8_fits(text, limit):
    """How many code points from the start fit in `limit` bytes of UTF-8 with none cut in the middle."""
    used = 0
    for n, letter in enumerate(text):
        used += len(letter.encode('utf-8'))
        if used > limit:
            return n
    return len(text)


def misread(text, saved, read):
    """What a text saved in one encoding looks like when it is read as another."""
    return text.encode(saved).decode(read, 'replace')


def sampling_enough(highest, rates):
    """The one rate of the list that is more than twice the highest frequency."""
    good = [rate for rate in rates if rate > 2 * highest]
    assert len(good) == 1
    return good[0]


def apparent_frequency(frequency, rate):
    """The slowest frequency whose samples are the same as this one's."""
    return min(abs(frequency - k * rate) for k in range(frequency // rate + 2))


def sound_bytes(rate, bits, channels, seconds):
    return rate * bits * channels * seconds / 8


def image_bytes(width, height, bits):
    return width * height * bits / 8


def contrast_ratio(a, b):
    """WCAG's contrast ratio of two relative luminances (0-1), in either order."""
    low, high = sorted((a, b))
    return (high + 0.05) / (low + 0.05)


def _shown(x):
    return f'{round(x, 6):g}'


def point_moves(point, steps):
    """A point after steps in order: ['move', dx, dy], ['scale', s] and ['turn', degrees] about the origin, anticlockwise."""
    x, y = point
    for kind, *amounts in steps:
        if kind == 'move':
            x, y = x + amounts[0], y + amounts[1]
        elif kind == 'scale':
            x, y = x * amounts[0], y * amounts[0]
        else:
            c, s = math.cos(math.radians(amounts[0])), math.sin(math.radians(amounts[0]))
            x, y = x * c - y * s, x * s + y * c
    return f'({_shown(x + 0.0)}, {_shown(y + 0.0)})'


def seen_at(point, d):
    """Where a point (x, y, z) falls on a screen at distance d from the eye."""
    x, y, z = point
    return f'({_shown(d * x / z)}, {_shown(d * y / z)})'


def seen_size(size, near, far):
    """How large something seen as `size` at distance `near` is at distance `far`."""
    return size * near / far


def nearest_face(depths):
    """The distance a depth buffer keeps after faces at these distances came in order."""
    kept = math.inf
    for z in depths:
        if z < kept:
            kept = z
    return kept


def pixel_times(scale):
    """How many times the pixels when both sides are made `scale` times as long at the same fineness."""
    side = 12
    return (side * scale) * (side * scale) // (side * side)
