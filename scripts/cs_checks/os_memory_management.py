"""Recomputing the answers of os/memory-management (called from a check's `expr`, scripts/verify_cs.py)."""


def page_of(address, size):
    """[page, offset] of an address."""
    return [address // size, address % size]


def translate_address(address, size, table):
    """The physical address of a virtual one, by a page table that lists the frame of page 0, 1, ... (-1: not in the main memory)."""
    page, offset = page_of(address, size)
    if table[page] < 0:
        raise ValueError(f'page {page} is not in the main memory')
    return table[page] * size + offset


def _paging(refs, frames, policy, written=()):
    """Faults, pages written back and the frames' contents (the oldest first by the policy's order). `written`: the places in refs
    (from 1) that change the page; a changed page is written back when it has to go."""
    held, dirty, faults, back = [], set(), 0, 0
    for at, page in enumerate(refs, 1):
        if page in held:
            if policy == 'lru':
                held.remove(page)
                held.append(page)
        else:
            faults += 1
            if len(held) == frames:
                if policy == 'opt':
                    rest = refs[at:]
                    out = max(held, key=lambda p: rest.index(p) if p in rest else len(refs))
                else:
                    out = held[0]
                held.remove(out)
                back += out in dirty
                dirty.discard(out)
            held.append(page)
        if at in written:
            dirty.add(page)
    return faults, back, held


def page_faults(refs, frames, policy):
    """Page faults with `frames` frames, empty at first. policy: "fifo", "lru" or "opt"."""
    return _paging(refs, frames, policy)[0]


def page_writebacks(refs, frames, policy, written):
    """How many changed pages are written back to the disk because they had to go."""
    return _paging(refs, frames, policy, written)[1]


def fault_access_time(memory, fault, rate):
    """The average access time when one access in 1/rate faults and then takes `fault` in all."""
    return (1 - rate) * memory + rate * fault
