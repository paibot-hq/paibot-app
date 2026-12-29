"""Recomputing the answers of architecture/io (called from a check's `expr`, scripts/verify_cs.py)."""


def bus_rate(bits, clock_hz, clocks_per_transfer=1):
    """Bytes a second over a bus that moves `bits` at once, every `clocks_per_transfer` clocks."""
    return bits / 8 * clock_hz / clocks_per_transfer


def word_interrupt_us(size, word, handler_us):
    """CPU time for moving `size` bytes with an interrupt for every `word` bytes."""
    return -(-size // word) * handler_us


def interrupt_ends_of(names, work, interrupts):
    """interrupt_ends, only for these names, as text."""
    ends = dict(part.split('：') for part in interrupt_ends(work, interrupts).split('、'))
    return '、'.join(f'{name}：{ends[name]}' for name in names)


def interrupt_ends(work, interrupts):
    """When everything ends, as text: a program P that needs `work`, and interrupts [name, arrival, length, priority] (a higher
    priority breaks into a lower one, the broken one goes on afterwards); one unit of time after another."""
    left = {name: length for name, _, length, _ in interrupts}
    ends, now = {}, 0
    while work > 0 or any(left.values()):
        ready = [(priority, name) for name, arrival, _, priority in interrupts if arrival <= now and left[name] > 0]
        now += 1
        if ready:
            name = max(ready)[1]
            left[name] -= 1
            if left[name] == 0:
                ends[name] = now
        elif work > 0:
            work -= 1
            if work == 0:
                ends['P'] = now
    return '、'.join(f'{name}：{ends[name]}' for name in sorted(ends, key=lambda n: (n == 'P', n)))


def polling_plan(bits_per_second, bits_per_character, check_us):
    """The longest gap between looks that misses no character, and the share of the CPU the looks take."""
    gap = bits_per_character / bits_per_second * 1e6
    return f'間隔 {gap:g}マイクロ秒、CPUの {100 * check_us / gap:g}%'
