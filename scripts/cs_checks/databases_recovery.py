"""Recomputing the answers of databases/recovery (called from a check's `expr`, scripts/verify_cs.py)."""

import re


def rec_plan(what, transactions, checkpoint, crash):
    """The transactions to do 'forward', 'back' or 'nothing' with after a system crash, joined by 、. Each is [name, start, commit]
    (commit 0: never); a checkpoint of 0 is none."""
    out = {'forward': [], 'back': [], 'nothing': []}
    for name, start, commit in transactions:
        if start > crash:
            continue
        if commit and commit < crash:
            out['nothing' if checkpoint and commit < checkpoint else 'forward'].append(name)
        else:
            out['back'].append(name)
    return '、'.join(out[what])


def rec_values(start, log):
    """The values after restarting: the updates of committed transactions kept, the others undone. `start` is like 'x=100 y=50', a
    log line 'T1 x 100 80' (before, after) or 'T1 commit'. The disk is taken to hold everything written, the worst case for undoing."""
    values = {k: int(v) for k, v in re.findall(r'(\w+)=(-?\d+)', start)}
    committed = {line.split()[0] for line in log if line.endswith('commit')}
    updates = [line.split() for line in log if not line.endswith('commit')]
    for t, item, before, after in updates:
        if values[item] != int(before):
            raise ValueError(f'the log does not fit: {item} is {values[item]}, not {before}')
        values[item] = int(after)
    for t, item, before, after in reversed(updates):
        if t not in committed:
            values[item] = int(before)
    # Redoing what was committed must agree (nothing undone was written over by a committed one).
    for t, item, before, after in updates:
        if t in committed and not any(u != t and i == item and u not in committed for u, i, _, _ in updates):
            values[item] = int(after)
    return '、'.join(f'{k}＝{v}' for k, v in values.items())


def idx_levels(rows, fan_out, per_leaf):
    """The levels of a B+ tree with every node as full as it can be (the root and the leaves counted)."""
    pages, levels = -(-rows // per_leaf), 1
    while pages > 1:
        pages, levels = -(-pages // fan_out), levels + 1
    return levels


def idx_leaves(fan_out, levels):
    """The leaves a tree of so many levels can have."""
    return fan_out ** (levels - 1)
