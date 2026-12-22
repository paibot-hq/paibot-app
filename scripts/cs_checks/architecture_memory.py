"""Recomputing the answers of architecture/memory (called from a check's `expr`, scripts/verify_cs.py)."""


def cache_hits(refs, places):
    """How many of the references find their item in a cache of `places` items (the least recently used goes first), empty at first."""
    held, hits = [], 0
    for ref in refs:
        if ref in held:
            hits += 1
            held.remove(ref)
        elif len(held) == places:
            held.pop(0)
        held.append(ref)
    return hits


def table_misses(rows, columns, order, line, places):
    """Misses of walking a table that lies in memory row after row, "rows" or "columns" first, `line` elements to a cache line."""
    if order == 'rows':
        cells = [(r, c) for r in range(rows) for c in range(columns)]
    else:
        cells = [(r, c) for c in range(columns) for r in range(rows)]
    return len(cells) - cache_hits([(r * columns + c) // line for r, c in cells], places)


def memory_writes(ops, places, method, flush=1):
    """How often the main memory is written by ops such as ["WA", "RB"] through a cache of `places` items (the least recently used
    goes first, a write brings the item in too). method: "through" or "back"; flush: write what is still changed back at the end."""
    if method == 'through':
        return sum(1 for op in ops if op[0] == 'W')
    held, dirty, writes = [], set(), 0
    for op in ops:
        kind, item = op[0], op[1:]
        if item in held:
            held.remove(item)
        elif len(held) == places:
            out = held.pop(0)
            writes += out in dirty
            dirty.discard(out)
        held.append(item)
        if kind == 'W':
            dirty.add(item)
    return writes + (len(dirty) if flush else 0)


def storage_levels(times):
    """The level each device is, from its access time (all in one unit): the shortest is the register, then cache, main memory, SSD."""
    names = ['レジスタ', 'キャッシュ', '主記憶', 'SSD']
    return [names[sorted(times).index(t)] for t in times]


def average_access(levels):
    """The average access time of [[time, hit rate], ..., [time]]: each rate is that of what the levels before missed."""
    (time, *rate), rest = levels[0], levels[1:]
    return time if not rest else rate[0] * time + (1 - rate[0]) * average_access(rest)


def writes_of_both(ops, places):
    """memory_writes of both methods, as the text says them."""
    return f"ライトスルー {memory_writes(ops, places, 'through')}回、ライトバック {memory_writes(ops, places, 'back')}回"
